"""AI assistant tests: read-only tools are accurate, the chat endpoint is secured,
and the tool-use loop works (Claude is faked, so no API key or network is needed)."""
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.assistant import tools
from apps.cows.models import Cow
from apps.finance.models import FarmExpense, Payment
from apps.production.models import MilkCollection, MilkRecord
from apps.supply.models import Buyer, MilkRate, SupplyRecord


def _seed():
    c1 = Cow.objects.create(cow_code='A-001', display_name='Lakshmi', status='ACTIVE')
    c2 = Cow.objects.create(cow_code='A-002', display_name='Gauri', status='ACTIVE')
    Cow.objects.create(cow_code='A-003', display_name='Annapurna', status='DRY')
    MilkRecord.objects.create(cow=c1, production_date=date(2026, 11, 3), session='MORNING', quantity_litres=Decimal('15.00'))
    MilkRecord.objects.create(cow=c1, production_date=date(2026, 11, 3), session='EVENING', quantity_litres=Decimal('10.00'))
    MilkRecord.objects.create(cow=c2, production_date=date(2026, 11, 3), session='MORNING', quantity_litres=Decimal('10.00'))
    MilkRecord.objects.create(cow=c2, production_date=date(2026, 12, 1), session='MORNING', quantity_litres=Decimal('4.00'))
    buyer = Buyer.objects.create(name='Test Coop', phone='9999999999')
    rate = MilkRate.objects.create(rate_per_litre=Decimal('40.00'), effective_from=date(2026, 1, 1))
    SupplyRecord.objects.create(buyer=buyer, rate=rate, supply_date=date(2026, 11, 3), session='FULL_DAY',
                                quantity_litres=Decimal('35.00'), rate_per_litre_applied=Decimal('40.00'),
                                total_amount=Decimal('1400.00'))
    Payment.objects.create(buyer=buyer, payment_date=date(2026, 11, 10), amount=Decimal('500.00'), method='UPI')
    FarmExpense.objects.create(expense_date=date(2026, 11, 5), category='FEED', amount=Decimal('300.00'), description='Cattle feed')
    FarmExpense.objects.create(expense_date=date(2026, 11, 6), category='LABOR', amount=Decimal('200.00'), description='Wages')
    return c1, c2


class AssistantToolsTests(TestCase):
    def setUp(self):
        _seed()
        self.nov = {'date_from': '2026-11-01', 'date_to': '2026-11-30'}

    def test_herd_production_total_and_grouping(self):
        r = tools.run_tool('herd_production', {**self.nov, 'group_by': 'session'})
        self.assertEqual(r['total_litres'], '35.00')
        self.assertEqual({x['period']: x['litres'] for x in r['rows']}, {'MORNING': '25.00', 'EVENING': '10.00'})

    def test_herd_production_prefers_measured_total(self):
        MilkCollection.objects.create(collection_date=date(2026, 11, 3), session='MORNING',
                                      measured_total_litres=Decimal('30.00'))
        r = tools.run_tool('herd_production', {**self.nov})
        self.assertEqual(r['total_litres'], '40.00')  # 30 measured + 10 evening

    def test_cow_production_lookup_by_name_and_code(self):
        by_name = tools.run_tool('cow_production', {'cow': 'lakshmi', **self.nov})
        by_code = tools.run_tool('cow_production', {'cow': 'A-001', **self.nov})
        self.assertEqual(by_name['total_litres'], '25.00')
        self.assertEqual(by_name, by_code)
        self.assertIn('error', tools.run_tool('cow_production', {'cow': 'nobody'}))

    def test_cow_ranking_orders(self):
        top = tools.run_tool('cow_ranking', {'date_from': '2026-11-01', 'date_to': '2026-12-31', 'limit': 1})
        self.assertEqual(top['cows'][0]['cow_code'], 'A-001')
        bottom = tools.run_tool('cow_ranking', {'date_from': '2026-11-01', 'date_to': '2026-12-31', 'order': 'bottom', 'limit': 1})
        self.assertEqual(bottom['cows'][0]['cow_code'], 'A-002')

    def test_money_tools(self):
        self.assertEqual(tools.run_tool('supply_summary', self.nov)['total_billed_inr'], '1400.00')
        self.assertEqual(tools.run_tool('payments_summary', self.nov)['total_received_inr'], '500.00')
        self.assertEqual(tools.run_tool('expenses_summary', self.nov)['total_expenses_inr'], '500.00')
        self.assertEqual(tools.run_tool('expenses_summary', {**self.nov, 'category': 'feed'})['total_expenses_inr'], '300.00')
        p = tools.run_tool('profit_summary', self.nov)
        self.assertEqual(p['net_on_billed_basis_inr'], '900.00')
        self.assertEqual(p['net_on_cash_basis_inr'], '0.00')

    def test_buyer_balances_and_no_contact_leak(self):
        r = tools.run_tool('buyer_balances', {})
        self.assertEqual(r['buyers'][0]['outstanding_inr'], '900.00')
        self.assertNotIn('9999999999', str(tools.run_tool('buyer_balances', {})))

    def test_bad_inputs_return_errors_not_exceptions(self):
        self.assertIn('error', tools.run_tool('herd_production', {'date_from': 'not-a-date'}))
        self.assertIn('error', tools.run_tool('drop_database', {}))

    def test_every_tool_runs(self):
        for name in tools.TOOLS:
            self.assertNotIn('error', tools.run_tool(name, {'cow': 'A-001'}), name)


