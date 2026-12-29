import React, { useState } from 'react';
import { computeDomain, formatINR, scaleLinear } from '../utils/chartHelpers';

export function LineTrendChart({
  title,
  data = [],
  xKey = 'month',
  yKey = 'revenueINR',
  formatY = formatINR,
  color = 'var(--forest)',
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!data || data.length === 0) {
    return (
      <div className="card">
        <h4>{title}</h4>
        <p style={{ color: 'var(--text-muted)' }}>No time-series data available.</p>
      </div>
    );
  }

  const W = 520;
  const H = 200;
  const pad = { top: 18, right: 18, bottom: 28, left: 60 };
  const vals = data.map((d) => Number(d[yKey]) || 0);
  const [yMin, yMax] = computeDomain(vals, true);

  const pts = data.map((d, i) => {
    const x =
      data.length === 1
        ? (pad.left + W - pad.right) / 2
        : scaleLinear(i, [0, data.length - 1], [pad.left, W - pad.right]);
    const y = scaleLinear(Number(d[yKey]) || 0, [yMin, yMax], [H - pad.bottom, pad.top]);
    return { x, y, raw: d };
  });

  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="card">
      <h4>{title}</h4>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={title}>
        <line x1={pad.left} y1={pad.top} x2={pad.left} y2={H - pad.bottom} stroke="var(--border)" />
        <line x1={pad.left} y1={H - pad.bottom} x2={W - pad.right} y2={H - pad.bottom} stroke="var(--border)" />
        <text x={pad.left - 6} y={pad.top + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {formatY(yMax)}
        </text>
        <text x={pad.left - 6} y={H - pad.bottom} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {formatY(yMin)}
        </text>
        <path d={pathD} fill="none" stroke={color} strokeWidth="2.2" />
        {pts.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={hoverIdx === idx ? 5 : 3.5}
            fill={color}
            tabIndex={0}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            onFocus={() => setHoverIdx(idx)}
            onBlur={() => setHoverIdx(null)}
          >
            <title>{`${p.raw[xKey]}: ${formatY(p.raw[yKey])}`}</title>
          </circle>
        ))}
        {pts.map((p, idx) =>
          idx === 0 || idx === pts.length - 1 || idx === Math.floor(pts.length / 2) ? (
            <text
              key={`lbl-${idx}`}
              x={p.x}
              y={H - 8}
              textAnchor="middle"
              fontSize="10"
              fill="var(--text-muted)"
            >
              {p.raw[xKey]}
            </text>
          ) : null
        )}
      </svg>
      {hoverIdx !== null && pts[hoverIdx] && (
        <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {pts[hoverIdx].raw[xKey]}: {formatY(pts[hoverIdx].raw[yKey])}
        </div>
      )}
    </div>
  );
}

