'use client';

import { useEffect, useState } from 'react';

export default function EvalStatus() {
  const [result, setResult] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/evaluation`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.status === 'available') setResult(data); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return <div className="eval-status" aria-live="polite">{result ? <><div><span>Case pass rate</span><strong>{(result.pass_rate * 100).toFixed(1)}%</strong></div><p>{result.cases} cases · {result.model} · {result.date.slice(0, 10)}. A case passes when its decision, required tools, policy citation and numeric check all pass.</p></> : <><div><span>Evaluation status</span><strong>Awaiting test run</strong></div><p>A pass rate will appear here once the labeled cases have been run and reviewed.</p></>}</div>;
}
