from django.urls import path
from .views import (
    ProductionCSVExportView,
    SupplyCSVExportView,
    PeriodicSummaryReportView,
    ProductionPDFReportView,
    ProductionExcelReportView,
)

urlpatterns = [
    path('production/csv/', ProductionCSVExportView.as_view(), name='reports_production_csv'),
    path('supply/csv/', SupplyCSVExportView.as_view(), name='reports_supply_csv'),
    path('summary/', PeriodicSummaryReportView.as_view(), name='reports_summary'),
    path('pdf/', ProductionPDFReportView.as_view(), name='reports_pdf'),
    path('excel/', ProductionExcelReportView.as_view(), name='reports_excel'),
]
