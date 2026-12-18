"""
AI expense assistant for DairyTrack.

Runs entirely inside the Django process (no external AI service, no API key, no data leaves the
server). It combines three techniques:

* Natural-language parsing - turns "bought 5 bags cattle feed from Sharma Traders for Rs 6,500
  yesterday" into an amount, a date, a category, a vendor and a clean description.
* Categorisation - weighted English/Hinglish farm vocabulary, plus words learned from the farm's
  own past expenses (so "Gopal stores" is filed under whatever it was filed under before).
* Statistics on the ledger - monthly trends, cost per litre / per cow, profit against milk and
  store revenue, next-month forecast, unusual expenses and duplicates, and plain-language tips.

Money is handled with Decimal everywhere and returned as 2-decimal strings.
"""
import calendar
import re
import statistics
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation

from django.utils import timezone

from .models import FarmExpense

CATEGORY_LABELS = dict(FarmExpense.Category.choices)

# --------------------------------------------------------------------------------------------
# Vocabulary. (phrase, weight). Multi-word phrases carry more weight than single words.
# --------------------------------------------------------------------------------------------
KEYWORDS = {
    'FEED': [
        ('cattle feed', 4), ('cow feed', 4), ('feed', 3), ('fodder', 4), ('silage', 4), ('bhusa', 4),
        ('bhoosa', 4), ('chara', 3), ('chaara', 3), ('hay', 3), ('straw', 3), ('oil cake', 4),
        ('oilcake', 4), ('khal', 3), ('cottonseed', 4), ('cotton seed', 4), ('maize', 3), ('corn', 2),
        ('bran', 3), ('chokar', 4), ('choker', 4), ('concentrate', 3), ('mineral mixture', 3),
        ('mineral mix', 3), ('grass', 2), ('napier', 3), ('lucerne', 3), ('berseem', 3), ('guar', 2),
        ('pellet', 2), ('dana', 2), ('jowar', 3), ('bajra', 3), ('wheat', 2), ('grain', 2),
        ('tmr', 3), ('salt block', 2), ('fodder seed', 3),
    ],
    'VETERINARY': [
        ('vet', 4), ('veterinary', 4), ('doctor', 3), ('dr', 1), ('vaccination', 4), ('vaccine', 4),
        ('checkup', 3), ('check up', 3), ('check-up', 3), ('insemination', 4), ('artificial insemination', 5),
        ('pregnancy test', 4), ('delivery charge', 3), ('calving', 3), ('treatment', 3), ('clinic', 3),
        ('hospital', 3), ('surgery', 4), ('deworming visit', 3), ('mastitis', 3), ('ear tag', 2), ('tagging', 2),
        ('semen', 3), ('lab test', 3), ('blood test', 3),
    ],
    'MEDICINE': [
        ('medicine', 4), ('medicines', 4), ('tablet', 3), ('tablets', 3), ('antibiotic', 4), ('calcium', 3),
        ('supplement', 3), ('dewormer', 4), ('deworming', 3), ('ointment', 3), ('injection', 3), ('syrup', 3),
        ('vitamin', 3), ('tonic', 3), ('liver tonic', 4), ('bolus', 4), ('drops', 2), ('antiseptic', 3),
        ('dettol', 2), ('iodine', 3), ('teat dip', 4), ('painkiller', 3), ('oxytocin', 3), ('dawai', 4),
        ('dava', 3), ('pharmacy', 3), ('medical store', 3), ('electrolyte', 3), ('probiotic', 3),
    ],
    'EQUIPMENT': [
        ('repair', 3), ('maintenance', 3), ('milking machine', 5), ('machine', 2), ('pipe', 2), ('bucket', 3),
        ('shed', 3), ('tool', 2), ('tools', 2), ('tractor', 3), ('chaff cutter', 5), ('chaffcutter', 5),
        ('cutter', 2), ('motor', 3), ('pump', 3), ('fan', 2), ('cooler', 3), ('milk can', 4), ('can', 1),
        ('spare', 2), ('spares', 2), ('welding', 3), ('fencing', 3), ('tarpaulin', 3), ('mat', 2),
        ('rubber mat', 4), ('trolley', 2), ('equipment', 4), ('bulk cooler', 5), ('cement', 2), ('paint', 2),
        ('feeder', 3), ('trough', 3), ('mistry', 3), ('mechanic', 3), ('plumber', 2), ('electrician', 2),
    ],
    'LABOR': [
        ('salary', 4), ('salaries', 4), ('wage', 4), ('wages', 4), ('worker', 3), ('workers', 3), ('labour', 4),
        ('labor', 4), ('staff', 3), ('milker', 3), ('helper', 3), ('cowherd', 3), ('mazdoor', 4), ('majdoor', 4),
        ('pagar', 4), ('payroll', 4), ('bonus', 3), ('overtime', 3), ('daily wage', 5), ('manager salary', 5),
        ('supervisor', 3), ('cleaner', 2), ('caretaker', 3),
    ],
    'UTILITIES': [
        ('electricity', 5), ('electric', 3), ('power bill', 5), ('light bill', 5), ('bijli', 5), ('current bill', 4),
        ('water', 3), ('water bill', 5), ('generator', 3), ('solar', 3), ('internet', 3), ('wifi', 3),
        ('phone bill', 4), ('recharge', 3), ('gas', 2), ('lpg', 3), ('biogas', 3), ('electricity board', 5),
        ('mseb', 4), ('bescom', 4), ('discom', 4), ('meter', 2), ('borewell', 3), ('rent', 3), ('insurance', 3),
        ('tax', 2), ('license', 2),
    ],
    'TRANSPORT': [
        ('transport', 4), ('transportation', 4), ('freight', 4), ('truck', 3), ('tempo', 3), ('pickup', 2),
        ('fuel', 4), ('petrol', 4), ('diesel', 4), ('delivery van', 4), ('vehicle', 3), ('toll', 3),
        ('loading', 3), ('unloading', 3), ('auto', 1), ('rickshaw', 2), ('bhada', 4), ('fare', 3),
        ('tanker', 3), ('driver', 3), ('lorry', 3), ('carriage', 3), ('cab', 2),
    ],
}

