"""Phase 3.3: email verification for public self-registration."""
import re
from datetime import timedelta
from unittest import mock

from django.core import mail, signing
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.email_verification import SALT
from apps.accounts.models import User
from apps.audit.models import AuditLog

PW = 'Str0ng!Pass-2026'
REGISTER = '/api/auth/register/'
LOGIN = '/api/auth/login/'
VERIFY = '/api/auth/email/verify/'
RESEND = '/api/auth/email/resend/'
GOOD = {'username': 'asha', 'email': 'asha@example.com', 'first_name': 'Asha', 'password': PW,
        'role': 'BUYER', 'accept_terms': True}


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.c = APIClient()

    def tearDown(self):
        cache.clear()

    def register(self, **over):
        return self.c.post(REGISTER, {**GOOD, **over}, format='json')

    def token_from_mail(self, index=-1):
        m = re.search(r'verify-email\?token=([^\s]+)', mail.outbox[index].body)
        self.assertIsNotNone(m, mail.outbox[index].body)
        return m.group(1)

    def login(self, username='asha', password=PW):
        return self.c.post(LOGIN, {'username': username, 'password': password}, format='json')


class SignUpAndLoginTests(Base):
    @override_settings(FRONTEND_URL='https://dairy.example.in')
    def test_signup_sends_verification_email(self):
        self.assertEqual(self.register().status_code, 201)
        user = User.objects.get(username='asha')
        self.assertFalse(user.email_verified)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['asha@example.com'])
        self.assertIn('https://dairy.example.in/verify-email?token=', mail.outbox[0].body)
        self.assertNotIn(PW, mail.outbox[0].body)

    def test_unverified_account_cannot_log_in(self):
        self.register()
        res = self.login()
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.data['code'], 'email_not_verified')
        self.assertNotIn('access', res.data)

    def test_wrong_password_does_not_reveal_unverified_status(self):
        self.register()
        res = self.login(password='wrong-password')
        self.assertEqual(res.status_code, 401)
        self.assertNotIn('code', res.data)

    def test_login_works_after_verification(self):
        self.register()
        self.assertEqual(self.c.post(VERIFY, {'token': self.token_from_mail()}, format='json').status_code, 200)
        res = self.login()
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['user']['email_verified'])

    def test_signup_survives_mail_outage(self):
        with override_settings(EMAIL_BACKEND='tests.test_phase3_password.BrokenBackend'):
            self.assertEqual(self.register().status_code, 201)
        self.assertTrue(User.objects.filter(username='asha').exists())
        self.assertEqual(self.login().status_code, 403)  # can still request a new link

    def test_admin_created_and_legacy_staff_are_not_blocked(self):
        User.objects.create_user('boss', password=PW, role='ADMIN')
        self.assertEqual(self.login('boss').status_code, 200)
        admin = User.objects.get(username='boss')
        a = APIClient()
        a.force_authenticate(admin)
        res = a.post('/api/auth/users/', {'username': 'rec1', 'password': PW, 'role': 'RECORDER', 'email': 'r1@farm.in'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(User.objects.get(username='rec1').email_verified)
        self.assertEqual(self.login('rec1').status_code, 200)

    def test_staff_account_that_is_not_self_registered_ignores_flag(self):
        User.objects.create_user('old', password=PW, role='RECORDER')  # email_verified defaults to False
        self.assertEqual(self.login('old').status_code, 200)


class VerifyEndpointTests(Base):
    def setUp(self):
        super().setUp()
        self.register()
        self.user = User.objects.get(username='asha')
        self.token = self.token_from_mail()

    def test_verify_marks_account_and_is_audited(self):
        res = self.c.post(VERIFY, {'token': self.token}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.data['already_verified'])
        self.user.refresh_from_db()
        self.assertTrue(self.user.email_verified)
        log = AuditLog.objects.get(entity_name='User', record_id=str(self.user.pk), action='UPDATE')
        self.assertEqual(log.change_summary['event'], 'EMAIL_VERIFIED')
        self.assertNotIn(self.token, str(log.change_summary))

    def test_repeat_click_is_harmless(self):
        self.c.post(VERIFY, {'token': self.token}, format='json')
        res = self.c.post(VERIFY, {'token': self.token}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['already_verified'])
        self.assertEqual(AuditLog.objects.filter(change_summary__event='EMAIL_VERIFIED').count(), 1)

    def test_garbage_tampered_and_missing_tokens(self):
        for body in ({'token': 'garbage'}, {'token': self.token[:-3] + 'abc'}, {}):
            res = self.c.post(VERIFY, body, format='json')
            self.assertEqual(res.status_code, 400, body)
        self.user.refresh_from_db()
        self.assertFalse(self.user.email_verified)

    def test_expired_link(self):
        with mock.patch('django.core.signing.time.time', return_value=__import__('time').time() + 49 * 3600):
            res = self.c.post(VERIFY, {'token': self.token}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('invalid or has expired', str(res.data['detail']))

    def test_link_is_void_after_email_change(self):
        User.objects.filter(pk=self.user.pk).update(email='new@example.com')
        res = self.c.post(VERIFY, {'token': self.token}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_token_for_inactive_or_missing_user(self):
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.c.post(VERIFY, {'token': self.token}, format='json').status_code, 400)
        ghost = signing.dumps({'uid': 99999, 'email': 'x@y.z'}, salt=SALT)
        self.assertEqual(self.c.post(VERIFY, {'token': ghost}, format='json').status_code, 400)

    def test_token_signed_with_other_salt_rejected(self):
        forged = signing.dumps({'uid': self.user.pk, 'email': self.user.email}, salt='something-else')
        self.assertEqual(self.c.post(VERIFY, {'token': forged}, format='json').status_code, 400)


class ResendTests(Base):
    def setUp(self):
        super().setUp()
        self.register()
        mail.outbox.clear()
        cache.clear()  # registration does not set the cooldown, but keep tests independent

    def test_resend_by_email_or_username_sends_a_working_link(self):
        self.assertEqual(self.c.post(RESEND, {'email': 'ASHA@example.com'}, format='json').status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.c.post(VERIFY, {'token': self.token_from_mail()}, format='json').status_code, 200)
        self.assertEqual(self.login().status_code, 200)

    def test_resend_by_username(self):
        self.assertEqual(self.c.post(RESEND, {'username': 'asha'}, format='json').status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

    def test_same_reply_for_unknown_verified_and_staff_accounts(self):
        User.objects.create_user('staff', password=PW, role='RECORDER', email='staff@farm.in')
        replies = [self.c.post(RESEND, b, format='json') for b in
                   ({'email': 'asha@example.com'}, {'email': 'nobody@example.com'}, {'email': 'staff@farm.in'})]
        self.assertEqual({r.status_code for r in replies}, {200})
        self.assertEqual(len({str(r.data) for r in replies}), 1)
        self.assertEqual(len(mail.outbox), 1)  # only the unverified self-registered account

    def test_already_verified_gets_no_email(self):
        User.objects.filter(username='asha').update(email_verified=True)
        self.c.post(RESEND, {'username': 'asha'}, format='json')
        self.assertEqual(len(mail.outbox), 0)

    def test_per_account_cooldown(self):
        for _ in range(3):
            self.assertEqual(self.c.post(RESEND, {'username': 'asha'}, format='json').status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

    def test_requires_an_identifier(self):
        self.assertEqual(self.c.post(RESEND, {}, format='json').status_code, 400)

    def test_ip_throttle(self):
        codes = [self.c.post(RESEND, {'email': f'x{i}@example.com'}, format='json').status_code for i in range(7)]
        self.assertEqual(codes[:5], [200] * 5)
        self.assertEqual(codes[-1], 429)


class AdminOverrideTests(Base):
    def test_admin_can_mark_verified_and_it_is_audited(self):
        self.register()
        admin = User.objects.create_user('boss', password=PW, role='ADMIN')
        user = User.objects.get(username='asha')
        a = APIClient()
        a.force_authenticate(admin)
        res = a.patch(f'/api/auth/users/{user.pk}/', {'email_verified': True}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['email_verified'])
        log = AuditLog.objects.filter(entity_name='User', record_id=str(user.pk), action='UPDATE').latest('id')
        self.assertEqual(log.change_summary['changes']['email_verified'], {'old': False, 'new': True})
        self.assertEqual(self.login().status_code, 200)


class MigrationTests(TestCase):
    def test_grandfathering_function_marks_everyone_verified(self):
        from django.apps import apps as global_apps
        import importlib
        mod = importlib.import_module('apps.accounts.migrations.0003_email_verified')
        User.objects.create_user('legacy1', password=PW, is_self_registered=True)
        User.objects.create_user('legacy2', password=PW)
        self.assertFalse(User.objects.filter(email_verified=True).exists())
        mod.grandfather_existing_users(global_apps, None)
        self.assertFalse(User.objects.filter(email_verified=False).exists())
