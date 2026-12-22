"""Phase 3.2: password change and password reset by email."""
import re

from axes.models import AccessAttempt
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.audit.models import AuditLog

OLD = 'Old!Passw0rd-2026'
NEW = 'Brand-New!Pass-2027'
CHANGE = '/api/auth/password/change/'
RESET = '/api/auth/password/reset/'
CONFIRM = '/api/auth/password/reset/confirm/'


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user('ravi', password=OLD, role='RECORDER', email='ravi@farm.in')
        self.c = APIClient()

    def tearDown(self):
        cache.clear()

    def login(self, password):
        return APIClient().post('/api/auth/login/', {'username': 'ravi', 'password': password}, format='json')


class PasswordChangeTests(Base):
    def auth(self):
        self.c.force_authenticate(self.user)

    def test_requires_authentication(self):
        self.assertEqual(self.c.post(CHANGE, {'old_password': OLD, 'new_password': NEW}, format='json').status_code, 401)

    def test_change_password_revokes_old_sessions_and_returns_fresh_tokens(self):
        old_refresh = RefreshToken.for_user(self.user)
        self.auth()
        res = self.c.post(CHANGE, {'old_password': OLD, 'new_password': NEW}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(self.login(OLD).status_code, 401)
        self.assertEqual(self.login(NEW).status_code, 200)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=old_refresh['jti']).exists())
        self.assertEqual(APIClient().post('/api/auth/refresh/', {'refresh': str(old_refresh)}, format='json').status_code, 401)
        # the pair returned keeps the current device signed in
        self.assertEqual(APIClient().post('/api/auth/refresh/', {'refresh': res.cookies['dairytrack_refresh'].value}, format='json').status_code, 200)

    def test_wrong_current_password(self):
        self.auth()
        res = self.c.post(CHANGE, {'old_password': 'nope', 'new_password': NEW}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('old_password', res.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))

    def test_weak_or_same_password_rejected(self):
        self.auth()
        for bad in ('12345678', 'password', 'short', OLD):
            res = self.c.post(CHANGE, {'old_password': OLD, 'new_password': bad}, format='json')
            self.assertEqual(res.status_code, 400, bad)
            self.assertIn('new_password', res.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))

    def test_audited_without_secrets(self):
        self.auth()
        self.c.post(CHANGE, {'old_password': OLD, 'new_password': NEW}, format='json')
        log = AuditLog.objects.get(entity_name='User', record_id=str(self.user.pk), action='UPDATE')
        self.assertEqual(log.change_summary['event'], 'PASSWORD_CHANGED')
        self.assertNotIn(NEW, str(log.change_summary))
        self.assertNotIn(OLD, str(log.change_summary))

    def test_throttled_after_many_attempts(self):
        self.auth()
        codes = [self.c.post(CHANGE, {'old_password': 'wrong', 'new_password': NEW}, format='json').status_code for _ in range(12)]
        self.assertEqual(codes[0], 400)
        self.assertEqual(codes[-1], 429)


