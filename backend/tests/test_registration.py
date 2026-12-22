"""Public registration (Viewer / Buyer), terms consent, and data lockdown."""
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User

URL = '/api/auth/register/'
GOOD = {
    'username': 'newbuyer',
    'email': 'buyer@example.com',
    'first_name': 'Asha',
    'last_name': 'Devi',
    'password': 'Str0ng!Pass-2026',
    'role': 'BUYER',
    'accept_terms': True,
}


class RegistrationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def tearDown(self):
        cache.clear()

    def test_buyer_can_register_without_login(self):
        res = self.client.post(URL, GOOD, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertNotIn('password', res.data)
        user = User.objects.get(username='newbuyer')
        self.assertEqual(user.role, 'BUYER')
        self.assertTrue(user.is_self_registered)
        self.assertIsNotNone(user.terms_accepted_at)
        self.assertTrue(user.terms_version)
        self.assertTrue(user.check_password(GOOD['password']))

    def test_viewer_can_register(self):
        res = self.client.post(URL, {**GOOD, 'username': 'v1', 'email': 'v1@example.com', 'role': 'VIEWER'}, format='json')
        self.assertEqual(res.status_code, 201, res.content)

    def test_staff_roles_cannot_be_requested(self):
        for role in ('ADMIN', 'RECORDER'):
            res = self.client.post(URL, {**GOOD, 'username': 'x' + role, 'email': role + '@example.com', 'role': role}, format='json')
            self.assertEqual(res.status_code, 400, role)
        self.assertFalse(User.objects.filter(role__in=['ADMIN', 'RECORDER']).exists())

    def test_cannot_set_privileged_flags(self):
        res = self.client.post(URL, {**GOOD, 'is_staff': True, 'is_superuser': True}, format='json')
        self.assertEqual(res.status_code, 201)
        user = User.objects.get(username='newbuyer')
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_terms_must_be_accepted(self):
        res = self.client.post(URL, {**GOOD, 'accept_terms': False}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('accept_terms', res.data)
        data = dict(GOOD)
        del data['accept_terms']
        self.assertEqual(self.client.post(URL, data, format='json').status_code, 400)

    def test_weak_password_rejected(self):
        res = self.client.post(URL, {**GOOD, 'password': '12345678'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password', res.data)

    def test_duplicate_email_and_username_rejected(self):
        self.client.post(URL, GOOD, format='json')
        same_email = self.client.post(URL, {**GOOD, 'username': 'other', 'email': 'BUYER@example.com'}, format='json')
        self.assertEqual(same_email.status_code, 400)
        same_name = self.client.post(URL, {**GOOD, 'email': 'other@example.com'}, format='json')
        self.assertEqual(same_name.status_code, 400)

    def test_registered_user_can_login_but_not_read_farm_data(self):
        self.client.post(URL, GOOD, format='json')
        User.objects.filter(username='newbuyer').update(email_verified=True)  # verification itself: test_phase3_email_verification
        login = self.client.post('/api/auth/login/', {'username': 'newbuyer', 'password': GOOD['password']}, format='json')
        self.assertEqual(login.status_code, 200, login.content)
        self.assertTrue(login.data['user']['is_self_registered'])
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.cookies['dairytrack_access'].value)
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 200)
        for path in ('/api/cows/', '/api/production/records/', '/api/supply/buyers/',
                     '/api/finance/payments/', '/api/store/products/', '/api/analytics/summary/',
                     '/api/reports/summary/', '/api/production/records/limits/'):
            self.assertEqual(self.client.get(path).status_code, 403, path)
        self.assertEqual(self.client.post('/api/assistant/chat/', {'messages': []}, format='json').status_code, 403)

    def test_seeded_staff_viewer_still_reads(self):
        User.objects.create_user(username='famviewer', password='Str0ng!Pass-2026', role='VIEWER')
        login = self.client.post('/api/auth/login/', {'username': 'famviewer', 'password': 'Str0ng!Pass-2026'}, format='json')
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.cookies['dairytrack_access'].value)
        self.assertEqual(self.client.get('/api/cows/').status_code, 200)
