import React from 'react';
import { computeGrowthRings, formatINR } from '../utils/chartHelpers';

export default function GrowthRings({
  name = 'Startup',
  kpis = [],
  healthCategory = 'watch',
  size = 64,
  showLabel = false,
}) {
  const { rings, healthColor, outerRadius } = computeGrowthRings(kpis, healthCategory);
  const statusLabel =
    healthCategory === 'healthy'
      ? 'Healthy'
      : healthCategory === 'at-risk'
        ? 'At Risk'
        : 'Watch';

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 90 90"
        role="img"
        aria-label={`${name} growth rings: ${rings.length} months, status ${statusLabel}`}
      >
        <circle
          cx="45"
          cy="45"
          r={outerRadius}
          fill="none"
          stroke={healthColor}
          strokeWidth="3"
        />
        {rings.length === 0 ? (
          <circle
            cx="45"
            cy="45"
            r="16"
            fill="none"
            stroke="var(--border)"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        ) : (
          rings.map((ring) => (
            <circle
              key={ring.month}
              cx="45"
              cy="45"
              r={ring.radius}
              fill="none"
              stroke="var(--text)"
              strokeOpacity={ring.opacity}
              strokeWidth={ring.strokeWidth}
            >
              <title>{`${ring.month}: ${formatINR(ring.revenueINR)}`}</title>
            </circle>
          ))
        )}
      </svg>
      {showLabel && (
        <span
          className={`badge ${
            healthCategory === 'healthy'
              ? 'badge-healthy'
              : healthCategory === 'at-risk'
                ? 'badge-risk'
                : 'badge-watch'
          }`}
        >
          {statusLabel}
        </span>
      )}
    </span>
  );
}
