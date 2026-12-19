"""Role permission matrix: public Buyer/Viewer accounts vs staff."""
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.store.models import Product

CATALOGUE = '/api/store/catalogue/'
SAFE_FIELDS = {'id', 'name', 'category', 'category_label', 'unit_label', 'description'}


def client_for(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


class RolePermissionTests(TestCase):
    def setUp(self):
        cache.clear()
        pw = 'Str0ng!Pass-2026'
        self.buyer = User.objects.create_user('pub_buyer', password=pw, role='BUYER', is_self_registered=True)
        self.pub_viewer = User.objects.create_user('pub_viewer', password=pw, role='VIEWER', is_self_registered=True)
        self.staff_viewer = User.objects.create_user('staff_viewer', password=pw, role='VIEWER')
        self.recorder = User.objects.create_user('rec', password=pw, role='RECORDER')
        self.admin = User.objects.create_user('adm', password=pw, role='ADMIN', is_staff=True)

        Product.objects.create(name='Fresh milk', category='MILK', unit='LITRE', unit_price='60.00',
                               track_stock=False, description='Farm fresh')
        Product.objects.create(name='Ghee', category='DAIRY', unit='KG', unit_price='700.00',
                               stock_quantity='12.00', description='Pure cow ghee')
        Product.objects.create(name='Old stock', category='DAIRY', unit='KG', unit_price='10.00', is_active=False)
        Product.objects.create(name='Gauri (cow)', category='COW', unit='HEAD', unit_price='50000.00',
                               stock_quantity='1.00')

    def tearDown(self):
        cache.clear()

    def test_catalogue_requires_login(self):
        self.assertEqual(APIClient().get(CATALOGUE).status_code, 401)

    def test_public_buyer_and_viewer_can_browse_safe_fields_only(self):
        for user in (self.buyer, self.pub_viewer):
            res = client_for(user).get(CATALOGUE)
            self.assertEqual(res.status_code, 200, user.username)
            names = {p['name'] for p in res.data['results']}
            self.assertEqual(names, {'Fresh milk', 'Ghee'})  # no inactive, no livestock
            for item in res.data['results']:
                self.assertEqual(set(item.keys()), SAFE_FIELDS)  # no price, stock or cow data

    def test_catalogue_is_read_only(self):
        for user in (self.buyer, self.pub_viewer, self.recorder):
            client = client_for(user)
            self.assertEqual(client.post(CATALOGUE, {'name': 'x'}, format='json').status_code, 405)
            self.assertEqual(client.delete(CATALOGUE).status_code, 405)

    def test_search_and_category_filter(self):
        client = client_for(self.buyer)
        self.assertEqual([p['name'] for p in client.get(CATALOGUE + '?search=ghee').data['results']], ['Ghee'])
        self.assertEqual([p['name'] for p in client.get(CATALOGUE + '?category=MILK').data['results']], ['Fresh milk'])

    def test_public_accounts_are_blocked_from_internal_store_and_farm_data(self):
        for user in (self.buyer, self.pub_viewer):
            client = client_for(user)
            for path in ('/api/store/products/', '/api/store/sales/', '/api/cows/', '/api/finance/payments/',
                         '/api/supply/buyers/', '/api/analytics/summary/', '/api/reports/summary/'):
                self.assertEqual(client.get(path).status_code, 403, '%s %s' % (user.username, path))
            self.assertEqual(client.post('/api/store/products/', {'name': 'x'}, format='json').status_code, 403)

    def test_staff_roles_unchanged(self):
        self.assertEqual(client_for(self.staff_viewer).get('/api/store/products/').status_code, 200)
        self.assertEqual(client_for(self.staff_viewer).get(CATALOGUE).status_code, 200)
        self.assertEqual(client_for(self.staff_viewer).post(
            '/api/store/products/', {'name': 'x', 'category': 'MILK', 'unit': 'LITRE', 'unit_price': '1.00'},
            format='json').status_code, 403)
        create = client_for(self.recorder).post(
            '/api/store/products/', {'name': 'Curd', 'category': 'DAIRY', 'unit': 'KG', 'unit_price': '90.00'},
            format='json')
        self.assertEqual(create.status_code, 201, create.content)
