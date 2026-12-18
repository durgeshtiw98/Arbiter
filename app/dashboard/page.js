'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import ReadAlong from './read-along';
import useWakeNotice from '../use-wake-notice';
import { RevealHeading, AssistantState, GlassInsight, ReviewQueue, OutcomeRing, ReviewChart } from './experience';
import './dashboard.css';

const samples = [
  { label: 'Delivery not confirmed', amount: '$20.00', dispute_id: 'D-2041', transaction_id: 'T-0001', customer_id: 'C-0001', claim: 'My order never arrived.' },
  { label: 'Delivery confirmed', amount: '$20.00', dispute_id: 'D-2042', transaction_id: 'T-0016', customer_id: 'C-0001', claim: 'My order never arrived.' },
  { label: 'Above approval limit', amount: '$600.00', dispute_id: 'D-2043', transaction_id: 'T-0026', customer_id: 'C-0001', claim: 'My order never arrived.' },
  { label: 'Digital product not accessible', amount: '$21.37', dispute_id: 'D-2044', transaction_id: 'T-0002', customer_id: 'C-0001', claim: 'I cannot access the digital product.' },
  { label: 'Cancelled booking', amount: '$22.74', dispute_id: 'D-2045', transaction_id: 'T-0003', customer_id: 'C-0001', claim: 'The booking was cancelled without service.' },
  { label: 'Digital delivery confirmed', amount: '$21.37', dispute_id: 'D-2046', transaction_id: 'T-0017', customer_id: 'C-0001', claim: 'I cannot access the digital product.' },
];
const stages = [
  ['investigator', 'Investigator', 'Transaction and customer history'],
  ['policy', 'Policy reviewer', 'Policy and similar cases'],
  ['coordinator', 'Coordinator', 'Recommendation and checks'],
  ['writer', 'Writer', 'Reply draft for review'],
];
const API = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

