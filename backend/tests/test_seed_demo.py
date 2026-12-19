"""The demo seed fills the Farm Store, sales, expenses and public demo accounts - and is re-runnable."""
from io import StringIO

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.finance.models import FarmExpense
from apps.store.models import Product, Sale

PASSWORD = 'Str0ng!Pass-2026'


@override_settings(DEBUG=True)
class SeedDemoTests(TestCase):
    def setUp(self):
        cache.clear()

    def _seed(self):
        call_command('seed_dairytrack', '--demo', '--password', PASSWORD, stdout=StringIO())

    def test_demo_seed_fills_store_expenses_and_public_accounts(self):
        self._seed()
        self.assertGreaterEqual(Product.objects.filter(is_active=True).exclude(category='COW').count(), 8)
        self.assertTrue(Product.objects.filter(category='COW').exists())
        self.assertGreaterEqual(Sale.objects.count(), 10)
        self.assertGreaterEqual(FarmExpense.objects.count(), 10)
        buyer = User.objects.get(username='demo_buyer')
        self.assertEqual(buyer.role, 'BUYER')
        self.assertTrue(buyer.is_self_registered)
        self.assertTrue(buyer.check_password(PASSWORD))
        self.assertEqual(User.objects.get(username='demo_viewer').role, 'VIEWER')

    def test_seed_is_idempotent(self):
        self._seed()
        counts = (Product.objects.count(), Sale.objects.count(), FarmExpense.objects.count(), User.objects.count())
        self._seed()
        self.assertEqual(counts, (Product.objects.count(), Sale.objects.count(), FarmExpense.objects.count(), User.objects.count()))

    def test_demo_buyer_sees_catalogue_without_prices_or_livestock(self):
        self._seed()
        client = APIClient()
        client.force_authenticate(user=User.objects.get(username='demo_buyer'))
        res = client.get('/api/store/catalogue/')
        self.assertEqual(res.status_code, 200)
        names = [p['name'] for p in res.data['results']]
        self.assertIn('Desi cow ghee', names)
        self.assertFalse(any('Tara' in n for n in names))
        self.assertTrue(all('unit_price' not in p and 'stock_quantity' not in p for p in res.data['results']))
        self.assertEqual(client.get('/api/store/sales/').status_code, 403)
