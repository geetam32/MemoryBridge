import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Images, MessageCircleHeart } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../../../components/ui/AsyncStateBar';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { apiRequest } from '../../../lib/api/client';

interface SessionDetailResponse {
  session: {
    id: string;
    title: string;
    language: 'en' | 'te' | 'mixed';
    status: 'active' | 'paused' | 'completed';
  };
  patient: {
    id: string;
    display_name: string;
    preferred_language: 'en' | 'te' | 'mixed';
  } | null;
}

export function PatientExperiencePage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const tokenQs = token ? `?token=${encodeURIComponent(token)}` : '';

  const sessionQuery = useQuery({
    queryKey: ['patient-session', sessionId, token],
    queryFn: () => apiRequest<SessionDetailResponse>(`/api/v1/sessions/${sessionId}${tokenQs}`),
    enabled: Boolean(sessionId),
  });

  if (sessionQuery.isLoading) {
    return <AsyncLoadingBlock label="Opening your guided reminiscence space..." />;
  }

  if (sessionQuery.error || !sessionQuery.data) {
    return (
      <Card>
        <AsyncErrorBlock
          message={
            (sessionQuery.error as Error)?.message ||
            'This reminiscence session requires an authorised caregiver link or login.'
          }
          onRetry={() => sessionQuery.refetch()}
        />
        <div style={{ marginTop: '16px' }}>
          <Link to="/login">
            <Button variant="soft" size="lg">Caregiver Sign In</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const { session, patient } = sessionQuery.data;

  const handleComplete = async () => {
    await apiRequest(`/api/v1/sessions/${sessionId}${tokenQs}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'completed' }),
    });
    navigate('/');
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <div style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: '2.1rem', margin: 0 }}>
          Welcome{patient ? `, ${patient.display_name}` : ''}
        </h1>
        <p style={{ fontSize: '1.2rem', color: 'var(--color-text-secondary)', marginTop: '8px' }}>
          {session.title} — Take your time and choose what you would like to do.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-5)' }}>
        <Card tint="pastel-cyan">
          <div style={{ display: 'grid', gap: '16px', textAlign: 'center', padding: 'var(--space-4)' }}>
            <Images size={44} style={{ margin: '0 auto', color: 'var(--color-accent)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.5rem' }}>View Memories</h2>
            <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--color-text-secondary)' }}>
              Look at family photos, listen to recordings, and watch approved memory videos.
            </p>
            <Link to={`/experience/${sessionId}/memory${tokenQs}`}>
              <Button variant="primary" size="xl" style={{ width: '100%' }}>
                Open Memories
              </Button>
            </Link>
          </div>
        </Card>

        <Card tint="lavender">
          <div style={{ display: 'grid', gap: '16px', textAlign: 'center', padding: 'var(--space-4)' }}>
            <MessageCircleHeart size={44} style={{ margin: '0 auto', color: 'var(--color-accent)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.5rem' }}>Talk Together</h2>
            <p style={{ margin: 0, fontSize: '1.05rem', color: 'var(--color-text-secondary)' }}>
              Share thoughts or ask about your memories in English, Telugu, or Tenglish.
            </p>
            <Link to={`/experience/${sessionId}/talk${tokenQs}`}>
              <Button variant="primary" size="xl" style={{ width: '100%' }}>
                Start Conversation
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Button variant="soft" size="lg" onClick={handleComplete}>
          <CheckCircle2 size={20} aria-hidden="true" /> Finish Session
        </Button>
      </div>
    </div>
  );
}
