"""Shared production helpers."""
from decimal import Decimal
from django.db.models import Sum
from rest_framework.exceptions import PermissionDenied

from .models import MilkRecord, MilkCollection


def effective_session_litres(start_date, end_date, session=None):
    """
    Herd litres per (date, session) between start_date and end_date inclusive.

    For each session the whole-herd measured total (MilkCollection.measured_total_litres)
    wins when it has been recorded; otherwise the sum of per-cow records is used.
    Returns {(date, 'MORNING'|'EVENING'): Decimal}. Sessions with neither are absent.
    """
    rec_qs = MilkRecord.objects.filter(production_date__gte=start_date, production_date__lte=end_date)
    col_qs = MilkCollection.objects.filter(
        collection_date__gte=start_date,
        collection_date__lte=end_date,
        measured_total_litres__isnull=False,
    )
    if session in ('MORNING', 'EVENING'):
        rec_qs = rec_qs.filter(session=session)
        col_qs = col_qs.filter(session=session)

    out = {}
    for row in rec_qs.order_by().values('production_date', 'session').annotate(t=Sum('quantity_litres')):
        out[(row['production_date'], row['session'])] = row['t'] or Decimal('0.00')
    for col in col_qs:
        out[(col.collection_date, col.session)] = col.measured_total_litres
    return out


def sum_litres(mapping, session=None):
    return sum((v for (_d, s), v in mapping.items() if session is None or s == session), Decimal('0.00'))


class CollectionLocked(PermissionDenied):
    default_detail = 'This milking session is locked. An administrator must unlock it before it can be changed.'
    default_code = 'collection_locked'


def assert_session_unlocked(production_date, session):
    """Raise HTTP 403 when the (date, session) MilkCollection is LOCKED."""
    if MilkCollection.objects.filter(
        collection_date=production_date, session=session, status=MilkCollection.Status.LOCKED
    ).exists():
        raise CollectionLocked(
            f'The {str(session).lower()} session of {production_date} is locked. '
            'An administrator must unlock it before it can be changed.'
        )
