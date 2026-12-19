"""Serializers for the Farm Store."""
from decimal import Decimal

from rest_framework import serializers

from .models import Product, Sale


class ProductSerializer(serializers.ModelSerializer):
    cow_code = serializers.CharField(source='cow.cow_code', read_only=True, default=None)
    cow_name = serializers.CharField(source='cow.display_name', read_only=True, default=None)
    category_label = serializers.CharField(source='get_category_display', read_only=True)
    unit_label = serializers.CharField(source='get_unit_display', read_only=True)

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'category', 'category_label', 'unit', 'unit_label',
            'unit_price', 'track_stock', 'stock_quantity', 'cow', 'cow_code', 'cow_name',
            'description', 'is_active', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, attrs):
        inst = self.instance
        category = attrs.get('category', inst.category if inst else None)
        cow = attrs.get('cow', inst.cow if inst else None)

        if category == Product.Category.COW:
            if cow is None:
                raise serializers.ValidationError({'cow': 'Choose the cow that is being listed for sale.'})
            if ('cow' in attrs or inst is None) and cow.status == 'INACTIVE':
                raise serializers.ValidationError({'cow': 'This cow is already marked sold/inactive.'})
            attrs['unit'] = Product.Unit.HEAD
            attrs['track_stock'] = True
            if inst is None or inst.is_active:
                attrs['stock_quantity'] = Decimal('1.00')
        elif cow is not None:
            raise serializers.ValidationError({'cow': 'Only products in the Cow / Livestock category can be linked to a cow.'})
        return attrs


class CatalogueProductSerializer(serializers.ModelSerializer):
    """What a public Buyer/Viewer may see of a product. No price, no stock, no cow details."""
    category_label = serializers.CharField(source='get_category_display', read_only=True)
    unit_label = serializers.CharField(source='get_unit_display', read_only=True)

    class Meta:
        model = Product
        fields = ['id', 'name', 'category', 'category_label', 'unit_label', 'description']
        read_only_fields = fields


class SaleSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_category = serializers.CharField(source='product.category', read_only=True)
    product_unit = serializers.CharField(source='product.unit', read_only=True)
    sold_by_name = serializers.SerializerMethodField()
    unit_price = serializers.DecimalField(
        max_digits=10, decimal_places=2, required=False, min_value=Decimal('0.01'),
        help_text="Defaults to the product's list price",
    )
    total_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Sale
        fields = [
            'id', 'product', 'product_name', 'product_category', 'product_unit',
            'sale_date', 'customer_name', 'customer_phone',
            'quantity', 'unit_price', 'total_amount',
            'payment_method', 'payment_status', 'notes',
            'sold_by', 'sold_by_name', 'created_at',
        ]
        read_only_fields = ['id', 'sold_by', 'created_at']

    def get_sold_by_name(self, obj):
        if not obj.sold_by:
            return ''
        return obj.sold_by.get_full_name() or obj.sold_by.username

    def validate_quantity(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError('Quantity must be greater than zero.')
        return value

    def validate(self, attrs):
        # Quantity, product and price are fixed once recorded: stock was already adjusted.
        if self.instance is not None:
            for locked in ('product', 'quantity', 'unit_price', 'sale_date'):
                if locked in attrs and attrs[locked] != getattr(self.instance, locked):
                    raise serializers.ValidationError(
                        {locked: 'This cannot be changed after the sale is recorded. Only customer, payment and notes can be edited.'}
                    )
        return attrs
