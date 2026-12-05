import { MessageCircleHeart, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/caregiver/PageHeader';
import { AsyncErrorBlock, AsyncLoadingBlock, SuccessBanner } from '../../../components/ui/AsyncStateBar';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  useCompanionAnswersQuery,
  useDeleteCompanionAnswerMutation,
  useMemoriesQuery,
  useUpsertCompanionAnswerMutation,
} from '../../../lib/api/hooks';
import { useActivePatient } from '../patient-profile/useActivePatient';
import { useUpdatePatientMutation } from '../patient-profile/usePatients';

export function CompanionManagementPage() {
  const { activePatient, activePatientId, status } = useActivePatient();
  const memoriesQuery = useMemoriesQuery(activePatientId, { approval_status: 'approved' });
  const answersQuery = useCompanionAnswersQuery(activePatientId);
  const upsertAnswer = useUpsertCompanionAnswerMutation(activePatientId);
  const deleteAnswer = useDeleteCompanionAnswerMutation(activePatientId);
  const updatePatient = useUpdatePatientMutation();

  const [memoryId, setMemoryId] = useState('');
  const [questionId, setQuestionId] = useState('where_was_this');
  const [questionText, setQuestionText] = useState('Where was this taken?');
  const [aliasesText, setAliasesText] = useState('');
  const [answerText, setAnswerText] = useState('');
  const [lang, setLang] = useState<'en' | 'te' | 'mixed'>('en');
  const [banner, setBanner] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (status === 'loading') {
    return <AsyncLoadingBlock label="Loading AI companion settings..." />;
  }

  if (status === 'empty' || !activePatientId || !activePatient) {
    return (
      <EmptyState
        title="No active patient profile"
        description="Create a patient profile first to manage AI companion settings."
        action={
          <Link to="/caregiver/patient">
            <Button variant="primary">Manage Patients</Button>
          </Link>
        }
      />
    );
  }

  const approvedMemories = memoriesQuery.data ?? [];
  const answers = answersQuery.data ?? [];
  const speechConsent = Boolean(activePatient.speech_cloud_consent);

  const handleToggleConsent = async () => {
    setErrMsg(null);
    setBanner(null);
    try {
      await updatePatient.mutateAsync({
        id: activePatient.id,
        payload: { speech_cloud_consent: !speechConsent } as never,
      });
      setBanner(
        !speechConsent
          ? 'Cloud speech consent enabled for voice recognition and synthesis.'
          : 'Cloud speech consent withdrawn. Microphone audio will not be sent to cloud speech providers.',
      );
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not update consent.');
    }
  };

  const handleAddAnswer = async (e: FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setBanner(null);
    const targetMemId = memoryId || approvedMemories[0]?.id;
    if (!targetMemId) {
      setErrMsg('Approve at least one memory first.');
      return;
    }
    try {
      await upsertAnswer.mutateAsync({
        memoryId: targetMemId,
        question_id: questionId.trim(),
        question_text: questionText.trim(),
        question_aliases: aliasesText.split(',').map((s) => s.trim()).filter(Boolean),
        answer_text: answerText.trim(),
        language: lang,
      });
      setAnswerText('');
      setAliasesText('');
      setBanner('Approved companion answer saved.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not save companion answer.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-6)' }}>
      <PageHeader
        title="AI Voice Companion Manager"
        subtitle={`Manage cloud speech consent and caregiver-approved Q&A for ${activePatient.display_name} across English, Telugu, and Tenglish.`}
        breadcrumbs={[{ label: 'Overview', to: '/caregiver/dashboard' }, { label: 'AI Companion' }]}
      />

      {banner && <SuccessBanner message={banner} />}
      {errMsg && <AsyncErrorBlock message={errMsg} />}

      <Card
        title="Cloud Speech Recognition & Synthesis Consent"
        subtitle="Required before sending patient microphone audio to Azure Speech, Groq Whisper, or Gemini."
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldCheck size={20} color={speechConsent ? 'var(--color-success)' : 'var(--color-warning)'} aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 700 }}>
                Status: {speechConsent ? 'Consent Granted' : 'Consent Not Granted (Text-only / Browser Fallback)'}
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                You can grant or withdraw cloud speech consent at any time.
              </div>
            </div>
          </div>

          <Button
            variant={speechConsent ? 'danger' : 'primary'}
            onClick={handleToggleConsent}
            disabled={updatePatient.isPending}
          >
            {speechConsent ? 'Withdraw Speech Consent' : 'Grant Cloud Speech Consent'}
          </Button>
        </div>
      </Card>

      <div className="cg-grid-2" style={{ alignItems: 'start' }}>
        <Card title="Add Caregiver-Approved Companion Answer" subtitle="Grounds voice responses in exact family-verified answers.">
          <form onSubmit={handleAddAnswer} style={{ display: 'grid', gap: '12px' }}>
            <div>
              <label htmlFor="comp-mem" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Approved Memory
              </label>
              <select
                id="comp-mem"
                value={memoryId || approvedMemories[0]?.id || ''}
                onChange={(e) => setMemoryId(e.target.value)}
                style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              >
                {approvedMemories.length === 0 ? (
                  <option value="">No approved memories available</option>
                ) : (
                  approvedMemories.map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))
                )}
              </select>
            </div>

            <div className="cg-grid-2">
              <div>
                <label htmlFor="comp-qid" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Question Topic ID
                </label>
                <input
                  id="comp-qid"
                  required
                  value={questionId}
                  onChange={(e) => setQuestionId(e.target.value)}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                />
              </div>
              <div>
                <label htmlFor="comp-lang" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                  Language
                </label>
                <select
                  id="comp-lang"
                  value={lang}
                  onChange={(e) => setLang(e.target.value as 'en' | 'te' | 'mixed')}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                >
                  <option value="en">English (en)</option>
                  <option value="te">Telugu (te)</option>
                  <option value="mixed">Tenglish (mixed)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="comp-qtext" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Question Label
              </label>
              <input
                id="comp-qtext"
                required
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            <div>
              <label htmlFor="comp-aliases" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Spoken Aliases (comma-separated, optional)
              </label>
              <input
                id="comp-aliases"
                value={aliasesText}
                onChange={(e) => setAliasesText(e.target.value)}
                placeholder="e.g., where is this, ekkada"
                style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            <div>
              <label htmlFor="comp-atext" style={{ display: 'block', fontWeight: 600, marginBottom: '4px' }}>
                Caregiver-Approved Answer *
              </label>
              <textarea
                id="comp-atext"
                rows={3}
                required
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Write a warm, factual answer..."
                style={{ width: '100%', padding: '9px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
              />
            </div>

            <Button type="submit" variant="primary" disabled={upsertAnswer.isPending || approvedMemories.length === 0}>
              <Plus size={16} aria-hidden="true" />
              Save Approved Answer
            </Button>
          </form>
        </Card>

        <Card title={`Approved Companion Answers (${answers.length})`}>
          {answersQuery.isLoading ? (
            <AsyncLoadingBlock />
          ) : answers.length === 0 ? (
            <div style={{ display: 'grid', gap: '8px', color: 'var(--color-text-secondary)' }}>
              <MessageCircleHeart size={24} aria-hidden="true" />
              <p style={{ margin: 0 }}>
                No custom companion answers yet. General conversation still grounds in all approved memories.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {answers.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--color-canvas)',
                    border: '1px solid var(--color-border)',
                    display: 'grid',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <Badge tone="cyan">{a.language.toUpperCase()}</Badge>
                      <Badge variant={a.approval_status === 'approved' ? 'approved' : 'pending'}>{a.approval_status}</Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete answer ${a.question_text}`}
                      onClick={() => deleteAnswer.mutate(a.id)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{a.question_text}</div>
                  <div style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>{a.answer_text}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
