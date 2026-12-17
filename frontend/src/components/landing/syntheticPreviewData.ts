import type { Language } from '../../types';

export interface SyntheticMemoryCard {
  id: string;
  title: string;
  era: string;
  place: string;
  caption: string;
  accentTone: 'gold' | 'sand' | 'sage';
}

export interface SyntheticFamilyCard {
  id: string;
  name: string;
  relationship: string;
  note: string;
}

export interface SyntheticApprovalDraft {
  id: string;
  title: string;
  suggestedCaption: string;
  suggestedPeople: string[];
  originLabel: string;
}

export interface SyntheticGraphNode {
  id: string;
  label: string;
  kind: 'person' | 'place' | 'story';
  x: number;
  y: number;
}

export interface SyntheticGraphEdge {
  from: string;
  to: string;
}

export interface SyntheticEverydayPlan {
  id: string;
  kind: 'object' | 'event';
  title: string;
  detail: string;
  audienceLabel: string;
}

export interface SyntheticPreviewFixture {
  isFictional: true;
  elderName: string;
  caregiverName: string;
  languagePreferenceLabel: string;
  memories: SyntheticMemoryCard[];
  family: SyntheticFamilyCard[];
  musicTrack: {
    title: string;
    era: string;
    duration: string;
  };
  approvalDraft: SyntheticApprovalDraft;
  graphNodes: SyntheticGraphNode[];
  graphEdges: SyntheticGraphEdge[];
  everydayPlans: SyntheticEverydayPlan[];
}