class FakeClient:
    """Scripted stand-in for the Anthropic client: one tool call, then a final answer."""
    def __init__(self):
        self.calls = 0
        self.messages = SimpleNamespace(create=self._create)

    def _create(self, **kw):
        self.calls += 1
        if self.calls == 1:
            block = SimpleNamespace(type='tool_use', id='tu_1', name='herd_production',
                                    input={'date_from': '2026-11-01', 'date_to': '2026-11-30'})
            return SimpleNamespace(stop_reason='tool_use', content=[block])
        tool_result = kw['messages'][-1]['content'][0]['content']
        assert '35.00' in tool_result
        return SimpleNamespace(stop_reason='end_turn', content=[SimpleNamespace(type='text', text='You produced 35.00 L.')])


class AssistantEndpointTests(TestCase):
    def setUp(self):
        # Pin the provider so a developer's real .env (e.g. ASSISTANT_PROVIDER=gemini) can't leak into tests.
        env = patch.dict('os.environ', {'ASSISTANT_PROVIDER': 'anthropic'})
        env.start()
        self.addCleanup(env.stop)
        _seed()
        self.api = APIClient()
        self.viewer = User.objects.create_user(username='av', password='Password123!', role='VIEWER')
        self.url = '/api/assistant/chat/'
        self.body = {'messages': [{'role': 'user', 'content': 'How much milk in November?'}]}

    def test_requires_authentication(self):
        self.assertEqual(self.api.post(self.url, self.body, format='json').status_code, 401)

    def test_empty_conversation_rejected(self):
        self.api.force_authenticate(self.viewer)
        self.assertEqual(self.api.post(self.url, {'messages': []}, format='json').status_code, 400)

    def test_not_configured_returns_503(self):
        self.api.force_authenticate(self.viewer)
        with patch.dict('os.environ', {'ANTHROPIC_API_KEY': ''}):
            self.assertEqual(self.api.post(self.url, self.body, format='json').status_code, 503)

    def test_viewer_gets_answer_via_tool_loop(self):
        self.api.force_authenticate(self.viewer)
        fake = FakeClient()
        with patch('apps.assistant.service.get_client', return_value=fake):
            res = self.api.post(self.url, self.body, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['reply'], 'You produced 35.00 L.')
        self.assertEqual(res.data['tools_used'], ['herd_production'])

    def test_upstream_failure_is_502_without_details(self):
        self.api.force_authenticate(self.viewer)
        with patch('apps.assistant.service.get_client', side_effect=RuntimeError('secret internals')):
            res = self.api.post(self.url, self.body, format='json')
        self.assertEqual(res.status_code, 502)
        self.assertNotIn('secret', str(res.data))

    def test_history_is_sanitised(self):
        from apps.assistant.service import clean_history
        out = clean_history([
            {'role': 'assistant', 'content': 'stray'}, {'role': 'system', 'content': 'hack'},
            {'role': 'user', 'content': 'hi'}, {'role': 'user', 'content': 'x' * 5000},
        ])
        self.assertEqual([m['role'] for m in out], ['user', 'user'])
        self.assertEqual(len(out[1]['content']), 2000)


