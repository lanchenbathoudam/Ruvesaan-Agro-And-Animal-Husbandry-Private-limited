"""Phase 1 critical fixes: IST dates, audited deletes, clean 400s, batch validation, reconciliation, rates."""
from datetime import datetime, timedelta, timezone as dt_timezone
from decimal import Decimal
from unittest import mock

from django.conf import settings
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.cows.models import Cow
from apps.finance.models import Payment
from apps.production.models import MilkCollection, MilkRecord
from apps.supply.models import Buyer, MilkRate, SupplyRecord


class Phase1Base(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user('p1admin', password='Str0ng-pass-123', role='ADMIN')
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        self.cow = Cow.objects.create(cow_code='P1-001', display_name='Lakshmi', status='ACTIVE')
        self.today = timezone.localdate()

    def batch(self, entries, **extra):
        body = {'production_date': str(self.today), 'session': 'MORNING', 'entries': entries}
        body.update(extra)
        return self.client.post('/api/production/records/batch-session/', body, format='json')


class TimeZoneTests(Phase1Base):
    # 23:30 UTC on 19 Dec is 05:00 IST on 20 Dec: exactly when morning milking happens.
    EARLY_IST = datetime(2026, 12, 19, 23, 30, tzinfo=dt_timezone.utc)

    def test_setting_is_india(self):
        self.assertEqual(settings.TIME_ZONE, 'Asia/Kolkata')

    def test_localdate_is_ist_day_at_5am(self):
        with mock.patch('django.utils.timezone.now', return_value=self.EARLY_IST):
            self.assertEqual(timezone.localdate().isoformat(), '2026-12-20')

    def test_daily_summary_defaults_to_ist_today(self):
        with mock.patch('django.utils.timezone.now', return_value=self.EARLY_IST):
            res = self.client.get('/api/production/records/summary/daily/')
        self.assertEqual(res.json()['date'], '2026-12-20')

    def test_model_date_defaults_use_local_day(self):
        with mock.patch('django.utils.timezone.now', return_value=self.EARLY_IST):
            self.assertEqual(MilkRecord._meta.get_field('production_date').get_default().isoformat(), '2026-12-20')
            self.assertEqual(MilkCollection._meta.get_field('collection_date').get_default().isoformat(), '2026-12-20')


class AuditedDeleteTests(Phase1Base):
    def _deleted_log(self, entity):
        return AuditLog.objects.filter(entity_name=entity, action='DELETE')

    def test_milk_record_delete_is_audited(self):
        rec = MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres='6.50')
        self.assertEqual(self.client.delete(f'/api/production/records/{rec.id}/').status_code, 204)
        log = self._deleted_log('MilkRecord').get()
        self.assertEqual(log.record_id, str(rec.id))
        self.assertEqual(log.change_summary['quantity_litres'], '6.50')

    def test_supply_delete_is_audited(self):
        buyer = Buyer.objects.create(name='Dairy Co')
        MilkRate.objects.create(rate_per_litre='40.00', effective_from=self.today - timedelta(days=30))
        sid = self.client.post('/api/supply/records/', {
            'buyer': buyer.id, 'supply_date': str(self.today), 'session': 'FULL_DAY', 'quantity_litres': '10'
        }, format='json').json()['id']
        self.assertEqual(self.client.delete(f'/api/supply/records/{sid}/').status_code, 204)
        self.assertEqual(self._deleted_log('SupplyRecord').get().change_summary['total_amount'], '400.00')

    def test_payment_delete_is_audited(self):
        buyer = Buyer.objects.create(name='Dairy Co')
        p = Payment.objects.create(buyer=buyer, payment_date=self.today, amount='500.00', method='CASH')
        self.assertEqual(self.client.delete(f'/api/finance/payments/{p.id}/').status_code, 204)
        self.assertEqual(self._deleted_log('Payment').get().change_summary['amount'], '500.00')

    def test_cow_without_records_delete_is_audited(self):
        self.assertEqual(self.client.delete(f'/api/cows/{self.cow.id}/').status_code, 204)
        self.assertEqual(self._deleted_log('Cow').get().change_summary['cow_code'], 'P1-001')

    def test_cow_with_records_cannot_be_deleted(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres='6.50')
        res = self.client.delete(f'/api/cows/{self.cow.id}/')
        self.assertEqual(res.status_code, 409)
        self.assertIn('Inactive', res.json()['detail'])
        self.assertTrue(Cow.objects.filter(id=self.cow.id).exists())
        self.assertEqual(MilkRecord.objects.count(), 1)
        self.assertFalse(self._deleted_log('Cow').exists())

    def test_buyer_with_supply_cannot_be_deleted(self):
        buyer = Buyer.objects.create(name='Dairy Co')
        SupplyRecord.objects.create(buyer=buyer, supply_date=self.today, quantity_litres='5', rate_per_litre_applied='40', total_amount='200')
        self.assertEqual(self.client.delete(f'/api/supply/buyers/{buyer.id}/').status_code, 409)
        self.assertTrue(Buyer.objects.filter(id=buyer.id).exists())


class DateValidationTests(Phase1Base):
    def test_cow_history_bad_date_is_400(self):
        res = self.client.get(f'/api/cows/{self.cow.id}/history/?date_from=garbage')
        self.assertEqual(res.status_code, 400)
        self.assertIn('date_from', res.json())

    def test_cow_history_reversed_range_is_400(self):
        res = self.client.get(f'/api/cows/{self.cow.id}/history/?date_from=2026-12-10&date_to=2026-12-01')
        self.assertEqual(res.status_code, 400)

    def test_cow_history_valid_dates_ok(self):
        self.assertEqual(self.client.get(f'/api/cows/{self.cow.id}/history/?date_from=2026-12-01').status_code, 200)

    def test_reconciliation_bad_dates_are_400(self):
        for qs in ('date=garbage', 'date_from=2026-13-45&date_to=2026-12-01', 'date_from=2026-12-01'):
            self.assertEqual(self.client.get(f'/api/supply/records/reconciliation/?{qs}').status_code, 400, qs)

    def test_payment_summary_bad_buyer_is_400(self):
        self.assertEqual(self.client.get('/api/finance/payments/summary/?buyer=abc').status_code, 400)


