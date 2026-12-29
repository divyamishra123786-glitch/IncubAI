import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import DataSourceBadge from '../../components/DataSourceBadge';
import { BarChart } from '../../charts/SvgCharts';
import { Skeleton } from '../../components/CommonUI';

export default function AdminReportsPage() {
  const { selectedCohortId } = useAuth();
  const { addToast } = useToast();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!selectedCohortId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get(`/api/cohorts/${selectedCohortId}/report`)
      .then(setReport)
      .catch((err) => addToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [selectedCohortId, addToast]);

  const handleExportCsv = async () => {
    if (!selectedCohortId) return;
    const csv = await api.get(`/api/cohorts/${selectedCohortId}/report?format=csv`);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cohort-${selectedCohortId}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <main className="container"><Skeleton rows={6} /></main>;
  if (!report) return <main className="container"><p>Select a cohort to view its report.</p></main>;

  return (
    <main className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <h1>Cohort Report: {report.cohort.name}</h1>
          <DataSourceBadge dataSource={report.dataSource} disclaimer={report.disclaimer} />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" className="btn" onClick={handleExportCsv}>Export CSV</button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print Report</button>
        </div>
      </div>

      <div className="grid-12" style={{ marginBottom: '1rem' }}>
        <div className="col-6">
          <BarChart
            title="Portfolio Health Distribution"
            items={[
              { label: 'Healthy', value: report.healthDistribution.healthy || 0, tone: 'positive' },
              { label: 'Watch', value: report.healthDistribution.watch || 0, tone: 'watch' },
              { label: 'At Risk', value: report.healthDistribution['at-risk'] || 0, tone: 'negative' },
            ]}
          />
        </div>
        <div className="col-6">
          <BarChart
            title="Application Funnel"
            items={Object.entries(report.funnel || {}).map(([k, v]) => ({ label: k, value: v }))}
          />
        </div>
      </div>

      <div className="card table-wrap">
        <h3>Startup Portfolio Summary</h3>
        <table>
          <thead>
            <tr>
              <th>Startup</th>
              <th>Sector</th>
              <th>Stage</th>
              <th>Status</th>
              <th>Health</th>
              <th>P50 Runway</th>
            </tr>
          </thead>
          <tbody>
            {report.portfolio.map((row) => (
              <tr key={row.startupId}>
                <td><strong>{row.name}</strong></td>
                <td>{row.sector}</td>
                <td>{row.stage}</td>
                <td>{row.status}</td>
                <td className="mono">{row.healthScore} ({row.healthCategory})</td>
                <td className="mono">{row.p50RunwayMonths ?? 'N/A'} mo</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