class GeminiFlowTests(TestCase):
    """Gemini path with a scripted fake client (no key/network)."""
    def setUp(self):
        _seed()
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_user(username='gv', password='Password123!', role='VIEWER'))

    def test_gemini_not_configured_503(self):
        with patch.dict('os.environ', {'ASSISTANT_PROVIDER': 'gemini', 'GEMINI_API_KEY': ''}):
            res = self.api.post('/api/assistant/chat/', {'messages': [{'role': 'user', 'content': 'hi'}]}, format='json')
        self.assertEqual(res.status_code, 503)

    def test_gemini_tool_loop(self):
        from google.genai import types
        state = {'n': 0}

        def generate_content(model, contents, config):
            state['n'] += 1
            if state['n'] == 1:
                call = types.FunctionCall(name='herd_production', args={'date_from': '2026-11-01', 'date_to': '2026-11-30'})
                content = types.Content(role='model', parts=[types.Part(function_call=call)])
                return SimpleNamespace(function_calls=[call], candidates=[SimpleNamespace(content=content)], text=None)
            result = contents[-1].parts[0].function_response.response['result']
            assert result['total_litres'] == '35.00'
            return SimpleNamespace(function_calls=None, candidates=[], text='You produced 35.00 L.')

        fake = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
        with patch.dict('os.environ', {'ASSISTANT_PROVIDER': 'gemini'}), \
             patch('apps.assistant.service.get_gemini_client', return_value=fake):
            res = self.api.post('/api/assistant/chat/', {'messages': [{'role': 'user', 'content': 'milk in Nov?'}]}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['reply'], 'You produced 35.00 L.')
        self.assertEqual(res.data['tools_used'], ['herd_production'])


class OllamaFlowTests(TestCase):
    """Offline (Ollama) path with a scripted fake server response."""
    def setUp(self):
        _seed()
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_user(username='ov', password='Password123!', role='VIEWER'))
        env = patch.dict('os.environ', {'ASSISTANT_PROVIDER': 'ollama'})
        env.start()
        self.addCleanup(env.stop)
        self.body = {'messages': [{'role': 'user', 'content': 'milk in Nov?'}]}

    def test_ollama_tool_loop(self):
        state = {'n': 0}

        def fake_chat(payload):
            state['n'] += 1
            self.assertEqual(payload['messages'][0]['role'], 'system')
            if state['n'] == 1:
                return {'message': {'role': 'assistant', 'content': '', 'tool_calls': [
                    {'function': {'name': 'herd_production', 'arguments': {'date_from': '2026-11-01', 'date_to': '2026-11-30'}}}]}}
            last = payload['messages'][-1]
            self.assertEqual(last['role'], 'tool')
            self.assertIn('35.00', last['content'])
            return {'message': {'role': 'assistant', 'content': 'You produced 35.00 L.'}}

        with patch('apps.assistant.service._ollama_chat', side_effect=fake_chat):
            res = self.api.post('/api/assistant/chat/', self.body, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['reply'], 'You produced 35.00 L.')
        self.assertEqual(res.data['tools_used'], ['herd_production'])

    def test_string_arguments_are_parsed(self):
        replies = iter([
            {'message': {'role': 'assistant', 'content': '', 'tool_calls': [
                {'function': {'name': 'farm_overview', 'arguments': '{}'}}]}},
            {'message': {'role': 'assistant', 'content': 'ok'}},
        ])
        with patch('apps.assistant.service._ollama_chat', side_effect=lambda p: next(replies)):
            res = self.api.post('/api/assistant/chat/', self.body, format='json')
        self.assertEqual(res.data['tools_used'], ['farm_overview'])

    def test_ollama_not_running_gives_503_with_hint(self):
        with patch('apps.assistant.service.urllib.request.urlopen', side_effect=__import__('urllib.error').error.URLError('refused')):
            res = self.api.post('/api/assistant/chat/', self.body, format='json')
        self.assertEqual(res.status_code, 503)
        self.assertIn('Ollama', res.data['detail'])