class BatchEntryTests(Phase1Base):
    def test_unknown_cow_rejected_and_nothing_saved(self):
        res = self.batch([{'cow_id': 99999, 'quantity_litres': '5'}, {'cow_id': self.cow.id, 'quantity_litres': '5'}])
        self.assertEqual(res.status_code, 400)
        self.assertIn('Unknown cow', str(res.json()))
        self.assertEqual(MilkRecord.objects.count(), 0)
        self.assertEqual(MilkCollection.objects.count(), 0)

    def test_duplicate_cow_rejected(self):
        res = self.batch([{'cow_id': self.cow.id, 'quantity_litres': '5'}, {'cow_id': self.cow.id, 'quantity_litres': '7'}])
        self.assertEqual(res.status_code, 400)
        self.assertIn('more than once', str(res.json()))
        self.assertEqual(MilkRecord.objects.count(), 0)

    def test_inactive_cow_rejected(self):
        sold = Cow.objects.create(cow_code='P1-002', display_name='Sold', status='INACTIVE')
        res = self.batch([{'cow_id': sold.id, 'quantity_litres': '5'}])
        self.assertEqual(res.status_code, 400)
        self.assertIn('P1-002', str(res.json()))

    def test_empty_entries_rejected(self):
        self.assertEqual(self.batch([]).status_code, 400)

    def test_future_date_rejected(self):
        res = self.batch([{'cow_id': self.cow.id, 'quantity_litres': '5'}], production_date=str(self.today + timedelta(days=1)))
        self.assertEqual(res.status_code, 400)
        self.assertIn('production_date', res.json())

    def test_valid_batch_and_resubmit_updates(self):
        res = self.batch([{'cow_id': self.cow.id, 'quantity_litres': '5.5'}])
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['total_litres'], '5.50')
        self.assertEqual(self.batch([{'cow_id': self.cow.id, 'quantity_litres': '6'}]).status_code, 201)
        self.assertEqual(MilkRecord.objects.get().quantity_litres, Decimal('6.00'))

    def test_dry_and_sick_cows_still_allowed(self):
        sick = Cow.objects.create(cow_code='P1-003', display_name='Sick', status='SICK')
        self.assertEqual(self.batch([{'cow_id': sick.id, 'quantity_litres': '0'}]).status_code, 201)


class ReconciliationTests(Phase1Base):
    def _supply(self, litres, day=None):
        buyer, _ = Buyer.objects.get_or_create(name='Dairy Co')
        SupplyRecord.objects.create(buyer=buyer, supply_date=day or self.today, quantity_litres=litres,
                                    rate_per_litre_applied='40', total_amount='1')

    def test_over_supply_has_negative_variance(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres='10.00')
        self._supply('25.00')
        data = self.client.get(f'/api/supply/records/reconciliation/?date={self.today}').json()
        self.assertEqual(data['variance_litres'], '-15.00')
        self.assertEqual(data['retained_litres'], '0.00')
        self.assertEqual(data['reconciliation_status'], 'OVER_SUPPLY_WARNING')

    def test_balanced_with_positive_variance(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres='30.00')
        self._supply('25.00')
        data = self.client.get(f'/api/supply/records/reconciliation/?date={self.today}').json()
        self.assertEqual((data['variance_litres'], data['retained_litres'], data['reconciliation_status']),
                         ('5.00', '5.00', 'BALANCED'))

    def test_measured_herd_total_wins_like_dashboard(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres='10.00')
        MilkCollection.objects.create(collection_date=self.today, session='MORNING', measured_total_litres='40.00')
        data = self.client.get(f'/api/supply/records/reconciliation/?date={self.today}').json()
        self.assertEqual(data['produced_litres'], '40.00')

    def test_default_range_is_last_30_days(self):
        old = self.today - timedelta(days=60)
        MilkRecord.objects.create(cow=self.cow, production_date=old, session='MORNING', quantity_litres='99.00')
        data = self.client.get('/api/supply/records/reconciliation/').json()
        self.assertTrue(data['filter_applied']['defaulted_to_last_30_days'])
        self.assertEqual(data['produced_litres'], '0.00')


class MilkRateRequiredTests(Phase1Base):
    def test_supply_without_rate_is_rejected(self):
        buyer = Buyer.objects.create(name='Dairy Co')
        res = self.client.post('/api/supply/records/', {
            'buyer': buyer.id, 'supply_date': str(self.today), 'session': 'FULL_DAY', 'quantity_litres': '10'
        }, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('rate', res.json())
        self.assertEqual(SupplyRecord.objects.count(), 0)

    def test_current_rate_reports_not_configured(self):
        data = self.client.get('/api/supply/rates/current/').json()
        self.assertFalse(data['is_configured'])
        self.assertEqual(data['rate_per_litre'], '0.00')

    def test_supply_with_rate_works(self):
        buyer = Buyer.objects.create(name='Dairy Co')
        MilkRate.objects.create(rate_per_litre='40.00', effective_from=self.today - timedelta(days=5))
        res = self.client.post('/api/supply/records/', {
            'buyer': buyer.id, 'supply_date': str(self.today), 'session': 'FULL_DAY', 'quantity_litres': '10'
        }, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['total_amount'], '400.00')
