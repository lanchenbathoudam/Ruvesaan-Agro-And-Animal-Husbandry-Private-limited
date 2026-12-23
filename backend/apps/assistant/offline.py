"""Rule-based assistant: no AI model, no internet, no downloads.

It reads the question, works out the date range and the topic with keyword rules,
calls the same read-only database tools the AI providers use, and writes the answer
from a template. Numbers therefore come straight from the database.

Trade-off: it understands the common farm questions (see HELP_TEXT), not free-form chat.
"""
import calendar
import re
from datetime import date, timedelta
from decimal import Decimal

from django.utils import timezone

from apps.cows.models import Cow

from .tools import run_tool

MONTHS = {name.lower(): i for i, name in enumerate(calendar.month_name) if name}
MONTHS.update({'jan': 1, 'feb': 2, 'apr': 4, 'jun': 6, 'jul': 7, 'aug': 8,
               'sep': 9, 'sept': 9, 'oct': 10, 'nov': 11, 'dec': 12})
CATEGORIES = {
    'FEED': ('feed', 'fodder'), 'VETERINARY': ('vet', 'veterinary', 'doctor'),
    'MEDICINE': ('medicine', 'medicines', 'supplement'), 'EQUIPMENT': ('equipment', 'maintenance', 'repair'),
    'LABOR': ('labor', 'labour', 'wage', 'wages', 'salary', 'staff'), 'OTHER': ('miscellaneous',),
}
STATUSES = {
    'SICK': ('sick', 'ill', 'quarantine', 'unwell'), 'DRY': ('dry',),
    'INACTIVE': ('inactive', 'sold'), 'ACTIVE': ('active', 'milking'),
}

HELP_TEXT = (
    "I can answer questions about your farm records. Try asking:\n"
    "- How much milk did we produce this month?\n"
    "- Which 5 cows produced the most in the last 30 days?\n"
    "- How much milk did Lakshmi give last week?\n"
    "- What is the outstanding balance from buyers?\n"
    "- What did we spend on feed in November?\n"
    "- How much milk did we sell last month?\n"
    "- Show payments received this year\n"
    "- Show profit for the last 30 days\n"
    "- Which cows are sick or dry right now?\n"
    "- What is the current milk rate?\n"
    "You can use periods like today, yesterday, this week, last week, this month, last month, "
    "last 7 days, this year, a month name (November 2026) or a date (2026-12-05)."
)


# --------------------------------------------------------------------------- formatting
def inr(value) -> str:
    d = Decimal(str(value))
    sign = '-' if d < 0 else ''
    whole, frac = f"{abs(d):.2f}".split('.')
    if len(whole) > 3:
        head, tail, groups = whole[:-3], whole[-3:], []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        whole = ','.join(groups + [tail])
    return f"{sign}₹{whole}.{frac}"


def litres(value) -> str:
    return f"{Decimal(str(value)):,.2f} L"


def _has(q: str, *words: str) -> bool:
    return any(re.search(rf'\b{re.escape(w)}\b', q) for w in words)


# --------------------------------------------------------------------------- period parsing
def parse_period(q: str, today: date) -> tuple[date, date, str, bool]:
    """Returns (start, end, label, was_specified)."""
    iso = re.findall(r'\b(\d{4})-(\d{2})-(\d{2})\b', q)
    try:
        if len(iso) >= 2:
            a, b = date(*map(int, iso[0])), date(*map(int, iso[1]))
            return min(a, b), max(a, b), f"{min(a, b)} to {max(a, b)}", True
        if len(iso) == 1:
            d = date(*map(int, iso[0]))
            return d, d, str(d), True
    except ValueError:
        pass

    if _has(q, 'today'):
        return today, today, 'today', True
    if _has(q, 'yesterday'):
        y = today - timedelta(days=1)
        return y, y, 'yesterday', True

    m = re.search(r'(?:last|past|previous)\s+(\d+)\s+(day|days|week|weeks|month|months)\b', q)
    if m:
        n = int(m.group(1)) * {'d': 1, 'w': 7, 'm': 30}[m.group(2)[0]]
        n = max(1, min(n, 3650))
        return today - timedelta(days=n - 1), today, f"the last {m.group(1)} {m.group(2)}", True

    if re.search(r'\bthis week\b', q):
        return today - timedelta(days=today.weekday()), today, 'this week', True
    if re.search(r'\blast week\b', q):
        end = today - timedelta(days=today.weekday() + 1)
        return end - timedelta(days=6), end, 'last week', True
    if re.search(r'\bthis month\b', q):
        return today.replace(day=1), today, 'this month', True
    if re.search(r'\blast month\b', q):
        end = today.replace(day=1) - timedelta(days=1)
        return end.replace(day=1), end, 'last month', True
    if re.search(r'\bthis year\b', q):
        return date(today.year, 1, 1), today, 'this year', True
    if re.search(r'\blast year\b', q):
        return date(today.year - 1, 1, 1), date(today.year - 1, 12, 31), 'last year', True

    month_pat = '|'.join(sorted(MONTHS, key=len, reverse=True))
    m = re.search(rf'\b({month_pat})\b(?:\s+(?:of\s+)?(20\d{{2}}))?', q)
    if m:
        month = MONTHS[m.group(1)]
        year = int(m.group(2)) if m.group(2) else (today.year if month <= today.month else today.year - 1)
        last = calendar.monthrange(year, month)[1]
        return date(year, month, 1), date(year, month, last), f"{calendar.month_name[month]} {year}", True

    m = re.search(r'\b(20\d{2})\b', q)
    if m:
        y = int(m.group(1))
        return date(y, 1, 1), date(y, 12, 31), str(y), True

    if _has(q, 'overall', 'ever') or re.search(r'\ball[ -]time\b|\bso far\b', q):
        return date(2000, 1, 1), today, 'all time', True

    return today - timedelta(days=29), today, 'the last 30 days', False


