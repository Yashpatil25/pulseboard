import { ComposedChart, Area, Scatter, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Response time over the last 24 h; failed checks are red dots (on the baseline if there was no response). */
export default function LatencyChart({ checks }) {
  if (checks.length < 2) return <p className="muted chart-empty">Not enough data yet. The chart fills in as checks run.</p>;

  const data = checks.map((c) => ({
    t: new Date(c.createdAt).getTime(),
    // A 5xx still has a response time; only timeouts / connection errors have none.
    ms: c.responseMs ?? null,
    fail: c.ok ? null : (c.responseMs ?? 0),
    label: c.ok ? `${c.responseMs} ms (${c.statusCode})` : `DOWN: ${c.error}${c.responseMs != null ? ` after ${c.responseMs} ms` : ''}`,
  }));

  return (
    <ResponsiveContainer width="100%" height={240}>
      <ComposedChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="lat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={time} stroke="var(--muted)" fontSize={12} />
        <YAxis unit=" ms" stroke="var(--muted)" fontSize={12} width={70} />
        <Tooltip
          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }}
          labelFormatter={(t) => new Date(t).toLocaleString()}
          formatter={(_v, _n, item) => [item.payload.label, 'Check']}
        />
        <Area type="monotone" dataKey="ms" stroke="var(--accent)" fill="url(#lat)" strokeWidth={2} connectNulls={false} isAnimationActive={false} />
        <Scatter dataKey="fail" fill="var(--down)" isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
