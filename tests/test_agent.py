import json
import unittest
from types import SimpleNamespace
from backend.agent import Dispute, run, tool, unsupported_numbers
from backend.data import seed

class Item:
    def __init__(self, name, call_id): self.type='function_call'; self.name=name; self.call_id=call_id; self.arguments='{}'
    def model_dump(self, **kwargs): return {'type': self.type, 'name': self.name, 'call_id': self.call_id, 'arguments': self.arguments}

class FakeClient:
    def __init__(self, decision): self.responses=self; self.step=0; self.decision=decision; self.tool_sets=[]
    def create(self, **kwargs):
        self.step += 1
        self.tool_sets.append({tool['name'] for tool in kwargs.get('tools', [])})
        if self.step == 1: return SimpleNamespace(status='completed', output=[Item('get_transaction','a'),Item('get_customer_history','b')])
        if self.step == 2: return SimpleNamespace(status='completed', output=[], output_text='Investigation complete.')
        if self.step == 3: return SimpleNamespace(status='completed', output=[Item('check_refund_policy','c'),Item('search_similar_cases','d')])
        if self.step == 4: return SimpleNamespace(status='completed', output=[], output_text='Policy reviewed.')
        if 'customer reply' in kwargs['instructions']: return SimpleNamespace(status='completed', output=[], output_text='Thank you. Our team will review your dispute.')
        return SimpleNamespace(status='completed', output=[], output_text=json.dumps({'decision':self.decision,'confidence':.9,'reason':'The policy and evidence support this decision.','policy_cited':'REF-30'}))

class AgentTests(unittest.TestCase):
    def setUp(self):
        seed(); self.dispute = Dispute(dispute_id='D-TEST', transaction_id='T-0001', customer_id='C-0001', claim='My order never arrived.')
    def test_seeded_policy_rules_cover_demo_examples(self):
        for transaction, expected in (('T-0001', ('refund', 'REF-30')), ('T-0016', ('reject', 'REJ-DELIVERED')), ('T-0026', ('escalate', 'ESC-LIMIT'))):
            dispute = self.dispute.model_copy(update={'transaction_id': transaction})
            state = {}
            tool('get_transaction', dispute, state)
            tool('get_customer_history', dispute, state)
            result = tool('check_refund_policy', dispute, state)
            self.assertEqual((result['suggested_decision'], result['rule_id']), expected)
    def test_numeric_check_compares_whole_values(self):
        self.assertTrue(unsupported_numbers('The amount is 2.', {'amount': 200}))
        self.assertFalse(unsupported_numbers('The amount is 200 dollars.', {'amount': 200.0}))
    def test_missing_customer_transaction_pair(self):
        self.assertEqual(tool('get_transaction',self.dispute.model_copy(update={'customer_id':'C-0002'}),{})['error'],'not_found')
    def test_specialists_have_separate_tools_and_save_draft(self):
        client=FakeClient('refund'); result=run(self.dispute,client)
        self.assertEqual(result['decision'],'refund'); self.assertIsNotNone(result['draft'])
        self.assertEqual(client.tool_sets[0],{'get_transaction','get_customer_history'})
        self.assertEqual(client.tool_sets[2],{'check_refund_policy','search_similar_cases'})
        self.assertEqual(client.tool_sets[-1],set())
        self.assertEqual(result['specialists'],['investigator','policy reviewer','coordinator','writer'])
    def test_progress_reports_real_stage_completions(self):
        events = []
        result = run(self.dispute, FakeClient('refund'), progress=lambda stage, status: events.append((stage, status)))
        self.assertIsNotNone(result['draft'])
        self.assertEqual(events, [(stage, status) for stage in ('investigator', 'policy', 'coordinator', 'writer') for status in ('running', 'complete')])
    def test_failed_investigation_never_reports_complete(self):
        events = []
        dispute = self.dispute.model_copy(update={'customer_id': 'C-0002'})
        result = run(dispute, FakeClient('refund'), progress=lambda stage, status: events.append((stage, status)))
        self.assertIsNone(result['draft'])
        self.assertEqual(events, [('investigator', 'running')])
    def test_confirmed_delivery_cannot_refund(self):
        self.assertEqual(run(self.dispute.model_copy(update={'transaction_id':'T-0016'}),FakeClient('refund'))['decision'],'escalate')
    def test_approval_limit_forces_escalation(self):
        self.assertEqual(run(self.dispute.model_copy(update={'transaction_id':'T-0026'}),FakeClient('refund'))['decision'],'escalate')

if __name__ == '__main__': unittest.main()
