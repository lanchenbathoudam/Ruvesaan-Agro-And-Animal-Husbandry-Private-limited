from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import PaymentViewSet, FarmExpenseViewSet, ExpectedIncomeViewSet

router = DefaultRouter()
router.register(r'payments', PaymentViewSet, basename='payment')
router.register(r'expenses', FarmExpenseViewSet, basename='farm-expense')
router.register(r'expected-income', ExpectedIncomeViewSet, basename='expected-income')

urlpatterns = [
    path('', include(router.urls)),
]
