from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

class Payment(models.Model):
    class Method(models.TextChoices):
        CASH = 'CASH', 'Cash in Hand'
        UPI = 'UPI', 'UPI / Mobile Payment'
        BANK_TRANSFER = 'BANK_TRANSFER', 'Bank Transfer (NEFT/RTGS/IMPS)'
        CHEQUE = 'CHEQUE', 'Bank Cheque'

    buyer = models.ForeignKey(
        'supply.Buyer',
        on_delete=models.PROTECT,
        related_name='payments',
        help_text="Buyer making the payment",
    )
    payment_date = models.DateField(
        db_index=True,
        help_text="Date payment was received",
    )
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
        help_text="Exact amount received in local currency (no floating point arithmetic)",
    )
    method = models.CharField(
        max_length=20,
        choices=Method.choices,
        default=Method.BANK_TRANSFER,
    )
    reference_no = models.CharField(
        max_length=100,
        blank=True,
        default='',
        help_text="Transaction / cheque reference number",
    )
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name='payment_amount_gt_0'),
        ]
        ordering = ['-payment_date']
        verbose_name = 'Payment'
        verbose_name_plural = 'Payments'

    def __str__(self):
        return f"{self.payment_date}: ₹{self.amount} from {self.buyer.name} via {self.get_method_display()}"


class FarmExpense(models.Model):
    class Category(models.TextChoices):
        FEED = 'FEED', 'Feed & Fodder'
        VETERINARY = 'VETERINARY', 'Veterinary / Medical'
        MEDICINE = 'MEDICINE', 'Medicine & Supplements'
        EQUIPMENT = 'EQUIPMENT', 'Equipment & Maintenance'
        LABOR = 'LABOR', 'Labor / Staff Wages'
        UTILITIES = 'UTILITIES', 'Electricity, Water & Utilities'
        TRANSPORT = 'TRANSPORT', 'Transport & Fuel'
        OTHER = 'OTHER', 'Other / Miscellaneous'

    expense_date = models.DateField(
        db_index=True,
        help_text="Date expense was incurred",
    )
    category = models.CharField(
        max_length=30,
        choices=Category.choices,
        default=Category.FEED,
    )
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
        help_text="Exact expense amount in local currency (exact decimal)",
    )
    description = models.CharField(
        max_length=255,
        help_text="Detailed description of the farm expense",
    )
    vendor = models.CharField(
        max_length=150,
        blank=True,
        default='',
        help_text="Shop / supplier / person paid",
    )
    ai_categorized = models.BooleanField(
        default=False,
        help_text="True when the category was suggested by the AI expense assistant",
    )
    entered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='entered_expenses',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name='farmexpense_amount_gt_0'),
        ]
        ordering = ['-expense_date']
        verbose_name = 'Farm Expense'
        verbose_name_plural = 'Farm Expenses'

    def __str__(self):
        return f"{self.expense_date} [{self.get_category_display()}]: ₹{self.amount} - {self.description[:40]}"


class ExpectedIncome(models.Model):
    """Income the farm expects to earn in a month; expenses are measured against it.

    One row per calendar month (stored as the 1st of the month). A month without its own row
    inherits the most recent earlier amount, so it only has to be set again when it changes.
    """
    month = models.DateField(
        unique=True,
        help_text="First day of the month this expectation applies to",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
        help_text="Income expected for the month, in local currency",
    )
    note = models.CharField(max_length=255, blank=True, default='')
    set_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='expected_income_entries',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name='expectedincome_amount_gt_0'),
        ]
        ordering = ['-month']
        verbose_name = 'Expected Income'
        verbose_name_plural = 'Expected Income'

    def __str__(self):
        return f"{self.month:%Y-%m}: ₹{self.amount}"


class FeedItem(models.Model):
    """Feed stock inventory item tracked for cost-per-litre analysis."""
    name = models.CharField(max_length=120, unique=True)
    unit = models.CharField(max_length=30, default='kg')
    stock_quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    reorder_level = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    unit_cost = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(stock_quantity__gte=0), name='feeditem_stock_gte_0'),
            models.CheckConstraint(condition=models.Q(unit_cost__gte=0), name='feeditem_unit_cost_gte_0'),
        ]
        ordering = ['name']
        verbose_name = 'Feed Item'
        verbose_name_plural = 'Feed Items'

    def __str__(self):
        return f"{self.name} ({self.stock_quantity} {self.unit})"
