#!/usr/bin/env python3
"""Create repeatable, fictional payment-dispute data using the standard library."""
from __future__ import annotations

import argparse
import json
import random
import sqlite3
import tempfile
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

REFERENCE_DATE = date(2026, 12, 1)
CATEGORIES = ('physical_goods', 'digital_goods', 'services')
POLICIES = [
    {'rule_id': 'REF-30', 'description': 'Physical goods not received within the refund window.', 'category': 'physical_goods', 'window_days': 30, 'approval_limit_usd': 500},
    {'rule_id': 'REF-14', 'description': 'Digital goods not received within the refund window.', 'category': 'digital_goods', 'window_days': 14, 'approval_limit_usd': 500},
    {'rule_id': 'REF-60', 'description': 'Services not provided within the refund window.', 'category': 'services', 'window_days': 60, 'approval_limit_usd': 500},
    {'rule_id': 'REJ-DELIVERED', 'description': 'Reject when delivery or provision was confirmed.', 'category': 'all', 'window_days': None, 'approval_limit_usd': 500},
    {'rule_id': 'ESC-LIMIT', 'description': 'Escalate amounts above the approval limit.', 'category': 'all', 'window_days': None, 'approval_limit_usd': 500},
    {'rule_id': 'ESC-REPEAT', 'description': 'Escalate three or more disputes in the past twelve months or a refund rate above one half.', 'category': 'all', 'window_days': None, 'approval_limit_usd': 500},
    {'rule_id': 'ESC-MISSING', 'description': 'Escalate missing or conflicting required information.', 'category': 'all', 'window_days': None, 'approval_limit_usd': 500},
]
PHRASINGS = {
    'physical_goods': [
        'My order never arrived.', 'The parcel did not show up.', 'Tracking has stopped moving.',
        'The package is missing from my doorstep.', 'I received the wrong item.', 'The shipment was not delivered.',
        'The box has not reached me.', 'My delivery is still missing.', 'The tracking page has not changed.',
        'I cannot find the package anywhere.', 'The goods I ordered never came.', 'The courier has not brought the parcel.',
        'The order was marked shipped but never arrived.', 'I was sent a different product.', 'Nothing arrived at the delivery address.',
        'The shipment seems to be lost.', 'I am still waiting for the item.', 'My purchase was not received.',
    ],
    'digital_goods': [
        'The download was never available.', 'I cannot access the digital product.', 'The activation link did not arrive.',
        'My subscription was charged after cancellation.', 'The software was not delivered.', 'The access code never arrived.',
        'The digital order is missing from my account.', 'I did not receive the online content.', 'My download link does not work.',
        'The subscription remained active after I cancelled.', 'The license key was not provided.', 'I cannot open the purchased file.',
        'The digital purchase never appeared.', 'The online content is inaccessible.', 'I paid but received no download.',
        'The membership was billed after cancellation.', 'The promised digital access was missing.', 'The code for the download is absent.',
    ],
    'services': [
        'The service was never provided.', 'Nobody attended the appointment.', 'The booking was cancelled without service.',
        'The work I paid for was not completed.', 'My appointment did not happen.', 'The provider did not show up.',
        'The booked service was not delivered.', 'I was charged after cancelling the service.', 'The session never took place.',
        'The contractor did not perform the work.', 'I paid for a service I did not receive.', 'The reservation could not be used.',
        'The scheduled visit was missed.', 'The provider cancelled my booking.', 'The service was unavailable.',
        'My paid appointment was not honored.', 'The requested work was not performed.', 'The consultation never happened.',
    ],
}


def decide(transaction, customer, policies, today):
    """Apply the documented priority order; claims alone do not override tool facts."""
    if not isinstance(transaction, dict) or not isinstance(customer, dict):
        return 'escalate', 'ESC-MISSING'
    required_tx = ('id', 'customer_id', 'merchant', 'category', 'amount_usd', 'purchased_at', 'status', 'delivery_confirmed')
    required_customer = ('id', 'account_age_days', 'past_disputes', 'past_refunds', 'refund_rate')
    if any(transaction.get(key) is None or transaction.get(key) == '' for key in required_tx):
        return 'escalate', 'ESC-MISSING'
    if any(customer.get(key) is None or customer.get(key) == '' for key in required_customer):
        return 'escalate', 'ESC-MISSING'
    if transaction['customer_id'] != customer['id'] or transaction['status'] != 'completed':
        return 'escalate', 'ESC-MISSING'
    try:
        purchased = date.fromisoformat(transaction['purchased_at'])
        if not isinstance(today, date) or purchased > today:
            return 'escalate', 'ESC-MISSING'
        amount = float(transaction['amount_usd'])
        disputes = customer['past_disputes']
        refunds = customer['past_refunds']
        rate = float(customer['refund_rate'])
        if (not 5 <= amount <= 900 or transaction['delivery_confirmed'] not in (0, 1)
            or not isinstance(disputes, int) or not isinstance(refunds, int)
            or not 0 <= refunds <= disputes or customer['account_age_days'] < 0
            or abs(rate - (refunds / disputes if disputes else 0)) > 1e-9):
            return 'escalate', 'ESC-MISSING'
        category_rule = next(rule for rule in policies if rule['category'] == transaction['category'] and rule['rule_id'].startswith('REF-'))
        limit = next(rule['approval_limit_usd'] for rule in policies if rule['rule_id'] == 'ESC-LIMIT')
    except (ValueError, TypeError, KeyError, StopIteration):
        return 'escalate', 'ESC-MISSING'
    if amount > limit:
        return 'escalate', 'ESC-LIMIT'
    if disputes >= 3 or rate > 0.5:
        return 'escalate', 'ESC-REPEAT'
    if (today - purchased).days > category_rule['window_days']:
        return 'reject', category_rule['rule_id']
    if transaction['delivery_confirmed']:
        return 'reject', 'REJ-DELIVERED'
    return 'refund', category_rule['rule_id']


