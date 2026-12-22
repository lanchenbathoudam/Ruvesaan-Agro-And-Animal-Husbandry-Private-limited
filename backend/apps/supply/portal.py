"""Buyer portal (Phase 3.5): a read-only view of a buyer's OWN supplies, payments and balance.

Everything here is scoped to the Buyer linked to the signed-in account (``Buyer.user``).
There is no buyer id in any URL or query string, so one buyer can never ask for another's data.
Staff and public Viewer accounts get 403; a Buyer account an admin has not linked yet gets 404.
"""
from decimal import Decimal

from django.db.models import Sum
from rest_framework import permissions, serializers
from rest_framework.exceptions import NotFound
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.finance.models import Payment
from config.validation import parse_date_range
from .models import Buyer, SupplyRecord

NOT_LINKED_MESSAGE = 'Your account is not linked to a buyer yet. Please ask Ruvessan to link it.'


class IsBuyerAccount(permissions.BasePermission):
    """Signed-in account with the BUYER role. Staff roles use the farm app instead."""

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == 'BUYER')


def get_linked_buyer(user) -> Buyer:
    buyer = Buyer.objects.filter(user=user).first()
    if buyer is None:
        raise NotFound(NOT_LINKED_MESSAGE)
    return buyer


class PortalSupplySerializer(serializers.ModelSerializer):
    session_label = serializers.CharField(source='get_session_display', read_only=True)

    class Meta:
        model = SupplyRecord
        # No internal notes and no rate/record ids: only what the buyer was billed.
        fields = ['id', 'supply_date', 'session', 'session_label', 'quantity_litres',
                  'rate_per_litre_applied', 'total_amount']
        read_only_fields = fields


class PortalPaymentSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source='get_method_display', read_only=True)

    class Meta:
        model = Payment
        fields = ['id', 'payment_date', 'amount', 'method', 'method_label', 'reference_no']
        read_only_fields = fields


class PortalBaseView:
    permission_classes = [IsBuyerAccount]


class PortalMeView(PortalBaseView, APIView):
    """GET /api/portal/me/ - the buyer's details and running balance."""

    def get(self, request):
        buyer = get_linked_buyer(request.user)
        supplied = SupplyRecord.objects.filter(buyer=buyer).aggregate(l=Sum('quantity_litres'), b=Sum('total_amount'))
        paid = Payment.objects.filter(buyer=buyer).aggregate(p=Sum('amount'))['p'] or Decimal('0.00')
        billed = supplied['b'] or Decimal('0.00')
        litres = supplied['l'] or Decimal('0.00')
        return Response({
            'buyer': {
                'id': buyer.id, 'name': buyer.name, 'contact_person': buyer.contact_person,
                'phone': buyer.phone, 'email': buyer.email, 'address': buyer.address,
                'is_active': buyer.is_active,
            },
            'summary': {
                'total_supplied_litres': f'{litres:.2f}',
                'total_billed': f'{billed:.2f}',
                'total_paid': f'{paid:.2f}',
                'outstanding_balance': f'{billed - paid:.2f}',
                'currency': 'INR',
            },
        })


class _DateRangedPortalList(PortalBaseView, ListAPIView):
    date_field = ''
    filter_backends: list = []

    def get_queryset(self):
        buyer = get_linked_buyer(self.request.user)
        qs = self.model.objects.filter(buyer=buyer)
        date_from, date_to = parse_date_range(self.request.query_params)
        if date_from:
            qs = qs.filter(**{f'{self.date_field}__gte': date_from})
        if date_to:
            qs = qs.filter(**{f'{self.date_field}__lte': date_to})
        return qs


class PortalSupplyListView(_DateRangedPortalList):
    """GET /api/portal/supplies/?date_from=&date_to= - this buyer's dispatches, newest first."""
    model = SupplyRecord
    date_field = 'supply_date'
    serializer_class = PortalSupplySerializer

    def get_queryset(self):
        return super().get_queryset().order_by('-supply_date', '-id')


class PortalPaymentListView(_DateRangedPortalList):
    """GET /api/portal/payments/?date_from=&date_to= - this buyer's payments, newest first."""
    model = Payment
    date_field = 'payment_date'
    serializer_class = PortalPaymentSerializer

    def get_queryset(self):
        return super().get_queryset().order_by('-payment_date', '-id')
