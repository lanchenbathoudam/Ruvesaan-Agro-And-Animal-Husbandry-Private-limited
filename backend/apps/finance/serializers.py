"""Serializers for Finance & Payments."""
from decimal import Decimal
from rest_framework import serializers
from .models import Payment, FarmExpense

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
