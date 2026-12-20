"""Serializers for Production app."""
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from .models import MilkRecord, MilkCollection
from apps.cows.models import Cow


def get_max_session_litres() -> Decimal:
    return Decimal(str(getattr(settings, 'DAIRYTRACK_MAX_SESSION_LITRES', '45.00')))


class MilkRecordSerializer(serializers.ModelSerializer):
    cow_code = serializers.CharField(source='cow.cow_code', read_only=True)
    cow_name = serializers.CharField(source='cow.display_name', read_only=True)
    cow_breed = serializers.CharField(source='cow.breed', read_only=True)
    entered_by_name = serializers.SerializerMethodField()

    class Meta:
        model = MilkRecord
        fields = [
            'id', 'cow', 'cow_code', 'cow_name', 'cow_breed',
            'production_date', 'session', 'quantity_litres',
            'notes', 'entered_by', 'entered_by_name', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'entered_by_name']

    def get_entered_by_name(self, obj):
        if obj.entered_by:
            full = f"{obj.entered_by.first_name} {obj.entered_by.last_name}".strip()
            return full or obj.entered_by.username
        return 'Staff'

    def validate_quantity_litres(self, value):
        max_limit = get_max_session_litres()
        if value < Decimal('0.00'):
            raise serializers.ValidationError("Milk quantity cannot be negative.")
        if value > max_limit:
            raise serializers.ValidationError(
                f"Quantity exceeds configurable single-session limit (max {max_limit} L)."
            )
        return value


class MilkCollectionSerializer(serializers.ModelSerializer):
    total_litres = serializers.SerializerMethodField()
    recorded_cows_count = serializers.SerializerMethodField()

    class Meta:
        model = MilkCollection
        fields = [
            'id', 'collection_date', 'session', 'recorded_at',
            'notes', 'status', 'total_litres', 'recorded_cows_count',
            'measured_total_litres',
        ]
        # status changes only through the audited lock / unlock actions
        read_only_fields = ['id', 'recorded_at', 'total_litres', 'recorded_cows_count', 'status']

    def get_total_litres(self, obj):
        from django.db.models import Sum
        total = MilkRecord.objects.filter(
            production_date=obj.collection_date,
            session=obj.session
        ).aggregate(Sum('quantity_litres'))['quantity_litres__sum']
        return str(total or '0.00')

    def get_recorded_cows_count(self, obj):
        return MilkRecord.objects.filter(
            production_date=obj.collection_date,
            session=obj.session
        ).count()


class SessionTotalSerializer(serializers.Serializer):
    """Whole-herd total for one (date, session). Null clears the stored total."""
    collection_date = serializers.DateField()
    session = serializers.ChoiceField(choices=['MORNING', 'EVENING'])
    measured_total_litres = serializers.DecimalField(
        max_digits=8, decimal_places=2, min_value=Decimal('0.00'),
        max_value=Decimal('100000.00'), allow_null=True,
    )


class BatchSessionEntrySerializer(serializers.Serializer):
    cow_id = serializers.IntegerField()
    quantity_litres = serializers.DecimalField(
        max_digits=6,
        decimal_places=2,
        min_value=Decimal('0.00'),
    )

    def validate_quantity_litres(self, value):
        max_limit = get_max_session_litres()
        if value > max_limit:
            raise serializers.ValidationError(
                f"Quantity exceeds configurable single-session limit (max {max_limit} L)."
            )
        return value


class BatchSessionSubmissionSerializer(serializers.Serializer):
    production_date = serializers.DateField()
    session = serializers.ChoiceField(choices=['MORNING', 'EVENING'])
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    entries = BatchSessionEntrySerializer(many=True)

    def validate_production_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError('Milk cannot be recorded for a future date.')
        return value

    def validate(self, attrs):
        entries = attrs['entries']
        if not entries:
            raise serializers.ValidationError({'entries': 'Add at least one cow with a quantity.'})

        ids = [e['cow_id'] for e in entries]
        problems = []
        duplicates = sorted({i for i in ids if ids.count(i) > 1})
        if duplicates:
            problems.append(f'Cow(s) listed more than once: {", ".join(map(str, duplicates))}.')

        cows = Cow.objects.in_bulk(set(ids))
        unknown = sorted(set(ids) - set(cows))
        if unknown:
            problems.append(f'Unknown cow id(s): {", ".join(map(str, unknown))}.')
        inactive = sorted(c.cow_code for c in cows.values() if c.status == Cow.Status.INACTIVE)
        if inactive:
            problems.append(f'Inactive (sold) cow(s) cannot be milked: {", ".join(inactive)}.')

        if problems:
            raise serializers.ValidationError({'entries': problems})
        return attrs
