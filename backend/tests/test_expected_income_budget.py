"""Expected income + ML spending forecast (apps/finance/budget_ml.py)."""
from datetime import date
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.finance import budget_ml
from apps.finance.models import ExpectedIncome, FarmExpense


def add_expense(d, amount, category='FEED'):
    return FarmExpense.objects.create(expense_date=d, category=category, amount=Decimal(str(amount)),
                                      description='test')


class FitAndForecastTests(TestCase):
    def test_too_little_history_returns_no_model(self):
        self.assertIsNone(budget_ml.fit_and_forecast([1000, 2000]))

    def test_rising_series_is_labelled_increasing(self):
        r = budget_ml.fit_and_forecast([40000, 42000, 45500, 47000, 52000, 54500, 58000, 61000])
        self.assertEqual(r['direction'], 'increasing')
        self.assertIn(r['name'], ('linear', 'robust'))
        self.assertGreater(r['forecasts'][0]['value'], 61000)

    def test_falling_series_is_labelled_decreasing(self):
        r = budget_ml.fit_and_forecast([90000, 86000, 83000, 79500, 75000, 72000, 70000])
        self.assertEqual(r['direction'], 'decreasing')
        self.assertLess(r['forecasts'][0]['value'], 70000)

    def test_flat_noisy_series_is_stable(self):
        r = budget_ml.fit_and_forecast([50000, 52000, 48500, 51000, 49500, 50500])
        self.assertEqual(r['direction'], 'stable')

    def test_bounds_surround_prediction_and_are_not_negative(self):
        r = budget_ml.fit_and_forecast([10, 500, 20, 400, 30, 600, 40])
        for f in r['forecasts']:
            self.assertGreaterEqual(f['lower'], 0)
            self.assertLessEqual(f['lower'], f['value'])
            self.assertGreaterEqual(f['upper'], f['value'])

    def test_is_deterministic(self):
        vals = [40000, 42000, 45500, 47000, 52000, 54500]
        self.assertEqual(budget_ml.fit_and_forecast(vals)['forecasts'], budget_ml.fit_and_forecast(vals)['forecasts'])


class BudgetOverviewApiTests(TestCase):
    URL = '/api/finance/expenses/ai/budget/'

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user('boss', password='Password123!', role='ADMIN')
        self.viewer = User.objects.create_user('view', password='Password123!', role='VIEWER')
        self.client.force_authenticate(self.admin)

    def test_no_income_set_reports_no_income_status(self):
        add_expense(date.today().replace(day=1), 1000)
        r = self.client.get(self.URL)
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data['month']['expected_income'])
        self.assertEqual(r.data['month']['status'], 'no_income')
        self.assertFalse(r.data['model']['trained'])

    def test_spent_is_measured_against_expected_income(self):
        today = date.today()
        add_expense(today.replace(day=1), 3000)
        ExpectedIncome.objects.create(month=today.replace(day=1), amount=Decimal('10000'))
        m = self.client.get(self.URL).data['month']
        self.assertEqual(m['spent'], '3000.00')
        self.assertEqual(m['expected_income'], '10000.00')
        self.assertEqual(m['remaining'], '7000.00')
        self.assertEqual(m['pct_used'], 30.0)
        self.assertEqual(m['status'], 'ok')

    def test_over_budget_status(self):
        today = date.today()
        add_expense(today.replace(day=1), 12000)
        ExpectedIncome.objects.create(month=today.replace(day=1), amount=Decimal('10000'))
        m = self.client.get(self.URL).data['month']
        self.assertEqual(m['status'], 'over')
        self.assertEqual(m['remaining'], '-2000.00')

    def test_income_carries_forward_from_earlier_month(self):
        ExpectedIncome.objects.create(month=date(2020, 1, 1), amount=Decimal('50000'))
        m = self.client.get(self.URL).data['month']
        self.assertEqual(m['expected_income'], '50000.00')
        self.assertTrue(m['expected_inherited'])

    def test_model_trains_and_series_has_forecast_months(self):
        today = date.today()
        first = date(today.year, today.month, 1)
        for i in range(8, 0, -1):                       # eight completed months, rising spend
            idx = first.year * 12 + first.month - 1 - i
            add_expense(date(idx // 12, idx % 12 + 1, 10), 40000 + (8 - i) * 3000)
        data = self.client.get(self.URL).data
        self.assertTrue(data['model']['trained'])
        self.assertEqual(data['model']['direction'], 'increasing')
        kinds = [p['kind'] for p in data['series']]
        self.assertEqual(kinds.count('current'), 1)
        self.assertEqual(kinds.count('forecast'), budget_ml.HORIZON)
        self.assertEqual(kinds[-1], 'forecast')
        self.assertTrue(all(p['predicted'] and p['lower'] and p['upper'] for p in data['series'] if p['kind'] == 'forecast'))

    def test_months_param_validated(self):
        self.assertEqual(self.client.get(self.URL, {'months': 'abc'}).status_code, 400)

    def test_requires_login(self):
        self.assertIn(APIClient().get(self.URL).status_code, (401, 403))


class ExpectedIncomeCrudTests(TestCase):
    URL = '/api/finance/expected-income/'

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user('boss', password='Password123!', role='ADMIN')
        self.viewer = User.objects.create_user('view', password='Password123!', role='VIEWER')

    def test_create_normalises_month_to_first_day(self):
        self.client.force_authenticate(self.admin)
        r = self.client.post(self.URL, {'month': '2026-12-17', 'amount': '75000'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['month'], '2026-12-01')

    def test_posting_same_month_again_replaces_value(self):
        self.client.force_authenticate(self.admin)
        self.client.post(self.URL, {'month': '2026-12-01', 'amount': '75000'}, format='json')
        r = self.client.post(self.URL, {'month': '2026-12-20', 'amount': '80000'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(ExpectedIncome.objects.count(), 1)
        self.assertEqual(ExpectedIncome.objects.get().amount, Decimal('80000.00'))

    def test_rejects_zero_and_negative(self):
        self.client.force_authenticate(self.admin)
        for bad in ('0', '-5'):
            r = self.client.post(self.URL, {'month': '2026-12-01', 'amount': bad}, format='json')
            self.assertEqual(r.status_code, 400)

    def test_viewer_can_read_but_not_write(self):
        ExpectedIncome.objects.create(month=date(2026, 12, 1), amount=Decimal('1000'))
        self.client.force_authenticate(self.viewer)
        self.assertEqual(self.client.get(self.URL).status_code, 200)
        r = self.client.post(self.URL, {'month': '2026-11-01', 'amount': '500'}, format='json')
        self.assertEqual(r.status_code, 403)

    def test_delete(self):
        row = ExpectedIncome.objects.create(month=date(2026, 12, 1), amount=Decimal('1000'))
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(f'{self.URL}{row.id}/').status_code, 204)
        self.assertEqual(ExpectedIncome.objects.count(), 0)
