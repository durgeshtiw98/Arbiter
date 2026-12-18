import json
import math
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .agent import Dispute, run
from .data import ROOT, seed
from .jobs import create_job, get_job

app = FastAPI(title='Arbiter synthetic dispute agent')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:3000', 'http://127.0.0.1:3000', 'https://arbiter-two-mu.vercel.app'], allow_methods=['GET', 'POST'], allow_headers=['Content-Type'])

@app.get('/api/health')
def health():
    return {'status': 'ok'}

@app.get('/api/examples')
def examples():
    seed()
    return [{'dispute_id': 'D-2041', 'transaction_id': 'T-0001', 'customer_id': 'C-0001', 'claim': 'My order never arrived.'}, {'dispute_id': 'D-2042', 'transaction_id': 'T-0016', 'customer_id': 'C-0001', 'claim': 'My order never arrived.'}, {'dispute_id': 'D-2043', 'transaction_id': 'T-0026', 'customer_id': 'C-0001', 'claim': 'My order never arrived.'}]

@app.post('/api/decisions')
def decide(dispute: Dispute):
    return run(dispute)

@app.get('/api/evaluation')
def evaluation():
    path = ROOT / 'evals' / 'published.json'
    if not path.exists():
        return {'status': 'pending'}
    try:
        row = json.loads(path.read_text())
        rate = float(row['pass_rate'])
        count = int(row['cases'])
        if not math.isfinite(rate) or not 0 <= rate <= 1 or count <= 0:
            raise ValueError('Invalid evaluation result')
        return {'status': 'available', 'pass_rate': rate, 'cases': count, 'date': row['date'], 'model': row['model']}
    except (KeyError, TypeError, ValueError, OSError):
        return {'status': 'pending'}

@app.post('/api/reviews', status_code=202)
def start_review(dispute: Dispute):
    job_id = create_job(dispute)
    if not job_id:
        raise HTTPException(status_code=429, detail='Too many reviews are running. Try again shortly.')
    return {'job_id': job_id}

@app.get('/api/reviews/{job_id}')
def review_status(job_id: str):
    if len(job_id) != 32 or not all(c in '0123456789abcdef' for c in job_id):
        raise HTTPException(status_code=404, detail='Review not found.')
    job = get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail='Review not found or expired.')
    return job
