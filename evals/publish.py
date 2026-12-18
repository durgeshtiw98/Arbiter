"""Publish the latest evaluation after manual review of all cases."""
import json
import sys
from pathlib import Path

if sys.argv[1:] != ['--reviewed']:
    sys.exit('Review evals/latest-review.json first, then run: python -m evals.publish --reviewed')
source = Path('evals/latest-review.json')
if not source.exists():
    sys.exit('No completed evaluation report found.')
report = json.loads(source.read_text())
Path('evals/published.json').write_text(json.dumps(report['metrics'], indent=2) + '\n')
print('Reviewed evaluation published to the local demo.')
