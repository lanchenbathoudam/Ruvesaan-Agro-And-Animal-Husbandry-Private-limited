"""Serializers for Supply & Wholesale Buyer app."""
from decimal import Decimal
from datetime import timedelta
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from .models import Buyer, MilkRate, SupplyRecord
from .services import find_rate_for_date, compute_total

class BuyerSerializer(serializers.ModelSerializer):
    total_supplied_litres = serializers.SerializerMethodField()
    total_billed_amount = serializers.SerializerMethodField()
    linked_user_id = serializers.IntegerField(source='user_id', read_only=True)
    linked_username = serializers.SerializerMethodField()

    class Meta:
        model = Buyer
        fields = [
            'id', 'name', 'contact_person', 'phone', 'email', 'address',
            'is_active', 'created_at', 'total_supplied_litres', 'total_billed_amount',
            'linked_user_id', 'linked_username',
        ]
        read_only_fields = ['id', 'created_at', 'total_supplied_litres', 'total_billed_amount',
                            'linked_user_id', 'linked_username']

    def get_linked_username(self, obj):
        return obj.user.username if obj.user_id else None

    def get_total_supplied_litres(self, obj):
        from django.db.models import Sum
        total = SupplyRecord.objects.filter(buyer=obj).aggregate(Sum('quantity_litres'))['quantity_litres__sum']
        return str(total or '0.00')

    def get_total_billed_amount(self, obj):
        from django.db.models import Sum
        total = SupplyRecord.objects.filter(buyer=obj).aggregate(Sum('total_amount'))['total_amount__sum']
        return str(total or '0.00')


class MilkRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MilkRate
        fields = ['id', 'rate_per_litre', 'effective_from', 'effective_to', 'notes', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_rate_per_litre(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Rate per litre must be greater than zero.")
        return value

    def _overlapping(self, start, end):
        """Other rates whose date range intersects [start, end] (end None = open-ended)."""
        qs = MilkRate.objects.all()
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        qs = qs.filter(Q(effective_to__isnull=True) | Q(effective_to__gte=start))
        if end is not None:
            qs = qs.filter(effective_from__lte=end)
        return list(qs.order_by('effective_from'))

    def validate(self, attrs):
        inst = self.instance
        start = attrs.get('effective_from', inst.effective_from if inst else None)
        end = attrs.get('effective_to', inst.effective_to if inst else None)
        if start is None:
            return attrs
        if end is not None and end < start:
            raise serializers.ValidationError({'effective_to': 'End date cannot be before the start date.'})

        clashes = self._overlapping(start, end)
        # Creating a new open-ended rate after the current open-ended one simply closes the old one.
        auto_close = (
            inst is None and end is None and len(clashes) == 1
            and clashes[0].effective_to is None and clashes[0].effective_from < start
        )
        if clashes and not auto_close:
            c = clashes[0]
            span = f"{c.effective_from} to {c.effective_to}" if c.effective_to else f"{c.effective_from} onwards"
            raise serializers.ValidationError({
                'effective_from': f"This period overlaps the existing rate of ₹{c.rate_per_litre}/L ({span}). "
                                  "Adjust the dates so rate periods do not overlap."
            })
        self._auto_close = clashes[0] if auto_close else None
        return attrs

    def create(self, validated_data):
        self.auto_closed = None
        previous = getattr(self, '_auto_close', None)
        if previous is not None:
            old_to = previous.effective_to
            previous.effective_to = validated_data['effective_from'] - timedelta(days=1)
            previous.save(update_fields=['effective_to'])
            self.auto_closed = {'id': previous.id, 'old': str(old_to) if old_to else None,
                                'new': str(previous.effective_to)}
        return super().create(validated_data)


class SupplyRecordSerializer(serializers.ModelSerializer):
    buyer_name = serializers.CharField(source='buyer.name', read_only=True)
    rate_per_litre_current = serializers.SerializerMethodField(
        help_text="Rate currently stored on the linked rate row; differs from the applied rate if that row was edited later")
    rate_changed_since = serializers.SerializerMethodField(
        help_text="True when the frozen rate no longer matches the linked rate row")

    class Meta:
        model = SupplyRecord
        fields = [
            'id', 'buyer', 'buyer_name', 'supply_date', 'session',
            'quantity_litres', 'rate', 'rate_per_litre_applied',
            'rate_per_litre_current', 'rate_changed_since',
            'fat_percent', 'snf_percent',
            'total_amount', 'notes', 'created_at'
        ]
        read_only_fields = ['id', 'created_at', 'rate', 'rate_per_litre_applied', 'total_amount']

    def validate_fat_percent(self, value):
        if value is not None and not (Decimal('0.00') <= value <= Decimal('15.00')):
            raise serializers.ValidationError('Fat percentage must be between 0 and 15.')
        return value

    def validate_snf_percent(self, value):
        if value is not None and not (Decimal('0.00') <= value <= Decimal('15.00')):
            raise serializers.ValidationError('SNF percentage must be between 0 and 15.')
        return value

    def get_rate_per_litre_current(self, obj):
        return str(obj.rate.rate_per_litre) if obj.rate_id else None

    def get_rate_changed_since(self, obj):
        return bool(obj.rate_id and obj.rate.rate_per_litre != obj.rate_per_litre_applied)

    def validate_supply_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError('Supply cannot be recorded for a future date.')
        return value

    def create(self, validated_data):
        supply_date = validated_data.get('supply_date')
        qty = validated_data.get('quantity_litres')

        rate_obj = find_rate_for_date(supply_date)

        if not rate_obj:
            raise serializers.ValidationError({
                'rate': 'No milk rate is set. Ask an administrator to add the contract rate before logging supply.'
            })
        rate_val = rate_obj.rate_per_litre
        validated_data['rate'] = rate_obj
        validated_data['rate_per_litre_applied'] = rate_val
        validated_data['total_amount'] = compute_total(qty, rate_val)

        return super().create(validated_data)

    def update(self, instance, validated_data):
        # Keep the rate frozen at dispatch time; only the billed total follows the new quantity.
        qty = validated_data.get('quantity_litres', instance.quantity_litres)
        validated_data['total_amount'] = compute_total(qty, instance.rate_per_litre_applied)
        return super().update(instance, validated_data)
