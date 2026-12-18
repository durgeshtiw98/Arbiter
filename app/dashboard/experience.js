'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export function RevealHeading() {
  return <h1 className="reveal-heading" aria-label="Good decisions start here."><span aria-hidden="true"><span style={{'--word': 0}}>Good </span><span style={{'--word': 1}}>decisions</span><br /><em><span style={{'--word': 2}}>start </span><span className="reveal-highlight" style={{'--word': 3}}>here.</span></em></span></h1>;
}

export function AssistantState({ status }) {
  const working = status === 'queued' || status === 'running';
  const label = working ? 'Review in progress' : status === 'failed' ? 'Review stopped' : status === 'complete' ? 'Ready for review' : 'Ready when you are';
  return <div className={`assistant-indicator ${working ? 'is-thinking' : ''}`} role="status"><span className="assistant-orb" aria-hidden="true"><i /><i /><i /></span><span><strong>Arbiter assistant</strong><small>{label}</small></span></div>;
}

export function GlassInsight() {
  const card = useRef(null);
  const art = useRef(null);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!card.current || !art.current) return;
      if (media.matches) { art.current.style.transform = ''; return; }
      const box = card.current.getBoundingClientRect();
      const displacement = Math.max(-1, Math.min(1, (box.top + box.height / 2 - innerHeight / 2) / (innerHeight / 2 + box.height / 2)));
      art.current.style.transform = `translateY(${Math.round(-displacement * 18)}px) scale(1.08)`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update(); window.addEventListener('scroll', schedule, { passive: true }); window.addEventListener('resize', schedule); media.addEventListener('change', schedule);
    return () => { window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); media.removeEventListener('change', schedule); if (frame) cancelAnimationFrame(frame); };
  }, []);
  return <Link href="/#how-it-works" className="graphic-insight" ref={card}><div className="graphic-art" ref={art} aria-hidden="true"><div className="insight-orb"><span>✳</span></div></div><div className="graphic-caption"><div><small>THE ARBITER APPROACH</small><strong>Made for thoughtful decisions.</strong><span>Evidence comes first. People make the final call.</span><span className="insight-link">See how it works <span aria-hidden="true">↗</span></span></div></div></Link>;
}

function SwipeCase({ sample, index, status, selected, onSelect, onHide }) {
  const [open, setOpen] = useState(false);
  const start = useRef(null);
  function onPointerDown(event) { if (event.pointerType === 'touch' || event.pointerType === 'pen') start.current = [event.clientX, event.clientY]; }
  function onPointerUp(event) {
    if (!start.current) return;
    const dx = event.clientX - start.current[0], dy = event.clientY - start.current[1];
    start.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) setOpen(dx < 0);
  }
  const text = status === 'complete' ? 'Ready for review' : status === 'failed' ? 'Needs attention' : status ? 'In progress' : 'Not reviewed';
  return <div className={`swipe-shell ${open ? 'swipe-open' : ''}`} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { start.current = null; }}><div className="swipe-actions" aria-hidden={!open}><button type="button" tabIndex={open ? 0 : -1} onClick={() => { onSelect(index); setOpen(false); }}>View</button><button type="button" tabIndex={open ? 0 : -1} onClick={() => onHide(sample.dispute_id)}>Hide</button></div><div className="swipe-content"><button type="button" className={`dash-case ${selected === index ? 'selected' : ''}`} aria-pressed={selected === index} onClick={() => onSelect(index)}><span className="case-ident"><span className="case-symbol">↗</span><span><strong>{sample.label}</strong><small>{sample.dispute_id} · Synthetic {selected === index && <span className="selected-label"> · Selected</span>}</small></span></span><span className="case-amount">{sample.amount}</span><span className={`case-status ${status === 'complete' ? 'ready' : status === 'failed' ? 'failed' : ''}`}><i />{text}</span></button><button type="button" className="swipe-toggle" aria-expanded={open} aria-label={`${open ? 'Close' : 'Show'} actions for ${sample.label}`} onClick={() => setOpen(!open)}>{open ? '×' : '⋯'}</button></div></div>;
}

export function ReviewQueue({ samples, jobs, selected, onSelect }) {
  const [settledDone, setSettledDone] = useState([]);
  const [hidden, setHidden] = useState([]);
  const wrapper = useRef(null);
  const positions = useRef(new Map());
  const completeIds = samples.filter(sample => jobs[sample.dispute_id]?.status === 'complete').map(sample => sample.dispute_id);
  const signature = completeIds.join('|');
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setSettledDone(signature ? signature.split('|') : []), reduced ? 0 : 450);
    return () => clearTimeout(timer);
  }, [signature]);
  useEffect(() => {
    const next = new Map();
    wrapper.current?.querySelectorAll('[data-case-id]').forEach(element => {
      const id = element.dataset.caseId, top = element.getBoundingClientRect().top;
      next.set(id, top);
      const before = positions.current.get(id);
      if (before != null && before !== top && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) element.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'translateY(0)' }], { duration: 350, easing: 'ease-out' });
    });
    positions.current = next;
  }, [settledDone, hidden]);
  const visible = samples.map((sample, index) => ({ sample, index })).filter(({sample}) => !hidden.includes(sample.dispute_id));
  const pending = visible.filter(({sample}) => !settledDone.includes(sample.dispute_id));
  const done = visible.filter(({sample}) => settledDone.includes(sample.dispute_id));
  const render = ({sample, index}) => <div data-case-id={sample.dispute_id} key={sample.dispute_id}><SwipeCase sample={sample} index={index} status={jobs[sample.dispute_id]?.status} selected={selected} onSelect={onSelect} onHide={id => setHidden(current => [...current, id])} /></div>;
  return <div ref={wrapper} className="queue-groups">{pending.map(render)}{done.length > 0 && <div className="queue-divider"><span>COMPLETED · {done.length}</span></div>}{done.map(render)}{hidden.length > 0 && <button className="restore-cases" type="button" onClick={() => setHidden([])}>Restore hidden cases ({hidden.length})</button>}{visible.length === 0 && <p className="empty-queue">All sample cases are hidden in this session.</p>}</div>;
}

