"""Rate lookup shared by supply entry and the admin recalculation tool."""
from decimal import Decimal

from django.db.models import Q

from .models import MilkRate


def find_rate_for_date(supply_date):
    """The MilkRate in force on ``supply_date``; falls back to the newest rate when none covers it."""
    rate = MilkRate.objects.filter(
        Q(effective_to__isnull=True) | Q(effective_to__gte=supply_date),
        effective_from__lte=supply_date,
    ).order_by('-effective_from').first()
    return rate or MilkRate.objects.order_by('-effective_from').first()


def compute_total(quantity: Decimal, rate_per_litre: Decimal) -> Decimal:
    return (quantity * rate_per_litre).quantize(Decimal('0.01'))
