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