export const syntheticPreviewData: Record<Language, SyntheticPreviewFixture> = {
  en: {
    isFictional: true,
    elderName: 'Anand Rao (Fictional)',
    caregiverName: 'Meera (Fictional Caregiver)',
    languagePreferenceLabel: 'English & Telugu',
    memories: [
      {
        id: 'syn-mem-1',
        title: 'Sunday Courtyard Filter Coffee',
        era: 'Family Tradition • Synthetic',
        place: 'Hyderabad Courtyard',
        caption: 'Warm Sunday mornings with brass tumblers and family stories under the neem tree.',
        accentTone: 'gold',
      },
      {
        id: 'syn-mem-2',
        title: 'Monsoon Walk by Hussain Sagar',
        era: '1984 Keepsake • Synthetic',
        place: 'Tank Bund',
        caption: 'Evening breeze, roasted corn, and laughter with old college friends.',
        accentTone: 'sage',
      },
    ],
    family: [
      {
        id: 'syn-fam-1',
        name: 'Meera',
        relationship: 'Daughter & Primary Caregiver',
        note: 'Lives nearby and visits every evening for tea.',
      },
      {
        id: 'syn-fam-2',
        name: 'Kiran',
        relationship: 'Grandson',
        note: 'Loves hearing Anand’s railway stories on weekends.',
      },
    ],
    musicTrack: {
      title: 'Evening Classical & 1970s Melodies',
      era: 'Curated Era Playlist • Visual Only',
      duration: '04:12',
    },
    approvalDraft: {
      id: 'syn-draft-1',
      title: 'Terrace Jasmine Evening',
      suggestedCaption:
        'Anand and Meera watering the jasmine pots on the terrace before sunset.',
      suggestedPeople: ['Anand Rao', 'Meera'],
      originLabel: 'AI suggestion — not verified',
    },
    graphNodes: [
      { id: 'n-anand', label: 'Anand Rao', kind: 'person', x: 160, y: 36 },
      { id: 'n-meera', label: 'Meera', kind: 'person', x: 56, y: 108 },
      { id: 'n-courtyard', label: 'Courtyard', kind: 'place', x: 264, y: 108 },
      { id: 'n-coffee', label: 'Sunday Coffee', kind: 'story', x: 160, y: 168 },
    ],
    graphEdges: [
      { from: 'n-anand', to: 'n-meera' },
      { from: 'n-anand', to: 'n-courtyard' },
      { from: 'n-meera', to: 'n-coffee' },
      { from: 'n-courtyard', to: 'n-coffee' },
    ],
    everydayPlans: [
      {
        id: 'syn-ev-1',
        kind: 'object',
        title: 'Reading glasses',
        detail: 'Usually kept on the study desk beside the lamp.',
        audienceLabel: 'Caregiver Workspace Only',
      },
      {
        id: 'syn-ev-2',
        kind: 'event',
        title: 'Evening courtyard walk',
        detail: 'Tentative plan at 5:30 PM with Meera.',
        audienceLabel: 'Caregiver Workspace Only',
      },
    ],
  },
  te: {
    isFictional: true,
    elderName: 'ఆనంద్ రావు (కల్పిత వ్యక్తి)',
    caregiverName: 'మీరా (కల్పిత సంరక్షకురాలు)',
    languagePreferenceLabel: 'తెలుగు & ఇంగ్లీష్',
    memories: [
      {
        id: 'syn-mem-1',
        title: 'ఆదివారం వరండాలో ఫిల్టర్ కాఫీ',
        era: 'కుటుంబ ఆనవాయితీ • కల్పితం',
        place: 'హైదరాబాద్ ఇల్లు',
        caption: 'వేప చెట్టు నీడలో కుటుంబ సభ్యులందరితో కలిసి కబుర్లు చెప్పుకునే మధుర ఉదయం.',
        accentTone: 'gold',
      },
      {
        id: 'syn-mem-2',
        title: 'హుస్సేన్ సాగర్ సాయంత్రపు నడక',
        era: '1984 జ్ఞాపకం • కల్పితం',
        place: 'ట్యాంక్ బండ్',
        caption: 'చల్లని గాలి, మొక్కజొన్న కంకులు మరియు పాత మిత్రులతో నవ్వులు.',
        accentTone: 'sage',
      },
    ],
    family: [
      {
        id: 'syn-fam-1',
        name: 'మీరా',
        relationship: 'కూతురు & ప్రధాన సంరక్షకురాలు',
        note: 'దగ్గరలోనే ఉంటారు, ప్రతి సాయంత్రం టీ కోసం వస్తారు.',
      },
      {
        id: 'syn-fam-2',
        name: 'కిరణ్',
        relationship: 'మనవడు',
        note: 'వారాంతాల్లో తాతయ్య రైల్వే కథలు వినడం ఇష్టం.',
      },
    ],
    musicTrack: {
      title: 'సాయంత్రపు శాస్త్రీయ & 1970ల మధుర గీతాలు',
      era: 'కల్పిత ప్లేలిస్ట్ • దృశ్య నమూనా మాత్రమే',
      duration: '04:12',
    },
    approvalDraft: {
      id: 'syn-draft-1',
      title: 'మేడపైన మల్లెపూల సాయంత్రం',
      suggestedCaption: 'సూర్యాస్తమయానికి ముందు ఆనంద్ మరియు మీరా మల్లె మొక్కలకు నీళ్ళు పోస్తున్న దృశ్యం.',
      suggestedPeople: ['ఆనంద్ రావు', 'మీరా'],
      originLabel: 'AI సూచన — ఇంకా నిర్ధారించబడలేదు',
    },
    graphNodes: [
      { id: 'n-anand', label: 'ఆనంద్ రావు', kind: 'person', x: 160, y: 36 },
      { id: 'n-meera', label: 'మీరా', kind: 'person', x: 56, y: 108 },
      { id: 'n-courtyard', label: 'వరండా', kind: 'place', x: 264, y: 108 },
      { id: 'n-coffee', label: 'ఆదివారం కాఫీ', kind: 'story', x: 160, y: 168 },
    ],
    graphEdges: [
      { from: 'n-anand', to: 'n-meera' },
      { from: 'n-anand', to: 'n-courtyard' },
      { from: 'n-meera', to: 'n-coffee' },
      { from: 'n-courtyard', to: 'n-coffee' },
    ],
    everydayPlans: [
      {
        id: 'syn-ev-1',
        kind: 'object',
        title: 'చదువుకునే కళ్ళద్దాలు',
        detail: 'సాధారణంగా స్టడీ టేబుల్ మీద దీపం పక్కన ఉంటాయి.',
        audienceLabel: 'సంరక్షకుల వేదికలో మాత్రమే',
      },
      {
        id: 'syn-ev-2',
        kind: 'event',
        title: 'సాయంత్రం వరండాలో నడక',
        detail: 'మీరాతో కలిసి సాయంత్రం 5:30 కి ప్రణాళిక.',
        audienceLabel: 'సంరక్షకుల వేదికలో మాత్రమే',
      },
    ],
  },
};
