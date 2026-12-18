"""In-memory local-demo jobs. Do not use this job store for a public deployment."""
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from uuid import uuid4
from copy import deepcopy
from .agent import Dispute, run

STAGES = ('investigator', 'policy', 'coordinator', 'writer')
_jobs = {}
_lock = Lock()
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix='arbiter')


def create_job(dispute: Dispute):
    job_id = uuid4().hex
    with _lock:
        if sum(job['status'] in ('queued', 'running') for job in _jobs.values()) >= 8:
            return None
        # Keep a bounded history, without evicting jobs that are still running.
        while len(_jobs) >= 100:
            oldest = next((key for key, item in _jobs.items() if item['status'] in ('complete', 'failed')), None)
            if oldest is None: return None
            del _jobs[oldest]
        _jobs[job_id] = {'status': 'queued', 'stages': {stage: 'pending' for stage in STAGES}, 'result': None, 'error': None}
    _pool.submit(_execute, job_id, dispute)
    return job_id


def _execute(job_id, dispute):
    def update(stage, status):
        with _lock:
            _jobs[job_id]['status'] = 'running'
            _jobs[job_id]['stages'][stage] = status
    try:
        result = run(dispute, progress=update)
        with _lock:
            job = _jobs[job_id]
            job['result'] = result
            if result.get('draft') is not None:
                job['status'] = 'complete'
            else:
                job['status'] = 'failed'
                job['error'] = result.get('reason') or 'The agent could not complete the review.'
                active = next((stage for stage, state in job['stages'].items() if state == 'running'), None)
                if active: job['stages'][active] = 'failed'
    except Exception:
        with _lock:
            job = _jobs[job_id]
            job['status'] = 'failed'
            job['error'] = 'The review could not be completed. Please try again.'
            active = next((stage for stage, state in job['stages'].items() if state == 'running'), None)
            if active: job['stages'][active] = 'failed'


def get_job(job_id):
    with _lock:
        return deepcopy(_jobs.get(job_id))