# --------------------------------------------------------------------------- answers
def _note(specified: bool, label: str) -> str:
    return '' if specified else f"\n(No period given, so I used {label}. Add e.g. \"this month\" or \"November\" to change it.)"


def _args(start: date, end: date, **extra) -> dict:
    return {'date_from': start.isoformat(), 'date_to': end.isoformat(), **extra}


def _milk(q, start, end, label, spec, used):
    used += ['herd_production', 'herd_production']
    day = run_tool('herd_production', _args(start, end, group_by='day'))
    if Decimal(day['total_litres']) == 0:
        return f"I found no milk records for {label} ({start} to {end})."
    ses = {r['period']: r['litres'] for r in run_tool('herd_production', _args(start, end, group_by='session'))['rows']}
    lines = [f"Total milk for {label}: {litres(day['total_litres'])} ({start} to {end})."]
    lines.append(f"- Average: {litres(day['avg_litres_per_day_with_data'])} per day, over {day['days_with_data']} day(s) with records")
    if 'MORNING' in ses or 'EVENING' in ses:
        lines.append(f"- Morning: {litres(ses.get('MORNING', '0'))}, Evening: {litres(ses.get('EVENING', '0'))}")
    if len(day['rows']) > 1:
        best = max(day['rows'], key=lambda r: Decimal(r['litres']))
        low = min(day['rows'], key=lambda r: Decimal(r['litres']))
        lines.append(f"- Best day: {best['period']} ({litres(best['litres'])}), lowest day: {low['period']} ({litres(low['litres'])})")
    return '\n'.join(lines) + _note(spec, label)


def _cow(q, cow_term, start, end, label, spec, used):
    used.append('cow_production')
    r = run_tool('cow_production', _args(start, end, cow=cow_term, group_by='day'))
    if 'error' in r:
        return r['error']
    name = f"{r['name']} ({r['cow_code']})"
    if r['records_count'] == 0:
        return f"I found no milk records for {name} in {label} ({start} to {end})."
    avg = Decimal(r['total_litres']) / r['records_count']
    lines = [f"{name} produced {litres(r['total_litres'])} in {label} ({start} to {end}).",
             f"- {r['records_count']} milking record(s), average {litres(avg)} per session"]
    if len(r['rows']) > 1:
        best = max(r['rows'], key=lambda x: Decimal(x['litres']))
        lines.append(f"- Best day: {best['period']} ({litres(best['litres'])})")
    return '\n'.join(lines) + _note(spec, label)


def _ranking(q, start, end, label, spec, used):
    used.append('cow_ranking')
    m = re.search(r'\b(\d+)\s+(?:cows?|animals?|cattle)\b|\b(?:top|best|bottom|lowest|worst|least)\s+(\d+)\b', q)
    n = int(next(g for g in m.groups() if g)) if m else 5
    bottom = _has(q, 'bottom', 'lowest', 'worst', 'least', 'poorest')
    r = run_tool('cow_ranking', _args(start, end, order='bottom' if bottom else 'top', limit=n))
    if not r['cows']:
        return f"I found no milk records for {label} ({start} to {end})."
    lines = [f"{'Lowest' if bottom else 'Top'} {len(r['cows'])} cow(s) by milk in {label} ({start} to {end}):"]
    for i, c in enumerate(r['cows'], 1):
        lines.append(f"{i}. {c['name']} ({c['cow_code']}): {litres(c['total_litres'])}")
    return '\n'.join(lines) + _note(spec, label)


