"""Farm Store: sellable products (cows, milk, cow dung, ...) and the sales made from them."""
from decimal import Decimal, ROUND_HALF_UP

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class Product(models.Model):
    class Category(models.TextChoices):
        COW = 'COW', 'Cow / Livestock'
        MILK = 'MILK', 'Milk'
        DAIRY = 'DAIRY', 'Dairy Products (ghee, curd, paneer)'
        DUNG = 'DUNG', 'Cow Dung'
        COMPOST = 'COMPOST', 'Compost & Vermicompost'
        OTHER = 'OTHER', 'Other'

    class Unit(models.TextChoices):
        HEAD = 'HEAD', 'per animal'
        LITRE = 'LITRE', 'per litre'
        KG = 'KG', 'per kg'
        TRACTOR_LOAD = 'TRACTOR_LOAD', 'per tractor trolley'
        BAG = 'BAG', 'per bag'
        PIECE = 'PIECE', 'per piece'

    name = models.CharField(max_length=150)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.MILK, db_index=True)
    unit = models.CharField(max_length=20, choices=Unit.choices, default=Unit.LITRE)
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
        help_text="Default selling price per unit in rupees",
    )
    track_stock = models.BooleanField(
        default=True,
        help_text="When off (e.g. fresh milk) any quantity can be sold without stock checks",
    )
    stock_quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    cow = models.OneToOneField(
        'cows.Cow',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='sale_listing',
        help_text="Set for livestock listings; selling it marks the cow as sold",
    )
    description = models.CharField(max_length=300, blank=True, default='')
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(unit_price__gt=0), name='product_unit_price_gt_0'),
            models.CheckConstraint(condition=models.Q(stock_quantity__gte=0), name='product_stock_gte_0'),
        ]
        ordering = ['category', 'name']

    def __str__(self):
        return f"{self.name} (₹{self.unit_price}/{self.get_unit_display()})"


class Sale(models.Model):
    class PaymentMethod(models.TextChoices):
        CASH = 'CASH', 'Cash'
        UPI = 'UPI', 'UPI / Mobile Payment'
        BANK_TRANSFER = 'BANK_TRANSFER', 'Bank Transfer'
        CHEQUE = 'CHEQUE', 'Cheque'

    class PaymentStatus(models.TextChoices):
        PAID = 'PAID', 'Paid'
        PENDING = 'PENDING', 'Payment Pending'

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='sales')
    sale_date = models.DateField(db_index=True)
    customer_name = models.CharField(max_length=150, blank=True, default='')
    customer_phone = models.CharField(max_length=30, blank=True, default='')
    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
        help_text="Price per unit actually charged (frozen at sale time)",
    )
    total_amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.PAID, db_index=True)
    notes = models.CharField(max_length=300, blank=True, default='')
    sold_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='store_sales',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name='sale_quantity_gt_0'),
            models.CheckConstraint(condition=models.Q(unit_price__gt=0), name='sale_unit_price_gt_0'),
            models.CheckConstraint(condition=models.Q(total_amount__gte=0), name='sale_total_gte_0'),
        ]
        ordering = ['-sale_date', '-created_at']

    @staticmethod
    def compute_total(quantity: Decimal, unit_price: Decimal) -> Decimal:
        return (quantity * unit_price).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def __str__(self):
        return f"{self.sale_date}: {self.quantity} x {self.product.name} = ₹{self.total_amount}"
