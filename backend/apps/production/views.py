"""Views for Milk Production & Session collection."""
from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import viewsets, filters, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
import django_filters

from .models import MilkRecord, MilkCollection
from .serializers import (
    MilkRecordSerializer, MilkCollectionSerializer,
    BatchSessionSubmissionSerializer, SessionTotalSerializer, get_max_session_litres
)
from .services import effective_session_litres
from apps.cows.models import Cow
from apps.accounts.permissions import IsFarmStaff, IsRecorderOrAdmin
from apps.audit.utils import log_audit_event
from apps.audit.mixins import AuditedDestroyMixin


class MilkRecordFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name='production_date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='production_date', lookup_expr='lte')
    cow_code = django_filters.CharFilter(field_name='cow__cow_code', lookup_expr='iexact')

    class Meta:
        model = MilkRecord
        fields = ['production_date', 'session', 'cow', 'date_from', 'date_to', 'cow_code']


class MilkRecordViewSet(AuditedDestroyMixin, viewsets.ModelViewSet):
    """
    CRUD API for individual milk yield records.
    Filters: production_date, session, cow, date_from, date_to, cow_code.
    """
    queryset = MilkRecord.objects.select_related('cow', 'entered_by').all().order_by('-production_date', '-session', 'cow__cow_code')
    serializer_class = MilkRecordSerializer
    audit_entity = 'MilkRecord'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = MilkRecordFilter
    search_fields = ['cow__cow_code', 'cow__display_name', 'notes']
    ordering_fields = ['production_date', 'session', 'quantity_litres', 'created_at']

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        rec = serializer.save(entered_by=user)
        log_audit_event(
            self.request,
            entity="MilkRecord",
            record_id=str(rec.id),
            action="CREATE",
            change_summary={
                "cow": rec.cow.cow_code,
                "date": str(rec.production_date),
                "session": rec.session,
                "litres": str(rec.quantity_litres),
            }
        )

    def perform_update(self, serializer):
        instance = self.get_object()
        old_qty = str(instance.quantity_litres)
        old_notes = instance.notes
        rec = serializer.save()
        log_audit_event(
            self.request,
            entity="MilkRecord",
            record_id=str(rec.id),
            action="UPDATE",
            change_summary={
                "cow": rec.cow.cow_code,
                "date": str(rec.production_date),
                "session": rec.session,
                "previous_litres": old_qty,
                "new_litres": str(rec.quantity_litres),
                "previous_notes": old_notes,
                "new_notes": rec.notes,
            }
        )

    @action(detail=False, methods=['post'], url_path='batch-session')
    def batch_session(self, request):
        """
        Submits barn session entries for multiple cows atomically.
        Calculates session total on the server within a database transaction.
        """
        serializer = BatchSessionSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        prod_date = data['production_date']
        session_choice = data['session']
        notes = data.get('notes', '')
        entries = data['entries']

        with transaction.atomic():
            collection, _ = MilkCollection.objects.get_or_create(
                collection_date=prod_date,
                session=session_choice,
                defaults={'notes': notes, 'status': 'COMPLETED'}
            )
            if notes:
                collection.notes = notes
                collection.save(update_fields=['notes'])

            cows = Cow.objects.in_bulk([item['cow_id'] for item in entries])
            total_session_litres = Decimal('0.00')
            created_or_updated_count = 0
            user = request.user if request.user.is_authenticated else None

            for item in entries:
                cow_id = item['cow_id']
                qty = item['quantity_litres']
                cow = cows[cow_id]  # existence and status were checked by the serializer

                MilkRecord.objects.update_or_create(
                    cow=cow,
                    production_date=prod_date,
                    session=session_choice,
                    defaults={
                        'quantity_litres': qty,
                        'entered_by': user,
                    }
                )
                total_session_litres += qty
                created_or_updated_count += 1

            log_audit_event(
                request,
                entity="MilkCollection",
                record_id=str(collection.id),
                action="UPDATE",
                change_summary={
                    "event": "BATCH_SESSION_SUBMIT",
                    "date": str(prod_date),
                    "session": session_choice,
                    "total_litres": str(total_session_litres),
                    "cow_count": created_or_updated_count
                }
            )

        return Response({
            "detail": f"Successfully recorded {session_choice} session for {created_or_updated_count} cows.",
            "collection_id": collection.id,
            "production_date": str(prod_date),
            "session": session_choice,
            "total_litres": f"{total_session_litres:.2f}",
            "cow_count": created_or_updated_count,
        }, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='summary/daily')
    def daily_summary(self, request):
        """
        Returns morning, evening, total production breakdown and explicit missing cow list.
        Distinguishes explicit 0.00 L records from missing (unrecorded) active cows.
        """
        target_date_str = request.query_params.get('date')
        if target_date_str:
            try:
                target_date = timezone.datetime.strptime(target_date_str, '%Y-%m-%d').date()
            except ValueError:
                return Response({"error": "Invalid date format. Expected YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)
        else:
            target_date = timezone.localdate()

        records = MilkRecord.objects.filter(production_date=target_date)
        morning_recs = records.filter(session='MORNING')
        evening_recs = records.filter(session='EVENING')

        eff = effective_session_litres(target_date, target_date)
        morning_total = eff.get((target_date, 'MORNING'), Decimal('0.00'))
        evening_total = eff.get((target_date, 'EVENING'), Decimal('0.00'))
        total_litres = morning_total + evening_total

        measured = {
            c.session for c in MilkCollection.objects.filter(
                collection_date=target_date, measured_total_litres__isnull=False
            )
        }

        active_cows = list(Cow.objects.filter(status='ACTIVE').values('id', 'cow_code', 'display_name'))
        morning_recorded_ids = set(morning_recs.values_list('cow_id', flat=True))
        evening_recorded_ids = set(evening_recs.values_list('cow_id', flat=True))

        # A session with a whole-herd total is considered recorded; no per-cow "missing" noise.
        missing_morning = [] if 'MORNING' in measured else [c for c in active_cows if c['id'] not in morning_recorded_ids]
        missing_evening = [] if 'EVENING' in measured else [c for c in active_cows if c['id'] not in evening_recorded_ids]

        producing_cows = records.order_by().values('cow_id').distinct().count()
        missing_entries = 0 if measured >= {'MORNING', 'EVENING'} else max(0, len(active_cows) - producing_cows)

        return Response({
            "date": str(target_date),
            "morning_litres": f"{morning_total:.2f}",
            "evening_litres": f"{evening_total:.2f}",
            "daily_total_litres": f"{total_litres:.2f}",
            "active_cows": len(active_cows),
            "producing_cows": producing_cows,
            "missing_entries": missing_entries,
            "missing_morning_cows": missing_morning,
            "missing_evening_cows": missing_evening,
        })

    @action(detail=False, methods=['get'], url_path='limits', permission_classes=[IsFarmStaff])
    def limits(self, request):
        """Returns configurable milk yield validation & warning thresholds."""
        warning_limit = str(getattr(settings, 'DAIRYTRACK_WARNING_SESSION_LITRES', '20.00'))
        return Response({
            "min_session_litres": "0.00",
            "warning_session_litres": warning_limit,
            "max_session_litres": str(get_max_session_litres()),
        })


class MilkCollectionViewSet(AuditedDestroyMixin, viewsets.ModelViewSet):
    """
    CRUD API for MilkCollection session summaries.
    """
    queryset = MilkCollection.objects.all().order_by('-collection_date', '-session')
    serializer_class = MilkCollectionSerializer
    audit_entity = 'MilkCollection'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ['collection_date', 'session', 'status']

    @action(detail=False, methods=['post'], url_path='set-total')
    def set_total(self, request):
        """
        Create-or-update the whole-herd measured total for one (date, session).
        Send measured_total_litres = null to clear it.
        """
        serializer = SessionTotalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            collection, _ = MilkCollection.objects.get_or_create(
                collection_date=data['collection_date'],
                session=data['session'],
            )
            old = collection.measured_total_litres
            collection.measured_total_litres = data['measured_total_litres']
            collection.save(update_fields=['measured_total_litres'])

        log_audit_event(
            request,
            entity="MilkCollection",
            record_id=str(collection.id),
            action="UPDATE",
            change_summary={
                "date": str(collection.collection_date),
                "session": collection.session,
                "measured_total_litres": {
                    "old": str(old) if old is not None else None,
                    "new": str(collection.measured_total_litres) if collection.measured_total_litres is not None else None,
                },
            },
        )
        return Response(MilkCollectionSerializer(collection).data, status=status.HTTP_200_OK)
