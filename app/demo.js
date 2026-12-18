'use client';

import { useEffect, useRef, useState } from 'react';
import useWakeNotice from './use-wake-notice';

const examples = [
  { label: 'Delivery not confirmed · $20.00', dispute_id: 'D-2041', transaction_id: 'T-0001', customer_id: 'C-0001', claim: 'My order never arrived.' },
  { label: 'Delivery confirmed · $20.00', dispute_id: 'D-2042', transaction_id: 'T-0016', customer_id: 'C-0001', claim: 'My order never arrived.' },
  { label: 'Above approval limit · $600.00', dispute_id: 'D-2043', transaction_id: 'T-0026', customer_id: 'C-0001', claim: 'My order never arrived.' },
];
const stages = [
  ['investigator', 'Investigator', 'Checks the transaction and customer history'],
  ['policy', 'Policy reviewer', 'Reviews policy and similar cases'],
  ['coordinator', 'Coordinator', 'Checks the evidence and recommendation'],
  ['writer', 'Writer', 'Prepares a reply draft'],
];
const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

export default function Demo() {
  const [selected, setSelected] = useState(0);
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const wake = useWakeNotice();
  const timer = useRef(null);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; clearTimeout(timer.current); }; }, []);

  async function submit(event) {
    event.preventDefault(); setLoading(true); setError(''); setJob(null);
    const { label, ...dispute } = examples[selected];
    wake.start();
    try {
      const response = await fetch(`${api}/api/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dispute) });
      wake.stop();
      if (!response.ok) throw new Error(response.status === 429 ? 'The review queue is full. Try again shortly.' : 'Could not start the review.');
      const { job_id } = await response.json();
      let attempts = 0;
      const poll = async () => {
        if (!active.current) return;
        try {
          const statusResponse = await fetch(`${api}/api/reviews/${job_id}`);
          if (!statusResponse.ok) throw new Error('Could not retrieve review progress.');
          const next = await statusResponse.json();
          if (!active.current) return;
          setJob(next);
          if (next.status === 'complete' || next.status === 'failed') { setLoading(false); return; }
          if (++attempts >= 300) throw new Error('The review is taking longer than expected. Check the server and try again.');
          timer.current = setTimeout(poll, 1000);
        } catch (err) {
          if (active.current) { setError(err.message || 'Could not retrieve review progress.'); setLoading(false); }
        }
      };
      await poll();
    } catch (err) {
      wake.stop();
      if (active.current) { setError(err instanceof TypeError ? 'The review service could not be reached. Please try again shortly.' : err.message); setLoading(false); }
    }
  }
  const result = job?.result;
  return <section className="demo section" id="demo"><div className="wrap demo-layout"><div><p className="section-kicker">Interactive demo</p><h2>Put the agent to work.</h2><p className="demo-copy">Choose a synthetic dispute and follow each specialist as they prepare a recommendation for a person to review.</p><p className="demo-note">Synthetic data only. No payments are moved and no messages are sent.</p></div><div className="demo-panel"><form onSubmit={submit}><label htmlFor="example">Choose a sample case</label><select id="example" value={selected} disabled={loading} onChange={event => setSelected(Number(event.target.value))}>{examples.map((item, index) => <option value={index} key={item.dispute_id}>{item.label}</option>)}</select><p className="claim">Customer claim: “{examples[selected].claim}”</p><button className="button" disabled={loading}>{loading ? 'Review in progress…' : 'Run the agent'}</button></form>
    {wake.waiting && <p className="wake-notice" role="status"><strong>Connecting to the review service…</strong><br />The server may be waking up after inactivity. This can take about a minute; your review will start automatically when it is ready.</p>}
    {job && <div className="review-progress" aria-label="Review progress"><div className="progress-heading"><strong>Review progress</strong><span role="status">{job.status === 'complete' ? 'Ready for human review' : job.status === 'failed' ? 'Review could not finish' : job.status === 'queued' ? 'Waiting to start' : 'In progress'}</span></div><ol>{stages.map(([id, name, description]) => { const state = job.stages[id]; return <li key={id} className={`review-step is-${state}`}><span className="step-icon" aria-hidden="true">{state === 'complete' ? '✓' : state === 'failed' ? '!' : state === 'running' ? '⋯' : '○'}</span><span><strong>{name}</strong><small>{state === 'complete' ? 'Complete' : state === 'failed' ? 'Could not complete' : state === 'running' ? 'In progress' : description}</small></span></li>; })}</ol></div>}
    <div aria-live="polite">{error && <p className="demo-error" role="alert">{error}</p>}{job?.status === 'failed' && <div className="demo-error" role="alert"><strong>Review stopped</strong><p>{job.error} No reply was sent. Please review the case or try again.</p></div>}{job?.status === 'complete' && result && <div className="demo-result"><div className="demo-result-head"><strong>{result.decision}</strong><span>OpenAI · {result.model}</span></div><p>{result.reason}</p>{result.policy_cited && <p><b>Policy:</b> {result.policy_cited}</p>}{Object.keys(result.evidence).length > 0 && <details><summary>View tool evidence</summary><pre>{JSON.stringify(result.evidence, null, 2)}</pre></details>}{result.draft && <div><p><b>Reply draft:</b> {result.draft.text}</p><p className="demo-note">Ready for human review. This is not an approval; no reply was sent.</p></div>}</div>}</div></div></div></section>;
}