export function BarChart({ title, items = [], valueFormatter = (v) => String(v) }) {
  if (!items || items.length === 0) {
    return (
      <div className="card">
        <h4>{title}</h4>
        <p style={{ color: 'var(--text-muted)' }}>No items to display.</p>
      </div>
    );
  }

  const maxAbs = Math.max(1e-6, ...items.map((it) => Math.abs(Number(it.value) || 0)));

  return (
    <div className="card">
      <h4>{title}</h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }} role="list" aria-label={title}>
        {items.map((it) => {
          const val = Number(it.value) || 0;
          const pct = Math.min(100, (Math.abs(val) / maxAbs) * 100);
          const barColor =
            it.tone === 'negative'
              ? 'var(--terracotta)'
              : it.tone === 'watch'
                ? 'var(--river)'
                : 'var(--forest)';

          return (
            <div key={it.label} role="listitem">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                <span>{it.label}</span>
                <span className="mono">{valueFormatter(val)}</span>
              </div>
              <div
                style={{
                  height: '8px',
                  background: 'var(--surface-alt)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    background: barColor,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CalibrationChart({ bins = [] }) {
  const valid = bins.filter((b) => b.count > 0 && b.meanPredicted !== null && b.empiricalRate !== null);
  if (valid.length === 0) {
    return (
      <div className="card">
        <h4>Model Calibration</h4>
        <p style={{ color: 'var(--text-muted)' }}>No calibration bins available.</p>
      </div>
    );
  }

  const W = 320;
  const H = 220;
  const pad = 34;

  const pts = valid.map((b) => ({
    x: scaleLinear(b.meanPredicted, [0, 1], [pad, W - pad]),
    y: scaleLinear(b.empiricalRate, [0, 1], [H - pad, pad]),
    b,
  }));
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="card">
      <h4>Model Calibration (Reliability Curve)</h4>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Model calibration curve">
        <line x1={pad} y1={H - pad} x2={W - pad} y2={pad} stroke="var(--border)" strokeDasharray="4 4" />
        <line x1={pad} y1={pad} x2={pad} y2={H - pad} stroke="var(--border)" />
        <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="var(--border)" />
        <path d={pathD} fill="none" stroke="var(--river)" strokeWidth="2" />
        {pts.map((p, idx) => (
          <circle key={idx} cx={p.x} cy={p.y} r="4" fill="var(--river)">
            <title>{`Bin ${p.b.lower}-${p.b.upper}: pred=${p.b.meanPredicted}, actual=${p.b.empiricalRate} (n=${p.b.count})`}</title>
          </circle>
        ))}
        <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
          Mean Predicted Probability
        </text>
      </svg>
    </div>
  );
}

export function ForecastFanChart({ monthlyBands = [] }) {
  if (!monthlyBands || monthlyBands.length === 0) {
    return (
      <div className="card">
        <h4>Monte Carlo Cash Runway Fan Chart</h4>
        <p style={{ color: 'var(--text-muted)' }}>At least 3 months of KPIs required.</p>
      </div>
    );
  }

  const W = 560;
  const H = 220;
  const pad = { top: 18, right: 18, bottom: 28, left: 68 };
  const allVals = monthlyBands.flatMap((b) => [b.p10Cash, b.p90Cash]);
  const [yMin, yMax] = computeDomain(allVals, true);

  const xOf = (i) => scaleLinear(i, [0, monthlyBands.length - 1], [pad.left, W - pad.right]);
  const yOf = (v) => scaleLinear(v, [yMin, yMax], [H - pad.bottom, pad.top]);

  const upper = monthlyBands.map((b, i) => `${xOf(i).toFixed(1)},${yOf(b.p90Cash).toFixed(1)}`);
  const lower = [...monthlyBands]
    .reverse()
    .map((b, idx) => `${xOf(monthlyBands.length - 1 - idx).toFixed(1)},${yOf(b.p10Cash).toFixed(1)}`);
  const polygonPts = [...upper, ...lower].join(' ');
  const p50Path = monthlyBands
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(b.p50Cash).toFixed(1)}`)
    .join(' ');

  return (
    <div className="card">
      <h4>Monte Carlo Cash Runway Fan Chart (P10–P90 Band, P50 Median)</h4>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Monte Carlo cash runway fan chart">
        <line x1={pad.left} y1={pad.top} x2={pad.left} y2={H - pad.bottom} stroke="var(--border)" />
        <line x1={pad.left} y1={H - pad.bottom} x2={W - pad.right} y2={H - pad.bottom} stroke="var(--border)" />
        <polygon points={polygonPts} fill="var(--river)" fillOpacity="0.18" />
        <path d={p50Path} fill="none" stroke="var(--forest)" strokeWidth="2.2" />
        <text x={pad.left - 6} y={pad.top + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {formatINR(yMax)}
        </text>
        <text x={pad.left - 6} y={H - pad.bottom} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          {formatINR(yMin)}
        </text>
        <text x={pad.left} y={H - 8} fontSize="10" fill="var(--text-muted)">
          M1
        </text>
        <text x={W - pad.right} y={H - 8} textAnchor="end" fontSize="10" fill="var(--text-muted)">
          M{monthlyBands.length}
        </text>
      </svg>
    </div>
  );
}

export function MentorMatrix({ assignments = [], startupsById = {} }) {
  if (!assignments || assignments.length === 0) {
    return (
      <div className="card">
        <h4>Mentor Assignment Matrix</h4>
        <p style={{ color: 'var(--text-muted)' }}>No mentor assignments in this plan.</p>
      </div>
    );
  }
  return (
    <div className="card table-wrap">
      <h4>Mentor Assignment Matrix</h4>
      <table>
        <thead>
          <tr>
            <th>Startup</th>
            <th>Mentor ID</th>
            <th>Fit Score</th>
          </tr>
        </thead>
        <tbody>
          {assignments.map((a) => (
            <tr key={`${a.startupId}-${a.mentorId}`}>
              <td>{startupsById[a.startupId]?.name || a.startupId}</td>
              <td className="mono">{a.mentorId}</td>
              <td className="mono">{a.fitScore}/100</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
