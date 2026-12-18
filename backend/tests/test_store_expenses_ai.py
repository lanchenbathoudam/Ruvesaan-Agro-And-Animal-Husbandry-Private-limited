"""Farm Store (products/sales) and Expenses + AI assistant tests."""
from datetime import date, timedelta
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.cows.models import Cow
from apps.finance import ai
from apps.finance.models import FarmExpense
from apps.store.models import Product, Sale


class StoreTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user('boss', password='Password123!', role='ADMIN')
        self.viewer = User.objects.create_user('view', password='Password123!', role='VIEWER')
        self.client.force_authenticate(self.admin)
        self.dung = Product.objects.create(name='Cow dung', category='DUNG', unit='TRACTOR_LOAD',
                                           unit_price=Decimal('1500'), stock_quantity=Decimal('3'))
        self.milk = Product.objects.create(name='Fresh milk', category='MILK', unit='LITRE',
                                           unit_price=Decimal('60'), track_stock=False)

    def sell(self, product, qty, **extra):
        return self.client.post('/api/store/sales/', {
            'product': product.id, 'sale_date': '2026-12-01', 'quantity': qty, **extra}, format='json')

    def test_sale_reduces_stock_and_computes_total(self):
        r = self.sell(self.dung, '2', customer_name='Ramesh')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Decimal(r.data['total_amount']), Decimal('3000.00'))
        self.dung.refresh_from_db()
        self.assertEqual(self.dung.stock_quantity, Decimal('1.00'))

    def test_cannot_oversell(self):
        r = self.sell(self.dung, '5')
        self.assertEqual(r.status_code, 400)
        self.dung.refresh_from_db()
        self.assertEqual(self.dung.stock_quantity, Decimal('3.00'))

    def test_untracked_milk_has_no_stock_limit_and_custom_price(self):
        r = self.sell(self.milk, '120.5', unit_price='55.00')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Decimal(r.data['total_amount']), Decimal('6627.50'))

    def test_selling_cow_marks_cow_sold(self):
        cow = Cow.objects.create(cow_code='COW-9', display_name='Gauri', status='ACTIVE')
        p = self.client.post('/api/store/products/', {
            'name': 'Gauri (Jersey)', 'category': 'COW', 'unit_price': '55000', 'cow': cow.id}, format='json')
        self.assertEqual(p.status_code, 201, p.data)
        r = self.client.post('/api/store/sales/', {'product': p.data['id'], 'sale_date': '2026-12-02',
                                                   'quantity': '1', 'customer_name': 'Suresh'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        cow.refresh_from_db()
        self.assertEqual(cow.status, 'INACTIVE')
        self.assertIn('Suresh', cow.notes)
        self.assertFalse(Product.objects.get(pk=p.data['id']).is_active)
        again = self.client.post('/api/store/sales/', {'product': p.data['id'], 'sale_date': '2026-12-02',
                                                       'quantity': '1'}, format='json')
        self.assertEqual(again.status_code, 400)

    def test_cow_product_requires_cow_and_others_reject_cow(self):
        r = self.client.post('/api/store/products/', {'name': 'x', 'category': 'COW', 'unit_price': '10'}, format='json')
        self.assertEqual(r.status_code, 400)
        cow = Cow.objects.create(cow_code='C1', display_name='A')
        r = self.client.post('/api/store/products/', {'name': 'x', 'category': 'DUNG', 'unit_price': '10',
                                                      'unit': 'KG', 'cow': cow.id}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_sale_core_fields_locked_but_payment_editable(self):
        sid = self.sell(self.milk, '10').data['id']
        bad = self.client.patch(f'/api/store/sales/{sid}/', {'quantity': '99'}, format='json')
        self.assertEqual(bad.status_code, 400)
        ok = self.client.patch(f'/api/store/sales/{sid}/', {'payment_status': 'PENDING'}, format='json')
        self.assertEqual(ok.status_code, 200)

    def test_restock_and_summary(self):
        self.sell(self.dung, '1')
        self.assertEqual(self.client.post(f'/api/store/products/{self.dung.id}/restock/', {'quantity': '4'}, format='json').status_code, 200)
        self.dung.refresh_from_db()
        self.assertEqual(self.dung.stock_quantity, Decimal('6.00'))
        s = self.client.get('/api/store/sales/summary/').data
        self.assertEqual(s['total_revenue'], '1500.00')
        self.assertEqual(s['by_category'][0]['category'], 'DUNG')

    def test_viewer_can_read_not_write(self):
        self.client.force_authenticate(self.viewer)
        self.assertEqual(self.client.get('/api/store/products/').status_code, 200)
        self.assertEqual(self.sell(self.milk, '1').status_code, 403)

    def test_no_delete(self):
        self.assertEqual(self.client.delete(f'/api/store/products/{self.dung.id}/').status_code, 405)


class ExpenseAITests(TestCase):
    TODAY = date(2026, 12, 15)

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user('boss', password='Password123!', role='ADMIN')
        self.client.force_authenticate(self.admin)

    def line(self, text):
        return ai.parse_expense_line(text, self.TODAY)

    def test_parse_amount_date_category_vendor(self):
        r = self.line('Bought 5 bags cattle feed from Sharma Traders for Rs 6,500 yesterday')
        self.assertEqual(r['amount'], '6500.00')
        self.assertEqual(r['expense_date'], '2026-12-14')
        self.assertEqual(r['category'], 'FEED')
        self.assertEqual(r['vendor'], 'Sharma Traders')

    def test_quantities_are_not_mistaken_for_amount(self):
        self.assertEqual(self.line('vet visit 2 cows 1200 on 3 dec')['amount'], '1200.00')
        self.assertEqual(self.line('vet visit 2 cows 1200 on 3 dec')['expense_date'], '2026-12-03')

    def test_date_formats_and_k_notation(self):
        self.assertEqual(self.line('electricity bill 3.2k 05/12/2026')['expense_date'], '2026-12-05')
        self.assertEqual(self.line('electricity bill 3.2k 05/12/2026')['amount'], '3200.00')
        self.assertEqual(self.line('salary ₹15,000 12th Nov')['expense_date'], '2026-11-12')

    def test_future_month_without_year_rolls_back(self):
        self.assertEqual(self.line('diesel 800 29 dec')['expense_date'], '2025-12-29')

    def test_missing_amount_is_flagged(self):
        r = self.line('paid doctor yesterday')
        self.assertIsNone(r['amount'])
        self.assertTrue(r['warnings'])

    def test_categories(self):
        cases = {'milking machine repair 4500': 'EQUIPMENT', 'calcium tablets 300': 'MEDICINE',
                 'worker wages 9000': 'LABOR', 'diesel for tempo 1000': 'TRANSPORT',
                 'bijli bill 2100': 'UTILITIES', 'random thing 100': 'OTHER'}
        for text, cat in cases.items():
            self.assertEqual(self.line(text)['category'], cat, text)

    def test_learns_from_history(self):
        for _ in range(3):
            FarmExpense.objects.create(expense_date=self.TODAY, category='FEED', amount=100, description='Gopal stores')
        self.assertEqual(ai.categorize('payment gopal stores', ai.learn_from_history())[0], 'FEED')
        self.assertEqual(ai.categorize('payment gopal stores')[0], 'OTHER')

    def test_parse_endpoint_multiline_and_validation(self):
        r = self.client.post('/api/finance/expenses/ai/parse/', {'text': 'feed 5000\nvet 800'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data['entries']), 2)
        self.assertEqual(self.client.post('/api/finance/expenses/ai/parse/', {'text': ' '}, format='json').status_code, 400)

    def test_create_expense_sets_user_and_ai_flag(self):
        r = self.client.post('/api/finance/expenses/', {
            'expense_date': '2026-12-01', 'category': 'FEED', 'amount': '500', 'description': 'x',
            'ai_categorized': True, 'entered_by': 999}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        e = FarmExpense.objects.get()
        self.assertEqual(e.entered_by, self.admin)
        self.assertTrue(e.ai_categorized)

    def test_insights_empty_ledger(self):
        r = self.client.get('/api/finance/expenses/ai/insights/')
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data['summary']['next_month_forecast'])
        self.assertTrue(r.data['tips'])

    def test_insights_forecast_anomaly_duplicate_and_profit(self):
        from apps.supply.models import Buyer, SupplyRecord
        from apps.production.models import MilkRecord
        cow = Cow.objects.create(cow_code='C1', display_name='A')
        buyer = Buyer.objects.create(name='Dairy')
        for months_ago, spend in [(4, 10000), (3, 12000), (2, 14000), (1, 16000)]:
            d = ai._add_months(self.TODAY.replace(day=1), -months_ago) + timedelta(days=4)
            FarmExpense.objects.create(expense_date=d, category='FEED', amount=spend, description='feed')
            MilkRecord.objects.create(cow=cow, production_date=d, session='MORNING', quantity_litres=Decimal('500'))
            SupplyRecord.objects.create(buyer=buyer, supply_date=d, session='FULL_DAY', quantity_litres=Decimal('500'),
                                        rate_per_litre_applied=Decimal('40'), total_amount=Decimal('20000'))
        for i in range(6):
            FarmExpense.objects.create(expense_date=self.TODAY - timedelta(days=i + 20), category='MEDICINE',
                                       amount=100 + i, description=f'm{i}')
        FarmExpense.objects.create(expense_date=self.TODAY, category='MEDICINE', amount=9000, description='big')
        for _ in range(2):
            FarmExpense.objects.create(expense_date=self.TODAY, category='EQUIPMENT', amount=700, description='Bucket')

        out = ai.build_insights(months=6, today=self.TODAY)
        s = out['summary']
        # weighted avg of last 3 completed months (12k,14k,16k + medicine noise): trend is rising
        self.assertEqual(s['forecast_trend'], 'rising')
        self.assertIsNotNone(s['next_month_forecast'])
        kinds = {a['type'] for a in out['anomalies']}
        self.assertEqual(kinds, {'unusually_high', 'possible_duplicate'})
        month = next(m for m in out['monthly'] if m['month'] == '2026-11')
        # November: 16000 feed + 615 of small medicine entries = 16615 over 500 L; income 20000
        self.assertEqual(month['total_expense'], '16615.00')
        self.assertEqual(month['cost_per_litre'], '33.23')
        self.assertEqual(month['net_profit'], '3385.00')

    def test_loss_making_tip(self):
        from apps.supply.models import Buyer, SupplyRecord
        from apps.production.models import MilkRecord
        cow = Cow.objects.create(cow_code='C1', display_name='A')
        buyer = Buyer.objects.create(name='Dairy')
        d = date(2026, 11, 10)
        FarmExpense.objects.create(expense_date=d, category='FEED', amount=30000, description='feed')
        MilkRecord.objects.create(cow=cow, production_date=d, session='MORNING', quantity_litres=Decimal('500'))
        SupplyRecord.objects.create(buyer=buyer, supply_date=d, session='FULL_DAY', quantity_litres=Decimal('500'),
                                    rate_per_litre_applied=Decimal('40'), total_amount=Decimal('20000'))
        tips = ai.build_insights(months=3, today=self.TODAY)['tips']
        self.assertTrue(any(t['severity'] == 'warning' and 'loss' in t['title'] for t in tips))

    def test_viewer_can_read_insights_but_not_create(self):
        v = User.objects.create_user('v', password='Password123!', role='VIEWER')
        self.client.force_authenticate(v)
        self.assertEqual(self.client.get('/api/finance/expenses/ai/insights/').status_code, 200)
        self.assertEqual(self.client.post('/api/finance/expenses/', {
            'expense_date': '2026-12-01', 'category': 'FEED', 'amount': '5', 'description': 'x'}, format='json').status_code, 403)


class VendorAndPaceTests(TestCase):
    def test_vendor_does_not_swallow_currency_word(self):
        r = ai.parse_expense_line('Bought feed from Sharma Traders Rs 6500', date(2026, 12, 15))
        self.assertEqual(r['vendor'], 'Sharma Traders')

    def test_same_day_pace_tip(self):
        today = date(2026, 12, 15)
        FarmExpense.objects.create(expense_date=date(2026, 11, 5), category='FEED', amount=5000, description='feed')
        FarmExpense.objects.create(expense_date=date(2026, 11, 28), category='FEED', amount=40000, description='feed late')
        FarmExpense.objects.create(expense_date=date(2026, 12, 3), category='FEED', amount=20000, description='feed')
        tips = ai.build_insights(months=3, today=today)['tips']
        pace = [t for t in tips if 'at this point last month' in t['title']]
        self.assertEqual(len(pace), 1)  # 20000 vs 5000 by day 15 - the late-Nov purchase is not counted
        self.assertIn('300%', pace[0]['title'])
