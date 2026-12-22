"""Task 4.1: tokens live in HttpOnly cookies and cookie requests need CSRF."""
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User

PW = 'Str0ng!Pass-2026'


class CookieAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        User.objects.create_user(username='asha', password=PW, role='ADMIN')
        self.c = APIClient(enforce_csrf_checks=True)

    def login(self):
        res = self.c.post('/api/auth/login/', {'username': 'asha', 'password': PW}, format='json')
        self.assertEqual(res.status_code, 200)
        return res

    def csrf(self):
        return {'HTTP_X_CSRFTOKEN': self.c.cookies['csrftoken'].value}

    def test_login_sets_httponly_cookies_and_returns_no_token(self):
        res = self.login()
        self.assertNotIn('access', res.data)
        self.assertNotIn('refresh', res.data)
        for name, path in (('dairytrack_access', '/api/'), ('dairytrack_refresh', '/api/auth/')):
            self.assertTrue(res.cookies[name]['httponly'])
            self.assertEqual(res.cookies[name]['samesite'], 'Lax')
            self.assertEqual(res.cookies[name]['path'], path)

    @override_settings(AUTH_COOKIE_SECURE=True)
    def test_cookies_are_secure_outside_development(self):
        self.assertTrue(self.login().cookies['dairytrack_access']['secure'])

    def test_cookie_authenticates_reads(self):
        self.login()
        self.assertEqual(self.c.get('/api/auth/me/').status_code, 200)

    def test_writes_need_the_csrf_header(self):
        self.login()
        self.assertEqual(self.c.post('/api/cows/', {}, format='json').status_code, 403)
        self.assertEqual(self.c.post('/api/cows/', {}, format='json', **self.csrf()).status_code, 400)
        self.assertEqual(self.c.post('/api/auth/refresh/', {}, format='json').status_code, 403)
        self.assertEqual(self.c.post('/api/auth/logout/', {}, format='json').status_code, 403)

    def test_refresh_rotates_cookie_and_returns_no_token(self):
        old = self.login().cookies['dairytrack_refresh'].value
        res = self.c.post('/api/auth/refresh/', {}, format='json', **self.csrf())
        self.assertEqual(res.status_code, 200)
        self.assertNotIn('access', res.data)
        self.assertNotEqual(res.cookies['dairytrack_refresh'].value, old)
        self.assertEqual(APIClient().post('/api/auth/refresh/', {'refresh': old}, format='json').status_code, 401)

    def test_logout_without_access_cookie_revokes_and_clears(self):
        refresh = self.login().cookies['dairytrack_refresh'].value
        del self.c.cookies['dairytrack_access']
        res = self.c.post('/api/auth/logout/', {}, format='json', **self.csrf())
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.cookies['dairytrack_refresh'].value, '')
        self.assertEqual(APIClient().post('/api/auth/refresh/', {'refresh': refresh}, format='json').status_code, 401)

    def test_stale_cookie_does_not_block_login(self):
        self.c.cookies['dairytrack_access'] = 'expired-rubbish'
        self.login()

    def test_password_change_replaces_cookies(self):
        old = self.login().cookies['dairytrack_refresh'].value
        res = self.c.post('/api/auth/password/change/', {'old_password': PW, 'new_password': 'An0ther!Pass-2026'},
                          format='json', **self.csrf())
        self.assertEqual(res.status_code, 200)
        self.assertNotIn('access', res.data)
        self.assertNotEqual(res.cookies['dairytrack_refresh'].value, old)
        self.assertEqual(self.c.get('/api/auth/me/').status_code, 200)