export default function Dashboard() {
  const [selected, setSelected] = useState(0);
  const [jobs, setJobs] = useState({});
  const [reviewEvents, setReviewEvents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [runningId, setRunningId] = useState(null);
  const [error, setError] = useState('');
  const wake = useWakeNotice();
  const timer = useRef(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; clearTimeout(timer.current); }; }, []);
  const item = samples[selected];
  const job = jobs[item.dispute_id];
  const completed = Object.values(jobs).filter(value => value.status === 'complete').length;
  const escalated = Object.values(jobs).filter(value => value.status === 'complete' && value.result?.decision === 'escalate').length;

  async function runReview() {
    if (busy) return;
    setBusy(true); setRunningId(item.dispute_id); setError('');
    const { label, amount, ...dispute } = item;
    wake.start();
    setJobs(current => ({ ...current, [item.dispute_id]: { status: 'queued', stages: {} } }));
    try {
      const response = await fetch(`${API}/api/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dispute) });
      wake.stop();
      if (!response.ok) throw new Error(response.status === 429 ? 'The review queue is full. Try again shortly.' : 'The review could not be started.');
      const { job_id } = await response.json();
      let attempts = 0;
      const poll = async () => {
        if (!mounted.current) return;
        try {
          const response = await fetch(`${API}/api/reviews/${job_id}`);
          if (!response.ok) throw new Error('Review progress could not be retrieved.');
          const next = await response.json();
          if (!mounted.current) return;
          setJobs(current => ({ ...current, [dispute.dispute_id]: next }));
          if (next.status === 'complete' || next.status === 'failed') { if (next.status === 'complete') setReviewEvents(current => [...current, Date.now()]); setBusy(false); setRunningId(null); return; }
          if (++attempts >= 300) throw new Error('The review is taking longer than expected. Check the API and try again.');
          timer.current = setTimeout(poll, 1000);
        } catch (err) { if (mounted.current) { setError(err.message); setJobs(current => ({ ...current, [dispute.dispute_id]: { ...current[dispute.dispute_id], status: 'failed', error: err.message } })); setBusy(false); setRunningId(null); } }
      };
      await poll();
    } catch (err) {
      wake.stop();
      if (mounted.current) {
        const message = err instanceof TypeError ? 'The review service could not be reached. Please try again shortly.' : err.message;
        setError(message);
        setJobs(current => ({ ...current, [dispute.dispute_id]: { status: 'failed', stages: {}, error: message } }));
        setBusy(false); setRunningId(null);
      }
    }
  }

  const result = job?.status === 'complete' ? job.result : null;
  return <div className="dashboard">
    <aside className="dash-sidebar"><Link href="/" className="dash-brand"><span className="dash-brand-icon">a</span><span>arbiter<small>DISPUTE INTELLIGENCE</small></span></Link><div className="side-divider" /><p className="side-caption">WORKSPACE</p><a href="#overview" className="side-link is-active"><span>▦</span> Overview <span className="side-arrow">↗</span></a><a href="#cases" className="side-link"><span>▤</span> Disputes <span className="side-count">{String(samples.length).padStart(2, '0')}</span></a><a href="#review" className="side-link"><span>◉</span> Review workspace</a><div className="side-bottom"><div className="side-note"><span className="side-note-icon">✳</span><strong>A safer starting point.</strong><p>Recommendations stay with a human reviewer.</p><Link href="/#safeguards">Explore safeguards ↗</Link></div><Link className="side-home" href="/">← Back to website</Link></div></aside>
    <main className="dash-main" id="overview"><header className="dash-topbar"><div><span className="breadcrumb">WORKSPACE <span>/</span> OVERVIEW</span></div><div className="dash-top-actions"><AssistantState status={busy ? "running" : job?.status} /><span className="synthetic-pill"><i /> Synthetic workspace</span><Link href="/" className="top-home">← Website</Link></div></header>
      <div className="dash-content"><div className="welcome"><div><p className="dash-overline"><span className="blue-dot" /> YOUR REVIEW WORKSPACE</p><RevealHeading /><p>From first claim to final review, keep the evidence in view.</p></div><a href="#cases" className="dash-primary">Explore disputes <span>↗</span></a></div>
        <div className="summary-grid" aria-label="Workspace summary"><article className="summary-card"><div className="summary-top"><span>Sample disputes</span><span className="summary-icon blue">▤</span></div><strong>{String(samples.length).padStart(2, '0')}</strong><p>Available to explore <span>↗</span></p></article><article className="summary-card"><div className="summary-top"><span>Reviews completed</span><span className="summary-icon green">✓</span></div><strong>{String(completed).padStart(2, '0')}</strong><p>In this browser session</p></article><article className="summary-card"><div className="summary-top"><span>Escalated</span><span className="summary-icon amber">↗</span></div><strong>{String(escalated).padStart(2, '0')}</strong><p>Completed reviews needing attention</p></article><article className="summary-card dark-summary"><div className="summary-top"><span>Our approach</span><span>✳</span></div><strong>Evidence<br />first<span>.</span></strong><p>A recommendation, never a transaction.</p></article></div>
        <div className="workspace-grid"><section className="case-panel dash-panel" id="cases"><div className="panel-head"><div><span className="dash-label">YOUR QUEUE</span><h2>Disputes <span>{samples.length}</span></h2><p>Choose a synthetic case to explore.</p></div><span className="panel-chip">Sample cases</span></div><div className="case-list-head"><span>CASE / CLAIM</span><span>AMOUNT</span><span>STATUS</span></div><div className="dash-cases"><ReviewQueue samples={samples} jobs={jobs} selected={selected} onSelect={index => { setSelected(index); setError(''); document.getElementById('review')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }} /></div><div className="case-panel-foot"><span>{samples.length} synthetic sample disputes</span><span>SELECT A CASE TO REVIEW ↗</span></div></section>
          <GlassInsight /></div>
        <div className="analytics-grid"><OutcomeRing jobs={jobs} /><ReviewChart events={reviewEvents} /></div><section className="review-workspace dash-panel" id="review"><div className="review-head"><div><span className="dash-label">REVIEW WORKSPACE</span><h2>Look closer<span>.</span></h2><p>Selected case · {item.dispute_id}</p></div><button className="dash-primary" type="button" disabled={busy} onClick={runReview}>{busy ? 'Review in progress…' : job ? 'Run review again' : 'Run agent review'} <span>↗</span></button></div><div className="review-columns"><div className="claim-card"><span className="dash-label">CUSTOMER CLAIM</span><blockquote>“{item.claim}”</blockquote><div className="claim-meta"><div><small>CASE TYPE</small><strong>{item.label}</strong></div><div><small>AMOUNT</small><strong>{item.amount}</strong></div><div><small>DATA SOURCE</small><strong>Synthetic</strong></div></div></div><div className="agent-progress"><div className="agent-progress-head"><div><span className="dash-label">AGENT ACTIVITY</span><h3>Review progress</h3></div><span className={`activity-pill ${job?.status || ''}`}>{job?.status === 'complete' ? 'Ready for human review' : job?.status === 'failed' ? 'Review stopped' : job ? 'In progress' : 'Not started'}</span></div><ol>{stages.map(([id, name, description]) => { const state = job?.stages?.[id] || 'pending'; return <li key={id}><span className={`agent-icon ${state}`} aria-hidden="true">{state === 'complete' ? '✓' : state === 'failed' ? '!' : state === 'running' ? '⋯' : '○'}</span><span><strong>{name}</strong><small>{state === 'complete' ? 'Complete' : state === 'failed' ? 'Could not complete' : state === 'running' ? 'In progress' : description}</small></span></li>; })}</ol></div></div>
          <div aria-live="polite">{wake.waiting && runningId === item.dispute_id && <p className="wake-notice"><strong>Connecting to the review service…</strong><br />The server may be waking up after inactivity. This can take about a minute; your review will start automatically when it is ready.</p>}{busy && runningId === item.dispute_id && <div className="thinking-state" role="status"><div className="thinking-head"><span className="assistant-orb" aria-hidden="true"><i /><i /><i /></span><strong>Arbiter assistant</strong><span>REVIEWING</span></div><div className="thinking-dots" aria-hidden="true"><i /><i /><i /></div><p>{wake.waiting ? 'Waiting for the review service…' : 'Gathering and checking the evidence…'}</p></div>}{error && <p className="dash-error" role="alert">{error}</p>}{job?.status === 'failed' && <p className="dash-error" role="alert"><strong>Review stopped.</strong> {job.error} No reply was sent.</p>}{result && <div className="outcome"><div className="outcome-header"><div><span className="dash-label">RECOMMENDED OUTCOME</span><h3>{result.decision}<span>Ready for human review</span></h3></div><span className="outcome-model">{result.model}</span></div><ReadAlong text={result.reason} /><div className="outcome-details"><div><span className="dash-label">POLICY CITED</span><p>{result.policy_cited || 'Not available'}</p></div><div><span className="dash-label">DRAFT REPLY</span><p>{result.draft?.text || 'No draft available.'}</p></div></div><details className="evidence-details"><summary>View tool evidence</summary><pre>{JSON.stringify(result.evidence, null, 2)}</pre></details><p className="human-note">A reviewer must decide what happens next. This demo does not send replies or move money.</p></div>}</div>
        </section><footer className="dash-footer"><span>Arbiter is an independent portfolio prototype. All data is synthetic.</span><Link href="/">About this project ↗</Link></footer></div>
    </main>
  </div>;
}
