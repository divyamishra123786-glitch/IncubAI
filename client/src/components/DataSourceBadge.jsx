import React from 'react';

export default function DataSourceBadge({ dataSource = 'synthetic', disclaimer }) {
  const isSynthetic = dataSource !== 'imported';
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.5rem',
        fontSize: '0.82rem',
        color: 'var(--text-muted)',
      }}
    >
      <span className={`badge ${isSynthetic ? 'badge-watch' : 'badge-healthy'}`}>
        {isSynthetic ? 'Data source: synthetic' : 'Data source: imported'}
      </span>
      <span>
        {disclaimer ||
          `Decision support, not a decision. Trained on ${dataSource} data.`}
      </span>
    </div>
  );
}