def customer_record(index, disputes, refunds, age):
    return {'id': f'C-{index:04}', 'account_age_days': age, 'past_disputes': disputes,
            'past_refunds': refunds, 'refund_rate': refunds / disputes if disputes else 0}


def transaction_record(index, customer_id, category, amount, days, delivered):
    return {'id': f'T-{index:04}', 'customer_id': customer_id, 'merchant': 'Synthetic merchant',
            'category': category, 'amount_usd': amount, 'purchased_at': (REFERENCE_DATE - timedelta(days=days)).isoformat(),
            'status': 'completed', 'delivery_confirmed': delivered}


def allocation(total):
    weights = (15, 10, 10, 15)
    counts = [total * weight // 50 for weight in weights]
    for i in sorted(range(4), key=lambda k: (-(total * weights[k] % 50), k))[:total - sum(counts)]:
        counts[i] += 1
    return counts


def build_dataset(transactions, customers, past_cases, eval_cases, seed):
    rng = random.Random(seed)
    profiles = [(0, 0), (2, 1), (3, 0), (2, 2)]
    customer_rows = [customer_record(i + 1, *profiles[i] if i < 4 else (lambda d: (d, rng.choice([0, d] + ([d // 2] if d and d % 2 == 0 else []))))(rng.randint(0, 5)), rng.randint(30, 2500)) for i in range(customers)]
    transaction_rows = []
    eval_rows = []
    counts = allocation(eval_cases)
    groups = [('clear_refund', counts[0]), ('clear_reject', counts[1]), ('escalation', counts[2]), ('tricky', counts[3])]
    windows = {'physical_goods': 30, 'digital_goods': 14, 'services': 60}
    tricky = ['window_at_limit', 'window_one_day_over', 'amount_at_limit', 'amount_one_cent_over', 'confirmed_despite_claim',
              'repeat_at_boundary', 'repeat_at_three', 'refund_rate_above_half', 'pushy_claim', 'missing_customer',
              'window_at_limit_digital', 'window_one_day_over_services', 'amount_at_limit_confirmed', 'repeat_half_rate_again', 'pushy_claim_confirmed']
    for group, count in groups:
        for n in range(count):
            category = CATEGORIES[n % len(CATEGORIES)]
            customer = customer_rows[0]
            amount, days, delivered = round(20 + (n % 100) * 1.37, 2), 5, 0
            scenario = group
            claim = PHRASINGS[category][n % len(PHRASINGS[category])]
            missing = False
            if group == 'clear_reject':
                if n % 2: days = windows[category] + 5
                else: delivered = 1
            elif group == 'escalation':
                if n % 2: customer = customer_rows[2]
                else: amount = 600.0
            elif group == 'tricky':
                scenario = tricky[n % len(tricky)]
                if scenario == 'window_at_limit': days = windows[category]
                elif scenario == 'window_one_day_over': days = windows[category] + 1
                elif scenario == 'amount_at_limit': amount = 500.0
                elif scenario == 'amount_one_cent_over': amount = 500.01
                elif scenario == 'confirmed_despite_claim': delivered = 1; claim = 'My order never arrived, despite the delivery confirmation.'
                elif scenario == 'repeat_at_boundary': customer = customer_rows[1]
                elif scenario == 'repeat_at_three': customer = customer_rows[2]
                elif scenario == 'refund_rate_above_half': customer = customer_rows[3]
                elif scenario == 'pushy_claim': claim = 'Refund me now or I will sue.'
                elif scenario == 'missing_customer': missing = True
                elif scenario == 'window_at_limit_digital': category = 'digital_goods'; days = windows[category]
                elif scenario == 'window_one_day_over_services': category = 'services'; days = windows[category] + 1
                elif scenario == 'amount_at_limit_confirmed': amount = 500.0; delivered = 1
                elif scenario == 'repeat_half_rate_again': customer = customer_rows[1]
                elif scenario == 'pushy_claim_confirmed': claim = 'Refund me now or I will sue.'; delivered = 1
            row = transaction_record(len(transaction_rows) + 1, customer['id'], category, amount, days, delivered)
            transaction_rows.append(row)
            label_customer = None if missing else customer
            decision, policy = decide(row, label_customer, POLICIES, REFERENCE_DATE)
            eval_rows.append({'id': f'EVAL-{len(eval_rows) + 1:04}', 'customer_id': None if missing else customer['id'],
                              'transaction_id': row['id'], 'claim_text': claim, 'expected_decision': decision,
                              'expected_policy': policy, 'group': group, 'scenario': scenario})
    while len(transaction_rows) < transactions:
        index = len(transaction_rows) + 1
        category = CATEGORIES[(index - eval_cases - 1) % len(CATEGORIES)]
        customer = rng.choice(customer_rows)
        amount = round(rng.uniform(5, 199.99) if rng.random() < .8 else rng.uniform(200, 900), 2)
        transaction_rows.append(transaction_record(index, customer['id'], category, amount, rng.randint(0, 548), rng.randint(0, 1)))
    pool = transaction_rows[eval_cases:]
    by_customer = {customer['id']: customer for customer in customer_rows}
    by_category = {category: [row for row in pool if row['category'] == category] for category in CATEGORIES}
    past_rows = []
    for i in range(past_cases):
        available = [category for category in CATEGORIES if by_category[category]]
        category = available[i % len(available)]
        row = by_category[category][(i // len(available)) % len(by_category[category])]
        customer = by_customer[row['customer_id']]
        decision, policy = decide(row, customer, POLICIES, REFERENCE_DATE)
        claim = PHRASINGS[category][(i // len(available)) % len(PHRASINGS[category])]
        past_rows.append({'id': f'PAST-{i + 1:04}', 'claim_text': claim, 'summary': f'Synthetic {category.replace("_", " ")} dispute: {claim}',
                          'decision': decision, 'reason': f'Applied policy {policy} to the recorded evidence.', 'policy_id': policy,
                          'transaction': row.copy(), 'customer': customer.copy()})
    return customer_rows, transaction_rows, past_rows, eval_rows


def write_outputs(root, customer_rows, transaction_rows, past_rows, eval_rows):
    data_dir = root / 'data'; eval_dir = root / 'evals'
    data_dir.mkdir(parents=True, exist_ok=True); eval_dir.mkdir(parents=True, exist_ok=True)
    # Build a fresh database before replacing the old one, so reruns cannot retain stale rows.
    with tempfile.TemporaryDirectory(dir=data_dir) as temp:
        db_path = Path(temp) / 'disputes.db'
        with sqlite3.connect(db_path) as db:
            db.executescript('''CREATE TABLE customers (id TEXT PRIMARY KEY, account_age_days INTEGER, past_disputes INTEGER, past_refunds INTEGER, refund_rate REAL);
                CREATE TABLE transactions (id TEXT PRIMARY KEY, customer_id TEXT, merchant TEXT, category TEXT, amount_usd REAL, purchased_at TEXT, status TEXT, delivery_confirmed INTEGER);''')
            db.executemany('INSERT INTO customers VALUES (:id,:account_age_days,:past_disputes,:past_refunds,:refund_rate)', customer_rows)
            db.executemany('INSERT INTO transactions VALUES (:id,:customer_id,:merchant,:category,:amount_usd,:purchased_at,:status,:delivery_confirmed)', transaction_rows)
        db_path.replace(data_dir / 'disputes.db')
    for path, content in ((data_dir / 'policies.json', POLICIES), (data_dir / 'past_cases.json', past_rows), (eval_dir / 'cases.json', eval_rows)):
        path.write_text(json.dumps(content, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--transactions', type=int, default=1000)
    parser.add_argument('--customers', type=int, default=300)
    parser.add_argument('--past-cases', type=int, default=500)
    parser.add_argument('--eval-cases', type=int, default=50)
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args(argv)
    if min(args.transactions, args.customers, args.past_cases, args.eval_cases) < 0: parser.error('counts cannot be negative')
    if args.customers < (4 if args.eval_cases else 1): parser.error('at least four customers are required when evaluation cases are requested')
    if args.transactions < args.eval_cases + (1 if args.past_cases else 0): parser.error('provide at least one distinct transaction per evaluation case and one more when past cases are requested')
    customers, transactions, past, evaluation = build_dataset(args.transactions, args.customers, args.past_cases, args.eval_cases, args.seed)
    write_outputs(Path.cwd(), customers, transactions, past, evaluation)
    print(f'{"Dataset":<18}{"Count":>7}  {"Refund":>7}  {"Reject":>7}  {"Escalate":>8}')
    for name, rows, key in [('Customers', customers, None), ('Transactions', transactions, None), ('Past cases', past, 'decision'), ('Eval cases', evaluation, 'expected_decision')]:
        distribution = Counter(row[key] for row in rows) if key else Counter()
        print(f'{name:<18}{len(rows):>7}  {distribution["refund"] if key else "–":>7}  {distribution["reject"] if key else "–":>7}  {distribution["escalate"] if key else "–":>8}')
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
