"""Local synthetic dataset configuration used by the demo."""
from pathlib import Path
from seed import POLICIES, REFERENCE_DATE, build_dataset, write_outputs

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
DB = DATA / 'disputes.db'


def seed():
    if not all(path.exists() for path in (DB, DATA / 'policies.json', DATA / 'past_cases.json')):
        if DB.exists():
            raise RuntimeError('Synthetic dataset is incomplete. Run seed.py to regenerate all files.')
        write_outputs(ROOT, *build_dataset(1000, 300, 500, 50, 42))
