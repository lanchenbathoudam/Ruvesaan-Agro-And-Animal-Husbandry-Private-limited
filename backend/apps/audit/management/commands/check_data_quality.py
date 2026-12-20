"""List orphaned or inconsistent rows so they can be fixed by hand.

Read-only: never changes data. Run it BEFORE applying the Phase 2 check-constraint
migrations on a database that already holds data, because a row that breaks a
constraint (negative litres, zero rate ...) makes that migration fail.

    python manage.py check_data_quality             # human-readable report
    python manage.py check_data_quality --json      # machine-readable
    python manage.py check_data_quality --strict    # exit code 1 when any ERROR is found
"""
import json
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db.models import DecimalField, ExpressionWrapper, F, Q
from django.utils import timezone

from apps.finance.models import FarmExpense, Payment
from apps.production.models import MilkCollection, MilkRecord
from apps.store.models import Product, Sale
from apps.supply.models import MilkRate, SupplyRecord

ERROR, WARNING = 'ERROR', 'WARNING'


def _rows(qs, fmt, limit):
    total = qs.count()
    return total, [fmt(o) for o in qs[:limit]]


def run_checks(limit=50):
    """Return a list of {code, severity, description, count, examples}; only checks with findings."""
    today = timezone.localdate()
    findings = []

    def add(code, severity, description, qs, fmt):
        count, examples = _rows(qs, fmt, limit)
        if count:
            findings.append({'code': code, 'severity': severity, 'description': description,
                             'count': count, 'examples': examples})

    # -- values the new DB constraints forbid (would block the migration) ---------------------
    add('NEGATIVE_MILK_QUANTITY', ERROR, 'Milk records with negative litres',
        MilkRecord.objects.filter(quantity_litres__lt=0), lambda o: f'MilkRecord #{o.pk}: {o.quantity_litres} L')
    add('NEGATIVE_MEASURED_TOTAL', ERROR, 'Sessions with a negative whole-herd total',
        MilkCollection.objects.filter(measured_total_litres__lt=0), lambda o: f'MilkCollection #{o.pk}: {o.measured_total_litres} L')
    add('NON_POSITIVE_RATE', ERROR, 'Milk rates that are zero or negative',
        MilkRate.objects.filter(rate_per_litre__lte=0), lambda o: f'MilkRate #{o.pk}: {o.rate_per_litre}')
    add('RATE_END_BEFORE_START', ERROR, 'Milk rates that end before they start',
        MilkRate.objects.filter(effective_to__lt=F('effective_from')), lambda o: f'MilkRate #{o.pk}: {o.effective_from} to {o.effective_to}')
    add('INVALID_SUPPLY_VALUES', ERROR, 'Supply rows with negative litres/total or a non-positive applied rate',
        SupplyRecord.objects.filter(Q(quantity_litres__lt=0) | Q(total_amount__lt=0) | Q(rate_per_litre_applied__lte=0)),
        lambda o: f'SupplyRecord #{o.pk}: {o.quantity_litres} L @ {o.rate_per_litre_applied} = {o.total_amount}')
    add('NON_POSITIVE_PAYMENT', ERROR, 'Payments that are zero or negative',
        Payment.objects.filter(amount__lte=0), lambda o: f'Payment #{o.pk}: {o.amount}')
    add('NON_POSITIVE_EXPENSE', ERROR, 'Expenses that are zero or negative',
        FarmExpense.objects.filter(amount__lte=0), lambda o: f'FarmExpense #{o.pk}: {o.amount}')
    add('INVALID_PRODUCT_VALUES', ERROR, 'Store products with a non-positive price or negative stock',
        Product.objects.filter(Q(unit_price__lte=0) | Q(stock_quantity__lt=0)),
        lambda o: f'Product #{o.pk} {o.name}: price {o.unit_price}, stock {o.stock_quantity}')
    add('INVALID_SALE_VALUES', ERROR, 'Store sales with non-positive quantity/price or negative total',
        Sale.objects.filter(Q(quantity__lte=0) | Q(unit_price__lte=0) | Q(total_amount__lt=0)),
        lambda o: f'Sale #{o.pk}: {o.quantity} @ {o.unit_price} = {o.total_amount}')

    # -- orphaned rows -----------------------------------------------------------------------
    add('MILK_RECORD_WITHOUT_COLLECTION', WARNING, 'Milk records not linked to a collection session',
        MilkRecord.objects.filter(collection__isnull=True), lambda o: f'MilkRecord #{o.pk}: {o.production_date} {o.session} {o.cow.cow_code}')
    sessions = set(MilkCollection.objects.values_list('collection_date', 'session'))
    orphan_ids = [
        d['pk'] for d in MilkRecord.objects.order_by().values('pk', 'production_date', 'session')
        if (d['production_date'], d['session']) not in sessions
    ]
    add('MILK_RECORD_WITHOUT_SESSION_ROW', WARNING, 'Milk records whose date and session have no MilkCollection row',
        MilkRecord.objects.filter(pk__in=orphan_ids), lambda o: f'MilkRecord #{o.pk}: {o.production_date} {o.session}')
    add('SUPPLY_WITHOUT_RATE_LINK', WARNING, 'Supply rows whose rate link was lost (the frozen rate is still stored)',
        SupplyRecord.objects.filter(rate__isnull=True), lambda o: f'SupplyRecord #{o.pk}: {o.supply_date} @ {o.rate_per_litre_applied}')
    recorded = set(MilkRecord.objects.order_by().values_list('production_date', 'session').distinct())
    empty_locked = [
        c.pk for c in MilkCollection.objects.filter(status='LOCKED', measured_total_litres__isnull=True)
        if (c.collection_date, c.session) not in recorded
    ]
    add('LOCKED_SESSION_WITHOUT_RECORDS', WARNING, 'Locked sessions with no per-cow records and no whole-herd total',
        MilkCollection.objects.filter(pk__in=empty_locked), lambda o: f'MilkCollection #{o.pk}: {o.collection_date} {o.session}')

    # -- inconsistent values -----------------------------------------------------------------
    expected = ExpressionWrapper(F('quantity_litres') * F('rate_per_litre_applied'), output_field=DecimalField(max_digits=14, decimal_places=2))
    bad_totals = [
        o.pk for o in SupplyRecord.objects.annotate(expected=expected)
        if abs(o.expected - o.total_amount) > Decimal('0.01')
    ]
    add('SUPPLY_TOTAL_MISMATCH', ERROR, 'Supply totals that do not equal litres x applied rate',
        SupplyRecord.objects.filter(pk__in=bad_totals),
        lambda o: f'SupplyRecord #{o.pk}: {o.quantity_litres} x {o.rate_per_litre_applied} != {o.total_amount}')
    add('SUPPLY_RATE_DIFFERS_FROM_RATE_ROW', WARNING,
        'Supply rows whose frozen rate differs from their linked rate row (rate row edited later; use admin recalculation to re-price)',
        SupplyRecord.objects.filter(rate__isnull=False).exclude(rate_per_litre_applied=F('rate__rate_per_litre')),
        lambda o: f'SupplyRecord #{o.pk}: applied {o.rate_per_litre_applied}, rate row {o.rate.rate_per_litre}')
    add('FUTURE_DATED_PAYMENT', WARNING, 'Payments dated in the future',
        Payment.objects.filter(payment_date__gt=today), lambda o: f'Payment #{o.pk}: {o.payment_date} {o.amount}')
    add('FUTURE_DATED_SUPPLY', WARNING, 'Supply rows dated in the future',
        SupplyRecord.objects.filter(supply_date__gt=today), lambda o: f'SupplyRecord #{o.pk}: {o.supply_date}')
    add('FUTURE_DATED_MILK_RECORD', WARNING, 'Milk records dated in the future',
        MilkRecord.objects.filter(production_date__gt=today), lambda o: f'MilkRecord #{o.pk}: {o.production_date}')

    rates = list(MilkRate.objects.order_by('effective_from', 'pk'))
    overlaps = []
    for i, a in enumerate(rates):
        for b in rates[i + 1:]:
            if b.effective_from <= (a.effective_to or b.effective_from) and (a.effective_to is None or b.effective_from <= a.effective_to):
                overlaps.append(f'MilkRate #{a.pk} ({a.effective_from} to {a.effective_to or "open"}) overlaps #{b.pk} ({b.effective_from} to {b.effective_to or "open"})')
    if overlaps:
        findings.append({'code': 'OVERLAPPING_RATES', 'severity': ERROR, 'description': 'Milk rate periods that overlap',
                         'count': len(overlaps), 'examples': overlaps[:limit]})
    return findings


