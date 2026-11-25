import { Check, Film, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useAppContext } from '../../../app/providers';
import {
  AsyncErrorBlock,
  AsyncLoadingBlock,
  AsyncStateBar,
  SuccessBanner,
} from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SAMPLE_VIDEO_JOBS } from '../../../data/sampleData';
import { useAsyncState } from '../../../hooks/useAsyncDemo';

export function MemoryVideosPage() {
  const { t } = useAppContext();
  const { status, errorMessage, simulateLoad } = useAsyncState('success');
  const [jobs, setJobs] = useState(SAMPLE_VIDEO_JOBS);
  const [notice, setNotice] = useState<string | null>(null);

  const approveJob = (jobId: string) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status: 'approved' } : j)));
    setNotice('AI-generated memory video approved and labelled for patient viewing.');
  };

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
          <h1 style={{ margin: 0, fontSize: '1.75rem' }}>{t.navVideos}</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-secondary)' }}>
            All generated videos are clearly labelled as AI-generated recreations and require
            caregiver approval.
          </p>
        </div>
        <AsyncStateBar status={status} onSimulate={simulateLoad} />
      </div>

      {notice ? <SuccessBanner message={notice} /> : null}
      {status === 'loading' ? <AsyncLoadingBlock /> : null}
      {status === 'error' ? (
        <AsyncErrorBlock
          message={errorMessage || 'Failed to load video jobs.'}
          onRetry={() => simulateLoad('success')}
        />
      ) : null}
      {status === 'empty' ? (
        <EmptyState
          icon={<Film size={24} />}
          title="No memory video jobs yet"
          description="Select approved photos from the Memory Library to create a gentle memory video."
        />
      ) : null}

      {status === 'success' ? (
        <div className="card-grid grid-2">
          {jobs.map((job) => (
            <Card key={job.id} tone={job.status === 'approved' ? 'mint' : 'white'}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <Badge tone="lavender">
                  <Sparkles size={12} aria-hidden="true" />
                  AI-generated recreation
                </Badge>
                <Badge tone={job.status === 'approved' ? 'mint' : 'cyan'}>{job.status}</Badge>
              </div>
              <h2 style={{ margin: '14px 0 6px', fontSize: '1.2rem' }}>{job.title}</h2>
              <p style={{ margin: '0 0 12px', color: 'var(--color-text-secondary)' }}>
                {job.clipCount} approved clips • Created {job.createdAt}
              </p>
              <div
                aria-label={`Progress ${job.progress}%`}
                style={{
                  height: '8px',
                  borderRadius: 'var(--radius-pill)',
                  background: 'var(--color-light-grey)',
                  overflow: 'hidden',
                  marginBottom: '16px',
                }}
              >
                <div
                  style={{
                    width: `${job.progress}%`,
                    height: '100%',
                    background: 'var(--color-accent)',
                  }}
                />
              </div>
              {job.status === 'review' ? (
                <Button variant="primary" size="sm" onClick={() => approveJob(job.id)}>
                  <Check size={16} aria-hidden="true" />
                  Approve Video
                </Button>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
