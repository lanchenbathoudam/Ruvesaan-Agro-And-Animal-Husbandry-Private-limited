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
from .services import find_rate_for_date, compute_total
from django.db import transaction
from apps.accounts.permissions import IsRecorderOrAdmin, IsAdminRole
from apps.production.models import MilkRecord
from apps.audit.utils import log_audit_event
from apps.audit.mixins import AuditedDestroyMixin, AuditedUpdateMixin, snapshot_instance
from apps.production.services import effective_session_litres, sum_litres
from config.validation import parse_date_param, parse_date_range, parse_int_param
from django.utils import timezone
from datetime import timedelta
from rest_framework.exceptions import ValidationError

class SupplyRecordFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name='supply_date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='supply_date', lookup_expr='lte')

    class Meta:
        model = SupplyRecord
        fields = ['buyer', 'supply_date', 'session', 'date_from', 'date_to']


class BuyerViewSet(AuditedUpdateMixin, AuditedDestroyMixin, viewsets.ModelViewSet):
    """CRUD API for wholesale buyer accounts."""
    queryset = Buyer.objects.select_related('user').order_by('-is_active', 'name')
    serializer_class = BuyerSerializer
    audit_entity = 'Buyer'
    delete_blocked_message = 'This buyer has supply records or payments and cannot be deleted. Mark the buyer inactive instead.'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [filters.SearchFilter]
    search_fields = ['name', 'phone']

    @action(detail=True, methods=['post'], url_path='link-user', permission_classes=[IsAdminRole])
    def link_user(self, request, pk=None):
        """Admin only: let a BUYER account see this buyer's own supplies, payments and balance.

        Body: ``{"user": <id>}``. The account must be an active BUYER not linked to another buyer.
        Unlink first to move a login to a different buyer.
        """
        from apps.accounts.models import User
        buyer = self.get_object()
        raw = request.data.get('user')
        try:
            user_id = int(raw)
        except (TypeError, ValueError):
            raise ValidationError({'user': 'Give the id of the buyer account to link.'})
        if buyer.user_id:
            raise ValidationError({'user': f'This buyer is already linked to "{buyer.user.username}". Unlink it first.'})
        user = User.objects.filter(pk=user_id).first()
        if user is None:
            raise ValidationError({'user': 'No such user.'})
        if user.role != User.Role.BUYER:
            raise ValidationError({'user': 'Only accounts with the Buyer role can be linked to a buyer.'})
        if not user.is_active:
            raise ValidationError({'user': 'This account is deactivated.'})
        other = Buyer.objects.filter(user=user).first()
        if other:
            raise ValidationError({'user': f'This account is already linked to the buyer "{other.name}".'})
        with transaction.atomic():
            buyer.user = user
            buyer.save(update_fields=['user'])
            log_audit_event(request, entity='Buyer', record_id=str(buyer.pk), action='UPDATE',
                            change_summary={'event': 'PORTAL_USER_LINKED', 'label': str(buyer),
                                            'changes': {'user': {'old': None, 'new': user.pk}},
                                            'username': user.username})
        return Response(self.get_serializer(buyer).data)

    @action(detail=True, methods=['post'], url_path='unlink-user', permission_classes=[IsAdminRole])
    def unlink_user(self, request, pk=None):
        """Admin only: remove the portal login from this buyer. The account itself is kept."""
        buyer = self.get_object()
        if not buyer.user_id:
            raise ValidationError({'user': 'This buyer has no linked account.'})
        old = buyer.user
        with transaction.atomic():
            buyer.user = None
            buyer.save(update_fields=['user'])
            log_audit_event(request, entity='Buyer', record_id=str(buyer.pk), action='UPDATE',
                            change_summary={'event': 'PORTAL_USER_UNLINKED', 'label': str(buyer),
                                            'changes': {'user': {'old': old.pk, 'new': None}},
                                            'username': old.username})
        return Response(self.get_serializer(buyer).data)


