import type {
  InsightPoint,
  MemoryItem,
  PatientProfile,
  SessionRecord,
  VideoJob,
} from '../types';

export const SAMPLE_PATIENTS: PatientProfile[] = [
  {
    id: 'pat-1',
    displayName: 'Lakshmi Narayana',
    relationship: 'Grandfather',
    preferredLanguage: 'mixed',
    accessibilityNotes: 'Prefers large text, warm audio pacing, and Telugu-English mix.',
    consentRecorded: true,
  },
  {
    id: 'pat-2',
    displayName: 'Padmavathi Devi',
    relationship: 'Mother',
    preferredLanguage: 'te',
    accessibilityNotes: 'Enjoys family celebration photos and slow-paced audio stories.',
    consentRecorded: true,
  },
];

export const SAMPLE_MEMORIES: MemoryItem[] = [
  {
    id: 'mem-1',
    patientId: 'pat-1',
    mediaType: 'image',
    title: 'Evening Tea in the Courtyard',
    caption: 'Sitting together in the Vijayawada courtyard with brass filter coffee cups.',
    category: 'Daily life',
    eventDate: '2019-11-14',
    imageUrl:
      'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=900&q=80',
    altText: 'Family members smiling together outdoors during an afternoon gathering',
    approvalStatus: 'approved',
    aiSuggested: false,
  },
  {
    id: 'mem-2',
    patientId: 'pat-1',
    mediaType: 'image',
    title: 'Sankranti Courtyard Gathering',
    caption: 'Colourful muggulu and festive sweets prepared with grandchildren.',
    category: 'Celebration',
    eventDate: '2021-01-15',
    imageUrl:
      'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=900&q=80',
    altText: 'Group of family and friends celebrating outdoors in warm sunlight',
    approvalStatus: 'pending_review',
    aiSuggested: true,
    aiSuggestion: {
      title: 'Festive Outdoor Family Gathering',
      caption:
        'A bright outdoor celebration with several family members smiling together in warm afternoon light.',
      category: 'Celebration',
      dateHint: 'Uncertain (possibly winter)',
      uncertaintyNote:
        'AI cannot verify the exact festival name or individuals without caregiver confirmation.',
    },
  },
  {
    id: 'mem-3',
    patientId: 'pat-1',
    mediaType: 'image',
    title: 'Coastal Walk at Rushikonda',
    caption: 'A calm morning walk along the shoreline with gentle ocean breeze.',
    category: 'Travel',
    eventDate: '2018-08-22',
    imageUrl:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
    altText: 'Calm ocean waves meeting a sandy beach under soft morning light',
    approvalStatus: 'approved',
    aiSuggested: false,
  },
  {
    id: 'mem-4',
    patientId: 'pat-1',
    mediaType: 'image',
    title: 'Garden Jasmine Harvest',
    caption: 'Freshly picked jasmine flowers in a woven basket from the back garden.',
    category: 'Family',
    eventDate: '2022-04-09',
    imageUrl:
      'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=900&q=80',
    altText: 'Fresh flowers arranged in natural daylight in a home garden',
    approvalStatus: 'pending_review',
    aiSuggested: true,
    aiSuggestion: {
      title: 'Spring Flowers in Garden',
      caption: 'Bright blossoms photographed outdoors in soft morning sunlight.',
      category: 'Daily life',
      dateHint: 'No date metadata found',
      uncertaintyNote: 'Suggested title and category require caregiver review before patient use.',
    },
  },
];

export const SAMPLE_VIDEO_JOBS: VideoJob[] = [
  {
    id: 'vid-1',
    title: 'Vijayawada Family Moments',
    status: 'review',
    progress: 100,
    clipCount: 4,
    createdAt: 'Today, 10:15 AM',
    isAiRecreation: true,
  },
  {
    id: 'vid-2',
    title: 'Morning Walk & Garden Memories',
    status: 'generating',
    progress: 65,
    clipCount: 3,
    createdAt: 'Today, 11:40 AM',
    isAiRecreation: true,
  },
];

export const SAMPLE_SESSIONS: SessionRecord[] = [
  {
    id: 'ses-1',
    patientId: 'pat-1',
    date: '2026-11-24',
    durationMinutes: 14,
    language: 'Tenglish',
    memoriesViewed: 5,
    categoriesUsed: ['Family', 'Daily life'],
    caregiverObservation: 'Paused after 14 minutes; enjoyed listening to the courtyard story.',
  },
  {
    id: 'ses-2',
    patientId: 'pat-1',
    date: '2026-11-22',
    durationMinutes: 11,
    language: 'Telugu',
    memoriesViewed: 4,
    categoriesUsed: ['Celebration'],
    caregiverObservation: 'Preferred audio playback with large captions.',
  },
  {
    id: 'ses-3',
    patientId: 'pat-1',
    date: '2026-11-19',
    durationMinutes: 16,
    language: 'English',
    memoriesViewed: 6,
    categoriesUsed: ['Travel', 'Family'],
    caregiverObservation: 'Looked through the coastal walk photos together.',
  },
];

export const SAMPLE_INSIGHTS: InsightPoint[] = [
  { week: 'Oct 28', sessions: 3, avgMinutes: 12 },
  { week: 'Nov 04', sessions: 4, avgMinutes: 14 },
  { week: 'Nov 11', sessions: 3, avgMinutes: 11 },
  { week: 'Nov 18', sessions: 5, avgMinutes: 15 },
  { week: 'Nov 25', sessions: 4, avgMinutes: 13 },
];
