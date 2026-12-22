"""Phase 3.5: buyer portal - a buyer sees only their own supplies, payments and balance."""
from datetime import date
from decimal import Decimal

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.finance.models import Payment
from apps.supply.models import Buyer, MilkRate, SupplyRecord

PW = 'Str0ng!Pass-2026'


def api(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


def supply(buyer, rate, day, litres, note=''):
    return SupplyRecord.objects.create(
        buyer=buyer, rate=rate, supply_date=day, session='FULL_DAY', quantity_litres=Decimal(litres),
        rate_per_litre_applied=rate.rate_per_litre, total_amount=Decimal(litres) * rate.rate_per_litre, notes=note)


class BuyerPortalTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user('boss', password=PW, role='ADMIN')
        self.rec = User.objects.create_user('rec', password=PW, role='RECORDER')
        self.viewer = User.objects.create_user('view', password=PW, role='VIEWER')
        self.bob_u = User.objects.create_user('bob', password=PW, role='BUYER')
        self.amy_u = User.objects.create_user('amy', password=PW, role='BUYER')
        self.nobody_u = User.objects.create_user('nobody', password=PW, role='BUYER')
        self.bob = Buyer.objects.create(name='Bob Dairy', user=self.bob_u, phone='111')
        self.amy = Buyer.objects.create(name='Amy Dairy', user=self.amy_u)
        self.unlinked = Buyer.objects.create(name='Walk-in')
        rate = MilkRate.objects.create(rate_per_litre=Decimal('40.00'), effective_from=date(2026, 1, 1))
        supply(self.bob, rate, date(2026, 12, 1), '10.00', note='internal: late tanker')
        supply(self.bob, rate, date(2026, 12, 2), '5.00')
        supply(self.amy, rate, date(2026, 12, 1), '99.00')
        Payment.objects.create(buyer=self.bob, payment_date=date(2026, 12, 3), amount=Decimal('100.00'),
                               reference_no='UTR1', notes='internal: chased twice')
        Payment.objects.create(buyer=self.amy, payment_date=date(2026, 12, 3), amount=Decimal('3000.00'))

    # -- isolation
    def test_buyer_sees_only_own_data(self):
        c = api(self.bob_u)
        me = c.get('/api/portal/me/').json()
        self.assertEqual(me['buyer']['name'], 'Bob Dairy')
        self.assertEqual(me['summary'], {
            'total_supplied_litres': '15.00', 'total_billed': '600.00', 'total_paid': '100.00',
            'outstanding_balance': '500.00', 'currency': 'INR'})
        sup = c.get('/api/portal/supplies/').json()
        self.assertEqual(sup['count'], 2)
        self.assertEqual({r['quantity_litres'] for r in sup['results']}, {'10.00', '5.00'})
        pay = c.get('/api/portal/payments/').json()
        self.assertEqual([p['amount'] for p in pay['results']], ['100.00'])
        # the other buyer gets a different, equally private view
        self.assertEqual(api(self.amy_u).get('/api/portal/me/').json()['summary']['total_billed'], '3960.00')

    def test_no_internal_fields_leak(self):
        c = api(self.bob_u)
        row = c.get('/api/portal/supplies/').json()['results'][0]
        self.assertEqual(set(row), {'id', 'supply_date', 'session', 'session_label', 'quantity_litres',
                                    'rate_per_litre_applied', 'total_amount'})
        pay = c.get('/api/portal/payments/').json()['results'][0]
        self.assertNotIn('notes', pay)
        self.assertNotIn('buyer', pay)

    def test_buyer_id_in_query_string_is_ignored(self):
        res = api(self.bob_u).get(f'/api/portal/supplies/?buyer={self.amy.pk}')
        self.assertEqual(res.json()['count'], 2)

    def test_date_filter_and_bad_date(self):
        c = api(self.bob_u)
        self.assertEqual(c.get('/api/portal/supplies/?date_from=2026-12-02').json()['count'], 1)
        self.assertEqual(c.get('/api/portal/supplies/?date_from=garbage').status_code, 400)

    # -- access control
    def test_other_roles_and_anonymous_are_refused(self):
        for u in (self.admin, self.rec, self.viewer):
            for path in ('me', 'supplies', 'payments'):
                self.assertEqual(api(u).get(f'/api/portal/{path}/').status_code, 403, (u.username, path))
        self.assertEqual(api().get('/api/portal/me/').status_code, 401)

    def test_unlinked_buyer_account_gets_404_with_message(self):
        for path in ('me', 'supplies', 'payments'):
            res = api(self.nobody_u).get(f'/api/portal/{path}/')
            self.assertEqual(res.status_code, 404)
            self.assertIn('not linked', res.json()['detail'])

    def test_portal_is_read_only(self):
        c = api(self.bob_u)
        for path in ('me', 'supplies', 'payments'):
            self.assertEqual(c.post(f'/api/portal/{path}/', {}, format='json').status_code, 405)
            self.assertEqual(c.delete(f'/api/portal/{path}/').status_code, 405)

    def test_buyer_cannot_use_farm_apis(self):
        c = api(self.bob_u)
        for path in ('/api/supply/records/', '/api/finance/payments/', '/api/supply/buyers/',
                     '/api/finance/payments/summary/', '/api/auth/users/'):
            self.assertEqual(c.get(path).status_code, 403, path)

    def test_role_change_ends_portal_access(self):
        self.bob_u.role = 'VIEWER'
        self.bob_u.save()
        self.assertEqual(api(self.bob_u).get('/api/portal/me/').status_code, 403)


class BuyerLinkTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user('boss', password=PW, role='ADMIN')
        self.rec = User.objects.create_user('rec', password=PW, role='RECORDER')
        self.buyer_u = User.objects.create_user('bob', password=PW, role='BUYER')
        self.buyer = Buyer.objects.create(name='Bob Dairy')
        self.other = Buyer.objects.create(name='Other')
        self.url = f'/api/supply/buyers/{self.buyer.pk}/link-user/'

    def test_admin_links_and_audit_is_written(self):
        res = api(self.admin).post(self.url, {'user': self.buyer_u.pk}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['linked_username'], 'bob')
        self.buyer.refresh_from_db()
        self.assertEqual(self.buyer.user_id, self.buyer_u.pk)
        log = AuditLog.objects.filter(entity_name='Buyer', record_id=str(self.buyer.pk)).latest('id')
        self.assertEqual(log.change_summary['event'], 'PORTAL_USER_LINKED')
        self.assertEqual(api(self.buyer_u).get('/api/portal/me/').status_code, 200)

    def test_only_admin_can_link_or_unlink(self):
        self.assertEqual(api(self.rec).post(self.url, {'user': self.buyer_u.pk}, format='json').status_code, 403)
        self.buyer.user = self.buyer_u
        self.buyer.save()
        self.assertEqual(api(self.rec).post(f'/api/supply/buyers/{self.buyer.pk}/unlink-user/').status_code, 403)
        self.buyer.refresh_from_db()
        self.assertEqual(self.buyer.user_id, self.buyer_u.pk)

    def test_recorder_cannot_set_user_through_normal_update(self):
        res = api(self.rec).patch(f'/api/supply/buyers/{self.buyer.pk}/', {'user': self.buyer_u.pk}, format='json')
        self.assertEqual(res.status_code, 200)
        self.buyer.refresh_from_db()
        self.assertIsNone(self.buyer.user_id)

    def test_link_validation(self):
        a = api(self.admin)
        staff = User.objects.create_user('staff', password=PW, role='RECORDER')
        self.assertEqual(a.post(self.url, {'user': staff.pk}, format='json').status_code, 400)  # not a BUYER
        self.assertEqual(a.post(self.url, {'user': 99999}, format='json').status_code, 400)
        self.assertEqual(a.post(self.url, {'user': 'x'}, format='json').status_code, 400)
        self.assertEqual(a.post(self.url, {}, format='json').status_code, 400)
        self.buyer_u.is_active = False
        self.buyer_u.save()
        self.assertEqual(a.post(self.url, {'user': self.buyer_u.pk}, format='json').status_code, 400)

    def test_account_cannot_be_shared_between_buyers(self):
        a = api(self.admin)
        self.assertEqual(a.post(self.url, {'user': self.buyer_u.pk}, format='json').status_code, 200)
        res = a.post(f'/api/supply/buyers/{self.other.pk}/link-user/', {'user': self.buyer_u.pk}, format='json')
        self.assertEqual(res.status_code, 400)
        # and a linked buyer must be unlinked before it can switch accounts
        second = User.objects.create_user('bob2', password=PW, role='BUYER')
        self.assertEqual(a.post(self.url, {'user': second.pk}, format='json').status_code, 400)

    def test_unlink_removes_access_and_keeps_account(self):
        a = api(self.admin)
        a.post(self.url, {'user': self.buyer_u.pk}, format='json')
        res = a.post(f'/api/supply/buyers/{self.buyer.pk}/unlink-user/')
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(res.json()['linked_user_id'])
        self.assertTrue(User.objects.filter(pk=self.buyer_u.pk).exists())
        self.assertEqual(api(self.buyer_u).get('/api/portal/me/').status_code, 404)
        self.assertEqual(
            AuditLog.objects.filter(entity_name='Buyer', record_id=str(self.buyer.pk)).latest('id').change_summary['event'],
            'PORTAL_USER_UNLINKED')
        self.assertEqual(a.post(f'/api/supply/buyers/{self.buyer.pk}/unlink-user/').status_code, 400)

    def test_deleting_the_user_unlinks_instead_of_deleting_the_buyer(self):
        self.buyer.user = self.buyer_u
        self.buyer.save()
        self.buyer_u.delete()
        self.buyer.refresh_from_db()
        self.assertIsNone(self.buyer.user_id)
