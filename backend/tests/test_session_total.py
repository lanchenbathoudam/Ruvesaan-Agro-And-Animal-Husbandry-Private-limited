"""Whole-herd session total (MilkCollection.measured_total_litres)."""
from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.production.models import MilkCollection


class SessionTotalTests(TestCase):
    URL = '/api/production/collections/set-total/'

    def setUp(self):
        self.recorder = User.objects.create_user(username='rec', password='Password123!', role='RECORDER')
        self.viewer = User.objects.create_user(username='view', password='Password123!', role='VIEWER')
        self.client = APIClient()

    def test_recorder_sets_and_updates_total(self):
        self.client.force_authenticate(self.recorder)
        r = self.client.post(self.URL, {'collection_date': '2026-12-04', 'session': 'MORNING', 'measured_total_litres': '182.50'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Decimal(r.data['measured_total_litres']), Decimal('182.50'))
        r = self.client.post(self.URL, {'collection_date': '2026-12-04', 'session': 'MORNING', 'measured_total_litres': '190'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(MilkCollection.objects.filter(collection_date='2026-12-04', session='MORNING').count(), 1)
        self.assertEqual(MilkCollection.objects.get().measured_total_litres, Decimal('190.00'))

    def test_null_clears_total(self):
        self.client.force_authenticate(self.recorder)
        self.client.post(self.URL, {'collection_date': '2026-12-04', 'session': 'EVENING', 'measured_total_litres': '50'}, format='json')
        r = self.client.post(self.URL, {'collection_date': '2026-12-04', 'session': 'EVENING', 'measured_total_litres': None}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(MilkCollection.objects.get().measured_total_litres)

    def test_negative_rejected_and_viewer_forbidden(self):
        self.client.force_authenticate(self.recorder)
        r = self.client.post(self.URL, {'collection_date': '2026-12-04', 'session': 'MORNING', 'measured_total_litres': '-1'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.client.force_authenticate(self.viewer)
        r = self.client.post(self.URL, {'collection_date': '2026-12-04', 'session': 'MORNING', 'measured_total_litres': '5'}, format='json')
        self.assertEqual(r.status_code, 403)


class EffectiveTotalsTests(TestCase):
    """Whole-herd totals feed analytics/dashboard; per-cow sums are the fallback."""

    def setUp(self):
        from apps.cows.models import Cow
        from apps.production.models import MilkRecord
        from django.utils import timezone
        self.today = timezone.localdate()
        self.user = User.objects.create_user(username='adm', password='Password123!', role='ADMIN')
        cow = Cow.objects.create(cow_code='C1', display_name='One', breed='Jersey', status='ACTIVE', joined_on=self.today)
        MilkRecord.objects.create(cow=cow, production_date=self.today, session='MORNING', quantity_litres=Decimal('10.00'))
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_dashboard_falls_back_then_prefers_total(self):
        r = self.client.get('/api/analytics/dashboard/')
        self.assertEqual(Decimal(r.data['production']['today_morning_litres']), Decimal('10.00'))
        self.client.post('/api/production/collections/set-total/',
                         {'collection_date': str(self.today), 'session': 'MORNING', 'measured_total_litres': '150'}, format='json')
        self.client.post('/api/production/collections/set-total/',
                         {'collection_date': str(self.today), 'session': 'EVENING', 'measured_total_litres': '120.5'}, format='json')
        r = self.client.get('/api/analytics/dashboard/')
        self.assertEqual(Decimal(r.data['production']['today_morning_litres']), Decimal('150.00'))
        self.assertEqual(Decimal(r.data['production']['today_evening_litres']), Decimal('120.50'))
        self.assertEqual(Decimal(r.data['production']['today_total_litres']), Decimal('270.50'))

    def test_daily_summary_and_period_analytics_use_total(self):
        self.client.post('/api/production/collections/set-total/',
                         {'collection_date': str(self.today), 'session': 'MORNING', 'measured_total_litres': '150'}, format='json')
        r = self.client.get('/api/production/records/summary/daily/', {'date': str(self.today)})
        self.assertEqual(Decimal(r.data['morning_litres']), Decimal('150.00'))
        self.assertEqual(r.data['missing_morning_cows'], [])
        from apps.analytics.views import build_period_analytics
        out = build_period_analytics('daily', self.today, self.today)
        self.assertEqual(Decimal(str(out['summary']['total_litres'])) if 'summary' in out else Decimal(str(out['total_litres'])), Decimal('150.00'))