_COMPILED = {
    cat: [(re.compile(r'(?<![a-z])' + re.escape(phrase).replace(r'\ ', r'[\s\-]+') + r's?(?![a-z])'), weight, phrase)
          for phrase, weight in entries]
    for cat, entries in KEYWORDS.items()
}

_STOPWORDS = {
    'the', 'and', 'for', 'from', 'with', 'paid', 'bought', 'buy', 'purchase', 'purchased', 'rs', 'inr',
    'rupees', 'rupee', 'today', 'yesterday', 'bill', 'payment', 'pay', 'charges', 'charge', 'cost', 'new',
    'monthly', 'weekly', 'total', 'amount', 'was', 'are', 'got', 'gave', 'given', 'one', 'two', 'three',
    'this', 'that', 'last', 'week', 'month', 'day', 'days', 'bag', 'bags', 'kg', 'kgs', 'litre', 'litres',
}

MONTHS = {
    'jan': 1, 'january': 1, 'feb': 2, 'february': 2, 'mar': 3, 'march': 3, 'apr': 4, 'april': 4, 'may': 5,
    'jun': 6, 'june': 6, 'jul': 7, 'july': 7, 'aug': 8, 'august': 8, 'sep': 9, 'sept': 9, 'september': 9,
    'oct': 10, 'october': 10, 'nov': 11, 'november': 11, 'dec': 12, 'december': 12,
}
_MONTH_RE = '|'.join(sorted(MONTHS, key=len, reverse=True))

_QTY_UNITS = (
    r'bags?|sacks?|kgs?|kilos?|quintals?|tons?|tonnes?|litres?|liters?|ltrs?|l|ml|days?|weeks?|months?|years?|'
    r'cows?|buffalo(?:es)?|calf|calves|nos?|units?|pcs|pieces?|bottles?|packets?|boxes|box|bundles?|trolleys?|'
    r'hours?|hrs?|times|doses?|tablets?|injections?|%|am|pm'
)


def _to_decimal(raw: str):
    try:
        value = Decimal(raw.replace(',', ''))
    except (InvalidOperation, AttributeError):
        return None
    return value if value > 0 else None


# --------------------------------------------------------------------------------------------
# Categorisation
# --------------------------------------------------------------------------------------------
def _tokens(text: str):
    return [t for t in re.findall(r'[a-z]{3,}', text.lower()) if t not in _STOPWORDS]


