const names = {
  get_transaction: 'Transaction',
  get_customer_history: 'Customer history',
  check_refund_policy: 'Policy check',
  search_similar_cases: 'Similar cases',
  id: 'ID',
  customer_id: 'Customer ID',
  amount_usd: 'Amount',
  purchased_at: 'Purchase date',
  days_since_purchase: 'Days since purchase',
  delivery_confirmed: 'Delivery confirmed',
  account_age_days: 'Account age (days)',
  past_disputes: 'Past disputes',
  past_refunds: 'Past refunds',
  refund_rate: 'Refund rate',
  rule_id: 'Rule ID',
  policy_id: 'Policy ID',
  suggested_decision: 'Suggested decision',
  approval_limit_usd: 'Approval limit',
  window_days: 'Policy window (days)',
  claim_text: 'Claim',
  search_method: 'Search method',
};

function label(key) {
  return names[key] || key.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
}

function valueText(key, value) {
  if (value == null) return 'Not available';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number' && key.endsWith('_usd')) return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  return String(value);
}

function EvidenceFields({ data }) {
  return <dl className="evidence-fields">{Object.entries(data).map(([key, value]) => {
    if (Array.isArray(value)) return <div className="evidence-nested" key={key}><dt>{label(key)} <span className="evidence-count">{value.length}</span></dt><dd>{value.length ? value.map((item, index) => typeof item === 'object' && item !== null ? <details className="evidence-item" key={index}><summary>{item.id || `${label(key)} ${index + 1}`}{item.decision && <span>{valueText('decision', item.decision)}</span>}</summary><EvidenceFields data={item} /></details> : <span className="evidence-list-value" key={index}>{valueText(key, item)}</span>) : <span className="evidence-empty">None available</span>}</dd></div>;
    if (value && typeof value === 'object') return <div className="evidence-nested" key={key}><dt>{label(key)}</dt><dd><EvidenceFields data={value} /></dd></div>;
    return <div className="evidence-field" key={key}><dt>{label(key)}</dt><dd>{valueText(key, value)}</dd></div>;
  })}</dl>;
}

export default function Evidence({ evidence }) {
  const entries = Object.entries(evidence || {});
  return <details className="evidence-details"><summary>View supporting evidence <span>{entries.length} sources</span></summary><div className="evidence-sections">{entries.length ? entries.map(([key, data]) => <section className="evidence-section" key={key}><h4>{label(key)}</h4>{data && typeof data === 'object' && !Array.isArray(data) ? <EvidenceFields data={data} /> : <p>{valueText(key, data)}</p>}</section>) : <p className="evidence-empty">No evidence available for this review.</p>}</div></details>;
}