class OfflineAssistantTests(TestCase):
    """Rule-based assistant: question -> tool -> templated answer, checked against known data."""
    def setUp(self):
        _seed()
        env = patch.dict('os.environ', {'ASSISTANT_PROVIDER': 'offline'})
        env.start()
        self.addCleanup(env.stop)

    def ask(self, q):
        from apps.assistant.offline import answer
        return answer(q)

    def test_period_parsing(self):
        from apps.assistant.offline import parse_period
        today = date(2026, 12, 18)
        self.assertEqual(parse_period('last month', today)[:2], (date(2026, 11, 1), date(2026, 11, 30)))
        self.assertEqual(parse_period('this week', today)[:2], (date(2026, 12, 14), date(2026, 12, 18)))
        self.assertEqual(parse_period('last 7 days', today)[:2], (date(2026, 12, 12), date(2026, 12, 18)))
        self.assertEqual(parse_period('in november', today)[:2], (date(2026, 11, 1), date(2026, 11, 30)))
        self.assertEqual(parse_period('december 2025', today)[:2], (date(2025, 12, 1), date(2025, 12, 31)))
        self.assertEqual(parse_period('on 2026-11-03', today)[:2], (date(2026, 11, 3), date(2026, 11, 3)))
        self.assertFalse(parse_period('milk', today)[3])

    def test_indian_rupee_format(self):
        from apps.assistant.offline import inr
        self.assertEqual(inr('1234567.5'), '₹12,34,567.50')
        self.assertEqual(inr('900'), '₹900.00')
        self.assertEqual(inr('-1500'), '-₹1,500.00')

    def test_milk_question(self):
        r = self.ask('How much milk did we produce in November 2026?')
        self.assertIn('35.00 L', r['reply'])
        self.assertIn('Morning: 25.00 L', r['reply'])

    def test_cow_by_name(self):
        self.assertIn('25.00 L', self.ask('milk from lakshmi in november')['reply'])

    def test_ranking_top_n(self):
        r = self.ask('Which 1 cows produced the most in november?')['reply']
        self.assertIn('1. Lakshmi (A-001): 25.00 L', r)
        self.assertNotIn('Gauri', r)

    def test_money_questions(self):
        self.assertIn('₹900.00', self.ask('What is the outstanding balance from buyers?')['reply'])
        self.assertIn('₹300.00', self.ask('How much did we spend on feed in november?')['reply'])
        self.assertIn('₹500.00', self.ask('payments received in november')['reply'])
        self.assertIn('₹1,400.00', self.ask('how much milk did we sell in november')['reply'])
        p = self.ask('profit in november')['reply']
        self.assertIn('₹900.00', p)

    def test_cow_status_and_rate(self):
        self.assertIn('Annapurna', self.ask('Which cows are sick or dry right now?')['reply'])
        self.assertIn('₹40.00 per litre', self.ask('what is the current milk rate?')['reply'])

    def test_no_data_unknown_and_help(self):
        self.assertIn('no milk records', self.ask('milk produced in march 2020')['reply'])
        self.assertIn('Type help', self.ask('tell me a joke')['reply'])
        self.assertIn('Try asking', self.ask('help')['reply'])

    def test_endpoint_end_to_end(self):
        api = APIClient()
        api.force_authenticate(User.objects.create_user(username='off', password='Password123!', role='VIEWER'))
        res = api.post('/api/assistant/chat/', {'messages': [{'role': 'user', 'content': 'milk in november'}]}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertIn('35.00 L', res.data['reply'])
        self.assertEqual(res.data['tools_used'], ['herd_production', 'herd_production'])

    def test_all_frontend_suggestions_are_understood(self):
        for q in ['How much milk did we produce this month?', 'Which 5 cows produced the most in the last 30 days?',
                  'What is the outstanding balance from buyers?', 'What did we spend on feed this month?',
                  'Show profit for the last 30 days', 'Which cows are sick or dry right now?']:
            self.assertNotIn("didn't understand", self.ask(q)['reply'], q)