def _supply(q, start, end, label, spec, used):
    used.append('supply_summary')
    group = 'buyer' if _has(q, 'buyer', 'buyers') else ('month' if _has(q, 'monthly', 'month') and (end - start).days > 45 else 'month')
    r = run_tool('supply_summary', _args(start, end, group_by=group))
    if r['deliveries'] == 0:
        return f"I found no supply records for {label} ({start} to {end})."
    lines = [f"Milk supplied in {label} ({start} to {end}): {litres(r['total_litres'])} in {r['deliveries']} delivery(ies).",
             f"- Billed amount: {inr(r['total_billed_inr'])}"]
    if len(r['rows']) > 1 or group == 'buyer':
        for row in r['rows']:
            lines.append(f"- {row['period']}: {litres(row['litres'])}, {inr(row['amount_inr'])}")
    return '\n'.join(lines) + _note(spec, label)


def _payments(q, start, end, label, spec, used):
    used.append('payments_summary')
    group = 'method' if _has(q, 'method', 'upi', 'cash', 'cheque', 'bank') else 'month'
    r = run_tool('payments_summary', _args(start, end, group_by=group))
    if r['payments_count'] == 0:
        return f"I found no payments for {label} ({start} to {end})."
    lines = [f"Payments received in {label} ({start} to {end}): {inr(r['total_received_inr'])} from {r['payments_count']} payment(s)."]
    if len(r['rows']) > 1 or group == 'method':
        for row in r['rows']:
            lines.append(f"- {row['period']}: {inr(row['amount_inr'])} ({row['payments']})")
    lines.append("Latest payments:")
    for p in r['latest_payments'][:3]:
        lines.append(f"- {p['date']}: {inr(p['amount_inr'])} from {p['buyer']} via {p['method']}")
    return '\n'.join(lines) + _note(spec, label)


def _expenses(q, start, end, label, spec, used):
    used.append('expenses_summary')
    cat = next((c for c, words in CATEGORIES.items() if _has(q, *words)), None)
    args = _args(start, end, group_by='month' if _has(q, 'monthly', 'month') and (end - start).days > 45 else 'category')
    if cat:
        args['category'] = cat
    r = run_tool('expenses_summary', args)
    what = f"{cat.title()} expenses" if cat else 'Total expenses'
    if r['entries'] == 0:
        return f"I found no {what.lower()} for {label} ({start} to {end})."
    lines = [f"{what} for {label} ({start} to {end}): {inr(r['total_expenses_inr'])} in {r['entries']} entry(ies)."]
    if not cat or args['group_by'] == 'month':
        for row in r['rows']:
            lines.append(f"- {row['period']}: {inr(row['amount_inr'])}")
    if r['largest_expenses']:
        lines.append("Largest items:")
        for e in r['largest_expenses'][:3]:
            lines.append(f"- {e['date']}: {inr(e['amount_inr'])} ({e['category']}) {e['description']}")
    return '\n'.join(lines) + _note(spec, label)


def _profit(q, start, end, label, spec, used):
    used.append('profit_summary')
    r = run_tool('profit_summary', _args(start, end))
    lines = [f"Financial summary for {label} ({start} to {end}):",
             f"- Revenue billed (milk supplied): {inr(r['revenue_billed_inr'])}",
             f"- Cash received from buyers: {inr(r['cash_received_inr'])}",
             f"- Expenses: {inr(r['expenses_inr'])}",
             f"- Net (billed minus expenses): {inr(r['net_on_billed_basis_inr'])}",
             f"- Net (cash received minus expenses): {inr(r['net_on_cash_basis_inr'])}"]
    return '\n'.join(lines) + _note(spec, label)


def _balances(used):
    used.append('buyer_balances')
    r = run_tool('buyer_balances', {})
    if not r['buyers']:
        return "There are no buyers in the records yet."
    lines = [f"Total outstanding from buyers: {inr(r['total_outstanding_inr'])} (all time)."]
    for b in r['buyers']:
        lines.append(f"- {b['buyer']}: billed {inr(b['billed_inr'])}, received {inr(b['received_inr'])}, outstanding {inr(b['outstanding_inr'])}")
    return '\n'.join(lines)


