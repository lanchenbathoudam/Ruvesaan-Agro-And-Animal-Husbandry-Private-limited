from django.urls import path
from .portal import PortalMeView, PortalPaymentListView, PortalSupplyListView

urlpatterns = [
    path('me/', PortalMeView.as_view(), name='portal_me'),
    path('supplies/', PortalSupplyListView.as_view(), name='portal_supplies'),
    path('payments/', PortalPaymentListView.as_view(), name='portal_payments'),
]
