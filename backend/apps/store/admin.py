from django.contrib import admin

from .models import Product, Sale


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ['name', 'category', 'unit', 'unit_price', 'stock_quantity', 'is_active']
    list_filter = ['category', 'is_active']
    search_fields = ['name']


@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    list_display = ['sale_date', 'product', 'quantity', 'total_amount', 'customer_name', 'payment_status']
    list_filter = ['sale_date', 'payment_status', 'product__category']
    search_fields = ['customer_name', 'product__name']
