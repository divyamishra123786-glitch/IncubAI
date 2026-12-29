import React from 'react';

export function Skeleton({ rows = 3 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: i === 0 ? '1.6rem' : '1.1rem' }} />
      ))}
    </div>
  );
}

export function EmptyState({ title = 'No data yet', message, action }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem 1rem' }}>
      <h3>{title}</h3>
      {message && <p style={{ color: 'var(--text-muted)', margin: '0.4rem 0 1rem' }}>{message}</p>}
      {action}
    </div>
  );
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container">
          <div className="card">
            <h2>Something went wrong</h2>
            <p style={{ color: 'var(--text-muted)' }}>{this.state.message}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
