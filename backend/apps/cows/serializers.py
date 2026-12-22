"""Serializers for Cows app."""
from rest_framework import serializers
from .models import Cow, HealthEvent, BreedingEvent
from apps.production.models import MilkRecord
from django.db.models import Avg
from datetime import timedelta
from django.utils import timezone

class CowSerializer(serializers.ModelSerializer):
    days_in_herd = serializers.SerializerMethodField()
    last_production_litres = serializers.SerializerMethodField()
    weekly_avg_litres = serializers.SerializerMethodField()

    class Meta:
        model = Cow
        fields = [
            'id', 'cow_code', 'display_name', 'breed', 'status',
            'joined_on', 'notes', 'created_at', 'updated_at',
            'days_in_herd', 'last_production_litres', 'weekly_avg_litres',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'days_in_herd', 'last_production_litres', 'weekly_avg_litres']

    def get_days_in_herd(self, obj):
        if not obj.joined_on:
            return 0
        delta = timezone.localdate() - obj.joined_on
        return max(0, delta.days)

    def get_last_production_litres(self, obj):
        last_rec = MilkRecord.objects.filter(cow=obj).order_by('-production_date', '-session').first()
        return str(last_rec.quantity_litres) if last_rec else "0.00"

    def get_weekly_avg_litres(self, obj):
        seven_days_ago = timezone.localdate() - timedelta(days=7)
        avg = MilkRecord.objects.filter(cow=obj, production_date__gte=seven_days_ago).aggregate(Avg('quantity_litres'))['quantity_litres__avg']
        return f"{avg:.2f}" if avg is not None else "0.00"


class HealthEventSerializer(serializers.ModelSerializer):
    cow_code = serializers.CharField(source='cow.cow_code', read_only=True)
    cow_name = serializers.CharField(source='cow.display_name', read_only=True)
    in_withdrawal = serializers.SerializerMethodField()

    class Meta:
        model = HealthEvent
        fields = [
            'id', 'cow', 'cow_code', 'cow_name', 'event_type', 'event_date',
            'title', 'medication', 'withdrawal_until', 'in_withdrawal',
            'notes', 'recorded_by', 'created_at',
        ]
        read_only_fields = ['id', 'recorded_by', 'created_at', 'cow_code', 'cow_name', 'in_withdrawal']

    def get_in_withdrawal(self, obj):
        return bool(obj.withdrawal_until and obj.withdrawal_until >= timezone.localdate())

    def validate(self, attrs):
        event_date = attrs.get('event_date') or getattr(self.instance, 'event_date', None)
        withdrawal_until = attrs.get('withdrawal_until', getattr(self.instance, 'withdrawal_until', None))
        if event_date and withdrawal_until and withdrawal_until < event_date:
            raise serializers.ValidationError({'withdrawal_until': 'Withdrawal end date cannot be before the event date.'})
        return attrs


class BreedingEventSerializer(serializers.ModelSerializer):
    cow_code = serializers.CharField(source='cow.cow_code', read_only=True)
    cow_name = serializers.CharField(source='cow.display_name', read_only=True)

    class Meta:
        model = BreedingEvent
        fields = [
            'id', 'cow', 'cow_code', 'cow_name', 'service_date', 'sire',
            'expected_calving_date', 'dry_off_date', 'actual_calving_date',
            'status', 'notes', 'created_at',
        ]
        read_only_fields = ['id', 'created_at', 'cow_code', 'cow_name']
