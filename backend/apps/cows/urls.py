from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CowViewSet, HealthEventViewSet, BreedingEventViewSet

router = DefaultRouter()
router.register(r'health-events', HealthEventViewSet, basename='health-event')
router.register(r'breeding-events', BreedingEventViewSet, basename='breeding-event')
router.register(r'', CowViewSet, basename='cow')

urlpatterns = [
    path('', include(router.urls)),
]
