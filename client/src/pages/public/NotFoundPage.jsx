import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="container" style={{ textAlign: 'center', marginTop: '3rem' }}>
      <div className="card" style={{ maxWidth: '480px', margin: '0 auto' }}>
        <h1>404 — Page Not Found</h1>
        <p style={{ color: 'var(--text-muted)' }}>
          The page you requested does not exist or you do not have access to it.
        </p>
        <Link to="/" className="btn btn-primary">
          Return Home
        </Link>
      </div>
    </main>
  );
}