class MilkRateViewSet(AuditedUpdateMixin, AuditedDestroyMixin, viewsets.ModelViewSet):
    """API for pricing rates per litre."""
    queryset = MilkRate.objects.all().order_by('-effective_from')
    serializer_class = MilkRateSerializer
    audit_entity = 'MilkRate'

    def get_permissions(self):
        # Changing pricing rate requires ADMIN
        if self.request.method in ['POST', 'PUT', 'PATCH', 'DELETE']:
            return [IsAdminRole()]
        return [IsRecorderOrAdmin()]

    def perform_create(self, serializer):
        with transaction.atomic():
            rate = serializer.save()
            log_audit_event(self.request, entity='MilkRate', record_id=str(rate.id), action='CREATE',
                            change_summary=snapshot_instance(rate))
            closed = getattr(serializer, 'auto_closed', None)
            if closed:
                log_audit_event(self.request, entity='MilkRate', record_id=str(closed['id']), action='UPDATE',
                                change_summary={'event': 'AUTO_CLOSED_BY_NEW_RATE',
                                                'changes': {'effective_to': {'old': closed['old'], 'new': closed['new']}}})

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


class SupplyRecordViewSet(AuditedUpdateMixin, AuditedDestroyMixin, viewsets.ModelViewSet):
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

    @action(detail=False, methods=['post'], url_path='recalculate', permission_classes=[IsAdminRole])
    def recalculate(self, request):
        """
        Admin-only: re-price past dispatches at the rate now in force for their date.

        Body: ``date_from`` and ``date_to`` (both required, YYYY-MM-DD), optional ``buyer`` id,
        ``dry_run`` (default true: preview only) and ``reason`` (required when dry_run is false).
        Normal rate changes never touch past totals; this is the only way to change them.
        Every changed row writes an AuditLog entry with the old and new rate and total.
        """
        data = request.data
        date_from = parse_date_param(data, 'date_from')
        date_to = parse_date_param(data, 'date_to')
        if not date_from or not date_to:
            raise ValidationError({'date_from': 'date_from and date_to are both required.'})
        if date_from > date_to:
            raise ValidationError({'date_from': 'date_from must not be after date_to.'})
        buyer_id = parse_int_param(data, 'buyer')
        raw_dry = data.get('dry_run', True)
        dry_run = raw_dry if isinstance(raw_dry, bool) else str(raw_dry).strip().lower() not in ('false', '0', 'no')
        reason = str(data.get('reason', '')).strip()
        if not dry_run and len(reason) < 5:
            raise ValidationError({'reason': 'Give a reason (at least 5 characters) for the recalculation.'})

        qs = SupplyRecord.objects.select_related('buyer').filter(supply_date__gte=date_from, supply_date__lte=date_to)
        if buyer_id is not None:
            qs = qs.filter(buyer_id=buyer_id)

        changes, skipped = [], []
        with transaction.atomic():
            for rec in qs.order_by('supply_date', 'id'):
                rate = find_rate_for_date(rec.supply_date)
                if rate is None:
                    skipped.append({'id': rec.id, 'supply_date': str(rec.supply_date), 'reason': 'no rate exists'})
                    continue
                new_total = compute_total(rec.quantity_litres, rate.rate_per_litre)
                if rate.rate_per_litre == rec.rate_per_litre_applied and new_total == rec.total_amount and rec.rate_id == rate.id:
                    continue
                change = {
                    'id': rec.id, 'buyer': rec.buyer.name, 'supply_date': str(rec.supply_date),
                    'litres': str(rec.quantity_litres),
                    'old_rate': str(rec.rate_per_litre_applied), 'new_rate': str(rate.rate_per_litre),
                    'old_total': str(rec.total_amount), 'new_total': str(new_total),
                }
                changes.append(change)
                if dry_run:
                    continue
                rec.rate = rate
                rec.rate_per_litre_applied = rate.rate_per_litre
                rec.total_amount = new_total
                rec.save(update_fields=['rate', 'rate_per_litre_applied', 'total_amount'])
                log_audit_event(request, entity='SupplyRecord', record_id=str(rec.id), action='UPDATE',
                                change_summary={'event': 'ADMIN_RECALCULATION', 'reason': reason,
                                                'changes': {
                                                    'rate_per_litre_applied': {'old': change['old_rate'], 'new': change['new_rate']},
                                                    'total_amount': {'old': change['old_total'], 'new': change['new_total']}}})
        difference = sum((Decimal(c['new_total']) - Decimal(c['old_total']) for c in changes), Decimal('0.00'))
        return Response({
            'dry_run': dry_run,
            'date_from': str(date_from), 'date_to': str(date_to),
            'records_changed': len(changes),
            'total_difference': f"{difference:.2f}",
            'changes': changes,
            'skipped': skipped,
        })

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
