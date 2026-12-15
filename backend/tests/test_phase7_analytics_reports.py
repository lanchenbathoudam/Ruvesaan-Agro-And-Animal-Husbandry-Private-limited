"""Phase 7 Analytics & Reporting Tests:
Verifies metrics against a known deterministic dataset, period-over-period calculations,
incomplete period detection, permission checks, and PDF/Excel report exports.
"""
import io
from decimal import Decimal
from datetime import date
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from openpyxl import load_workbook

from apps.accounts.models import User
from apps.cows.models import Cow
from apps.production.models import MilkRecord
from apps.supply.models import Buyer, MilkRate, SupplyRecord


class Phase7AnalyticsReportsTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.viewer = User.objects.create_user(username='p7_viewer', password='Password123!', role='VIEWER')
        self.admin = User.objects.create_user(username='p7_admin', password='Password123!', role='ADMIN')

        self.cow1 = Cow.objects.create(cow_code='P7-001', display_name='Lakshmi', status='ACTIVE')
        self.cow2 = Cow.objects.create(cow_code='P7-002', display_name='Gauri', status='ACTIVE')
        self.cow_dry = Cow.objects.create(cow_code='P7-003', display_name='Annapurna', status='DRY')

        # Previous 2-day window: 2026-11-01 .. 2026-11-02 -> Total = 40.00 L
        MilkRecord.objects.create(cow=self.cow1, production_date=date(2026, 11, 1), session='MORNING', quantity_litres=Decimal('10.00'))
        MilkRecord.objects.create(cow=self.cow2, production_date=date(2026, 11, 2), session='EVENING', quantity_litres=Decimal('30.00'))

        # Selected 2-day window: 2026-11-03 .. 2026-11-04
        # Day 1 (Nov 3): cow1 M=15, E=10 (25.00), cow2 M=10, E=5 (15.00) => Day Total = 40.00
        MilkRecord.objects.create(cow=self.cow1, production_date=date(2026, 11, 3), session='MORNING', quantity_litres=Decimal('15.00'))
        MilkRecord.objects.create(cow=self.cow1, production_date=date(2026, 11, 3), session='EVENING', quantity_litres=Decimal('10.00'))
        MilkRecord.objects.create(cow=self.cow2, production_date=date(2026, 11, 3), session='MORNING', quantity_litres=Decimal('10.00'))
        MilkRecord.objects.create(cow=self.cow2, production_date=date(2026, 11, 3), session='EVENING', quantity_litres=Decimal('5.00'))

        # Day 2 (Nov 4): cow1 M=12, E=8 (20.00) => Day Total = 20.00 (no EVENING for cow2 -> incomplete check)
        MilkRecord.objects.create(cow=self.cow1, production_date=date(2026, 11, 4), session='MORNING', quantity_litres=Decimal('12.00'))
        MilkRecord.objects.create(cow=self.cow1, production_date=date(2026, 11, 4), session='EVENING', quantity_litres=Decimal('8.00'))
        # Combined Nov 3..4: Total = 60.00 L; Morning = 37.00 L; Evening = 23.00 L
        # Average per producing cow (2 producing cows) = 30.00 L
        # Period change vs prior window (40.00 L -> 60.00 L) = +50.0%

        buyer = Buyer.objects.create(name='Test Coop')
        rate = MilkRate.objects.create(rate_per_litre=Decimal('40.00'), effective_from=date(2026, 1, 1))
        SupplyRecord.objects.create(
            buyer=buyer,
            rate=rate,
            supply_date=date(2026, 11, 3),
            session='FULL_DAY',
            quantity_litres=Decimal('35.00'),
            rate_per_litre_applied=Decimal('40.00'),
            total_amount=Decimal('1400.00'),
        )

    def test_known_dataset_period_metrics_and_incomplete_detection(self):
        self.assertEqual(
            self.client.get('/api/analytics/summary/?period=daily&date_from=2026-11-03&date_to=2026-11-04').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.client.force_authenticate(user=self.viewer)
        resp = self.client.get('/api/analytics/summary/?period=daily&date_from=2026-11-03&date_to=2026-11-04')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        s = resp.data['summary']
        self.assertEqual(s['total_litres'], '60.00')
        self.assertEqual(s['morning_litres'], '37.00')
        self.assertEqual(s['evening_litres'], '23.00')
        self.assertEqual(s['producing_cows_count'], 2)
        self.assertEqual(s['avg_per_producing_cow'], '30.00')
        self.assertEqual(s['highest_day'], {'date': '2026-11-03', 'total_litres': '40.00'})
        self.assertEqual(s['lowest_day'], {'date': '2026-11-04', 'total_litres': '20.00'})
        self.assertEqual(s['previous_period_litres'], '40.00')
        self.assertEqual(s['period_change_pct'], '50.0')

        # Rankings: cow1 = 45.00 L (rank 1), cow2 = 15.00 L (rank 2)
        self.assertEqual(resp.data['top_performers'][0]['cow_code'], 'P7-001')
        self.assertEqual(resp.data['top_performers'][0]['total_litres'], '45.00')

        # Test explicit missing day detection (2026-11-03..2026-11-05 where Nov 5 has 0 records)
        inc_resp = self.client.get('/api/analytics/summary/?period=daily&date_from=2026-11-03&date_to=2026-11-05')
        self.assertTrue(inc_resp.data['is_incomplete_period'])
        self.assertEqual(inc_resp.data['missing_days_count'], 1)

    def test_pdf_and_excel_exports_require_auth_and_match_filters(self):
        # Unauthenticated blocked
        self.assertEqual(self.client.get('/api/reports/pdf/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get('/api/reports/excel/').status_code, status.HTTP_401_UNAUTHORIZED)

        # Authenticated Viewer can export filtered PDF & Excel
        self.client.force_authenticate(user=self.viewer)

        pdf_resp = self.client.get('/api/reports/pdf/?date_from=2026-11-03&date_to=2026-11-04')
        self.assertEqual(pdf_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_resp['Content-Type'], 'application/pdf')
        self.assertTrue(pdf_resp.content.startswith(b'%PDF'))

        xlsx_resp = self.client.get('/api/reports/excel/?date_from=2026-11-03&date_to=2026-11-04')
        self.assertEqual(xlsx_resp.status_code, status.HTTP_200_OK)
        self.assertIn('spreadsheetml', xlsx_resp['Content-Type'])

        wb = load_workbook(io.BytesIO(xlsx_resp.content))
        self.assertIn('Summary', wb.sheetnames)
        self.assertIn('Cow Performance', wb.sheetnames)
        self.assertIn('Production Records', wb.sheetnames)
        self.assertIn('Wholesale Supply', wb.sheetnames)

        # Verify exact KPI metric inside Excel matches screen API (60.00 L total)
        ws_sum = wb['Summary']
        rows = {row[0]: row[1] for row in ws_sum.iter_rows(values_only=True) if row[0]}
        self.assertEqual(rows['Total Produced (L)'], 60.0)
        self.assertEqual(rows['Average per Producing Cow (L)'], 30.0)
