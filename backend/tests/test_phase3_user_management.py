"""Phase 3.1: admin user management API."""
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.audit.models import AuditLog

PW = 'Str0ng!Pass-2026'


def api(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


class UserManagementTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user('boss', password=PW, role='ADMIN', email='boss@farm.in')
        self.admin2 = User.objects.create_user('boss2', password=PW, role='ADMIN')
        self.rec = User.objects.create_user('rec', password=PW, role='RECORDER', email='rec@farm.in')
        self.viewer = User.objects.create_user('view', password=PW, role='VIEWER')
        self.a = api(self.admin)

    def url(self, user, suffix=''):
        return f'/api/auth/users/{user.pk}/{suffix}'

    # -- access control
    def test_only_admin_can_use_the_api(self):
        for u in (self.rec, self.viewer):
            self.assertEqual(api(u).get('/api/auth/users/').status_code, 403)
            self.assertEqual(api(u).get(self.url(self.rec)).status_code, 403)
            self.assertEqual(api(u).patch(self.url(self.rec), {'role': 'ADMIN'}, format='json').status_code, 403)
        self.assertEqual(api().get('/api/auth/users/').status_code, 401)
        self.rec.refresh_from_db()
        self.assertEqual(self.rec.role, 'RECORDER')

    def test_list_filters_and_search_and_no_password_leak(self):
        res = self.a.get('/api/auth/users/', {'role': 'recorder'})
        self.assertEqual([u['username'] for u in res.data['results'] if 'results' in res.data] or
                         [u['username'] for u in res.data], ['rec'])
        rows = res.data['results'] if 'results' in res.data else res.data
        self.assertNotIn('password', rows[0])
        res = self.a.get('/api/auth/users/', {'search': 'boss'})
        rows = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(rows), 2)
        self.assertEqual(self.a.get('/api/auth/users/', {'is_active': 'maybe'}).status_code, 400)

    def test_retrieve(self):
        res = self.a.get(self.url(self.rec))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['username'], 'rec')
        self.assertNotIn('password', res.data)

    # -- create
    def test_create_user_validates_password_and_email_and_is_audited(self):
        body = {'username': 'new1', 'password': '123', 'role': 'RECORDER', 'email': 'new1@farm.in'}
        self.assertEqual(self.a.post('/api/auth/users/', body, format='json').status_code, 400)
        body['password'] = PW
        body['email'] = 'REC@farm.in'
        self.assertEqual(self.a.post('/api/auth/users/', body, format='json').status_code, 400)
        body['email'] = 'new1@farm.in'
        res = self.a.post('/api/auth/users/', body, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertNotIn('password', res.data)
        log = AuditLog.objects.get(entity_name='User', action='CREATE')
        self.assertEqual(log.user, self.admin)
        self.assertNotIn('password', str(log.change_summary))
        self.assertTrue(User.objects.get(username='new1').check_password(PW))

    # -- update
    def test_edit_user_and_audit_has_old_and_new(self):
        res = self.a.patch(self.url(self.rec), {'first_name': 'Ravi', 'email': 'ravi@farm.in'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        log = AuditLog.objects.get(entity_name='User', record_id=str(self.rec.pk), action='UPDATE')
        self.assertEqual(log.change_summary['changes']['email'], {'old': 'rec@farm.in', 'new': 'ravi@farm.in'})
        self.assertEqual(log.change_summary['changes']['first_name'], {'old': '', 'new': 'Ravi'})
        self.assertNotIn('password', str(log.change_summary))

    def test_username_and_password_not_changeable_here(self):
        self.a.patch(self.url(self.rec), {'username': 'hacker', 'password': 'x'}, format='json')
        self.rec.refresh_from_db()
        self.assertEqual(self.rec.username, 'rec')
        self.assertTrue(self.rec.check_password(PW))

    def test_duplicate_email_rejected(self):
        res = self.a.patch(self.url(self.rec), {'email': 'BOSS@farm.in'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_change_role_audited_and_sessions_revoked(self):
        RefreshToken.for_user(self.rec)
        res = self.a.patch(self.url(self.rec), {'role': 'VIEWER'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.rec.refresh_from_db()
        self.assertEqual(self.rec.role, 'VIEWER')
        log = AuditLog.objects.get(entity_name='User', record_id=str(self.rec.pk), action='UPDATE')
        self.assertEqual(log.change_summary['event'], 'ROLE_CHANGED')
        self.assertEqual(log.change_summary['changes']['role'], {'old': 'RECORDER', 'new': 'VIEWER'})
        self.assertEqual(BlacklistedToken.objects.filter(token__user=self.rec).count(), 1)

    def test_invalid_role_rejected(self):
        self.assertEqual(self.a.patch(self.url(self.rec), {'role': 'GOD'}, format='json').status_code, 400)

    def test_promoting_self_registered_user_to_staff_clears_flag(self):
        pub = User.objects.create_user('pub', password=PW, role='VIEWER', is_self_registered=True)
        self.a.patch(self.url(pub), {'role': 'RECORDER'}, format='json')
        pub.refresh_from_db()
        self.assertFalse(pub.is_self_registered)
        res = self.a.patch(self.url(self.rec), {'is_self_registered': True}, format='json')
        self.assertEqual(res.status_code, 400)

    # -- safety rails
    def test_cannot_demote_or_deactivate_self(self):
        self.assertEqual(self.a.patch(self.url(self.admin), {'role': 'VIEWER'}, format='json').status_code, 400)
        self.assertEqual(self.a.post(self.url(self.admin, 'deactivate/')).status_code, 400)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)
        self.assertEqual(self.admin.role, 'ADMIN')

    def test_last_active_admin_guard(self):
        """Defence in depth: even if the acting admin is already inactive, the last active admin stays."""
        User.objects.filter(pk=self.admin2.pk).update(is_active=False)
        ghost = User.objects.create_user('ghost', password=PW, role='ADMIN', is_active=False)
        res = api(ghost).post(self.url(self.admin, 'deactivate/'))
        self.assertEqual(res.status_code, 400)
        self.assertIn('last active administrator', str(res.data))
        res = api(ghost).patch(self.url(self.admin), {'role': 'VIEWER'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)
        self.assertEqual(self.admin.role, 'ADMIN')

    def test_staff_admin_cannot_modify_superuser(self):
        root = User.objects.create_superuser('root', password=PW)
        self.assertEqual(self.a.patch(self.url(root), {'first_name': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.a.post(self.url(root, 'deactivate/')).status_code, 400)

    # -- deactivate / activate
    def test_deactivate_blocks_login_and_existing_tokens_and_is_audited(self):
        refresh = RefreshToken.for_user(self.rec)
        access = str(refresh.access_token)
        res = self.a.post(self.url(self.rec, 'deactivate/'))
        self.assertEqual(res.status_code, 200, res.data)
        self.rec.refresh_from_db()
        self.assertFalse(self.rec.is_active)
        self.assertEqual(api().post('/api/auth/login/', {'username': 'rec', 'password': PW}, format='json').status_code, 401)
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        self.assertEqual(c.get('/api/auth/me/').status_code, 401)
        self.assertEqual(api().post('/api/auth/refresh/', {'refresh': str(refresh)}, format='json').status_code, 401)
        log = AuditLog.objects.get(entity_name='User', record_id=str(self.rec.pk), action='UPDATE')
        self.assertEqual(log.change_summary['event'], 'USER_DEACTIVATED')
        self.assertEqual(log.change_summary['changes']['is_active'], {'old': True, 'new': False})
        self.assertGreaterEqual(log.change_summary['sessions_revoked'], 1)
        self.assertEqual(self.a.post(self.url(self.rec, 'deactivate/')).status_code, 400)  # already inactive

    def test_activate(self):
        self.rec.is_active = False
        self.rec.save()
        self.assertEqual(self.a.post(self.url(self.rec, 'activate/')).status_code, 200)
        self.rec.refresh_from_db()
        self.assertTrue(self.rec.is_active)
        self.assertEqual(AuditLog.objects.filter(change_summary__event='USER_ACTIVATED').count(), 1)

    def test_users_cannot_be_deleted(self):
        self.assertEqual(self.a.delete(self.url(self.rec)).status_code, 405)
        self.assertTrue(User.objects.filter(pk=self.rec.pk).exists())


class BuyerRoleIsNotStaffTests(TestCase):
    def test_admin_created_buyer_cannot_read_farm_data(self):
        buyer = User.objects.create_user('buyer1', password=PW, role='BUYER')  # not self-registered
        c = api(buyer)
        for path in ('/api/cows/', '/api/production/records/', '/api/supply/buyers/', '/api/finance/payments/'):
            self.assertEqual(c.get(path).status_code, 403, path)
