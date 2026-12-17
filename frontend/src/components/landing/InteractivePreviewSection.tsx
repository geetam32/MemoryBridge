import { useState, type KeyboardEvent } from 'react';
import {
  CheckCircle2,
  Compass,
  HeartHandshake,
  HelpCircle,
  MessageCircleHeart,
  Music2,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
  XCircle,
} from 'lucide-react';
import { useAppContext } from '../../app/providers';
import { landingTranslations, type CapabilityStatus } from '../../lib/i18n/landingTranslations';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { syntheticPreviewData } from './syntheticPreviewData';

type PreviewTabId = 'patient' | 'caregiver' | 'continuity';
type ApprovalDemoState = 'pending' | 'approved' | 'rejected';

const TAB_ORDER: PreviewTabId[] = ['patient', 'caregiver', 'continuity'];

function statusTone(status: CapabilityStatus): 'mint' | 'peach' | 'lavender' {
  if (status === 'implemented') return 'mint';
  if (status === 'prototype') return 'peach';
  return 'lavender';
}

export function InteractivePreviewSection() {
  const { language } = useAppContext();
  const t = landingTranslations[language];
  const fixture = syntheticPreviewData[language];

  const [activeTab, setActiveTab] = useState<PreviewTabId>('patient');
  const [calmActive, setCalmActive] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [approvalState, setApprovalState] = useState<ApprovalDemoState>('pending');
  const [continuityStep, setContinuityStep] = useState(0);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % TAB_ORDER.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TAB_ORDER.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = TAB_ORDER[nextIndex];
      setActiveTab(nextTab);
      const target = document.getElementById(`lp-preview-tab-${nextTab}`);
      target?.focus();
    }
  };

  const activeContinuity =
    t.preview.continuity.steps[continuityStep] ?? t.preview.continuity.steps[0];

  return (
    <section
      id="preview"
      className="lp-section lp-section--linen"
      aria-labelledby="lp-preview-heading"
    >
      <div className="lp-container">
        <div className="lp-preview-top">
          <div className="lp-section-header">
            <div className="lp-preview-eyebrow-row">
              <span className="lp-section-kicker" style={{ marginBottom: 0 }}>
                {t.preview.eyebrow}
              </span>
              <Badge tone="cyan">{t.preview.demoBadge}</Badge>
            </div>
            <h2 id="lp-preview-heading" className="lp-section-title">
              {t.preview.title}
            </h2>
            <p className="lp-section-subtitle">{t.preview.subtitle}</p>
          </div>

          <div
            className="lp-preview-tablist"
            role="tablist"
            aria-label={t.preview.title}
          >
            {TAB_ORDER.map((tabId, index) => {
              const isSelected = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  id={`lp-preview-tab-${tabId}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`lp-preview-panel-${tabId}`}
                  tabIndex={isSelected ? 0 : -1}
                  className={`lp-preview-tab ${isSelected ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tabId)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                >
                  {t.preview.tabs[tabId]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lp-preview-shell">

          {/* Panel 1: Patient Experience */}
          <div
            id="lp-preview-panel-patient"
            role="tabpanel"
            aria-labelledby="lp-preview-tab-patient"
            hidden={activeTab !== 'patient'}
            className="lp-preview-panel"
          >
            <div className="lp-preview-panel-head">
              <div>
                <h3 className="lp-preview-panel-title">{t.preview.patient.panelTitle}</h3>
                <p className="lp-preview-panel-sub">{t.preview.patient.panelSubtitle}</p>
              </div>
              <Badge tone="mint">{t.preview.patient.greetingLabel}</Badge>
            </div>

            {calmActive && (
              <div className="lp-preview-calm-banner" role="status">
                <HeartHandshake size={20} aria-hidden="true" />
                <span>{t.preview.patient.calmMessage}</span>
              </div>
            )}

            <div className="lp-preview-patient-grid">
              <Card
                tone="lavender"
                title={t.preview.patient.myMemoriesTitle}
                actions={
                  <Badge tone="mint">{t.preview.statusLabels.implemented}</Badge>
                }
                className="lp-preview-card"
              >
                <div className="lp-preview-memory-list">
                  {fixture.memories.map((mem) => (
                    <article key={mem.id} className="lp-preview-memory-item">
                      <div className="lp-preview-memory-meta">
                        <span className="lp-preview-memory-era">{mem.era}</span>
                        <span className="lp-preview-memory-place">{mem.place}</span>
                      </div>
                      <h4 className="lp-preview-item-title">{mem.title}</h4>
                      <p className="lp-preview-item-body">{mem.caption}</p>
                    </article>
                  ))}
                </div>
              </Card>

              <Card
                tone="white"
                title={t.preview.patient.myFamilyTitle}
                actions={
                  <Users size={18} aria-hidden="true" />
                }
                className="lp-preview-card"
              >
                <div className="lp-preview-family-list">
                  {fixture.family.map((member) => (
                    <div key={member.id} className="lp-preview-family-item">
                      <div className="lp-preview-avatar" aria-hidden="true">
                        {member.name.slice(0, 1)}
                      </div>
                      <div>
                        <p className="lp-preview-item-title">{member.name}</p>
                        <p className="lp-preview-item-meta">{member.relationship}</p>
                        <p className="lp-preview-item-body">{member.note}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card
                tone="cyan"
                title={t.preview.patient.talkTitle}
                actions={<MessageCircleHeart size={18} aria-hidden="true" />}
                className="lp-preview-card"
              >
                <p className="lp-preview-talk-prompt">{t.preview.patient.talkPrompt}</p>
                <blockquote className="lp-preview-talk-reply">
                  {t.preview.patient.talkReply}
                </blockquote>
              </Card>

              <Card
                tone="peach"
                title={t.preview.patient.musicTitle}
                actions={
                  <Badge tone="peach">{t.preview.statusLabels.prototype}</Badge>
                }
                className="lp-preview-card"
              >
                <div className="lp-preview-music-row">
                  <div className="lp-preview-music-info">
                    <Music2 size={18} aria-hidden="true" />
                    <div>
                      <p className="lp-preview-item-title">{fixture.musicTrack.title}</p>
                      <p className="lp-preview-item-meta">
                        {fixture.musicTrack.era} • {fixture.musicTrack.duration}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setMusicPlaying((prev) => !prev)}
                    aria-pressed={musicPlaying}
                  >
                    {musicPlaying ? (
                      <>
                        <Pause size={15} aria-hidden="true" />
                        {t.preview.patient.pauseLabel}
                      </>
                    ) : (
                      <>
                        <Play size={15} aria-hidden="true" />
                        {t.preview.patient.playLabel}
                      </>
                    )}
                  </Button>
                </div>
                <p className="lp-preview-footnote">{t.preview.patient.musicNote}</p>
              </Card>

              <Card
                tone="white"
                title={t.preview.patient.myDayTitle}
                actions={
                  <Badge tone="peach">{t.preview.statusLabels.prototype}</Badge>
                }
                className="lp-preview-card"
              >
                <div className="lp-preview-gated-note">
                  <Compass size={18} aria-hidden="true" />
                  <p className="lp-preview-item-body">{t.preview.patient.myDayNote}</p>
                </div>
              </Card>

              <Card
                tone="mint"
                title={t.preview.patient.helpTitle}
                className="lp-preview-card"
              >
                <div className="lp-preview-controls-row">
                  <Button
                    size="sm"
                    variant={calmActive ? 'primary' : 'secondary'}
                    aria-pressed={calmActive}
                    onClick={() => setCalmActive((prev) => !prev)}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    {calmActive
                      ? t.preview.patient.calmActiveLabel
                      : t.preview.patient.comfortLabel}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setCalmActive(true)}
                  >
                    <Square size={14} aria-hidden="true" />
                    {t.preview.patient.stopLabel}
                  </Button>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => setCalmActive(true)}
                  >
                    <HelpCircle size={15} aria-hidden="true" />
                    {t.preview.patient.helpLabel}
                  </Button>
                </div>
              </Card>
            </div>
          </div>

          {/* Panel 2: Caregiver Experience */}
          <div
            id="lp-preview-panel-caregiver"
            role="tabpanel"
            aria-labelledby="lp-preview-tab-caregiver"
            hidden={activeTab !== 'caregiver'}
            className="lp-preview-panel"
          >
            <div className="lp-preview-panel-head">
              <div>
                <h3 className="lp-preview-panel-title">{t.preview.caregiver.panelTitle}</h3>
                <p className="lp-preview-panel-sub">{t.preview.caregiver.panelSubtitle}</p>
              </div>
              <Badge tone="lavender">{fixture.caregiverName}</Badge>
            </div>

            <div className="lp-preview-caregiver-grid">
              <Card
                tone="white"
                title={t.preview.caregiver.overviewTitle}
                actions={<Badge tone="mint">{t.preview.statusLabels.implemented}</Badge>}
                className="lp-preview-card"
              >
                <dl className="lp-preview-dl">
                  <div>
                    <dt>{t.preview.caregiver.memoryManagementTitle}</dt>
                    <dd>{fixture.elderName}</dd>
                  </div>
                  <div>
                    <dt>{t.preview.patient.comfortLabel}</dt>
                    <dd>{fixture.languagePreferenceLabel}</dd>
                  </div>
                </dl>
              </Card>

              <Card
                tone="peach"
                title={t.preview.caregiver.approvalTitle}
                actions={
                  <Badge tone="peach">{t.preview.caregiver.aiSuggestionBadge}</Badge>
                }
                className="lp-preview-card lp-preview-card-wide"
              >
                <div className="lp-preview-approval-box">
                  <div>
                    <h4 className="lp-preview-item-title">{fixture.approvalDraft.title}</h4>
                    <p className="lp-preview-item-body">
                      {fixture.approvalDraft.suggestedCaption}
                    </p>
                    <div className="lp-preview-tag-row">
                      {fixture.approvalDraft.suggestedPeople.map((person) => (
                        <Badge key={person} tone="lavender">
                          {person}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="lp-preview-approval-actions">
                    <span className="lp-preview-approval-status" role="status">
                      {approvalState === 'approved' && (
                        <Badge tone="mint">
                          <CheckCircle2 size={14} aria-hidden="true" />
                          {t.preview.caregiver.approvedStateLabel}
                        </Badge>
                      )}
                      {approvalState === 'rejected' && (
                        <Badge tone="grey">
                          <XCircle size={14} aria-hidden="true" />
                          {t.preview.caregiver.rejectedStateLabel}
                        </Badge>
                      )}
                      {approvalState === 'pending' && (
                        <Badge tone="peach">
                          {t.preview.caregiver.pendingStateLabel}
                        </Badge>
                      )}
                    </span>
                    <div className="lp-preview-btn-group">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setApprovalState('approved')}
                      >
                        {t.preview.caregiver.approveBtn}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setApprovalState('rejected')}
                      >
                        {t.preview.caregiver.rejectBtn}
                      </Button>
                      {approvalState !== 'pending' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setApprovalState('pending')}
                        >
                          {t.preview.caregiver.resetBtn}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>

              <Card
                tone="lavender"
                title={t.preview.caregiver.graphTitle}
                subtitle={t.preview.caregiver.graphSubtitle}
                actions={<Badge tone="mint">{t.preview.statusLabels.implemented}</Badge>}
                className="lp-preview-card"
              >
                <svg
                  className="lp-preview-graph-svg"
                  viewBox="0 0 320 204"
                  role="img"
                  aria-label={t.preview.caregiver.graphTitle}
                >
                  {fixture.graphEdges.map((edge) => {
                    const fromNode = fixture.graphNodes.find((n) => n.id === edge.from);
                    const toNode = fixture.graphNodes.find((n) => n.id === edge.to);
                    if (!fromNode || !toNode) return null;
                    return (
                      <line
                        key={`${edge.from}-${edge.to}`}
                        x1={fromNode.x}
                        y1={fromNode.y}
                        x2={toNode.x}
                        y2={toNode.y}
                        stroke="#855221"
                        strokeOpacity="0.35"
                        strokeWidth="2"
                      />
                    );
                  })}
                  {fixture.graphNodes.map((node) => {
                    const fill =
                      node.kind === 'person'
                        ? '#F3E5CC'
                        : node.kind === 'place'
                          ? '#E4F1E8'
                          : '#FFF0D5';
                    return (
                      <g key={node.id}>
                        <rect
                          x={node.x - 48}
                          y={node.y - 16}
                          width="96"
                          height="32"
                          rx="16"
                          fill={fill}
                          stroke="#855221"
                          strokeWidth="1.2"
                        />
                        <text
                          x={node.x}
                          y={node.y + 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="#382C20"
                        >
                          {node.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </Card>

              <Card
                tone="white"
                title={t.preview.caregiver.everydayTitle}
                actions={<Badge tone="peach">{t.preview.statusLabels.prototype}</Badge>}
                className="lp-preview-card"
              >
                <div className="lp-preview-everyday-list">
                  {fixture.everydayPlans.map((plan) => (
                    <div key={plan.id} className="lp-preview-everyday-item">
                      <div>
                        <p className="lp-preview-item-title">{plan.title}</p>
                        <p className="lp-preview-item-body">{plan.detail}</p>
                      </div>
                      <Badge tone="grey">{plan.audienceLabel}</Badge>
                    </div>
                  ))}
                </div>
                <p className="lp-preview-footnote">{t.preview.caregiver.everydayGateNote}</p>
              </Card>

              <Card
                tone="mint"
                title={t.preview.caregiver.assistantTitle}
                actions={<ShieldCheck size={18} aria-hidden="true" />}
                className="lp-preview-card lp-preview-card-wide"
              >
                <p className="lp-preview-item-body">{t.preview.caregiver.assistantNote}</p>
              </Card>
            </div>
          </div>

          {/* Panel 3: Memory Continuity Journey */}
          <div
            id="lp-preview-panel-continuity"
            role="tabpanel"
            aria-labelledby="lp-preview-tab-continuity"
            hidden={activeTab !== 'continuity'}
            className="lp-preview-panel"
          >
            <div className="lp-preview-panel-head">
              <div>
                <h3 className="lp-preview-panel-title">{t.preview.continuity.panelTitle}</h3>
                <p className="lp-preview-panel-sub">{t.preview.continuity.panelSubtitle}</p>
              </div>
              <Badge tone="mint">
                {t.preview.continuity.stepLabel} {continuityStep + 1} /{' '}
                {t.preview.continuity.steps.length}
              </Badge>
            </div>

            <ol className="lp-preview-stepper">
              {t.preview.continuity.steps.map((step, index) => {
                const isActive = index === continuityStep;
                return (
                  <li key={step.id} className="lp-preview-step-item">
                    <button
                      type="button"
                      className={`lp-preview-step-btn ${isActive ? 'is-active' : ''}`}
                      aria-current={isActive ? 'step' : undefined}
                      onClick={() => setContinuityStep(index)}
                    >
                      <span className="lp-preview-step-num">{index + 1}</span>
                      <span className="lp-preview-step-name">{step.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {activeContinuity && (
              <Card tone="lavender" className="lp-preview-continuity-detail">
                <div className="lp-preview-continuity-meta">
                  <Badge tone={statusTone(activeContinuity.status)}>
                    {t.preview.statusLabels[activeContinuity.status]}
                  </Badge>
                  <span className="lp-preview-item-meta">{activeContinuity.actor}</span>
                </div>
                <h4 className="lp-preview-continuity-title">{activeContinuity.title}</h4>
                <p className="lp-preview-item-body">{activeContinuity.summary}</p>
                <p className="lp-preview-footnote">{activeContinuity.detail}</p>
                <div className="lp-preview-continuity-nav">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={continuityStep === 0}
                    onClick={() => setContinuityStep((prev) => Math.max(0, prev - 1))}
                  >
                    {t.preview.continuity.prevStep}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={continuityStep === t.preview.continuity.steps.length - 1}
                    onClick={() =>
                      setContinuityStep((prev) =>
                        Math.min(t.preview.continuity.steps.length - 1, prev + 1),
                      )
                    }
                  >
                    {t.preview.continuity.nextStep}
                  </Button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
