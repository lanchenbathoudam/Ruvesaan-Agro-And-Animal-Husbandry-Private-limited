"""Views for the Farm Store: products, sales and revenue summary."""
from decimal import Decimal

import django_filters
from django.db import transaction
from django.db.models import Count, Sum
from rest_framework import filters, generics, mixins, permissions, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend

from apps.accounts.permissions import IsRecorderOrAdmin
from apps.audit.utils import log_audit_event
from .models import Product, Sale
from .serializers import CatalogueProductSerializer, ProductSerializer, SaleSerializer


class CatalogueView(generics.ListAPIView):
    """GET /api/store/catalogue/ - read-only product browsing for ANY signed-in account.

    This is the only farm data public (self-registered) Buyer and Viewer accounts can read.
    Livestock listings are left out so herd details are never exposed.
    """
    serializer_class = CatalogueProductSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['category']
    search_fields = ['name', 'description']

    def get_queryset(self):
        return (
            Product.objects.filter(is_active=True)
            .exclude(category=Product.Category.COW)
            .order_by('category', 'name')
        )


class ProductViewSet(viewsets.ModelViewSet):
    """Catalogue of things the farm sells. Deleting is not offered: deactivate instead."""
    queryset = Product.objects.select_related('cow').all()
    serializer_class = ProductSerializer
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['category', 'is_active']
    search_fields = ['name', 'description', 'cow__cow_code', 'cow__display_name']
    ordering_fields = ['name', 'unit_price', 'stock_quantity', 'created_at']
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def perform_create(self, serializer):
        product = serializer.save()
        log_audit_event(self.request, entity='Product', record_id=str(product.id), action='CREATE',
                        change_summary={'name': product.name, 'category': product.category,
                                        'unit_price': str(product.unit_price)})

    def perform_update(self, serializer):
        product = serializer.save()
        log_audit_event(self.request, entity='Product', record_id=str(product.id), action='UPDATE',
                        change_summary={'name': product.name, 'unit_price': str(product.unit_price),
                                        'is_active': product.is_active})

    @action(detail=True, methods=['post'])
    def restock(self, request, pk=None):
        """Add stock to a tracked product (e.g. a new batch of compost)."""
        raw = request.data.get('quantity')
        try:
            qty = Decimal(str(raw))
        except Exception:
            raise serializers.ValidationError({'quantity': 'Enter a valid number.'})
        if qty <= 0:
            raise serializers.ValidationError({'quantity': 'Quantity must be greater than zero.'})
        with transaction.atomic():
            product = Product.objects.select_for_update().get(pk=pk)
            if product.category == Product.Category.COW:
                raise serializers.ValidationError({'quantity': 'Livestock listings hold exactly one animal.'})
            if not product.track_stock:
                raise serializers.ValidationError({'quantity': 'Stock is not tracked for this product.'})
            product.stock_quantity += qty
            product.save(update_fields=['stock_quantity', 'updated_at'])
        log_audit_event(request, entity='Product', record_id=str(product.id), action='UPDATE',
                        change_summary={'restock': str(qty), 'stock_quantity': str(product.stock_quantity)})
        return Response(self.get_serializer(product).data)


class SaleFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name='sale_date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='sale_date', lookup_expr='lte')
    category = django_filters.CharFilter(field_name='product__category')

    class Meta:
        model = Sale
        fields = ['product', 'payment_status', 'payment_method', 'category', 'date_from', 'date_to']


class SaleViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                  mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Record sales. Creating a sale adjusts stock; selling a cow marks the cow as sold."""
    queryset = Sale.objects.select_related('product', 'sold_by').all()
    serializer_class = SaleSerializer
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = SaleFilter
    search_fields = ['customer_name', 'product__name']
    ordering_fields = ['sale_date', 'total_amount', 'created_at']
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def perform_create(self, serializer):
        data = serializer.validated_data
        with transaction.atomic():
            product = Product.objects.select_for_update(of=('self',)).select_related('cow').get(pk=data['product'].pk)
            if not product.is_active:
                raise serializers.ValidationError({'product': 'This product is not currently on sale.'})

            qty = data['quantity']
            if product.category == Product.Category.COW and qty != Decimal('1'):
                raise serializers.ValidationError({'quantity': 'A cow is sold one at a time.'})
            if product.track_stock:
                if qty > product.stock_quantity:
                    raise serializers.ValidationError(
                        {'quantity': f'Only {product.stock_quantity} {product.get_unit_display().replace("per ", "")} in stock.'}
                    )
                product.stock_quantity -= qty

            price = data.get('unit_price') or product.unit_price
            sale = serializer.save(
                product=product,
                unit_price=price,
                total_amount=Sale.compute_total(qty, price),
                sold_by=self.request.user,
            )

            if product.cow_id:
                cow = product.cow
                cow.status = 'INACTIVE'
                note = f"Sold on {sale.sale_date}" + (f" to {sale.customer_name}" if sale.customer_name else '')
                cow.notes = f"{cow.notes}\n{note}".strip()
                cow.save(update_fields=['status', 'notes', 'updated_at'])
                product.is_active = False
            product.save()

        log_audit_event(self.request, entity='Sale', record_id=str(sale.id), action='CREATE',
                        change_summary={'product': product.name, 'quantity': str(sale.quantity),
                                        'total': str(sale.total_amount), 'status': sale.payment_status})

    def perform_update(self, serializer):
        sale = serializer.save()
        log_audit_event(self.request, entity='Sale', record_id=str(sale.id), action='UPDATE',
                        change_summary={'payment_status': sale.payment_status, 'customer': sale.customer_name})

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        """Revenue totals, pending money and a per-category breakdown for the (optional) date range."""
        qs = self.filter_queryset(self.get_queryset())
        total = qs.aggregate(revenue=Sum('total_amount'), n=Count('id'))
        pending = qs.filter(payment_status=Sale.PaymentStatus.PENDING).aggregate(s=Sum('total_amount'))['s']
        rows = (
            qs.values('product__category')
            .annotate(revenue=Sum('total_amount'), quantity=Sum('quantity'), sales=Count('id'))
            .order_by('-revenue')
        )
        labels = dict(Product.Category.choices)
        zero = Decimal('0.00')
        return Response({
            'total_revenue': f"{(total['revenue'] or zero):.2f}",
            'sales_count': total['n'] or 0,
            'pending_amount': f"{(pending or zero):.2f}",
            'by_category': [
                {
                    'category': r['product__category'],
                    'label': labels.get(r['product__category'], r['product__category']),
                    'revenue': f"{r['revenue']:.2f}",
                    'quantity': f"{r['quantity']:.2f}",
                    'sales': r['sales'],
                }
                for r in rows
            ],
            'currency': 'INR',
        })
