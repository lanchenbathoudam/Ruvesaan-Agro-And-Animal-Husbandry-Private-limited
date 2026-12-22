"""Read-only database tools exposed to the AI assistant.

Design rules:
  * Every tool is a pure READ built on the Django ORM (no raw SQL), so the model
    can never modify data or run arbitrary queries.
  * Herd-wide litres reuse ``effective_session_litres`` so the assistant's numbers
    match the dashboard, analytics screens and exported reports exactly.
  * Users, audit logs, buyer contact details and passwords are never exposed.
  * Result sizes are capped so one question cannot dump the whole database.
"""
import logging
from collections import defaultdict
from contextvars import ContextVar
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.cows.models import Cow
from apps.finance.models import FarmExpense, Payment
from apps.production.models import MilkRecord
from apps.production.services import effective_session_litres
from apps.supply.models import Buyer, MilkRate, SupplyRecord

logger = logging.getLogger(__name__)
# Id of the user asking, for the tool-call log.
acting_user: ContextVar[int | None] = ContextVar('assistant_user', default=None)

MAX_ROWS = 100
DEFAULT_WINDOW_DAYS = 30
ZERO = Decimal('0.00')


# --------------------------------------------------------------------------- helpers
def _num(value) -> str:
    """Decimals are returned as exact strings so the model never sees float drift."""
    if value is None:
        return '0.00'
    return f"{Decimal(value):.2f}"


def _parse_date(value, fallback: date) -> date:
    if not value:
        return fallback
    try:
        return datetime.strptime(str(value)[:10], '%Y-%m-%d').date()
    except ValueError:
        raise ValueError(f"Invalid date '{value}'. Use YYYY-MM-DD.")


def _window(args: dict) -> tuple[date, date]:
    today = timezone.localdate()
    end = _parse_date(args.get('date_to'), today)
    start = _parse_date(args.get('date_from'), end - timedelta(days=DEFAULT_WINDOW_DAYS - 1))
    if start > end:
        start, end = end, start
    return start, end


def _limit(args: dict, default: int = 10) -> int:
    try:
        return max(1, min(int(args.get('limit', default)), MAX_ROWS))
    except (TypeError, ValueError):
        return default


def _period_key(d: date, group_by: str) -> str:
    if group_by == 'month':
        return d.strftime('%Y-%m')
    if group_by == 'year':
        return d.strftime('%Y')
    return d.isoformat()


def _find_cow(term: str) -> Cow | None:
    term = (term or '').strip()
    if not term:
        return None
    return (
        Cow.objects.filter(cow_code__iexact=term).first()
        or Cow.objects.filter(display_name__iexact=term).first()
        or Cow.objects.filter(Q(cow_code__icontains=term) | Q(display_name__icontains=term)).first()
    )


# --------------------------------------------------------------------------- tools
def farm_overview(args: dict) -> dict:
    today = timezone.localdate()
    by_status = {r['status']: r['n'] for r in Cow.objects.order_by().values('status').annotate(n=Count('id'))}
    first = MilkRecord.objects.order_by('production_date').values_list('production_date', flat=True).first()
    last = MilkRecord.objects.order_by('-production_date').values_list('production_date', flat=True).first()
    rate = MilkRate.objects.filter(effective_from__lte=today).filter(
        Q(effective_to__isnull=True) | Q(effective_to__gte=today)
    ).order_by('-effective_from').first()
    return {
        'today': today.isoformat(),
        'cows_total': sum(by_status.values()),
        'cows_by_status': by_status,
        'milk_records_count': MilkRecord.objects.count(),
        'milk_records_first_date': first.isoformat() if first else None,
        'milk_records_last_date': last.isoformat() if last else None,
        'active_buyers': Buyer.objects.filter(is_active=True).count(),
        'current_rate_per_litre_inr': _num(rate.rate_per_litre) if rate else None,
    }


def list_cows(args: dict) -> dict:
    qs = Cow.objects.all()
    if args.get('status'):
        qs = qs.filter(status=str(args['status']).upper())
    if args.get('search'):
        s = args['search']
        qs = qs.filter(Q(cow_code__icontains=s) | Q(display_name__icontains=s) | Q(breed__icontains=s))
    total = qs.count()
    rows = [
        {
            'cow_code': c.cow_code, 'name': c.display_name, 'breed': c.breed,
            'status': c.status, 'joined_on': c.joined_on.isoformat(), 'notes': c.notes[:200],
        }
        for c in qs[:_limit(args, 25)]
    ]
    return {'total_matching': total, 'cows': rows}