const PARTS = [{ id:'refund', label:'Refund', color:'#0071e3' }, { id:'reject', label:'Reject', color:'#8b8b94' }, { id:'escalate', label:'Escalate', color:'#57a8f5' }];
export function OutcomeRing({ jobs }) {
  const [selection, setSelection] = useState(null);
  const complete = Object.values(jobs).filter(job => job.status === 'complete');
  const data = PARTS.map(part => ({ ...part, value: complete.filter(job => job.result?.decision === part.id).length }));
  const total = data.reduce((sum, part) => sum + part.value, 0);
  const chosen = data.find(part => part.id === selection);
  let offset = 0;
  return <section className="analytics-card dash-panel"><div className="analytics-heading"><div><span className="dash-label">THIS SESSION</span><h2>Outcome breakdown</h2></div><span className="panel-chip">Actual results</span></div><div className="ring-layout"><div className="ring-wrap"><svg viewBox="0 0 140 140" className="outcome-ring" role="img" aria-label={total ? `${total} completed cases. ${data.map(part => `${part.value} ${part.label}`).join(', ')}.` : 'No completed reviews yet.'}><circle cx="70" cy="70" r="54" fill="none" stroke="#edece8" strokeWidth="17" />{total > 0 && data.map(part => { const length = part.value / total * 339.292; const segment = <circle key={part.id} cx="70" cy="70" r="54" fill="none" stroke={part.color} strokeWidth={selection === part.id ? 20 : 17} strokeDasharray={`${Math.max(length - 2, 0)} ${339.292}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" opacity={selection && selection !== part.id ? .28 : 1} />; offset += length; return segment; })}</svg><div className="ring-center"><strong>{chosen ? chosen.value : total}</strong><span>{chosen ? chosen.label : 'TOTAL'}</span></div></div><div className="ring-legend">{data.map(part => <button key={part.id} type="button" aria-pressed={selection === part.id} onClick={() => setSelection(selection === part.id ? null : part.id)}><i style={{ background: part.color }} /><span>{part.label}</span><strong>{part.value}</strong></button>)}<p>{total ? 'Select an outcome to highlight it.' : 'Complete a review to see actual outcomes.'}</p></div></div></section>;
}

export function ReviewChart({ events }) {
  const [position, setPosition] = useState(null);
  const [anchor, setAnchor] = useState(null);
  const svg = useRef(null);
  const hold = useRef(null);
  const pointer = useRef(null);
  useEffect(() => () => clearTimeout(hold.current), []);
  const active = events.length ? Math.min(position ?? events.length - 1, events.length - 1) : null;
  const points = events.map((event, index) => ({ x: events.length === 1 ? 50 : 4 + index / (events.length - 1) * 92, y: 86 - ((index + 1) / Math.max(events.length, 2)) * 68 }));
  function pointAt(event) {
    if (!events.length || !svg.current) return null;
    const rect = svg.current.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    return Math.round(fraction * (events.length - 1));
  }
  function down(event) {
    const index = pointAt(event);
    if (index === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { x: event.clientX, y: event.clientY, index, pinned: false };
    setPosition(index);
    hold.current = setTimeout(() => { if (pointer.current) { pointer.current.pinned = true; setAnchor(pointer.current.index); } }, 300);
  }
  function move(event) {
    if (!pointer.current) return;
    const index = pointAt(event);
    if (index === null) return;
    if (!pointer.current.pinned && Math.hypot(event.clientX - pointer.current.x, event.clientY - pointer.current.y) > 8) clearTimeout(hold.current);
    pointer.current.index = index;
    setPosition(index);
  }
  function release() { clearTimeout(hold.current); pointer.current = null; setAnchor(null); setPosition(null); }
  const from = anchor === null || active === null ? null : Math.min(anchor, active);
  const to = anchor === null || active === null ? null : Math.max(anchor, active);
  return <section className="analytics-card dash-panel"><div className="analytics-heading"><div><span className="dash-label">THIS SESSION</span><h2>Review activity</h2></div><span className="panel-chip">Completed runs</span></div><div className="chart-readout"><strong>{active === null ? '—' : from === null ? active + 1 : `+${to - from}`}</strong><span>{active === null ? 'No completed runs yet' : from === null ? `completed · ${new Date(events[active]).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}` : 'additional completed runs in selected range'}</span></div><svg ref={svg} viewBox="0 0 100 100" preserveAspectRatio="none" className="activity-chart" onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} role="img" aria-label={`${events.length} completed runs in this session`}><line x1="4" y1="87" x2="96" y2="87" stroke="#d9dedb" strokeDasharray="1 2" />{from !== null && <rect x={points[from].x} y="5" width={Math.max(points[to].x - points[from].x, 1)} height="82" fill="#0071e3" opacity=".12" />}{points.length > 1 && <polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="#0071e3" strokeWidth="2" vectorEffect="non-scaling-stroke" />}{points.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r={index === active ? 2.7 : 1.8} fill={index === active ? '#0071e3' : '#a6c8eb'} />)}</svg>{events.length > 1 && <label className="chart-range">Select a completed run<input type="range" min="0" max={events.length - 1} value={active} onChange={event => setPosition(Number(event.target.value))} /></label>}<p className="analytics-note">Actual completed runs in this browser session.{events.length > 1 ? ' Drag to inspect, or hold and drag to compare.' : ''}</p></section>;
}