def learn_from_history(limit: int = 1500):
    """token -> Counter(category) built from the farm's own filed expenses (OTHER is ignored)."""
    learned = defaultdict(Counter)
    rows = (FarmExpense.objects.exclude(category=FarmExpense.Category.OTHER)
            .order_by('-expense_date', '-id').values_list('description', 'vendor', 'category')[:limit])
    for description, vendor, category in rows:
        for tok in set(_tokens(f'{description} {vendor}')):
            learned[tok][category] += 1
    return learned


def categorize(text: str, learned=None):
    """Return (category, confidence 0-1, matched terms). Falls back to OTHER with low confidence."""
    lowered = (text or '').lower()
    scores = Counter()
    reasons = defaultdict(list)

    for cat, patterns in _COMPILED.items():
        for pattern, weight, phrase in patterns:
            if pattern.search(lowered):
                scores[cat] += weight
                reasons[cat].append(phrase)

    if learned:
        for tok in set(_tokens(lowered)):
            seen = learned.get(tok)
            if not seen:
                continue
            total = sum(seen.values())
            if total < 2:
                continue
            for cat, n in seen.items():
                share = n / total
                if share >= 0.6:
                    scores[cat] += 2.0 * share
                    reasons[cat].append(f'"{tok}" (used for {CATEGORY_LABELS[cat].split(" / ")[0].split(" &")[0]} before)')

    if not scores:
        return FarmExpense.Category.OTHER, 0.2, []

    ranked = scores.most_common(2)
    top_cat, top = ranked[0]
    second = ranked[1][1] if len(ranked) > 1 else 0
    confidence = min(0.97, top / (top + second + 1.0))
    return top_cat, round(confidence, 2), reasons[top_cat][:4]


# --------------------------------------------------------------------------------------------
# Natural-language parsing
# --------------------------------------------------------------------------------------------
_DATE_PATTERNS = [
    re.compile(r'\b(\d{4})-(\d{1,2})-(\d{1,2})\b'),
    re.compile(r'\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b'),
    re.compile(r'\b(\d{1,2})(?:st|nd|rd|th)?\s+(' + _MONTH_RE + r')\b\.?,?(?:\s+(\d{4}))?', re.I),
    re.compile(r'\b(' + _MONTH_RE + r')\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?', re.I),
]
_RELATIVE = [
    (re.compile(r'\bday before yesterday\b|\bparso\b', re.I), 2),
    (re.compile(r'\byesterday\b|\bkal\b', re.I), 1),
    (re.compile(r'\btoday\b|\baaj\b', re.I), 0),
]


def _safe_date(y, m, d):
    try:
        return date(y, m, d)
    except ValueError:
        return None


def parse_date(text: str, today: date):
    """Return (date, found, span). Dates are read day-first (Indian convention)."""
    for pat in _DATE_PATTERNS:
        m = pat.search(text)
        if not m:
            continue
        g = m.groups()
        found = None
        if pat is _DATE_PATTERNS[0]:
            found = _safe_date(int(g[0]), int(g[1]), int(g[2]))
        elif pat is _DATE_PATTERNS[1]:
            year = int(g[2]) + (2000 if len(g[2]) == 2 else 0)
            found = _safe_date(year, int(g[1]), int(g[0]))
        elif pat is _DATE_PATTERNS[2]:
            year = int(g[2]) if g[2] else today.year
            found = _safe_date(year, MONTHS[g[1].lower()], int(g[0]))
            if found and not g[2] and found > today + timedelta(days=7):
                found = _safe_date(year - 1, found.month, found.day)
        else:
            year = int(g[2]) if g[2] else today.year
            found = _safe_date(year, MONTHS[g[0].lower()], int(g[1]))
            if found and not g[2] and found > today + timedelta(days=7):
                found = _safe_date(year - 1, found.month, found.day)
        if found:
            return found, True, m.span()
    for pat, days_back in _RELATIVE:
        m = pat.search(text)
        if m:
            return today - timedelta(days=days_back), True, m.span()
    return today, False, None


_AMT_PREFIX = re.compile(r'(?:₹|\brs\b\.?|\binr\b)\s*([\d,]+(?:\.\d{1,2})?)', re.I)
_AMT_SUFFIX = re.compile(r'([\d,]+(?:\.\d{1,2})?)\s*(?:₹|\brs\b\.?|\brupees?\b|/-|\binr\b)', re.I)
_AMT_K = re.compile(r'\b(\d+(?:\.\d+)?)\s*k\b', re.I)
_AMT_PLAIN = re.compile(r'(?<![\d.,/\-])(\d[\d,]*(?:\.\d{1,2})?)(?![\d,/\-]*\d)(?!\s*(?:' + _QTY_UNITS + r')\b)', re.I)


