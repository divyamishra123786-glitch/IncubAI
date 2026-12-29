/**
 * Pure scaling, formatting, and geometry helpers for inline SVG charts and Growth Rings.
 */

export function formatINR(value) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function computeDomain(values, padZero = true) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return [0, 1];
  let min = Math.min(...nums);
  let max = Math.max(...nums);
  if (padZero && min > 0) min = 0;
  if (min === max) max = min + 1;
  return [min, max];
}

export function scaleLinear(value, domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d1 === d0) return (r0 + r1) / 2;
  return r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/**
 * Computes concentric Growth Rings geometry from monthly KPI history.
 * Inner ring = oldest month; ring thickness = revenue relative to best month.
 */
export function computeGrowthRings(kpis = [], healthCategory = 'watch') {
  const sorted = [...kpis].slice(-10);
  const maxRev = Math.max(1, ...sorted.map((k) => Number(k.revenueINR) || 0));

  const ringCount = Math.max(1, sorted.length);
  const maxRadius = 36;
  const minRadius = 8;
  const step = ringCount > 1 ? (maxRadius - minRadius) / ringCount : maxRadius - minRadius;

  const rings = sorted.map((k, idx) => {
    const rev = Math.max(0, Number(k.revenueINR) || 0);
    const ratio = rev / maxRev;
    const strokeWidth = Number((1.2 + ratio * Math.min(4.2, step * 0.75)).toFixed(2));
    const radius = Number((minRadius + idx * step + step * 0.5).toFixed(2));
    return {
      month: k.month,
      revenueINR: rev,
      radius,
      strokeWidth,
      opacity: Number((0.45 + 0.55 * ratio).toFixed(2)),
    };
  });

  const healthColor =
    healthCategory === 'healthy'
      ? 'var(--forest)'
      : healthCategory === 'at-risk'
        ? 'var(--terracotta)'
        : 'var(--river)';

  return { rings, healthColor, outerRadius: 40 };
}
