"""Phase 1 Critical Security Lockdown tests."""
from datetime import timedelta
from io import StringIO
from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User


class Phase1SecurityLockdownTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username='sec_admin',
            password='StrongPassword!2026',
            role='ADMIN',
            is_staff=True,
        )

    def tearDown(self):
        cache.clear()

    def test_all_api_endpoints_require_authentication(self):
        protected_paths = [
            '/api/',
            '/api/auth/me/',
            '/api/auth/users/',
            '/api/cows/',
            '/api/production/records/',
            '/api/production/records/limits/',
            '/api/production/collections/',
            '/api/supply/buyers/',
            '/api/supply/rates/current/',
            '/api/supply/records/',
            '/api/finance/payments/',
            '/api/finance/expenses/',
            '/api/analytics/dashboard/',
            '/api/analytics/summary/',
            '/api/analytics/daily/',
            '/api/analytics/monthly/',
            '/api/analytics/yearly/',
            '/api/analytics/cow-ranking/',
            '/api/reports/summary/',
            '/api/reports/production/csv/',
            '/api/reports/supply/csv/',
            '/api/reports/pdf/',
            '/api/reports/excel/',
            '/api/audit/',
        ]
        for path in protected_paths:
            resp = self.client.get(path)
            self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED, f"Expected 401 for {path}")

    def test_jwt_hardening_lifetime_rotation_and_logout(self):
        self.assertLessEqual(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'], timedelta(minutes=30))
        self.assertTrue(settings.SIMPLE_JWT['BLACKLIST_AFTER_ROTATION'])

        login_resp = self.client.post(
            '/api/auth/login/',
            {'username': 'sec_admin', 'password': 'StrongPassword!2026'},
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        access = login_resp.cookies['dairytrack_access'].value
        refresh_1 = login_resp.cookies['dairytrack_refresh'].value

        # Rotating refresh token invalidates the first refresh token
        refresh_resp = self.client.post('/api/auth/refresh/', {'refresh': refresh_1}, format='json')
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        refresh_2 = refresh_resp.data['refresh']

        reuse_resp = self.client.post('/api/auth/refresh/', {'refresh': refresh_1}, format='json')
        self.assertEqual(reuse_resp.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout requires a valid refresh token and reports invalid/missing ones
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        missing_resp = self.client.post('/api/auth/logout/', {}, format='json')
        self.assertEqual(missing_resp.status_code, status.HTTP_400_BAD_REQUEST)

        bad_resp = self.client.post('/api/auth/logout/', {'refresh': 'not-a-valid-token'}, format='json')
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        ok_resp = self.client.post('/api/auth/logout/', {'refresh': refresh_2}, format='json')
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)

    def test_login_throttling_and_lockout_on_repeated_failures(self):
        codes = []
        for _ in range(8):
            resp = self.client.post(
                '/api/auth/login/',
                {'username': 'sec_admin', 'password': 'wrong-password'},
                format='json',
            )
            codes.append(resp.status_code)
        self.assertEqual(codes[-1], status.HTTP_429_TOO_MANY_REQUESTS)

    def test_seed_command_enforces_password_policy(self):
        with override_settings(DEBUG=False):
            with self.assertRaises(CommandError):
                call_command('seed_dairytrack', stdout=StringIO())
            with self.assertRaises(CommandError):
                call_command('seed_dairytrack', '--password', 'StrongSeedPass!99', '--demo', stdout=StringIO())

        with override_settings(DEBUG=True):
            out = StringIO()
            call_command('seed_dairytrack', stdout=out)
            output = out.getvalue()
            self.assertIn('Generated one-time dev password', output)
            self.assertNotIn('dairytrack123', output)

    def test_default_admin_path_is_not_exposed(self):
        resp = self.client.get('/admin/')
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
        from django.contrib import admin
        from django_otp.admin import OTPAdminSite
        self.assertIsInstance(admin.site, OTPAdminSite)
