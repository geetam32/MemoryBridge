import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SAMPLE_INSIGHTS } from '../../../data/sampleData';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

export function InsightsPage() {
  const { t, selectedPatient } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>{t.navInsights}</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)' }}>
            Factual activity summary for {selectedPatient.displayName} (Oct 28 – Nov 25, 2026).
          </p>
        </div>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      <Card tone="cyan" style={{ padding: 'var(--space-4) var(--space-5)' }}>
        <strong>Note:</strong> {t.insightsDisclaimer}
      </Card>

      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Could not load activity insights.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          icon={<BarChart3 size={24} />}
          title="No activity data in this date range"
          description="Completed reminiscence sessions will populate these factual activity charts."
        />
      ) : null}

      {status === 'success' ? (
        <div className="card-grid grid-2">
          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Weekly Completed Sessions</h2>
              <Badge tone="lavender">Oct 28 – Nov 25</Badge>
            </div>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={SAMPLE_INSIGHTS}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9eaf0" />
                  <XAxis dataKey="week" stroke="#475569" />
                  <YAxis allowDecimals={false} stroke="#475569" />
                  <Tooltip />
                  <Bar dataKey="sessions" fill="#4e3fa3" radius={[8, 8, 0, 0]} name="Sessions" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p style={{ margin: '12px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.92rem' }}>
              Text summary: Between Oct 28 and Nov 25, {selectedPatient.displayName} completed 19
              total sessions (3 to 5 sessions per week).
            </p>
          </Card>

          <Card>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Average Session Duration (Minutes)</h2>
              <Badge tone="mint">Oct 28 – Nov 25</Badge>
            </div>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <LineChart data={SAMPLE_INSIGHTS}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e9eaf0" />
                  <XAxis dataKey="week" stroke="#475569" />
                  <YAxis stroke="#475569" />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="avgMinutes"
                    stroke="#0c4a6e"
                    strokeWidth={3}
                    dot={{ r: 4 }}
                    name="Avg Minutes"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p style={{ margin: '12px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.92rem' }}>
              Text summary: Average session duration ranged from 11 to 15 minutes per week across
              the selected 5-week period.
            </p>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