def herd_production(args: dict) -> dict:
    start, end = _window(args)
    group_by = args.get('group_by', 'day')
    if group_by not in ('day', 'month', 'year', 'session'):
        group_by = 'day'
    mapping = effective_session_litres(start, end)
    buckets: dict[str, Decimal] = defaultdict(lambda: ZERO)
    total = ZERO
    for (d, sess), litres in mapping.items():
        key = sess if group_by == 'session' else _period_key(d, group_by)
        buckets[key] += litres
        total += litres
    days_with_data = len({d for (d, _s) in mapping})
    rows = [{'period': k, 'litres': _num(v)} for k, v in sorted(buckets.items())]
    return {
        'date_from': start.isoformat(), 'date_to': end.isoformat(), 'group_by': group_by,
        'total_litres': _num(total), 'days_with_data': days_with_data,
        'avg_litres_per_day_with_data': _num(total / days_with_data) if days_with_data else '0.00',
        'rows': rows[-MAX_ROWS:],
        'note': 'Herd totals prefer the measured bulk-tank total for a session when recorded, otherwise the sum of per-cow entries.',
    }


def cow_production(args: dict) -> dict:
    cow = _find_cow(args.get('cow', ''))
    if not cow:
        return {'error': f"No cow matches '{args.get('cow', '')}'. Use list_cows to see valid codes and names."}
    start, end = _window(args)
    group_by = args.get('group_by', 'day')
    if group_by not in ('day', 'month', 'session'):
        group_by = 'day'
    recs = MilkRecord.objects.filter(cow=cow, production_date__gte=start, production_date__lte=end)
    buckets: dict[str, Decimal] = defaultdict(lambda: ZERO)
    total = ZERO
    for r in recs.only('production_date', 'session', 'quantity_litres'):
        key = r.session if group_by == 'session' else _period_key(r.production_date, group_by)
        buckets[key] += r.quantity_litres
        total += r.quantity_litres
    return {
        'cow_code': cow.cow_code, 'name': cow.display_name, 'status': cow.status,
        'date_from': start.isoformat(), 'date_to': end.isoformat(), 'group_by': group_by,
        'total_litres': _num(total), 'records_count': recs.count(),
        'rows': [{'period': k, 'litres': _num(v)} for k, v in sorted(buckets.items())][-MAX_ROWS:],
    }


def cow_ranking(args: dict) -> dict:
    start, end = _window(args)
    order = '-total' if args.get('order', 'top') != 'bottom' else 'total'
    qs = (
        MilkRecord.objects.filter(production_date__gte=start, production_date__lte=end)
        .order_by().values('cow__cow_code', 'cow__display_name', 'cow__status')
        .annotate(total=Sum('quantity_litres'), records=Count('id'))
        .order_by(order, 'cow__cow_code')
    )
    rows = [
        {
            'cow_code': r['cow__cow_code'], 'name': r['cow__display_name'], 'status': r['cow__status'],
            'total_litres': _num(r['total']), 'records': r['records'],
        }
        for r in qs[:_limit(args, 5)]
    ]
    return {
        'date_from': start.isoformat(), 'date_to': end.isoformat(),
        'order': 'bottom' if order == 'total' else 'top', 'cows': rows,
        'note': 'Ranking uses per-cow entries only.',
    }


def supply_summary(args: dict) -> dict:
    start, end = _window(args)
    group_by = args.get('group_by', 'month')
    qs = SupplyRecord.objects.filter(supply_date__gte=start, supply_date__lte=end)
    totals = qs.aggregate(litres=Sum('quantity_litres'), amount=Sum('total_amount'), n=Count('id'))
    if group_by == 'buyer':
        grouped = qs.order_by().values(label=F('buyer__name'))
    elif group_by == 'session':
        grouped = qs.order_by().values(label=F('session'))
    else:
        grouped = qs.order_by().values(label=TruncMonth('supply_date')) if group_by == 'month' else None
    rows = []
    if grouped is not None:
        for r in grouped.annotate(litres=Sum('quantity_litres'), amount=Sum('total_amount'), n=Count('id')).order_by('label'):
            label = r['label'].strftime('%Y-%m') if hasattr(r['label'], 'strftime') else r['label']
            rows.append({'period': label, 'litres': _num(r['litres']), 'amount_inr': _num(r['amount']), 'deliveries': r['n']})
    else:  # per day
        for s in qs.order_by('supply_date').only('supply_date', 'quantity_litres', 'total_amount'):
            rows.append({'period': s.supply_date.isoformat(), 'litres': _num(s.quantity_litres),
                         'amount_inr': _num(s.total_amount), 'deliveries': 1})
    return {
        'date_from': start.isoformat(), 'date_to': end.isoformat(), 'group_by': group_by,
        'total_litres': _num(totals['litres']), 'total_billed_inr': _num(totals['amount']),
        'deliveries': totals['n'], 'rows': rows[-MAX_ROWS:],
    }