class PasswordResetTests(Base):
    def request_link(self):
        res = self.c.post(RESET, {'email': 'ravi@farm.in'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        m = re.search(r'uid=([^&\s]+)&token=([^\s]+)', body)
        self.assertIsNotNone(m, body)
        return m.group(1), m.group(2)

    @override_settings(FRONTEND_URL='https://dairy.example.in')
    def test_email_contains_working_link(self):
        uid, token = self.request_link()
        self.assertEqual(mail.outbox[0].to, ['ravi@farm.in'])
        self.assertIn('https://dairy.example.in/reset-password?uid=', mail.outbox[0].body)
        self.assertNotIn(OLD, mail.outbox[0].body)
        res = self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': NEW}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(self.login(NEW).status_code, 200)
        self.assertEqual(self.login(OLD).status_code, 401)

    def test_same_answer_for_known_unknown_and_inactive_emails(self):
        User.objects.create_user('gone', password=OLD, email='gone@farm.in', is_active=False)
        known = self.c.post(RESET, {'email': 'RAVI@farm.in'}, format='json')
        unknown = self.c.post(RESET, {'email': 'nobody@farm.in'}, format='json')
        inactive = self.c.post(RESET, {'email': 'gone@farm.in'}, format='json')
        self.assertEqual((known.status_code, unknown.status_code, inactive.status_code), (200, 200, 200))
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(known.data, inactive.data)
        self.assertEqual(len(mail.outbox), 1)  # only the real, active account

    def test_bad_email_format_is_400(self):
        self.assertEqual(self.c.post(RESET, {'email': 'not-an-email'}, format='json').status_code, 400)
        self.assertEqual(self.c.post(RESET, {}, format='json').status_code, 400)

    def test_mail_failure_does_not_leak_or_crash(self):
        with override_settings(EMAIL_BACKEND='tests.test_phase3_password.BrokenBackend'):
            res = self.c.post(RESET, {'email': 'ravi@farm.in'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_link_works_once(self):
        uid, token = self.request_link()
        self.assertEqual(self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': NEW}, format='json').status_code, 200)
        again = self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': 'Another!Pass-77x'}, format='json')
        self.assertEqual(again.status_code, 400)
        self.assertEqual(self.login(NEW).status_code, 200)

    def test_weak_password_keeps_link_valid(self):
        uid, token = self.request_link()
        res = self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': '12345678'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('new_password', res.data)
        self.assertEqual(self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': NEW}, format='json').status_code, 200)

    def test_invalid_uid_token_and_expired_link(self):
        uid, token = self.request_link()
        for body in ({'uid': 'zzz', 'token': token}, {'uid': uid, 'token': 'bad-token'},
                     {'uid': urlsafe_base64_encode(force_bytes(99999)), 'token': token}):
            res = self.c.post(CONFIRM, {**body, 'new_password': NEW}, format='json')
            self.assertEqual(res.status_code, 400, body)
            self.assertIn('invalid or has expired', str(res.data['detail']))
        with override_settings(PASSWORD_RESET_TIMEOUT=-1):
            res = self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': NEW}, format='json')
        self.assertEqual(res.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(OLD))

    def test_token_for_deactivated_user_rejected(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = default_token_generator.make_token(self.user)
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        res = self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': NEW}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_reset_revokes_sessions_audits_and_clears_lockout(self):
        old_refresh = RefreshToken.for_user(self.user)
        AccessAttempt.objects.create(username='ravi', ip_address='127.0.0.1', user_agent='t',
                                     get_data='', post_data='', failures_since_start=5)
        uid, token = self.request_link()
        self.assertEqual(self.c.post(CONFIRM, {'uid': uid, 'token': token, 'new_password': NEW}, format='json').status_code, 200)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=old_refresh['jti']).exists())
        self.assertFalse(AccessAttempt.objects.filter(username='ravi').exists())
        log = AuditLog.objects.get(entity_name='User', record_id=str(self.user.pk), action='UPDATE')
        self.assertEqual(log.change_summary['event'], 'PASSWORD_RESET_COMPLETED')
        self.assertNotIn(NEW, str(log.change_summary))
        self.assertNotIn(token, str(log.change_summary))

    def test_request_is_throttled(self):
        codes = [self.c.post(RESET, {'email': 'ravi@farm.in'}, format='json').status_code for _ in range(7)]
        self.assertEqual(codes[:5], [200] * 5)
        self.assertEqual(codes[-1], 429)

    def test_reset_endpoints_ignore_a_stale_bearer_token(self):
        self.c.credentials(HTTP_AUTHORIZATION='Bearer not-a-real-token')
        self.assertEqual(self.c.post(RESET, {'email': 'ravi@farm.in'}, format='json').status_code, 200)


from django.core.mail.backends.base import BaseEmailBackend  # noqa: E402


class BrokenBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        raise RuntimeError('smtp down')
