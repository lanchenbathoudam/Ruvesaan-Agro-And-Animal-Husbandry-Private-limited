"""Views for Cows management."""
from rest_framework import viewsets, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from datetime import timedelta
from django.utils import timezone
from .models import Cow, HealthEvent, BreedingEvent
from .serializers import CowSerializer, HealthEventSerializer, BreedingEventSerializer
from apps.accounts.permissions import IsRecorderOrAdmin
from apps.production.models import MilkRecord
from apps.audit.utils import log_audit_event
from apps.audit.mixins import AuditedDestroyMixin
from config.validation import parse_date_range

class CowViewSet(AuditedDestroyMixin, viewsets.ModelViewSet):
    """
    CRUD API for cow profiles.
    Supports filtering by status, search by code/name, ordering.
    """
    queryset = Cow.objects.all().order_by('cow_code')
    audit_entity = 'Cow'
    delete_blocked_message = (
        'This cow has milk records or a store listing and cannot be deleted. '
        'Set its status to Inactive instead.'
    )
    serializer_class = CowSerializer
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['status', 'breed']
    search_fields = ['cow_code', 'display_name', 'breed']
    ordering_fields = ['cow_code', 'joined_on', 'status', 'created_at']

    def perform_create(self, serializer):
        cow = serializer.save()
        log_audit_event(
            self.request,
            entity="Cow",
            record_id=str(cow.id),
            action="CREATE",
            change_summary={"cow_code": cow.cow_code, "status": cow.status}
        )

    def perform_update(self, serializer):
        cow = serializer.save()
        log_audit_event(
            self.request,
            entity="Cow",
            record_id=str(cow.id),
            action="UPDATE",
            change_summary={"cow_code": cow.cow_code, "status": cow.status}
        )

    @action(detail=True, methods=['get'])
    def history(self, request, pk=None):
        """Returns milk yield history for this cow, optionally filtered by date_from & date_to."""
        cow = self.get_object()
        qs = MilkRecord.objects.filter(cow=cow).order_by('-production_date', '-session')
        date_from, date_to = parse_date_range(request.query_params)
        if date_from:
            qs = qs.filter(production_date__gte=date_from)
        if date_to:
            qs = qs.filter(production_date__lte=date_to)
        records = qs[:60]
        data = [
            {
                "id": r.id,
                "production_date": r.production_date.isoformat(),
                "session": r.session,
                "quantity_litres": str(r.quantity_litres),
                "notes": r.notes,
                "recorded_at": r.created_at.isoformat(),
            }
            for r in records
        ]
        return Response(data)

    @action(detail=False, methods=['get'])
    def active_producing(self, request):
        """Returns list of active milking cows for quick session entry."""
        active_cows = self.queryset.filter(status='ACTIVE')
        serializer = self.get_serializer(active_cows, many=True)
        return Response(serializer.data)


class HealthEventViewSet(viewsets.ModelViewSet):
    """CRUD API for cow health events (vaccinations, treatments, vet visits, withdrawal periods)."""
    queryset = HealthEvent.objects.select_related('cow').all()
    serializer_class = HealthEventSerializer
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['cow', 'event_type']
    search_fields = ['cow__cow_code', 'cow__display_name', 'title', 'medication']
    ordering_fields = ['event_date', 'withdrawal_until', 'created_at']

    def perform_create(self, serializer):
        event = serializer.save(recorded_by=self.request.user)
        log_audit_event(
            self.request,
            entity="HealthEvent",
            record_id=str(event.id),
            action="CREATE",
            change_summary={"cow": event.cow.cow_code, "event_type": event.event_type, "title": event.title},
        )

    @action(detail=False, methods=['get'])
    def withdrawal_active(self, request):
        """List health events with an active milk withdrawal period as of today."""
        today = timezone.localdate()
        qs = self.queryset.filter(withdrawal_until__gte=today).order_by('withdrawal_until')
        return Response(self.get_serializer(qs, many=True).data)


class BreedingEventViewSet(viewsets.ModelViewSet):
    """CRUD API for breeding, calving due-date reminders, and dry-off scheduling."""
    queryset = BreedingEvent.objects.select_related('cow').all()
    serializer_class = BreedingEventSerializer
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['cow', 'status']
    search_fields = ['cow__cow_code', 'cow__display_name', 'sire']
    ordering_fields = ['service_date', 'expected_calving_date', 'dry_off_date']

    @action(detail=False, methods=['get'])
    def reminders(self, request):
        """Return upcoming dry-off and calving dates within the next 60 days."""
        today = timezone.localdate()
        horizon = today + timedelta(days=60)
        active = self.queryset.filter(status__in=[BreedingEvent.Status.BRED, BreedingEvent.Status.CONFIRMED])
        upcoming_calving = active.filter(expected_calving_date__range=(today, horizon)).order_by('expected_calving_date')
        upcoming_dry_off = active.filter(dry_off_date__range=(today, horizon)).order_by('dry_off_date')
        return Response({
            "as_of": today.isoformat(),
            "horizon_days": 60,
            "upcoming_calving": self.get_serializer(upcoming_calving, many=True).data,
            "upcoming_dry_off": self.get_serializer(upcoming_dry_off, many=True).data,
        })
