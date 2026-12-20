"""Serializers for Finance & Payments."""
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from .models import Payment, FarmExpense

def max_payment_amount() -> Decimal:
    return Decimal(str(getattr(settings, 'DAIRYTRACK_MAX_PAYMENT_AMOUNT', '5000000.00')))


class PaymentSerializer(serializers.ModelSerializer):
    buyer_name = serializers.CharField(source='buyer.name', read_only=True)

    class Meta:
        model = Payment
        fields = [
            'id', 'buyer', 'buyer_name', 'payment_date',
            'amount', 'method', 'reference_no',
            'notes', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Payment amount must be greater than zero.")
        limit = max_payment_amount()
        if value > limit:
            raise serializers.ValidationError(
                f"Payment amount exceeds the maximum allowed in one entry (₹{limit:,.2f}). "
                "Check for a typing mistake or split the payment."
            )
        return value

    def validate_payment_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError('Payment cannot be dated in the future.')
        return value


class FarmExpenseSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source='get_category_display', read_only=True)
    entered_by_name = serializers.SerializerMethodField()

    class Meta:
        model = FarmExpense
        fields = [
            'id', 'expense_date', 'category', 'category_label', 'amount',
            'description', 'vendor', 'ai_categorized',
            'entered_by', 'entered_by_name', 'created_at'
        ]
        read_only_fields = ['id', 'entered_by', 'created_at']

    def get_entered_by_name(self, obj):
        if not obj.entered_by:
            return ''
        return obj.entered_by.get_full_name() or obj.entered_by.username

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value
