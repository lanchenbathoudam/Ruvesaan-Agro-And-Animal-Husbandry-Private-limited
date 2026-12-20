"""Phase 2: session locking, audit diffs, validation, frozen rates and DB constraints."""
from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.cows.models import Cow
from apps.finance.models import Payment
from apps.production.models import MilkCollection, MilkRecord
from apps.supply.models import Buyer, MilkRate, SupplyRecord


def api(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


class Base(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        self.admin = User.objects.create_user(username='adm', password='Password123!', role='ADMIN')
        self.recorder = User.objects.create_user(username='rec', password='Password123!', role='RECORDER')
        self.cow = Cow.objects.create(cow_code='COW-001', display_name='Lakshmi')
        self.buyer = Buyer.objects.create(name='Apex Dairy')
        self.rate = MilkRate.objects.create(rate_per_litre=Decimal('40.00'), effective_from=self.today - timedelta(days=100))
        self.a, self.r = api(self.admin), api(self.recorder)


class SessionLockTests(Base):
    def setUp(self):
        super().setUp()
        self.col = MilkCollection.objects.create(collection_date=self.today, session='MORNING')
        self.rec = MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING',
                                             quantity_litres=Decimal('10.00'), collection=self.col)
        self.col.status = 'LOCKED'
        self.col.save()

    def test_recorder_can_lock_and_it_is_audited(self):
        col = MilkCollection.objects.create(collection_date=self.today, session='EVENING')
        res = self.r.post(f'/api/production/collections/{col.id}/lock/')
        self.assertEqual(res.status_code, 200)
        col.refresh_from_db()
        self.assertEqual(col.status, 'LOCKED')
        log = AuditLog.objects.get(entity_name='MilkCollection', record_id=str(col.id), action='STATUS_CHANGE')
        self.assertEqual(log.change_summary['changes']['status'], {'old': 'COMPLETED', 'new': 'LOCKED'})

    def test_update_delete_create_blocked_with_403(self):
        url = f'/api/production/records/{self.rec.id}/'
        self.assertEqual(self.a.patch(url, {'quantity_litres': '12.00'}, format='json').status_code, 403)
        self.assertEqual(self.a.delete(url).status_code, 403)
        other = Cow.objects.create(cow_code='COW-002', display_name='Gauri')
        res = self.a.post('/api/production/records/', {'cow': other.id, 'production_date': str(self.today),
                                                       'session': 'MORNING', 'quantity_litres': '5.00'}, format='json')
        self.assertEqual(res.status_code, 403)
        self.rec.refresh_from_db()
        self.assertEqual(self.rec.quantity_litres, Decimal('10.00'))
        self.assertEqual(MilkRecord.objects.count(), 1)

    def test_moving_a_record_into_a_locked_session_is_blocked(self):
        other = Cow.objects.create(cow_code='COW-003', display_name='Radha')
        free = MilkRecord.objects.create(cow=other, production_date=self.today, session='EVENING',
                                         quantity_litres=Decimal('4.00'))
        res = self.a.patch(f'/api/production/records/{free.id}/', {'session': 'MORNING'}, format='json')
        self.assertEqual(res.status_code, 403)
        free.refresh_from_db()
        self.assertEqual(free.session, 'EVENING')

    def test_batch_and_set_total_blocked(self):
        body = {'production_date': str(self.today), 'session': 'MORNING',
                'entries': [{'cow_id': self.cow.id, 'quantity_litres': '9.00'}]}
        self.assertEqual(self.a.post('/api/production/records/batch-session/', body, format='json').status_code, 403)
        res = self.a.post('/api/production/collections/set-total/', {
            'collection_date': str(self.today), 'session': 'MORNING', 'measured_total_litres': '50.00'}, format='json')
        self.assertEqual(res.status_code, 403)
        self.rec.refresh_from_db()
        self.assertEqual(self.rec.quantity_litres, Decimal('10.00'))

    def test_locked_collection_cannot_be_edited_or_deleted_and_status_is_not_writable(self):
        url = f'/api/production/collections/{self.col.id}/'
        self.assertEqual(self.a.patch(url, {'notes': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.a.delete(url).status_code, 403)
        open_col = MilkCollection.objects.create(collection_date=self.today, session='EVENING')
        self.a.patch(f'/api/production/collections/{open_col.id}/', {'status': 'LOCKED'}, format='json')
        open_col.refresh_from_db()
        self.assertEqual(open_col.status, 'COMPLETED')

    def test_other_sessions_stay_editable(self):
        ev = MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='EVENING',
                                       quantity_litres=Decimal('4.00'))
        res = self.a.patch(f'/api/production/records/{ev.id}/', {'quantity_litres': '5.00'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_unlock_is_admin_only_needs_reason_and_is_audited(self):
        url = f'/api/production/collections/{self.col.id}/unlock/'
        self.assertEqual(self.r.post(url, {'reason': 'fixing a typo'}, format='json').status_code, 403)
        self.assertEqual(self.a.post(url, {}, format='json').status_code, 400)
        self.col.refresh_from_db()
        self.assertEqual(self.col.status, 'LOCKED')
        res = self.a.post(url, {'reason': 'Wrong litres entered'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.col.refresh_from_db()
        self.assertEqual(self.col.status, 'COMPLETED')
        log = AuditLog.objects.filter(entity_name='MilkCollection', action='STATUS_CHANGE').latest('id')
        self.assertEqual(log.user, self.admin)
        self.assertEqual(log.change_summary['reason'], 'Wrong litres entered')
        self.assertEqual(log.change_summary['changes']['status'], {'old': 'LOCKED', 'new': 'COMPLETED'})
        # editable again
        self.assertEqual(self.a.patch(f'/api/production/records/{self.rec.id}/',
                                      {'quantity_litres': '11.00'}, format='json').status_code, 200)

    def test_unlock_of_unlocked_session_is_400(self):
        col = MilkCollection.objects.create(collection_date=self.today, session='EVENING')
        res = self.a.post(f'/api/production/collections/{col.id}/unlock/', {'reason': 'no reason needed'}, format='json')
        self.assertEqual(res.status_code, 400)


class AuditDiffTests(Base):
    def _entry(self, entity, pk):
        return AuditLog.objects.filter(entity_name=entity, record_id=str(pk), action='UPDATE').latest('id')

    def test_payment_update_logs_old_and_new(self):
        p = Payment.objects.create(buyer=self.buyer, payment_date=self.today, amount=Decimal('1000.00'), method='CASH')
        res = self.a.patch(f'/api/finance/payments/{p.id}/', {'amount': '1500.00', 'method': 'UPI'}, format='json')
        self.assertEqual(res.status_code, 200)
        ch = self._entry('Payment', p.id).change_summary['changes']
        self.assertEqual(ch['amount'], {'old': '1000.00', 'new': '1500.00'})
        self.assertEqual(ch['method'], {'old': 'CASH', 'new': 'UPI'})
        self.assertNotIn('buyer', ch)

    def test_no_audit_row_when_nothing_changed(self):
        p = Payment.objects.create(buyer=self.buyer, payment_date=self.today, amount=Decimal('1000.00'))
        self.a.patch(f'/api/finance/payments/{p.id}/', {'amount': '1000.00'}, format='json')
        self.assertFalse(AuditLog.objects.filter(entity_name='Payment', action='UPDATE').exists())

    def test_supply_update_logs_quantity_and_total(self):
        res = self.a.post('/api/supply/records/', {'buyer': self.buyer.id, 'supply_date': str(self.today),
                                                   'session': 'MORNING', 'quantity_litres': '100.00'}, format='json')
        self.assertEqual(res.status_code, 201)
        rid = res.data['id']
        self.a.patch(f'/api/supply/records/{rid}/', {'quantity_litres': '120.00'}, format='json')
        ch = self._entry('SupplyRecord', rid).change_summary['changes']
        self.assertEqual(ch['quantity_litres'], {'old': '100.00', 'new': '120.00'})
        self.assertEqual(ch['total_amount'], {'old': '4000.00', 'new': '4800.00'})

    def test_rate_update_and_create_logged(self):
        self.a.patch(f'/api/supply/rates/{self.rate.id}/', {'rate_per_litre': '41.00'}, format='json')
        ch = self._entry('MilkRate', self.rate.id).change_summary['changes']
        self.assertEqual(ch['rate_per_litre'], {'old': '40.00', 'new': '41.00'})
        res = self.a.post('/api/supply/rates/', {'rate_per_litre': '45.00',
                                                 'effective_from': str(self.today + timedelta(days=5))}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(AuditLog.objects.filter(entity_name='MilkRate', record_id=str(res.data['id']), action='CREATE').exists())


class ValidationTests(Base):
    def test_future_payment_rejected(self):
        res = self.a.post('/api/finance/payments/', {'buyer': self.buyer.id, 'amount': '100.00', 'method': 'CASH',
                                                     'payment_date': str(self.today + timedelta(days=1))}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('payment_date', res.data)
        self.assertEqual(Payment.objects.count(), 0)

    def test_today_payment_ok_and_future_edit_rejected(self):
        res = self.a.post('/api/finance/payments/', {'buyer': self.buyer.id, 'amount': '100.00', 'method': 'CASH',
                                                     'payment_date': str(self.today)}, format='json')
        self.assertEqual(res.status_code, 201)
        res = self.a.patch(f"/api/finance/payments/{res.data['id']}/",
                           {'payment_date': str(self.today + timedelta(days=2))}, format='json')
        self.assertEqual(res.status_code, 400)

    @override_settings(DAIRYTRACK_MAX_PAYMENT_AMOUNT='10000.00')
    def test_max_payment_amount(self):
        body = {'buyer': self.buyer.id, 'method': 'CASH', 'payment_date': str(self.today)}
        self.assertEqual(self.a.post('/api/finance/payments/', {**body, 'amount': '10000.01'}, format='json').status_code, 400)
        self.assertEqual(self.a.post('/api/finance/payments/', {**body, 'amount': '10000.00'}, format='json').status_code, 201)

    def test_future_supply_rejected(self):
        res = self.a.post('/api/supply/records/', {'buyer': self.buyer.id, 'session': 'MORNING', 'quantity_litres': '5.00',
                                                   'supply_date': str(self.today + timedelta(days=1))}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('supply_date', res.data)

    def _rate(self, start, end=None, value='50.00'):
        body = {'rate_per_litre': value, 'effective_from': str(start)}
        if end:
            body['effective_to'] = str(end)
        return self.a.post('/api/supply/rates/', body, format='json')

    def test_new_open_rate_closes_previous_open_rate(self):
        start = self.today + timedelta(days=10)
        res = self._rate(start)
        self.assertEqual(res.status_code, 201, res.data)
        self.rate.refresh_from_db()
        self.assertEqual(self.rate.effective_to, start - timedelta(days=1))
        self.assertTrue(AuditLog.objects.filter(entity_name='MilkRate', record_id=str(self.rate.id),
                                                change_summary__event='AUTO_CLOSED_BY_NEW_RATE').exists())

    def test_overlapping_rates_rejected(self):
        self.rate.effective_to = self.today - timedelta(days=50)
        self.rate.save()
        # overlaps the closed rate
        self.assertEqual(self._rate(self.today - timedelta(days=60), self.today - timedelta(days=40)).status_code, 400)
        # starts before the existing open/closed rate and is open ended
        self.assertEqual(self._rate(self.today - timedelta(days=150)).status_code, 400)
        # a clean gap-free follow-on is fine
        self.assertEqual(self._rate(self.today - timedelta(days=49), self.today - timedelta(days=10)).status_code, 201)
        self.assertEqual(MilkRate.objects.count(), 2)

    def test_rate_inside_open_rate_rejected_without_changes(self):
        res = self._rate(self.today - timedelta(days=30), self.today - timedelta(days=20))
        self.assertEqual(res.status_code, 400)
        self.rate.refresh_from_db()
        self.assertIsNone(self.rate.effective_to)

    def test_end_before_start_rejected(self):
        self.assertEqual(self._rate(self.today, self.today - timedelta(days=1)).status_code, 400)

    def test_editing_rate_cannot_create_overlap(self):
        self.rate.effective_to = self.today - timedelta(days=50)
        self.rate.save()
        later = MilkRate.objects.create(rate_per_litre=Decimal('44.00'), effective_from=self.today - timedelta(days=49))
        res = self.a.patch(f'/api/supply/rates/{later.id}/', {'effective_from': str(self.today - timedelta(days=60))}, format='json')
        self.assertEqual(res.status_code, 400)


class FrozenRateTests(Base):
    def setUp(self):
        super().setUp()
        res = self.a.post('/api/supply/records/', {'buyer': self.buyer.id, 'supply_date': str(self.today - timedelta(days=3)),
                                                   'session': 'MORNING', 'quantity_litres': '100.00'}, format='json')
        self.rec_id = res.data['id']
        self.d1 = str(self.today - timedelta(days=10))
        self.d2 = str(self.today)

    def _recalc(self, client=None, **extra):
        body = {'date_from': self.d1, 'date_to': self.d2, **extra}
        return (client or self.a).post('/api/supply/records/recalculate/', body, format='json')

    def test_new_rate_never_changes_past_totals(self):
        res = self.a.post('/api/supply/rates/', {'rate_per_litre': '55.00',
                                                 'effective_from': str(self.today - timedelta(days=1))}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        rec = SupplyRecord.objects.get(pk=self.rec_id)
        self.assertEqual(rec.rate_per_litre_applied, Decimal('40.00'))
        self.assertEqual(rec.total_amount, Decimal('4000.00'))

    def test_editing_rate_row_flags_difference_but_keeps_total(self):
        self.a.patch(f'/api/supply/rates/{self.rate.id}/', {'rate_per_litre': '48.00'}, format='json')
        data = self.a.get(f'/api/supply/records/{self.rec_id}/').data
        self.assertEqual(data['rate_per_litre_applied'], '40.00')
        self.assertEqual(data['rate_per_litre_current'], '48.00')
        self.assertTrue(data['rate_changed_since'])
        self.assertEqual(data['total_amount'], '4000.00')

    def test_recalculate_admin_only(self):
        self.assertEqual(self._recalc(self.r).status_code, 403)

    def test_recalculate_dry_run_default_changes_nothing(self):
        self.a.patch(f'/api/supply/rates/{self.rate.id}/', {'rate_per_litre': '48.00'}, format='json')
        res = self._recalc()
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['dry_run'])
        self.assertEqual(res.data['records_changed'], 1)
        self.assertEqual(res.data['total_difference'], '800.00')
        self.assertEqual(SupplyRecord.objects.get(pk=self.rec_id).total_amount, Decimal('4000.00'))
        self.assertFalse(AuditLog.objects.filter(change_summary__event='ADMIN_RECALCULATION').exists())

    def test_recalculate_applies_and_audits(self):
        self.a.patch(f'/api/supply/rates/{self.rate.id}/', {'rate_per_litre': '48.00'}, format='json')
        self.assertEqual(self._recalc(dry_run=False).status_code, 400)  # reason required
        res = self._recalc(dry_run=False, reason='Contract rate corrected')
        self.assertEqual(res.status_code, 200, res.data)
        rec = SupplyRecord.objects.get(pk=self.rec_id)
        self.assertEqual(rec.rate_per_litre_applied, Decimal('48.00'))
        self.assertEqual(rec.total_amount, Decimal('4800.00'))
        log = AuditLog.objects.get(change_summary__event='ADMIN_RECALCULATION')
        self.assertEqual(log.user, self.admin)
        self.assertEqual(log.change_summary['reason'], 'Contract rate corrected')
        self.assertEqual(log.change_summary['changes']['total_amount'], {'old': '4000.00', 'new': '4800.00'})
        # second run is a no-op
        self.assertEqual(self._recalc(dry_run=False, reason='run it again').data['records_changed'], 0)

    def test_recalculate_requires_valid_range(self):
        r = self.a.post('/api/supply/records/recalculate/', {'date_from': 'garbage', 'date_to': self.d2}, format='json')
        self.assertEqual(r.status_code, 400)
        r = self.a.post('/api/supply/records/recalculate/', {}, format='json')
        self.assertEqual(r.status_code, 400)


class DbConstraintTests(Base):
    def _fails(self, fn):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                fn()

    def test_constraints(self):
        self._fails(lambda: MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING',
                                                      quantity_litres=Decimal('-1.00')))
        self._fails(lambda: MilkRate.objects.create(rate_per_litre=Decimal('0.00'), effective_from=self.today))
        self._fails(lambda: Payment.objects.create(buyer=self.buyer, payment_date=self.today, amount=Decimal('0.00')))
        self._fails(lambda: SupplyRecord.objects.create(buyer=self.buyer, supply_date=self.today, quantity_litres=Decimal('1.00'),
                                                        rate_per_litre_applied=Decimal('0.00'), total_amount=Decimal('0.00')))
        self._fails(lambda: SupplyRecord.objects.create(buyer=self.buyer, supply_date=self.today, quantity_litres=Decimal('-1.00'),
                                                        rate_per_litre_applied=Decimal('40.00'), total_amount=Decimal('0.00')))
        self._fails(lambda: MilkCollection.objects.create(collection_date=self.today, session='MORNING',
                                                          measured_total_litres=Decimal('-5.00')))
        self._fails(lambda: MilkRate.objects.create(rate_per_litre=Decimal('1.00'), effective_from=self.today,
                                                    effective_to=self.today - timedelta(days=1)))

    def test_valid_zero_litres_still_allowed(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres=Decimal('0.00'))


class DataQualityCommandTests(Base):
    def run_cmd(self, *args):
        out = StringIO()
        call_command('check_data_quality', *args, stdout=out)
        return out.getvalue()

    def test_clean_database(self):
        col = MilkCollection.objects.create(collection_date=self.today, session='MORNING')
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING',
                                  quantity_litres=Decimal('5.00'), collection=col)
        self.assertIn('No data-quality problems found.', self.run_cmd())

    def test_reports_problems(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres=Decimal('5.00'))
        SupplyRecord.objects.create(buyer=self.buyer, rate=self.rate, supply_date=self.today, quantity_litres=Decimal('10.00'),
                                    rate_per_litre_applied=Decimal('40.00'), total_amount=Decimal('999.00'))
        Payment.objects.create(buyer=self.buyer, payment_date=self.today + timedelta(days=3), amount=Decimal('10.00'))
        MilkRate.objects.create(rate_per_litre=Decimal('41.00'), effective_from=self.today - timedelta(days=5))  # overlaps open rate
        import json
        data = json.loads(self.run_cmd('--json'))
        codes = {f['code']: f for f in data['findings']}
        for code in ('MILK_RECORD_WITHOUT_COLLECTION', 'MILK_RECORD_WITHOUT_SESSION_ROW', 'SUPPLY_TOTAL_MISMATCH',
                     'FUTURE_DATED_PAYMENT', 'OVERLAPPING_RATES'):
            self.assertIn(code, codes)
        self.assertGreaterEqual(data['errors'], 2)
        with self.assertRaises(SystemExit):
            self.run_cmd('--strict')

    def test_command_is_read_only(self):
        MilkRecord.objects.create(cow=self.cow, production_date=self.today, session='MORNING', quantity_litres=Decimal('5.00'))
        before = (MilkRecord.objects.count(), MilkCollection.objects.count(), AuditLog.objects.count())
        self.run_cmd()
        self.assertEqual(before, (MilkRecord.objects.count(), MilkCollection.objects.count(), AuditLog.objects.count()))


class BatchLinksCollectionTests(Base):
    def test_batch_entries_are_linked_to_their_collection(self):
        body = {'production_date': str(self.today), 'session': 'MORNING',
                'entries': [{'cow_id': self.cow.id, 'quantity_litres': '9.00'}]}
        self.assertEqual(self.a.post('/api/production/records/batch-session/', body, format='json').status_code, 201)
        rec = MilkRecord.objects.get()
        self.assertIsNotNone(rec.collection_id)
        self.assertEqual(rec.collection.collection_date, self.today)
