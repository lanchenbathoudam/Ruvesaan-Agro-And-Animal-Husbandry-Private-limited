from django.urls import path
from .views import (
    DailyAnalyticsView,
    MonthlyAnalyticsView,
    YearlyAnalyticsView,
    PeriodSummaryAnalyticsView,
    CowRankingView,
    DashboardSummaryView,
)

urlpatterns = [
    path('summary/', PeriodSummaryAnalyticsView.as_view(), name='analytics_summary'),
    path('daily/', DailyAnalyticsView.as_view(), name='analytics_daily'),
    path('monthly/', MonthlyAnalyticsView.as_view(), name='analytics_monthly'),
    path('yearly/', YearlyAnalyticsView.as_view(), name='analytics_yearly'),
    path('cow-ranking/', CowRankingView.as_view(), name='analytics_cow_ranking'),
    path('dashboard/', DashboardSummaryView.as_view(), name='analytics_dashboard'),
]