class Command(BaseCommand):
    help = 'Report orphaned or inconsistent data (read-only). See the module docstring.'

    def add_arguments(self, parser):
        parser.add_argument('--json', action='store_true', help='Print the report as JSON')
        parser.add_argument('--limit', type=int, default=20, help='Max example rows per check (default 20)')
        parser.add_argument('--strict', action='store_true', help='Exit with status 1 if any ERROR finding exists')

    def handle(self, *args, **opts):
        if opts['limit'] < 1:
            raise CommandError('--limit must be at least 1')
        findings = run_checks(limit=opts['limit'])
        errors = sum(1 for f in findings if f['severity'] == ERROR)
        if opts['json']:
            self.stdout.write(json.dumps({'findings': findings, 'errors': errors,
                                          'warnings': len(findings) - errors}, indent=2))
        elif not findings:
            self.stdout.write(self.style.SUCCESS('No data-quality problems found.'))
        else:
            for f in findings:
                style = self.style.ERROR if f['severity'] == ERROR else self.style.WARNING
                self.stdout.write(style(f"[{f['severity']}] {f['code']}: {f['description']} ({f['count']})"))
                for ex in f['examples']:
                    self.stdout.write(f'    - {ex}')
                if f['count'] > len(f['examples']):
                    self.stdout.write(f"    ... and {f['count'] - len(f['examples'])} more")
            self.stdout.write(f'\n{errors} error check(s), {len(findings) - errors} warning check(s).')
        if opts['strict'] and errors:
            raise SystemExit(1)
