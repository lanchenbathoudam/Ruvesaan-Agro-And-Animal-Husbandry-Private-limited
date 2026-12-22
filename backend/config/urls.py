"""URL configuration for DairyTrack backend."""
from django.conf import settings
from django.contrib import admin
from django.urls import path, include
from django_otp.admin import OTPAdminSite
from rest_framework.decorators import api_view
from rest_framework.response import Response

from config.ops import backup_status, health

admin.site.__class__ = OTPAdminSite


@api_view(['GET'])
def api_root(request):
    """DairyTrack REST API index."""
    return Response({
        "system": "DairyTrack Dairy Farm Production & Management System",
        "version": "1.0.0-phase4",
        "endpoints": {
            "auth": {
                "login": "/api/auth/login/",
                "refresh": "/api/auth/refresh/",
                "logout": "/api/auth/logout/",
                "me": "/api/auth/me/",
            },
            "cows": "/api/cows/",
            "production": {
                "records": "/api/production/records/",
                "collections": "/api/production/collections/",
                "batch_session": "/api/production/records/batch-session/",
                "daily_summary": "/api/production/records/summary/daily/",
            },
            "supply": {
                "buyers": "/api/supply/buyers/",
                "rates": "/api/supply/rates/",
                "records": "/api/supply/records/",
                "reconciliation": "/api/supply/records/reconciliation/",
            },
            "portal": {
                "me": "/api/portal/me/",
                "supplies": "/api/portal/supplies/",
                "payments": "/api/portal/payments/",
            },
            "finance": {
                "payments": "/api/finance/payments/",
                "summary": "/api/finance/payments/summary/",
                "expenses": "/api/finance/expenses/",
            },
            "store": {
                "products": "/api/store/products/",
                "sales": "/api/store/sales/",
                "sales_summary": "/api/store/sales/summary/",
            },
            "analytics": {
                "summary": "/api/analytics/summary/",
                "dashboard": "/api/analytics/dashboard/",
                "daily": "/api/analytics/daily/",
                "monthly": "/api/analytics/monthly/",
                "yearly": "/api/analytics/yearly/",
                "cow_ranking": "/api/analytics/cow-ranking/",
            },
            "reports": {
                "pdf": "/api/reports/pdf/",
                "excel": "/api/reports/excel/",
                "production_csv": "/api/reports/production/csv/",
                "supply_csv": "/api/reports/supply/csv/",
                "summary": "/api/reports/summary/",
            },
            "audit": "/api/audit/",
            "assistant": "/api/assistant/chat/",
        }
    })

urlpatterns = [
    path(settings.ADMIN_URL_PATH, admin.site.urls),
    path('health/', health),
    path('api/ops/backup-status/', backup_status),
    path('api/', api_root, name='api_root'),
    path('api/auth/', include('apps.accounts.urls')),
    path('api/cows/', include('apps.cows.urls')),
    path('api/production/', include('apps.production.urls')),
    path('api/supply/', include('apps.supply.urls')),
    path('api/portal/', include('apps.supply.portal_urls')),
    path('api/finance/', include('apps.finance.urls')),
    path('api/store/', include('apps.store.urls')),
    path('api/analytics/', include('apps.analytics.urls')),
    path('api/reports/', include('apps.reports.urls')),
    path('api/audit/', include('apps.audit.urls')),
    path('api/assistant/', include('apps.assistant.urls')),
]