def payments_summary(args: dict) -> dict:
    start, end = _window(args)
    group_by = args.get('group_by', 'month')
    qs = Payment.objects.filter(payment_date__gte=start, payment_date__lte=end)
    totals = qs.aggregate(amount=Sum('amount'), n=Count('id'))
    rows = []
    if group_by == 'method':
        for r in qs.order_by().values('method').annotate(amount=Sum('amount'), n=Count('id')).order_by('method'):
            rows.append({'period': r['method'], 'amount_inr': _num(r['amount']), 'payments': r['n']})
    else:
        for r in qs.order_by().values(label=TruncMonth('payment_date')).annotate(amount=Sum('amount'), n=Count('id')).order_by('label'):
            rows.append({'period': r['label'].strftime('%Y-%m'), 'amount_inr': _num(r['amount']), 'payments': r['n']})
    latest = [
        {'date': p.payment_date.isoformat(), 'buyer': p.buyer.name, 'amount_inr': _num(p.amount), 'method': p.method}
        for p in qs.select_related('buyer').order_by('-payment_date', '-id')[:5]
    ]
    return {
        'date_from': start.isoformat(), 'date_to': end.isoformat(), 'group_by': group_by,
        'total_received_inr': _num(totals['amount']), 'payments_count': totals['n'],
        'rows': rows[-MAX_ROWS:], 'latest_payments': latest,
    }


def buyer_balances(args: dict) -> dict:
    """All-time billed vs. received per buyer (outstanding = billed - received)."""
    billed = {r['buyer_id']: r['t'] for r in SupplyRecord.objects.order_by().values('buyer_id').annotate(t=Sum('total_amount'))}
    paid = {r['buyer_id']: r['t'] for r in Payment.objects.order_by().values('buyer_id').annotate(t=Sum('amount'))}
    out, total_out = [], ZERO
    for b in Buyer.objects.order_by('name'):
        bill, pay = billed.get(b.id) or ZERO, paid.get(b.id) or ZERO
        outstanding = bill - pay
        total_out += outstanding
        out.append({'buyer': b.name, 'active': b.is_active, 'billed_inr': _num(bill),
                    'received_inr': _num(pay), 'outstanding_inr': _num(outstanding)})
    return {'buyers': out[:MAX_ROWS], 'total_outstanding_inr': _num(total_out),
            'note': 'Negative outstanding means the buyer has paid more than billed (advance/credit).'}


def expenses_summary(args: dict) -> dict:
    start, end = _window(args)
    qs = FarmExpense.objects.filter(expense_date__gte=start, expense_date__lte=end)
    if args.get('category'):
        qs = qs.filter(category=str(args['category']).upper())
    total = qs.aggregate(t=Sum('amount'), n=Count('id'))
    group_by = args.get('group_by', 'category')
    rows = []
    if group_by == 'month':
        for r in qs.order_by().values(label=TruncMonth('expense_date')).annotate(t=Sum('amount'), n=Count('id')).order_by('label'):
            rows.append({'period': r['label'].strftime('%Y-%m'), 'amount_inr': _num(r['t']), 'entries': r['n']})
    else:
        for r in qs.order_by().values('category').annotate(t=Sum('amount'), n=Count('id')).order_by('-t'):
            rows.append({'period': r['category'], 'amount_inr': _num(r['t']), 'entries': r['n']})
    biggest = [
        {'date': e.expense_date.isoformat(), 'category': e.category, 'amount_inr': _num(e.amount), 'description': e.description}
        for e in qs.order_by('-amount')[:5]
    ]
    return {
        'date_from': start.isoformat(), 'date_to': end.isoformat(), 'group_by': group_by,
        'total_expenses_inr': _num(total['t']), 'entries': total['n'],
        'rows': rows[-MAX_ROWS:], 'largest_expenses': biggest,
    }


def profit_summary(args: dict) -> dict:
    start, end = _window(args)
    billed = SupplyRecord.objects.filter(supply_date__gte=start, supply_date__lte=end).aggregate(t=Sum('total_amount'))['t'] or ZERO
    received = Payment.objects.filter(payment_date__gte=start, payment_date__lte=end).aggregate(t=Sum('amount'))['t'] or ZERO
    spent = FarmExpense.objects.filter(expense_date__gte=start, expense_date__lte=end).aggregate(t=Sum('amount'))['t'] or ZERO
    return {
        'date_from': start.isoformat(), 'date_to': end.isoformat(),
        'revenue_billed_inr': _num(billed), 'cash_received_inr': _num(received),
        'expenses_inr': _num(spent),
        'net_on_billed_basis_inr': _num(billed - spent),
        'net_on_cash_basis_inr': _num(received - spent),
    }


