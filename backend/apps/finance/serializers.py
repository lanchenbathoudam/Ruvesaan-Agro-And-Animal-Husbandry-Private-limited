"""Serializers for Finance & Payments."""
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from .models import Payment, FarmExpense, ExpectedIncome, FeedItem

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


class ExpectedIncomeSerializer(serializers.ModelSerializer):
    set_by_name = serializers.SerializerMethodField()

    class Meta:
        model = ExpectedIncome
        fields = ['id', 'month', 'amount', 'note', 'set_by', 'set_by_name', 'created_at', 'updated_at']
        read_only_fields = ['id', 'set_by', 'created_at', 'updated_at']
        # Uniqueness is handled by the view (saving a month that already has a value replaces it).
        extra_kwargs = {'month': {'validators': []}}

    def get_set_by_name(self, obj):
        if not obj.set_by:
            return ''
        return obj.set_by.get_full_name() or obj.set_by.username

    def validate_month(self, value):
        # Any day in the month is accepted; it is stored as the 1st.
        return value.replace(day=1)

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError("Expected income must be greater than zero.")
        if value > Decimal('999999999.99'):
            raise serializers.ValidationError("That amount is too large. Check for a typing mistake.")
        return value


class FeedItemSerializer(serializers.ModelSerializer):
    stock_value = serializers.SerializerMethodField()
    is_low_stock = serializers.SerializerMethodField()

    class Meta:
        model = FeedItem
        fields = [
            'id', 'name', 'unit', 'stock_quantity', 'reorder_level',
            'unit_cost', 'stock_value', 'is_low_stock', 'updated_at',
        ]
        read_only_fields = ['id', 'stock_value', 'is_low_stock', 'updated_at']

    def get_stock_value(self, obj):
        return f"{(obj.stock_quantity * obj.unit_cost):.2f}"

    def get_is_low_stock(self, obj):
        return obj.stock_quantity <= obj.reorder_level