def _rates(used):
    used.append('milk_rates')
    r = run_tool('milk_rates', {'limit': 5})
    if not r['rates']:
        return "No milk rates have been recorded yet."
    cur = next((x for x in r['rates'] if x['effective_to'] is None), r['rates'][0])
    lines = [f"Current milk rate: {inr(cur['rate_per_litre_inr'])} per litre (from {cur['effective_from']})."]
    if len(r['rates']) > 1:
        lines.append("Recent rates:")
        for x in r['rates']:
            lines.append(f"- {inr(x['rate_per_litre_inr'])} from {x['effective_from']} to {x['effective_to'] or 'now'}")
    return '\n'.join(lines)


def _cow_status(q, statuses, used):
    lines = []
    for st in statuses:
        used.append('list_cows')
        r = run_tool('list_cows', {'status': st, 'limit': 50})
        names = ', '.join(f"{c['name']} ({c['cow_code']})" for c in r['cows']) or 'none'
        lines.append(f"{st.title()} cows: {r['total_matching']}" + (f" - {names}" if r['total_matching'] else ''))
    return '\n'.join(lines)


def _overview(used):
    used.append('farm_overview')
    r = run_tool('farm_overview', {})
    st = ', '.join(f"{k.title()}: {v}" for k, v in sorted(r['cows_by_status'].items())) or 'none'
    lines = [f"Farm summary as of {r['today']}:",
             f"- Cows: {r['cows_total']} total ({st})",
             f"- Milk records: {r['milk_records_count']}"
             + (f" from {r['milk_records_first_date']} to {r['milk_records_last_date']}" if r['milk_records_first_date'] else ''),
             f"- Active buyers: {r['active_buyers']}"]
    if r['current_rate_per_litre_inr']:
        lines.append(f"- Current milk rate: {inr(r['current_rate_per_litre_inr'])} per litre")
    return '\n'.join(lines)


# --------------------------------------------------------------------------- entry point
def answer(question: str) -> dict:
    q = ' '.join(question.lower().split())
    today = timezone.localdate()
    start, end, label, spec = parse_period(q, today)
    used: list[str] = []

    def done(text):
        return {'reply': text, 'tools_used': used}

    if re.fullmatch(r"(hi|hello|hey)[ !.?]*", q):
        return done("Hello! Type help to see what you can ask.")
    if re.fullmatch(r"(help|\?)[ !.?]*", q) or _has(q, 'what can you do', 'help me', 'examples'):
        return done(HELP_TEXT)

    if _has(q, 'outstanding', 'owe', 'owes', 'due', 'pending', 'unpaid', 'balance', 'balances', 'receivable'):
        return done(_balances(used))
    if _has(q, 'profit', 'loss', 'net', 'earning', 'earnings', 'income statement', 'financial'):
        return done(_profit(q, start, end, label, spec, used))
    if _has(q, 'rate', 'rates', 'price', 'prices'):
        return done(_rates(used))
    if _has(q, 'expense', 'expenses', 'spend', 'spent', 'spending', 'cost', 'costs', 'bill', 'bills'):
        return done(_expenses(q, start, end, label, spec, used))
    if _has(q, 'payment', 'payments', 'paid', 'pay', 'received', 'receive', 'remittance', 'remittances'):
        return done(_payments(q, start, end, label, spec, used))
    if _has(q, 'top', 'best', 'highest', 'most', 'bottom', 'lowest', 'worst', 'least', 'rank', 'ranking', 'poorest'):
        return done(_ranking(q, start, end, label, spec, used))

    cows = list(Cow.objects.values_list('cow_code', 'display_name'))
    named = next((code for code, name in cows if code.lower() in q or re.search(rf'\b{re.escape(name.lower())}\b', q)), None)
    if named:
        return done(_cow(q, named, start, end, label, spec, used))

    if _has(q, 'cow', 'cows', 'cattle', 'herd', 'animals'):
        statuses = [st for st, words in STATUSES.items() if _has(q, *words)]
        if statuses:
            return done(_cow_status(q, statuses, used))
        if _has(q, 'how many', 'count', 'total', 'list', 'all') and not _has(q, 'milk', 'litres', 'litre', 'produce', 'produced', 'production'):
            return done(_overview(used))

    if _has(q, 'supply', 'supplied', 'sell', 'sold', 'sale', 'sales', 'sell', 'revenue', 'billed', 'delivered', 'delivery', 'dispatched', 'buyer', 'buyers', 'income'):
        return done(_supply(q, start, end, label, spec, used))
    if _has(q, 'milk', 'litre', 'litres', 'liter', 'liters', 'production', 'produce', 'produced', 'yield', 'collection', 'collected', 'morning', 'evening'):
        return done(_milk(q, start, end, label, spec, used))
    if _has(q, 'overview', 'summary', 'status', 'dashboard', 'snapshot', 'farm'):
        return done(_overview(used))

    return done("Sorry, I didn't understand that question. Type help to see examples.")
