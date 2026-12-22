"""Views for Finance & Ledger APIs."""
from decimal import Decimal
from rest_framework import viewsets, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
import django_filters
from django.db.models import Count, Sum
from django.utils import timezone

from .models import Payment, FarmExpense, ExpectedIncome, FeedItem
from .serializers import PaymentSerializer, FarmExpenseSerializer, ExpectedIncomeSerializer, FeedItemSerializer
from . import ai, budget_ml
from apps.supply.models import SupplyRecord
from apps.accounts.permissions import IsRecorderOrAdmin
from apps.audit.utils import log_audit_event
from apps.audit.mixins import AuditedDestroyMixin, AuditedUpdateMixin
from config.validation import parse_int_param

class PaymentFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name='payment_date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='payment_date', lookup_expr='lte')

    class Meta:
        model = Payment
        fields = ['buyer', 'payment_date', 'method', 'date_from', 'date_to']


class PaymentViewSet(AuditedUpdateMixin, AuditedDestroyMixin, viewsets.ModelViewSet):
    """API for Buyer payment receipts and balance calculations."""
    queryset = Payment.objects.select_related('buyer').all().order_by('-payment_date', '-created_at')
    serializer_class = PaymentSerializer
    audit_entity = 'Payment'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_class = PaymentFilter
    ordering_fields = ['payment_date', 'amount']

    def perform_create(self, serializer):
        payment = serializer.save()
        log_audit_event(
            self.request,
            entity="Payment",
            record_id=str(payment.id),
            action="CREATE",
            change_summary={
                "buyer": payment.buyer.name,
                "amount": str(payment.amount),
                "date": str(payment.payment_date),
                "method": payment.method
            }
        )

    @action(detail=False, methods=['get'], url_path='summary')
    def financial_summary(self, request):
        """
        Calculates total billed, total paid, and net outstanding balance across all wholesale supply.
        """
        buyer_id = parse_int_param(request.query_params, 'buyer')
        supp_qs = SupplyRecord.objects.all()
        pay_qs = Payment.objects.all()

        if buyer_id is not None:
            supp_qs = supp_qs.filter(buyer_id=buyer_id)
            pay_qs = pay_qs.filter(buyer_id=buyer_id)

        total_billed = supp_qs.aggregate(Sum('total_amount'))['total_amount__sum'] or Decimal('0.00')
        total_paid = pay_qs.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
        outstanding = total_billed - total_paid

        return Response({
            "total_billed": f"{total_billed:.2f}",
            "total_paid": f"{total_paid:.2f}",
            "outstanding_balance": f"{outstanding:.2f}",
            "currency": "INR",
        })


class FarmExpenseFilter(django_filters.FilterSet):
    date_from = django_filters.DateFilter(field_name='expense_date', lookup_expr='gte')
    date_to = django_filters.DateFilter(field_name='expense_date', lookup_expr='lte')

    class Meta:
        model = FarmExpense
        fields = ['category', 'expense_date', 'date_from', 'date_to']