def parse_amount(text: str):
    """Return (Decimal | None, span | None). Currency-marked numbers win over bare numbers."""
    for pat in (_AMT_PREFIX, _AMT_SUFFIX):
        m = pat.search(text)
        if m:
            value = _to_decimal(m.group(1))
            if value:
                return value, m.span()
    m = _AMT_K.search(text)
    if m:
        value = _to_decimal(m.group(1))
        if value:
            return (value * 1000).quantize(Decimal('0.01')), m.span()
    best = None
    for m in _AMT_PLAIN.finditer(text):
        value = _to_decimal(m.group(1))
        if value and (best is None or value > best[0]):
            best = (value, m.span())
    return best if best else (None, None)


_VENDOR_RE = re.compile(r"\b(?:from|to|at)\s+((?:[A-Z][\w&.'\-]*\s?){1,4})")
_FILLER_RE = re.compile(r'\b(?:paid|pay|bought|buy|purchased|purchase|spent|spend|gave|given|for|on|rs|inr|rupees?)\b', re.I)


def _blank_spans(text, spans):
    chars = list(text)
    for span in spans:
        if span:
            for i in range(span[0], span[1]):
                chars[i] = ' '
    return ''.join(chars)


def parse_expense_line(text: str, today: date, learned=None):
    """Parse one free-text line into a draft expense. `amount` is None when no amount was found."""
    original = ' '.join(text.split())
    when, date_found, date_span = parse_date(original, today)
    without_date = _blank_spans(original, [date_span])
    amount, amount_span = parse_amount(without_date)

    cleaned = _blank_spans(without_date, [amount_span])
    vendor = ''
    vm = _VENDOR_RE.search(cleaned)
    if vm:
        vendor = vm.group(1).strip(" .,'-")

    cleaned = _FILLER_RE.sub(' ', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip(' ,.;:-')
    description = (cleaned or original)[:255]
    description = description[:1].upper() + description[1:]

    category, confidence, reasons = categorize(original, learned)

    warnings = []
    if amount is None:
        warnings.append('No amount found - add one like "Rs 2500".')
    elif amount > Decimal('99999999.99'):
        warnings.append('Amount is too large.')
        amount = None
    if not date_found:
        warnings.append('No date found - using today.')
    if confidence < 0.5:
        warnings.append('Category is a guess - please check it.')

    return {
        'source_text': original,
        'expense_date': when.isoformat(),
        'date_assumed': not date_found,
        'amount': f'{amount:.2f}' if amount is not None else None,
        'category': category,
        'category_label': CATEGORY_LABELS[category],
        'confidence': confidence,
        'matched_terms': reasons,
        'description': description,
        'vendor': vendor,
        'warnings': warnings,
    }


def parse_expense_text(text: str, today: date = None, max_lines: int = 20):
    today = today or timezone.localdate()
    learned = learn_from_history()
    lines = [ln.strip() for ln in re.split(r'[\n;]+', text or '') if ln.strip()][:max_lines]
    return [parse_expense_line(ln, today, learned) for ln in lines]


# --------------------------------------------------------------------------------------------
# Ledger analysis
# --------------------------------------------------------------------------------------------
ZERO = Decimal('0.00')


def _money(value) -> str:
    return f'{Decimal(value).quantize(Decimal("0.01")):.2f}'


def _month_start(d: date) -> date:
    return d.replace(day=1)


def _add_months(d: date, n: int) -> date:
    idx = d.year * 12 + (d.month - 1) + n
    return date(idx // 12, idx % 12 + 1, 1)


def _key(d: date) -> str:
    return d.strftime('%Y-%m')


def _pct_change(new: Decimal, old: Decimal):
    if not old:
        return None
    return round(float((new - old) / old * 100), 1)


def _milk_litres_by_month(start: date, end: date):
    """Herd litres per month. A measured whole-herd total for a session wins over per-cow entries."""
    from apps.production.models import MilkCollection, MilkRecord

    per_session = defaultdict(Decimal)
    for d, session, qty in MilkRecord.objects.filter(production_date__gte=start, production_date__lte=end) \
            .values_list('production_date', 'session', 'quantity_litres'):
        per_session[(d, session)] += qty
    for d, session, measured in MilkCollection.objects.filter(
            collection_date__gte=start, collection_date__lte=end, measured_total_litres__isnull=False
    ).values_list('collection_date', 'session', 'measured_total_litres'):
        per_session[(d, session)] = measured

    by_month = defaultdict(Decimal)
    for (d, _session), litres in per_session.items():
        by_month[_key(d)] += litres
    return by_month


def _revenue_by_month(start: date, end: date):
    from apps.store.models import Sale
    from apps.supply.models import SupplyRecord

    milk, store = defaultdict(Decimal), defaultdict(Decimal)
    litres_supplied = Decimal('0')
    billed = Decimal('0')
    for d, amount, litres in SupplyRecord.objects.filter(supply_date__gte=start, supply_date__lte=end) \
            .values_list('supply_date', 'total_amount', 'quantity_litres'):
        milk[_key(d)] += amount
        billed += amount
        litres_supplied += litres
    for d, amount in Sale.objects.filter(sale_date__gte=start, sale_date__lte=end).values_list('sale_date', 'total_amount'):
        store[_key(d)] += amount
    avg_rate = (billed / litres_supplied) if litres_supplied else None
    return milk, store, avg_rate


def _forecast(values):
    """Weighted moving average of the latest completed months (heavier on recent) + trend label."""
    n = len(values)
    if n == 0:
        return None, 'unknown', 'none'
    recent = values[-3:]
    weights = list(range(1, len(recent) + 1))
    est = sum(v * w for v, w in zip(recent, weights)) / sum(weights)

    trend = 'stable'
    if n >= 3:
        xs = list(range(n))
        mx, my = statistics.fmean(xs), statistics.fmean(float(v) for v in values)
        denom = sum((x - mx) ** 2 for x in xs)
        slope = sum((x - mx) * (float(v) - my) for x, v in zip(xs, values)) / denom if denom else 0.0
        if my > 0:
            rel = slope / my
            trend = 'rising' if rel > 0.05 else 'falling' if rel < -0.05 else 'stable'
    confidence = 'low' if n <= 2 else 'medium' if n <= 5 else 'high'
    return est, trend, confidence


def build_insights(months: int = 6, today: date = None):
    from apps.cows.models import Cow

    today = today or timezone.localdate()
    months = max(2, min(int(months), 24))
    first = _add_months(_month_start(today), -(months - 1))
    month_starts = [_add_months(first, i) for i in range(months)]
    keys = [_key(m) for m in month_starts]

    expenses = list(FarmExpense.objects.filter(expense_date__gte=first, expense_date__lte=today)
                    .values('id', 'expense_date', 'category', 'amount', 'description', 'vendor'))

    totals = defaultdict(Decimal)
    by_cat_month = defaultdict(lambda: defaultdict(Decimal))
    by_cat_total = defaultdict(Decimal)
    for e in expenses:
        k = _key(e['expense_date'])
        totals[k] += e['amount']
        by_cat_month[k][e['category']] += e['amount']
        by_cat_total[e['category']] += e['amount']

    litres = _milk_litres_by_month(first, today)
    milk_rev, store_rev, avg_rate = _revenue_by_month(first, today)
    herd = Cow.objects.exclude(status=Cow.Status.INACTIVE).count()

    monthly = []
    for ms in month_starts:
        k = _key(ms)
        dim = calendar.monthrange(ms.year, ms.month)[1]
        is_current = (ms == _month_start(today))
        elapsed = today.day if is_current else dim
        spend, ltr = totals[k], litres[k]
        revenue = milk_rev[k] + store_rev[k]
        monthly.append({
            'month': k,
            'label': ms.strftime('%b %Y'),
            'is_current': is_current,
            'days_elapsed': elapsed,
            'days_in_month': dim,
            'total_expense': _money(spend),
            'by_category': {c: _money(v) for c, v in by_cat_month[k].items()},
            'litres_produced': _money(ltr),
            'cost_per_litre': _money(spend / ltr) if ltr else None,
            'cost_per_cow': _money(spend / herd) if herd else None,
            'milk_revenue': _money(milk_rev[k]),
            'store_revenue': _money(store_rev[k]),
            'total_revenue': _money(revenue),
            'net_profit': _money(revenue - spend),
        })

    cur = monthly[-1]
    prev = monthly[-2]
    cur_spend, prev_spend = Decimal(cur['total_expense']), Decimal(prev['total_expense'])
    elapsed, dim = cur['days_elapsed'], cur['days_in_month']
    projected = (cur_spend / elapsed * dim) if elapsed >= 5 else None

    completed = [Decimal(m['total_expense']) for m in monthly[:-1]]
    # Leading months with no ledger entries at all are "before the farm started logging", not zero spend.
    while completed and completed[0] == 0:
        completed.pop(0)
    est, trend, fc_conf = _forecast(completed)

    cat_forecast = []
    if est is not None:
        for cat in by_cat_total:
            series = [by_cat_month[m['month']].get(cat, ZERO) for m in monthly[:-1]][-len(completed):]
            c_est, _, _ = _forecast(series)
            if c_est is not None and c_est > 0:
                cat_forecast.append({'category': cat, 'label': CATEGORY_LABELS[cat], 'amount': _money(c_est)})
        cat_forecast.sort(key=lambda r: Decimal(r['amount']), reverse=True)

    grand = sum(by_cat_total.values(), ZERO)
    breakdown = [
        {
            'category': c,
            'label': CATEGORY_LABELS[c],
            'total': _money(v),
            'share_pct': round(float(v / grand * 100), 1) if grand else 0.0,
        }
        for c, v in sorted(by_cat_total.items(), key=lambda kv: kv[1], reverse=True)
    ]

    # ---- anomalies -------------------------------------------------------------------------
    anomalies = []
    by_category_amounts = defaultdict(list)
    for e in expenses:
        by_category_amounts[e['category']].append(e)
    for cat, rows in by_category_amounts.items():
        if len(rows) < 6:
            continue
        for e in rows:
            others = [float(r['amount']) for r in rows if r['id'] != e['id']]
            mean, sd = statistics.fmean(others), statistics.pstdev(others)
            amount = float(e['amount'])
            if amount > mean + 2.5 * sd and amount >= 1.5 * mean:
                anomalies.append({
                    'id': e['id'], 'type': 'unusually_high',
                    'date': e['expense_date'].isoformat(), 'category': cat, 'category_label': CATEGORY_LABELS[cat],
                    'amount': _money(e['amount']), 'description': e['description'],
                    'message': f'₹{amount:,.0f} is {amount / mean:.1f}x the usual ₹{mean:,.0f} for {CATEGORY_LABELS[cat].lower()}.',
                })
    seen = defaultdict(list)
    for e in expenses:
        seen[(e['expense_date'], e['category'], e['amount'], e['description'].strip().lower())].append(e)
    for (d, cat, amount, _desc), rows in seen.items():
        if len(rows) > 1:
            anomalies.append({
                'id': rows[-1]['id'], 'type': 'possible_duplicate',
                'date': d.isoformat(), 'category': cat, 'category_label': CATEGORY_LABELS[cat],
                'amount': _money(amount), 'description': rows[-1]['description'],
                'message': f'Entered {len(rows)} times on the same day with the same amount - possible duplicate.',
            })
    anomalies.sort(key=lambda a: (a['date'], Decimal(a['amount'])), reverse=True)
    anomalies = anomalies[:10]

    # ---- tips ------------------------------------------------------------------------------
    tips = []
    ref = next((m for m in reversed(monthly[:-1]) if m['cost_per_litre']), None) or (cur if cur['cost_per_litre'] else None)
    if ref and avg_rate:
        cpl = Decimal(ref['cost_per_litre'])
        rate = avg_rate.quantize(Decimal('0.01'))
        margin = (rate - cpl) / rate * 100
        if cpl >= rate:
            tips.append({'severity': 'warning', 'title': 'Milk is being produced at a loss',
                         'detail': f'In {ref["label"]} each litre cost about ₹{cpl} to produce (all logged expenses ÷ litres) '
                                   f'but sold for about ₹{rate}. Look at feed and labour first.'})
        elif margin < 15:
            tips.append({'severity': 'info', 'title': 'Thin margin on milk',
                         'detail': f'Cost per litre ₹{cpl} against an average selling rate of ₹{rate} '
                                   f'({margin:.0f}% margin in {ref["label"]}). A small cost rise would erase it.'})
        else:
            tips.append({'severity': 'good', 'title': 'Healthy margin on milk',
                         'detail': f'Cost per litre ₹{cpl} against an average selling rate of ₹{rate} '
                                   f'({margin:.0f}% margin in {ref["label"]}).'})

    if grand > 0:
        share = {r['category']: r['share_pct'] for r in breakdown}
        if share.get('FEED', 0) > 70:
            tips.append({'severity': 'info', 'title': 'Feed dominates your spending',
                         'detail': f'Feed & fodder is {share["FEED"]}% of expenses. Feed is usually the largest dairy cost, '
                                   'but a share this high is worth checking: bulk purchase, growing your own green fodder, or ration review with your vet.'})
        health = share.get('VETERINARY', 0) + share.get('MEDICINE', 0)
        if health > 20:
            tips.append({'severity': 'warning', 'title': 'Health costs are high',
                         'detail': f'Veterinary and medicine make up {health:.0f}% of expenses. Check whether one cow or a recurring problem '
                                   '(e.g. mastitis) is driving this.'})

    if trend == 'rising' and len(completed) >= 3:
        tips.append({'severity': 'warning', 'title': 'Expenses are trending up',
                     'detail': 'Monthly spending has been climbing over the last few months.'})
    elif trend == 'falling' and len(completed) >= 3:
        tips.append({'severity': 'good', 'title': 'Expenses are trending down',
                     'detail': 'Monthly spending has been falling over the last few months.'})

    # Compare with the same number of days last month: extrapolating a month from a few days is
    # misleading when one large purchase (e.g. a feed stock-up) lands early.
    prev_start = month_starts[-2]
    prev_same_days = sum((e['amount'] for e in expenses
                          if _key(e['expense_date']) == _key(prev_start) and e['expense_date'].day <= elapsed), ZERO)
    mtd_change = _pct_change(cur_spend, prev_same_days)
    if elapsed >= 10 and mtd_change is not None and abs(mtd_change) >= 25 and abs(cur_spend - prev_same_days) >= 1000:
        direction = 'higher' if mtd_change > 0 else 'lower'
        tips.append({'severity': 'warning' if mtd_change > 0 else 'info',
                     'title': f'Spending is {abs(mtd_change):.0f}% {direction} than at this point last month',
                     'detail': f'So far in {cur["label"]}: ₹{cur_spend:,.0f}. By day {elapsed} of {prev["label"]} you had spent ₹{prev_same_days:,.0f}. '
                               'One large purchase can explain this.'})

    if elapsed >= 10:
        for cat in ('FEED', 'LABOR'):
            earlier = [by_cat_month[m['month']].get(cat, ZERO) for m in monthly[-3:-1]]
            if earlier and all(v > 0 for v in earlier) and by_cat_month[cur['month']].get(cat, ZERO) == 0:
                tips.append({'severity': 'info', 'title': f'No {CATEGORY_LABELS[cat].lower()} logged this month',
                             'detail': 'You recorded this in each of the last two months. If it was paid, remember to add it so profit figures stay accurate.'})

    net_cur = Decimal(cur['net_profit'])
    if elapsed >= 10 and Decimal(cur['total_revenue']) > 0 and net_cur < 0:
        tips.append({'severity': 'warning', 'title': 'Spending is ahead of income this month',
                     'detail': f'{cur["label"]} so far: ₹{Decimal(cur["total_revenue"]):,.0f} income vs ₹{cur_spend:,.0f} expenses.'})

    if not expenses:
        tips.append({'severity': 'info', 'title': 'No expenses logged yet',
                     'detail': 'Add a few expenses (or paste them into Smart Entry) and the assistant will start analysing trends.'})

    return {
        'generated_for': today.isoformat(),
        'window_months': months,
        'currency': 'INR',
        'engine': 'Built-in statistical engine (runs on this server; no data is sent to external AI services)',
        'summary': {
            'current_month': cur['label'],
            'month_to_date': cur['total_expense'],
            'previous_month_total': prev['total_expense'],
            'month_to_date_vs_same_days_last_month_pct': mtd_change,
            'projected_month_end': _money(projected) if projected is not None else None,
            'next_month_forecast': _money(est) if est is not None else None,
            'forecast_trend': trend,
            'forecast_confidence': fc_conf,
            'forecast_by_category': cat_forecast[:6],
            'window_total': _money(grand),
            'average_monthly': _money(sum(completed, ZERO) / len(completed)) if completed else None,
            'average_selling_rate_per_litre': _money(avg_rate) if avg_rate else None,
            'active_herd_size': herd,
        },
        'monthly': monthly,
        'category_breakdown': breakdown,
        'anomalies': anomalies,
        'tips': tips,
    }
