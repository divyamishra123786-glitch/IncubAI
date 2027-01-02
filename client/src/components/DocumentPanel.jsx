import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Skeleton } from './CommonUI';

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export default function DocumentPanel({ startupId, canEdit = false }) {
  const { addToast } = useToast();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDocs = useCallback(async () => {
    if (!startupId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/api/startups/${startupId}/documents`);
      setDocs(res.documents || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [startupId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['application/pdf', 'image/png', 'image/jpeg'];
    if (!allowed.includes(file.type)) {
      addToast('Only PDF, PNG, and JPEG files are supported', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      addToast('File exceeds the 5 MB limit', 'error');
      return;
    }

    setBusy(true);
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });

      await api.post(`/api/startups/${startupId}/documents`, {
        originalName: file.name,
        mimeType: file.type,
        dataBase64,
      });
      addToast('Document uploaded', 'success');
      await loadDocs();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (docId) => {
    setBusy(true);
    try {
      await api.del(`/api/documents/${docId}`);
      addToast('Document removed', 'info');
      await loadDocs();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div>
          <h3 style={{ marginBottom: '4px' }}>Startup documents</h3>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            PDF, PNG, or JPEG up to 5 MB
          </p>
        </div>
        {canEdit && (
          <label className="btn btn-primary" style={{ cursor: busy ? 'not-allowed' : 'pointer' }}>
            {busy ? 'Uploading...' : 'Upload document'}
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg"
              disabled={busy}
              onChange={handleUpload}
              style={{ display: 'none' }}
            />
          </label>
        )}
      </div>

      {loading ? (
        <Skeleton rows={3} />
      ) : error ? (
        <div role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: 'var(--terracotta)' }}>{error}</span>
          <button type="button" className="btn" onClick={loadDocs}>Retry</button>
        </div>
      ) : docs.length === 0 ? (
        <p style={{ color: 'var(--text-muted)', margin: 0 }}>No documents uploaded yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>File name</th>
                <th>Type</th>
                <th>Size</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((doc) => (
                <tr key={doc.id}>
                  <td>{doc.originalName}</td>
                  <td className="mono">{doc.mimeType}</td>
                  <td className="mono">{formatBytes(doc.sizeBytes)}</td>
                  <td style={{ display: 'flex', gap: '8px' }}>
                    <a
                      href={`/api/documents/${doc.id}/download`}
                      className="btn"
                      style={{ padding: '4px 10px', fontSize: '0.82rem' }}
                    >
                      Download
                    </a>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '4px 10px', fontSize: '0.82rem' }}
                        disabled={busy}
                        onClick={() => handleDelete(doc.id)}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