class FarmExpenseViewSet(AuditedUpdateMixin, viewsets.ModelViewSet):
    """API for tracking operational farm expenses, with an AI assistant (see apps/finance/ai.py)."""
    queryset = FarmExpense.objects.select_related('entered_by').all().order_by('-expense_date', '-created_at')
    serializer_class = FarmExpenseSerializer
    audit_entity = 'FarmExpense'
    permission_classes = [IsRecorderOrAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = FarmExpenseFilter
    search_fields = ['description', 'vendor']
    ordering_fields = ['expense_date', 'amount', 'created_at']

    def perform_create(self, serializer):
        expense = serializer.save(entered_by=self.request.user)
        log_audit_event(self.request, entity="FarmExpense", record_id=str(expense.id), action="CREATE",
                        change_summary={"category": expense.category, "amount": str(expense.amount),
                                        "date": str(expense.expense_date), "ai": expense.ai_categorized})

    def perform_destroy(self, instance):
        summary = {"category": instance.category, "amount": str(instance.amount), "date": str(instance.expense_date)}
        record_id = str(instance.id)
        instance.delete()
        log_audit_event(self.request, entity="FarmExpense", record_id=record_id, action="DELETE", change_summary=summary)

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        """Totals per category for the filtered range (date_from / date_to / category)."""
        qs = self.filter_queryset(self.get_queryset())
        total = qs.aggregate(total=Sum('amount'), n=Count('id'))
        rows = qs.values('category').annotate(total=Sum('amount'), n=Count('id')).order_by('-total')
        labels = dict(FarmExpense.Category.choices)
        zero = Decimal('0.00')
        return Response({
            'total': f"{(total['total'] or zero):.2f}",
            'count': total['n'] or 0,
            'by_category': [
                {'category': r['category'], 'label': labels.get(r['category'], r['category']),
                 'total': f"{r['total']:.2f}", 'count': r['n']}
                for r in rows
            ],
            'currency': 'INR',
        })

    @action(detail=False, methods=['post'], url_path='ai/parse')
    def ai_parse(self, request):
        """Turn free text (one expense per line) into draft expenses. Nothing is saved."""
        text = request.data.get('text', '')
        if not isinstance(text, str) or not text.strip():
            return Response({'detail': 'Provide the expenses as text.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(text) > 4000:
            return Response({'detail': 'Text is too long (max 4000 characters).'}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'entries': ai.parse_expense_text(text)})

    @action(detail=False, methods=['post'], url_path='ai/categorize')
    def ai_categorize(self, request):
        """Suggest a category for a description."""
        text = request.data.get('description', '')
        if not isinstance(text, str) or not text.strip():
            return Response({'detail': 'Provide a description.'}, status=status.HTTP_400_BAD_REQUEST)
        category, confidence, reasons = ai.categorize(text[:500], ai.learn_from_history())
        return Response({'category': category, 'category_label': ai.CATEGORY_LABELS[category],
                         'confidence': confidence, 'matched_terms': reasons})

    @action(detail=False, methods=['get'], url_path='ai/insights')
    def ai_insights(self, request):
        """Trends, cost per litre, profit, forecast, anomalies and tips."""
        try:
            months = int(request.query_params.get('months', 6))
        except ValueError:
            return Response({'detail': 'months must be a number.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response(ai.build_insights(months=months))

    @action(detail=False, methods=['get'], url_path='ai/budget')
    def ai_budget(self, request):
        """This month's spending against expected income, plus the ML spending forecast."""
        try:
            months = int(request.query_params.get('months', 12))
        except ValueError:
            return Response({'detail': 'months must be a number.'}, status=status.HTTP_400_BAD_REQUEST)
        return Response(budget_ml.build_budget_overview(months=months))


class ExpectedIncomeViewSet(viewsets.ModelViewSet):
    """Monthly expected income. Posting a month that already has a value replaces it."""
    queryset = ExpectedIncome.objects.select_related('set_by').all().order_by('-month')
    serializer_class = ExpectedIncomeSerializer
    permission_classes = [IsRecorderOrAdmin]
    http_method_names = ['get', 'post', 'patch', 'delete', 'head', 'options']

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        month = serializer.validated_data['month']
        obj, created = ExpectedIncome.objects.update_or_create(
            month=month,
            defaults={
                'amount': serializer.validated_data['amount'],
                'note': serializer.validated_data.get('note', ''),
                'set_by': request.user,
            },
        )
        log_audit_event(request, entity="ExpectedIncome", record_id=str(obj.id),
                        action="CREATE" if created else "UPDATE",
                        change_summary={"month": str(obj.month), "amount": str(obj.amount)})
        return Response(self.get_serializer(obj).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def perform_update(self, serializer):
        obj = serializer.save(set_by=self.request.user)
        log_audit_event(self.request, entity="ExpectedIncome", record_id=str(obj.id), action="UPDATE",
                        change_summary={"month": str(obj.month), "amount": str(obj.amount)})

    def perform_destroy(self, instance):
        summary = {"month": str(instance.month), "amount": str(instance.amount)}
        record_id = str(instance.id)
        instance.delete()
        log_audit_event(self.request, entity="ExpectedIncome", record_id=record_id, action="DELETE",
                        change_summary=summary)


class FeedItemViewSet(viewsets.ModelViewSet):
    """CRUD API for feed inventory and feed cost-per-litre summary."""
    queryset = FeedItem.objects.all().order_by('name')
    serializer_class = FeedItemSerializer
    permission_classes = [IsRecorderOrAdmin]

    @action(detail=False, methods=['get'])
    def cost_summary(self, request):
        """Return inventory value, low-stock items, and feed expense cost per litre produced."""
        from apps.production.models import MilkRecord

        items = list(self.get_queryset())
        inventory_value = sum((i.stock_quantity * i.unit_cost for i in items), Decimal('0.00'))
        low_stock_count = sum(1 for i in items if i.stock_quantity <= i.reorder_level)

        feed_expense_total = FarmExpense.objects.filter(category=FarmExpense.Category.FEED).aggregate(
            total=Sum('amount')
        )['total'] or Decimal('0.00')
        milk_total = MilkRecord.objects.aggregate(total=Sum('quantity_litres'))['total'] or Decimal('0.00')
        cost_per_litre = (
            (feed_expense_total / milk_total).quantize(Decimal('0.01'))
            if milk_total > 0 else Decimal('0.00')
        )
        return Response({
            "inventory_value": f"{inventory_value:.2f}",
            "low_stock_count": low_stock_count,
            "feed_expense_total": f"{feed_expense_total:.2f}",
            "total_milk_litres": f"{milk_total:.2f}",
            "feed_cost_per_litre": f"{cost_per_litre:.2f}",
        })
