from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CatalogueView, ProductViewSet, SaleViewSet

router = DefaultRouter()
router.register(r'products', ProductViewSet, basename='store-product')
router.register(r'sales', SaleViewSet, basename='store-sale')

urlpatterns = [
    path('catalogue/', CatalogueView.as_view(), name='store-catalogue'),
    path('', include(router.urls)),
]
