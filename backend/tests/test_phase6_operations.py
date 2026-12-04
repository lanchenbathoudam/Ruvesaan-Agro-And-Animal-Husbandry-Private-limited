"""Phase 6 Operations Unit Tests:
- Zero-litre vs missing record distinction
- Configurable yield limits
- Duplicate record prevention
- Authorized record correction with audit diff
- Cow-level history with date-range filtering
"""
from decimal import Decimal
from datetime import date, timedelta
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework import status

from apps.accounts.models import User
from apps.cows.models import Cow
from apps.production.models import MilkRecord
from apps.audit.models import AuditLog


class Phase6OperationsTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(username='p6_admin', password='Password123!', role='ADMIN')
        self.recorder = User.objects.create_user(username='p6_recorder', password='Password123!', role='RECORDER')
        self.viewer = User.objects.create_user(username='p6_viewer', password='Password123!', role='VIEWER')

        self.cow1 = Cow.objects.create(cow_code='P6-001', display_name='Kamdhenu', status='ACTIVE')
        self.cow2 = Cow.objects.create(cow_code='P6-002', display_name='Gauri', status='ACTIVE')
        self.cow_dry = Cow.objects.create(cow_code='P6-003', display_name='DryCow', status='DRY')

    def test_zero_litre_distinct_from_missing_record(self):
        self.client.force_authenticate(user=self.recorder)
        target = date(2026, 12, 4)
        # cow1 explicitly logged as 0.00 L; cow2 is missing! cow_dry should NOT appear in missing active cows.
        MilkRecord.objects.create(
            cow=self.cow1,
            production_date=target,
            session='MORNING',
            quantity_litres=Decimal('0.00'),
        )

        resp = self.client.get(f'/api/production/records/summary/daily/?date={target.isoformat()}')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['morning_litres'], '0.00')
        self.assertEqual(resp.data['active_cows'], 2)
        self.assertEqual(resp.data['producing_cows'], 1)
        self.assertEqual(resp.data['missing_entries'], 1)
        missing_morning_codes = [c['cow_code'] for c in resp.data['missing_morning_cows']]
        self.assertEqual(missing_morning_codes, ['P6-002'])

    def test_duplicate_record_prevented_via_api(self):
        self.client.force_authenticate(user=self.recorder)
        target = date(2026, 12, 4).isoformat()
        payload = {
            'cow': self.cow1.id,
            'production_date': target,
            'session': 'MORNING',
            'quantity_litres': '11.50',
        }
        r1 = self.client.post('/api/production/records/', payload, format='json')
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)

        r2 = self.client.post('/api/production/records/', payload, format='json')
        self.assertEqual(r2.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(DAIRYTRACK_MAX_SESSION_LITRES='30.00')
    def test_configurable_session_limit_enforced(self):
        self.client.force_authenticate(user=self.recorder)
        limits_resp = self.client.get('/api/production/records/limits/')
        self.assertEqual(limits_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(limits_resp.data['max_session_litres'], '30.00')

        resp = self.client.post('/api/production/records/', {
            'cow': self.cow1.id,
            'production_date': date(2026, 12, 4).isoformat(),
            'session': 'EVENING',
            'quantity_litres': '35.00',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_authorized_correction_logs_audit_diff_and_blocks_viewer(self):
        rec = MilkRecord.objects.create(
            cow=self.cow1,
            production_date=date(2026, 12, 4),
            session='MORNING',
            quantity_litres=Decimal('10.00'),
        )

        # Viewer must not be allowed to correct historical record
        self.client.force_authenticate(user=self.viewer)
        r_viewer = self.client.patch(
            f'/api/production/records/{rec.id}/',
            {'quantity_litres': '12.50', 'notes': 'Unauthorized edit'},
            format='json',
        )
        self.assertEqual(r_viewer.status_code, status.HTTP_403_FORBIDDEN)

        # Recorder / Admin correction succeeds and stores previous -> new in AuditLog
        self.client.force_authenticate(user=self.recorder)
        r_rec = self.client.patch(
            f'/api/production/records/{rec.id}/',
            {'quantity_litres': '12.50', 'notes': 'Scale re-calibration correction'},
            format='json',
        )
        self.assertEqual(r_rec.status_code, status.HTTP_200_OK)
        self.assertEqual(r_rec.data['quantity_litres'], '12.50')

        audit = AuditLog.objects.filter(entity_name='MilkRecord', record_id=str(rec.id), action='UPDATE').first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.change_summary['previous_litres'], '10.00')
        self.assertEqual(audit.change_summary['new_litres'], '12.50')
        self.assertEqual(audit.change_summary['new_notes'], 'Scale re-calibration correction')

    def test_cow_history_date_range_retrieval(self):
        self.client.force_authenticate(user=self.viewer)
        d1 = date(2026, 12, 1)
        d2 = date(2026, 12, 2)
        d3 = date(2026, 12, 3)
        MilkRecord.objects.create(cow=self.cow1, production_date=d1, session='MORNING', quantity_litres=Decimal('9.00'))
        MilkRecord.objects.create(cow=self.cow1, production_date=d2, session='MORNING', quantity_litres=Decimal('10.00'))
        MilkRecord.objects.create(cow=self.cow1, production_date=d3, session='MORNING', quantity_litres=Decimal('11.00'))

        resp = self.client.get(f'/api/cows/{self.cow1.id}/history/?date_from=2026-12-02&date_to=2026-12-03')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 2)
        dates_returned = [item['production_date'] for item in resp.data]
        self.assertEqual(dates_returned, ['2026-12-03', '2026-12-02'])
