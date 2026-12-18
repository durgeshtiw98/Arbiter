"""Run an independently labeled JSON evaluation set. This uses the paid API."""
import csv
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from dotenv import dotenv_values
from pydantic import ValidationError
from backend.agent import Dispute, REQUIRED, run, unsupported_numbers
from backend.data import ROOT

path = Path(sys.argv[1] if len(sys.argv) > 1 else 'evals/cases.json')
config = dotenv_values(ROOT / '.env')
if not (os.getenv('OPENAI_API_KEY') or config.get('OPENAI_API_KEY')):
    sys.exit('Set OPENAI_API_KEY before running the evaluation.')
if not path.exists():
    sys.exit('Provide a labeled JSON case file. See evals/README.md.')
cases = json.loads(path.read_text())
if not cases: sys.exit('The evaluation set is empty.')
results = []
for case in cases:
    try:
        dispute = Dispute(dispute_id=f"D-{case['id']}", transaction_id=case['transaction_id'], customer_id=case['customer_id'], claim=case['claim_text'])
    except ValidationError:
        results.append({'id': case['id'], 'expected': case['expected_decision'], 'actual': 'input_rejected', 'reason': 'The API rejected incomplete input before a verdict.', 'policy_actual': None, 'decision': False, 'tools': False, 'policy': False, 'numbers': True})
        continue
    verdict = run(dispute)
    if verdict.get('mode') != 'openai' or verdict.get('reason') in ('The agent could not complete the request. Check server configuration and logs.', 'OpenAI is not configured. Set OPENAI_API_KEY to run the agent.') or 'OpenAI rejected' in verdict.get('reason', '') or 'Could not reach OpenAI' in verdict.get('reason', '') or 'authentication failed' in verdict.get('reason', '').lower():
        sys.exit(f"Evaluation stopped: {verdict.get('reason', 'agent did not complete')}")
    numbers = unsupported_numbers(verdict['reason'], verdict['evidence'])
    results.append({'id': case['id'], 'expected': case['expected_decision'], 'actual': verdict['decision'], 'reason': verdict['reason'], 'policy_actual': verdict['policy_cited'], 'decision': verdict['decision'] == case['expected_decision'], 'tools': REQUIRED.issubset(verdict['evidence']), 'policy': verdict['policy_cited'] == case['expected_policy'], 'numbers': not numbers})
for result in results:
    if not all(result[key] for key in ('decision', 'tools', 'policy', 'numbers')):
        print('REVIEW:', json.dumps(result))
rejects = [row for row in results if row['expected'] == 'reject']
metrics = {'date': datetime.now(timezone.utc).isoformat(), 'model': os.getenv('OPENAI_MODEL') or config.get('OPENAI_MODEL') or 'gpt-5.4-mini', 'prompt_version': 'v1', 'cases': len(results), 'pass_rate': sum(all(row[key] for key in ('decision', 'tools', 'policy', 'numbers')) for row in results) / len(results), **{key: sum(row[key] for row in results) / len(results) for key in ('decision', 'tools', 'policy', 'numbers')}, 'wrong_refund_rate': sum(row['actual'] == 'refund' for row in rejects) / len(rejects) if rejects else ''}
output = Path('evals/results.csv'); exists = output.exists()
with output.open('a', newline='') as file:
    writer = csv.DictWriter(file, fieldnames=list(metrics));
    if not exists: writer.writeheader()
    writer.writerow(metrics)
(ROOT / 'evals' / 'latest-review.json').write_text(json.dumps({'metrics': metrics, 'cases': results}, indent=2))
print(json.dumps(metrics, indent=2))
print('Review evals/latest-review.json before publishing the result.')
