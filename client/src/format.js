export function timeAgo(date) {
  if (!date) return 'never';
  const s = Math.max(0, Math.round((Date.now() - new Date(date)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function duration(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}

/** Cleans what people paste into the URL box: "https://https://x.com" -> "https://x.com", "x.com" -> "https://x.com". */
export function normaliseUrl(raw) {
  const url = raw.trim().replace(/^(https?:\/\/)+(?=https?:\/\/)/i, '');
  return !url || /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`;
}

export const uptime =(pct) => (pct == null ? '—' : `${pct}%`);
export const ms = (v) => (v == null ? '—' : `${v} ms`);
export const intervalLabel = (sec) => (sec < 60 ? `${sec}s` : `${sec / 60}m`);
