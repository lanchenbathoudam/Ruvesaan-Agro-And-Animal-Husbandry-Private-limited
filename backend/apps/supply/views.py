"""Views for Supply & Buyer APIs."""
from decimal import Decimal
from rest_framework import viewsets, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
import django_filters
from django.db.models import Sum

from .models import Buyer, MilkRate, SupplyRecord
from .serializers import BuyerSerializer, MilkRateSerializer, SupplyRecordSerializer
from apps.accounts.permissions import IsRecorderOrAdmin, IsAdminRole
from apps.production.models import MilkRecord
from apps.audit.utils import log_audit_event
from apps.audit.mixins import AuditedDestroyMixin
from apps.production.services import effective_session_litres, sum_litres
from config.validation import parse_date_param, parse_date_range
from django.utils import timezone
from datetime import timedelta
from rest_framework.exceptions import ValidationError

class SupplyRecordFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name='supply_date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='supply_date', lookup_expr='lte')

    class Meta:
        model = SupplyRecord
        fields = ['buyer', 'supply_date', 'session', 'date_from', 'date_to']


class BuyerViewSet(AuditedDestroyMixin, viewsets.ModelViewSet):
    """CRUD API for wholesale buyer accounts."""
    queryset = Buyer.objects.all().order_by('-is_active', 'name')
    serializer_class = BuyerSerializer
    audit_entity = 'Buyer'
    delete_blocked_message = 'This buyer has supply records or payments and cannot be deleted. Mark the buyer inactive instead.'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [filters.SearchFilter]
    search_fields = ['name', 'phone']


class MilkRateViewSet(AuditedDestroyMixin, viewsets.ModelViewSet):
    """API for pricing rates per litre."""
    queryset = MilkRate.objects.all().order_by('-effective_from')
    serializer_class = MilkRateSerializer
    audit_entity = 'MilkRate'

    def get_permissions(self):
        # Changing pricing rate requires ADMIN
        if self.request.method in ['POST', 'PUT', 'PATCH', 'DELETE']:
            return [IsAdminRole()]
        return [IsRecorderOrAdmin()]

    @action(detail=False, methods=['get'], url_path='current')
    def current_rate(self, request):
        """Returns the currently active rate."""
        rate = self.queryset.first()
        if not rate:
            return Response({
                "rate_per_litre": "0.00",
                "effective_from": None,
                "notes": "No milk rate has been set. An administrator must add one before supply can be logged.",
                "is_configured": False,
            })
        return Response(self.get_serializer(rate).data)


class SupplyRecordViewSet(AuditedDestroyMixin, viewsets.ModelViewSet):
    """API for milk dispatches to wholesale buyer."""
    queryset = SupplyRecord.objects.select_related('buyer', 'rate').all().order_by('-supply_date', '-session')
    serializer_class = SupplyRecordSerializer
    audit_entity = 'SupplyRecord'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_class = SupplyRecordFilter
    ordering_fields = ['supply_date', 'quantity_litres', 'total_amount']

    def perform_create(self, serializer):
        rec = serializer.save()
        log_audit_event(
            self.request,
            entity="SupplyRecord",
            record_id=str(rec.id),
            action="CREATE",
            change_summary={
                "buyer": rec.buyer.name,
                "date": str(rec.supply_date),
                "litres": str(rec.quantity_litres),
                "rate": str(rec.rate_per_litre_applied),
                "amount": str(rec.total_amount)
            }
        )

    def perform_update(self, serializer):
        rec = serializer.save()
        log_audit_event(
            self.request,
            entity="SupplyRecord",
            record_id=str(rec.id),
            action="UPDATE",
            change_summary={
                "buyer": rec.buyer.name,
                "date": str(rec.supply_date),
                "litres": str(rec.quantity_litres),
                "rate": str(rec.rate_per_litre_applied),
                "amount": str(rec.total_amount)
            }
        )

    @action(detail=False, methods=['get'], url_path='reconciliation')
    def reconciliation(self, request):
        """
        Reconciles produced milk vs supplied milk for a date or a date range.

        * ``?date=YYYY-MM-DD`` or ``?date_from=...&date_to=...``; with neither, the last 30 days.
        * Produced litres use the same rule as the dashboard (a whole-herd measured total
          wins over the per-cow sum), so the figures agree across the app.
        * ``variance_litres`` is signed: negative means more was supplied than produced.
        """
        params = request.query_params
        single = parse_date_param(params, 'date')
        date_from, date_to = parse_date_range(params)
        if single:
            date_from = date_to = single
        elif bool(date_from) != bool(date_to):
            raise ValidationError({'date_from': 'Provide both date_from and date_to, or neither.'})
        defaulted = date_from is None
        if defaulted:
            date_to = timezone.localdate()
            date_from = date_to - timedelta(days=29)

        produced_litres = sum_litres(effective_session_litres(date_from, date_to))
        supplied_litres = (
            SupplyRecord.objects.filter(supply_date__gte=date_from, supply_date__lte=date_to)
            .aggregate(Sum('quantity_litres'))['quantity_litres__sum'] or Decimal('0.00')
        )
        variance = produced_litres - supplied_litres

        return Response({
            "filter_applied": {
                "date": str(single) if single else None,
                "date_from": str(date_from),
                "date_to": str(date_to),
                "defaulted_to_last_30_days": defaulted,
            },
            "produced_litres": f"{produced_litres:.2f}",
            "supplied_litres": f"{supplied_litres:.2f}",
            "retained_litres": f"{max(Decimal('0.00'), variance):.2f}",
            "variance_litres": f"{variance:.2f}",
            "reconciliation_status": "BALANCED" if variance >= 0 else "OVER_SUPPLY_WARNING",
        })
