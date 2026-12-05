import { Calendar, Clock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useMemoriesQuery } from '../../../lib/api/hooks';
import { useGraphTimelineQuery } from '../memory-graph/useMemoryGraph';
import { useActivePatient } from '../patient-profile/useActivePatient';
import type { MemoryCategory, MemoryRead } from '../memory-library/memoryTypes';

const CATEGORIES: Array<MemoryCategory | 'All'> = ['All', 'Family', 'Celebration', 'Travel', 'Daily life'];

export function LifeTimelinePage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const memoriesQuery = useMemoriesQuery(activePatientId);
  const graphTimelineQuery = useGraphTimelineQuery(activePatientId);
  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | 'All'>('All');
  const [viewMode, setViewMode] = useState<'years' | 'periods'>('periods');

  const grouped = useMemo(() => {
    const items = (memoriesQuery.data ?? []).filter((m) =>
      categoryFilter === 'All' ? true : m.category === categoryFilter,
    );

    const byYear = new Map<string, MemoryRead[]>();
    for (const m of items) {
      const year = m.event_date ? String(new Date(m.event_date).getFullYear()) : 'Undated Memories';
      const key = year === 'NaN' ? 'Undated Memories' : year;
      const arr = byYear.get(key) ?? [];
      arr.push(m);
      byYear.set(key, arr);
    }

    return Array.from(byYear.entries()).sort(([a], [b]) => {
      if (a === 'Undated Memories') return 1;
      if (b === 'Undated Memories') return -1;
      return b.localeCompare(a);
    });
  }, [memoriesQuery.data, categoryFilter]);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading life timeline..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Select or create a patient profile to view their life timeline."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patients</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="Life Timeline"
        subtitle={`Chronological view of ${activePatient.display_name}'s memories based strictly on caregiver-provided dates.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'Life Timeline' }]}
        actions={
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant={viewMode === 'periods' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('periods')}
            >
              Life Periods
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'years' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('years')}
            >
              By Year
            </Button>
            {CATEGORIES.map((c) => (
              <Button
                key={c}
                size="sm"
                variant={categoryFilter === c ? 'primary' : 'secondary'}
                onClick={() => setCategoryFilter(c)}
              >
                {c}
              </Button>
            ))}
          </div>
        }
      />

      {memoriesQuery.error && (
        <AsyncErrorBlock message={(memoriesQuery.error as Error).message} onRetry={() => memoriesQuery.refetch()} />
      )}

      {viewMode === 'periods' && graphTimelineQuery.data ? (
        <div style={{ display: 'grid', gap: '24px' }}>
          {graphTimelineQuery.data.periods.map((grp) => (
            <section key={grp.period} aria-label={grp.period} style={{ display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Calendar size={18} color="var(--color-accent)" aria-hidden="true" />
                <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{grp.period}</h2>
                <Badge tone="cyan">{grp.items.length}</Badge>
              </div>
              <div className="cg-grid-2">
                {grp.items.map((item) => (
                  <Card key={item.memory_id}>
                    <div style={{ display: 'grid', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{item.title}</h3>
                        <Link to={`/caregiver/memories/${item.memory_id}`}>
                          <Button size="sm" variant="secondary">Edit</Button>
                        </Link>
                      </div>
                      {item.event_date && (
                        <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                          Date: {item.event_date} ({item.date_precision})
                        </div>
                      )}
                      {item.description && (
                        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                          {item.description}
                        </p>
                      )}
                      {(item.people.length > 0 || item.places.length > 0) && (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', fontSize: '0.78rem' }}>
                          {item.people.map((p) => <Badge key={p} tone="lavender">{p}</Badge>)}
                          {item.places.map((pl) => <Badge key={pl} tone="mint">{pl}</Badge>)}
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
          {graphTimelineQuery.data.undated_memories.length > 0 && (
            <section aria-label="Undated Memories" style={{ display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Clock size={18} color="var(--color-text-secondary)" aria-hidden="true" />
                <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Undated Memories</h2>
                <Badge variant="pending">{graphTimelineQuery.data.undated_memories.length}</Badge>
              </div>
              <div className="cg-grid-2">
                {graphTimelineQuery.data.undated_memories.map((item) => (
                  <Card key={item.memory_id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div>
                        <strong>{item.title}</strong>
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                          Date not yet verified
                        </div>
                      </div>
                      <Link to={`/caregiver/memories/${item.memory_id}`}>
                        <Button size="sm" variant="secondary">Add Date</Button>
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : memoriesQuery.isLoading ? (
        <AsyncLoadingBlock label="Organizing timeline..." />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={<Clock size={28} />}
          title="No memories on the timeline yet"
          description="Add memories and optional event dates in the Memory Library."
          action={
            <Link to="/caregiver/memories">
              <Button variant="primary">Open Memory Library</Button>
            </Link>
          }
        />
      ) : (
        <div style={{ display: 'grid', gap: '24px' }}>
          {grouped.map(([year, items]) => (
            <section key={year} aria-label={year} style={{ display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Calendar size={18} color="var(--color-accent)" aria-hidden="true" />
                <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{year}</h2>
                <Badge tone="cyan">{items.length}</Badge>
              </div>

              <div className="cg-grid-2">
                {items.map((mem) => (
                  <Card key={mem.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'grid', gap: '6px', flex: 1 }}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <Badge variant={mem.approval_status === 'approved' ? 'approved' : mem.approval_status === 'rejected' ? 'rejected' : 'pending'}>
                            {mem.approval_status.replace('_', ' ')}
                          </Badge>
                          <Badge tone="lavender">{mem.category}</Badge>
                        </div>
                        <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{mem.title}</h3>
                        {mem.event_date && (
                          <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                            Date: {mem.event_date}
                          </div>
                        )}
                        {(mem.caption || mem.story_text) && (
                          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                            {mem.caption || mem.story_text}
                          </p>
                        )}
                      </div>
                      <Link to={`/caregiver/memories/${mem.id}`}>
                        <Button size="sm" variant="secondary">Edit / Review</Button>
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