def milk_rates(args: dict) -> dict:
    rows = [
        {'rate_per_litre_inr': _num(r.rate_per_litre), 'effective_from': r.effective_from.isoformat(),
         'effective_to': r.effective_to.isoformat() if r.effective_to else None, 'notes': r.notes}
        for r in MilkRate.objects.all()[:_limit(args, 20)]
    ]
    return {'rates': rows}


# --------------------------------------------------------------------------- registry
_DATES = {
    'date_from': {'type': 'string', 'description': 'Start date YYYY-MM-DD (default: 29 days before date_to).'},
    'date_to': {'type': 'string', 'description': 'End date YYYY-MM-DD, inclusive (default: today).'},
}


def _schema(props: dict, required: list[str] | None = None) -> dict:
    return {'type': 'object', 'properties': props, 'required': required or []}


TOOLS: dict[str, tuple] = {
    'farm_overview': (farm_overview, 'Snapshot of the farm: today\'s date, cow counts by status, date range of milk data, active buyers, current milk rate. Call this first when unsure what data exists.', _schema({})),
    'list_cows': (list_cows, 'List cows (code, name, breed, status, joined date, notes). Status is ACTIVE, DRY, SICK or INACTIVE.',
                  _schema({'status': {'type': 'string', 'enum': ['ACTIVE', 'DRY', 'SICK', 'INACTIVE']},
                           'search': {'type': 'string'}, 'limit': {'type': 'integer'}})),
    'herd_production': (herd_production, 'Whole-herd milk litres over a period, grouped by day, month, year or session (MORNING/EVENING).',
                        _schema({**_DATES, 'group_by': {'type': 'string', 'enum': ['day', 'month', 'year', 'session']}})),
    'cow_production': (cow_production, 'Milk litres for ONE cow (match by cow_code like COW-001 or by name) over a period.',
                       _schema({'cow': {'type': 'string'}, **_DATES, 'group_by': {'type': 'string', 'enum': ['day', 'month', 'session']}}, ['cow'])),
    'cow_ranking': (cow_ranking, 'Rank cows by total litres in a period. order=top for best producers, bottom for lowest.',
                    _schema({**_DATES, 'order': {'type': 'string', 'enum': ['top', 'bottom']}, 'limit': {'type': 'integer'}})),
    'supply_summary': (supply_summary, 'Milk sold/delivered to buyers: litres and billed amount (INR), grouped by day, month, buyer or session.',
                       _schema({**_DATES, 'group_by': {'type': 'string', 'enum': ['day', 'month', 'buyer', 'session']}})),
    'payments_summary': (payments_summary, 'Payments received from buyers in a period, grouped by month or payment method.',
                         _schema({**_DATES, 'group_by': {'type': 'string', 'enum': ['month', 'method']}})),
    'buyer_balances': (buyer_balances, 'All-time billed vs received vs outstanding amount for each buyer.', _schema({})),
    'expenses_summary': (expenses_summary, 'Farm expenses in a period, grouped by category or month. Categories: FEED, VETERINARY, MEDICINE, EQUIPMENT, LABOR, OTHER.',
                         _schema({**_DATES, 'category': {'type': 'string', 'enum': ['FEED', 'VETERINARY', 'MEDICINE', 'EQUIPMENT', 'LABOR', 'OTHER']},
                                  'group_by': {'type': 'string', 'enum': ['category', 'month']}})),
    'profit_summary': (profit_summary, 'Revenue (billed), cash received, expenses and net result for a period.', _schema({**_DATES})),
    'milk_rates': (milk_rates, 'History of the agreed price per litre (INR).', _schema({'limit': {'type': 'integer'}})),
}


def tool_definitions() -> list[dict]:
    return [{'name': n, 'description': d, 'input_schema': s} for n, (_f, d, s) in TOOLS.items()]


def run_tool(name: str, args: dict | None) -> dict:
    """Execute a tool by name. Never raises: errors are returned so the model can recover."""
    # %r escapes newlines, so model-supplied text cannot forge log lines.
    logger.info('tool_call user=%s tool=%r args=%.300r', acting_user.get(), name, args)
    entry = TOOLS.get(name)
    if not entry:
        return {'error': f"Unknown tool '{name}'."}
    try:
        return entry[0](args or {})
    except ValueError as exc:
        return {'error': str(exc)}
    except Exception:  # noqa: BLE001 - keep the chat alive; details stay server-side
        logger.exception('Assistant tool %s failed', name)
        return {'error': 'The data lookup failed. Try rephrasing or a narrower date range.'}
