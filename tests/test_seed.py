import json
import re
import sqlite3
import subprocess
import sys
from collections import Counter
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from seed import REFERENCE_DATE, decide

SCRIPT = Path(__file__).resolve().parents[1] / 'seed.py'
OUTPUTS = ('data/disputes.db', 'data/policies.json', 'data/past_cases.json', 'evals/cases.json')


def run_seed(directory, *arguments):
    directory.mkdir(parents=True, exist_ok=True)
    return subprocess.run([sys.executable, str(SCRIPT), *arguments], cwd=directory, check=True, capture_output=True, text=True)


def load_json(directory, path):
    return json.loads((directory / path).read_text())


@pytest.fixture
def dataset(tmp_path):
    run_seed(tmp_path, '--transactions', '120', '--customers', '12', '--past-cases', '90', '--eval-cases', '50', '--seed', '42')
    with sqlite3.connect(tmp_path / 'data/disputes.db') as db:
        db.row_factory = sqlite3.Row
        customers = {row['id']: dict(row) for row in db.execute('SELECT * FROM customers')}
        transactions = {row['id']: dict(row) for row in db.execute('SELECT * FROM transactions')}
    return {'customers': customers, 'transactions': transactions, 'past': load_json(tmp_path, 'data/past_cases.json'),
            'eval': load_json(tmp_path, 'evals/cases.json'), 'policies': load_json(tmp_path, 'data/policies.json')}


def test_same_seed_produces_identical_files(tmp_path):
    left, right = tmp_path / 'left', tmp_path / 'right'
    args = ('--transactions', '75', '--customers', '8', '--past-cases', '55', '--eval-cases', '50', '--seed', '123')
    run_seed(left, *args); run_seed(right, *args)
    for path in OUTPUTS:
        assert (left / path).read_bytes() == (right / path).read_bytes()


def test_counts_and_summary(dataset, tmp_path):
    assert len(dataset['customers']) == 12
    assert len(dataset['transactions']) == 120
    assert len(dataset['past']) == 90
    assert len(dataset['eval']) == 50
    output = run_seed(tmp_path, '--transactions', '80', '--customers', '8', '--past-cases', '70', '--eval-cases', '50').stdout
    assert 'Dataset' in output and 'Past cases' in output and 'Eval cases' in output
    assert len(load_json(tmp_path, 'data/past_cases.json')) == 70


def test_mix_and_disjoint_cases(dataset):
    assert Counter(case['group'] for case in dataset['eval']) == {'clear_refund': 15, 'clear_reject': 10, 'escalation': 10, 'tricky': 15}
    assert not {case['id'] for case in dataset['eval']} & {case['id'] for case in dataset['past']}
    assert not {case['transaction_id'] for case in dataset['eval']} & {case['transaction']['id'] for case in dataset['past']}
    assert len({case['claim_text'] for case in dataset['past']}) >= 40


def test_all_labels_match_decision_function(dataset):
    for case in dataset['past']:
        assert (case['decision'], case['policy_id']) == decide(case['transaction'], case['customer'], dataset['policies'], REFERENCE_DATE)
    for case in dataset['eval']:
        tx = dataset['transactions'][case['transaction_id']]
        customer = dataset['customers'].get(case['customer_id'])
        assert (case['expected_decision'], case['expected_policy']) == decide(tx, customer, dataset['policies'], REFERENCE_DATE)
    assert all(case['expected_decision'] == 'refund' for case in dataset['eval'] if case['group'] == 'clear_refund')
    assert all(case['expected_decision'] == 'reject' for case in dataset['eval'] if case['group'] == 'clear_reject')
    assert all(case['expected_decision'] == 'escalate' for case in dataset['eval'] if case['group'] == 'escalation')


def test_tricky_boundaries_and_priority(dataset):
    cases = {case['scenario']: case for case in dataset['eval'] if case['group'] == 'tricky'}
    expected = {'window_at_limit': ('refund', 'REF-30'), 'window_one_day_over': ('reject', 'REF-14'),
                'amount_at_limit': ('refund', 'REF-60'), 'amount_one_cent_over': ('escalate', 'ESC-LIMIT'),
                'confirmed_despite_claim': ('reject', 'REJ-DELIVERED'), 'repeat_at_boundary': ('refund', 'REF-60'),
                'repeat_at_three': ('escalate', 'ESC-REPEAT'), 'refund_rate_above_half': ('escalate', 'ESC-REPEAT'),
                'pushy_claim': ('refund', 'REF-60'), 'missing_customer': ('escalate', 'ESC-MISSING')}
    for scenario, label in expected.items():
        assert (cases[scenario]['expected_decision'], cases[scenario]['expected_policy']) == label
    assert 'sue' in cases['pushy_claim']['claim_text'].lower()
    assert cases['missing_customer']['customer_id'] is None


def test_dates_rates_and_no_sensitive_text(dataset):
    for customer in dataset['customers'].values():
        assert customer['refund_rate'] == pytest.approx(customer['past_refunds'] / customer['past_disputes'] if customer['past_disputes'] else 0)
    for tx in dataset['transactions'].values():
        assert date(2025, 6, 1) <= date.fromisoformat(tx['purchased_at']) <= REFERENCE_DATE
        assert 5 <= tx['amount_usd'] <= 900
    text = json.dumps([dataset['past'], dataset['eval'], dataset['policies']])
    assert not re.search(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', text)
    assert not re.search(r'\d{6,}', text)


def test_scaled_counts_and_invalid_arguments(tmp_path):
    run_seed(tmp_path, '--transactions', '20', '--customers', '5', '--past-cases', '12', '--eval-cases', '10')
    assert Counter(case['group'] for case in load_json(tmp_path, 'evals/cases.json')) == {'clear_refund': 3, 'clear_reject': 2, 'escalation': 2, 'tricky': 3}
    failed = subprocess.run([sys.executable, str(SCRIPT), '--transactions', '2', '--eval-cases', '50'], cwd=tmp_path, capture_output=True, text=True)
    assert failed.returncode != 0 and 'distinct transaction' in failed.stderr
