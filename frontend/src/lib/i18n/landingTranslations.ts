import type { Language } from '../../types';

export type CapabilityStatus = 'implemented' | 'prototype' | 'planned';

export type InteractionModeId =
  | 'independent'
  | 'ai_guided'
  | 'together'
  | 'caregiver_operated';

export interface LandingTranslation {
  nav: {
    home: string;
    features: string;
    howItWorks: string;
    about: string;
    patientAccess: string;
    signIn: string;
    getStarted: string;
    openMenu: string;
    closeMenu: string;
    skipToContent: string;
    dashboardShortcut: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: string;
    secondaryCta: string;
    trustNote: string;
    albumCaption: string;
    albumDate: string;
  };
  problemSolution: {
    eyebrow: string;
    title: string;
    subtitle: string;
    challenges: Array<{
      title: string;
      description: string;
    }>;
    positioningTitle: string;
    positioningBody: string;
  };
  preview: {
    eyebrow: string;
    title: string;
    subtitle: string;
    demoBadge: string;
    tabs: {
      patient: string;
      caregiver: string;
      continuity: string;
    };
    statusLabels: Record<CapabilityStatus, string>;
    patient: {
      panelTitle: string;
      panelSubtitle: string;
      greetingLabel: string;
      myMemoriesTitle: string;
      myFamilyTitle: string;
      talkTitle: string;
      talkPrompt: string;
      talkReply: string;
      musicTitle: string;
      musicNote: string;
      playLabel: string;
      pauseLabel: string;
      myDayTitle: string;
      myDayNote: string;
      helpTitle: string;
      comfortLabel: string;
      calmActiveLabel: string;
      stopLabel: string;
      helpLabel: string;
      calmMessage: string;
    };
    caregiver: {
      panelTitle: string;
      panelSubtitle: string;
      overviewTitle: string;
      memoryManagementTitle: string;
      approvalTitle: string;
      aiSuggestionBadge: string;
      approveBtn: string;
      rejectBtn: string;
      resetBtn: string;
      approvedStateLabel: string;
      rejectedStateLabel: string;
      pendingStateLabel: string;
      graphTitle: string;
      graphSubtitle: string;
      everydayTitle: string;
      everydayGateNote: string;
      assistantTitle: string;
      assistantNote: string;
    };
    continuity: {
      panelTitle: string;
      panelSubtitle: string;
      stepLabel: string;
      prevStep: string;
      nextStep: string;
      steps: Array<{
        id: string;
        title: string;
        actor: string;
        status: CapabilityStatus;
        summary: string;
        detail: string;
      }>;
    };
  };
  features: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{
      id: string;
      title: string;
      description: string;
      status: CapabilityStatus;
      tag: string;
    }>;
  };
  architecture: {
    eyebrow: string;
    title: string;
    subtitle: string;
    visionBadge: string;
    nodes: Array<{
      id: string;
      title: string;
      role: string;
      status: CapabilityStatus;
    }>;
    disclaimer: string;
  };
  howItWorks: {
    eyebrow: string;
    title: string;
    subtitle: string;
    steps: Array<{
      stepNumber: string;
      title: string;
      description: string;
      status: CapabilityStatus;
    }>;
  };
  modes: {
    eyebrow: string;
    title: string;
    subtitle: string;
    note: string;
    items: Array<{
      id: InteractionModeId;
      title: string;
      audience: string;
      description: string;
      status: CapabilityStatus;
    }>;
  };
  trust: {
    eyebrow: string;
    title: string;
    subtitle: string;
    principles: Array<{
      title: string;
      description: string;
      status: 'implemented' | 'planned';
    }>;
  };
  faq: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{
      id: string;
      question: string;
      answer: string;
    }>;
  };
  teamFooter: {
    teamTitle: string;
    teamName: string;
    eventName: string;
    teamDescription: string;
    navHeading: string;
    routesHeading: string;
    disclaimer: string;
    copyright: string;
  };
}

export const landingTranslations: Record<Language, LandingTranslation> = {
  en: {
    nav: {
      home: 'Home',
      features: 'Features',
      howItWorks: 'How It Works',
      about: 'About',
      patientAccess: 'Patient Access',
      signIn: 'Sign In',
      getStarted: 'Get Started',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      skipToContent: 'Skip to main content',
      dashboardShortcut: 'Caregiver Dashboard',
    },
    hero: {
      eyebrow: 'Caregiver-Guided Memory & Everyday Companion',
      headline: 'Every memory holds a story.',
      subheadline:
        'Personal memories, familiar voices and thoughtful everyday assistance — together in one companion.',
      primaryCta: 'Get Started',
      secondaryCta: 'Explore Memora',
      trustNote:
        'Non-clinical family companion. Caregivers review and approve every AI suggestion before it reaches a loved one.',
      albumCaption: 'Sunday Courtyard Tea — Fictional Preview',
      albumDate: 'Fictional Family Archive • Synthetic Demo',
    },
    problemSolution: {
      eyebrow: 'Why Families Build With Memora',
      title: 'Daily moments deserve gentle continuity, not clinical complexity.',
      subtitle:
        'When memory changes affect everyday life, families carry both emotional weight and practical coordination. Memora supports calm, familiar connection without replacing human care.',
      challenges: [
        {
          title: 'Recalling familiar people and cherished events',
          description:
            'Faces, names, and shared milestones can become harder to place in the moment, making warm visual and voice reminders valuable.',
        },
        {
          title: 'Repeated everyday questions',
          description:
            'Asking about the day’s plans or recent visits can happen often; calm, consistent, caregiver-approved answers help ease tension for everyone.',
        },
        {
          title: 'Locating belongings and following routines',
          description:
            'Remembering where glasses or keys are usually kept, or what comes next in the afternoon, becomes smoother with gentle structure.',
        },
        {
          title: 'Caregiver coordination across family members',
          description:
            'Photos, notes, and daily reminders often sit scattered across chat threads instead of one calm, shared caregiver workspace.',
        },
        {
          title: 'Preserving personal stories in native voices',
          description:
            'Life stories, regional songs, and family expressions in Telugu or English deserve to be kept in the voices that matter most.',
        },
      ],
      positioningTitle: 'A supportive companion — never a medical tool',
      positioningBody:
        'Memora does not diagnose, treat, score cognition, or replace clinicians and family caregivers. It gives families one place to curate verified memories, guide gentle conversations, and organize everyday support.',
    },
    preview: {
      eyebrow: 'Interactive Product Preview',
      title: 'Explore how Memora feels for both loved ones and caregivers',
      subtitle:
        'Switch between the Patient Experience, the Caregiver Workspace, and the Memory Continuity Journey using fictional synthetic examples.',
      demoBadge: 'Interactive Synthetic Demonstration — No live data',
      tabs: {
        patient: 'Patient Experience',
        caregiver: 'Caregiver Experience',
        continuity: 'Memory Continuity Journey',
      },
      statusLabels: {
        implemented: 'Implemented',
        prototype: 'Prototype',
        planned: 'Planned',
      },
      patient: {
        panelTitle: 'Calm Patient Companion',
        panelSubtitle:
          'Large, unhurried cards in English or Telugu with clear Help & Stop controls.',
        greetingLabel: 'Good morning, Anand Rao',
        myMemoriesTitle: 'My Memories',
        myFamilyTitle: 'My Family',
        talkTitle: 'Talk to Memora',
        talkPrompt: 'Ask about a photo or family story',
        talkReply:
          '“This is Meera’s courtyard garden in Hyderabad, where everyone gathered for Sunday filter coffee.”',
        musicTitle: 'Musical Memories',
        musicNote: 'Visual preview only — no audio autoplays on this page.',
        playLabel: 'Preview Play',
        pauseLabel: 'Pause Preview',
        myDayTitle: 'My Day',
        myDayNote:
          'Patient Everyday Care feed is gated in this release (Prototype) while caregiver review rules are finalized.',
        helpTitle: 'Help & Comfort Controls',
        comfortLabel: 'Comfort Mode',
        calmActiveLabel: 'Comfort View Active',
        stopLabel: 'Stop & Rest',
        helpLabel: 'Ask Meera for Help',
        calmMessage:
          'Everything is paused gently. Take your time — Meera can step in whenever you wish.',
      },
      caregiver: {
        panelTitle: 'Caregiver Review & Workspace',
        panelSubtitle:
          'Caregivers stay in full control of what is approved, edited, or held back.',
        overviewTitle: 'Loved One Overview',
        memoryManagementTitle: 'Memory Management',
        approvalTitle: 'AI Suggestion Approval Queue',
        aiSuggestionBadge: 'AI suggestion — not verified',
        approveBtn: 'Approve',
        rejectBtn: 'Hold Back',
        resetBtn: 'Reset Demo',
        approvedStateLabel: 'Approved for Patient View',
        rejectedStateLabel: 'Held back by Caregiver',
        pendingStateLabel: 'Awaiting Caregiver Review',
        graphTitle: 'Memory Knowledge Graph Preview',
        graphSubtitle: 'Lightweight schematic showing people, places, and approved stories.',
        everydayTitle: 'Everyday Care Planning',
        everydayGateNote:
          'Caregiver workflows exist; patient Everyday Care feed remains gated (HTTP 503) pending publication-rule verification.',
        assistantTitle: 'Caregiver Intelligence',
        assistantNote:
          'Summarizes activity logs and helps draft gentle memory captions — never scores cognition.',
      },
      continuity: {
        panelTitle: '5-Stage Memory Continuity Journey',
        panelSubtitle:
          'Follow how a family story moves from caregiver upload to a calm patient moment.',
        stepLabel: 'Stage',
        prevStep: 'Previous Stage',
        nextStep: 'Next Stage',
        steps: [
          {
            id: 'capture',
            title: 'Caregiver Capture',
            actor: 'Caregiver (Meera)',
            status: 'implemented',
            summary: 'Meera uploads a family photo and adds a short voice or text note.',
            detail:
              'Stored privately in the caregiver workspace with explicit patient-sharing settings.',
          },
          {
            id: 'ai-draft',
            title: 'AI Suggestion',
            actor: 'Memory Intelligence',
            status: 'implemented',
            summary:
              'Memora drafts a warm caption, date hint, and people links marked “AI suggestion — not verified”.',
            detail:
              'Unverified drafts are never shown to the patient automatically.',
          },
          {
            id: 'review',
            title: 'Caregiver Review',
            actor: 'Caregiver Approval',
            status: 'implemented',
            summary:
              'Meera edits names, confirms the story is comforting, and taps Approve.',
            detail:
              'Any later edit that changes patient-visible text requires fresh review.',
          },
          {
            id: 'approved',
            title: 'Approved Memory & Graph Link',
            actor: 'Personal Memory System',
            status: 'implemented',
            summary:
              'The verified story joins the Memory Knowledge Graph and optional Memory Films.',
            detail:
              'Only approved, non-restricted memories are eligible for patient sessions.',
          },
          {
            id: 'present',
            title: 'Patient Presentation',
            actor: 'Patient Companion',
            status: 'implemented',
            summary:
              'Anand sees the warm card in his preferred language with Stop & Help always visible.',
            detail:
              'Presented calmly without quizzes, timers, or memory grading.',
          },
        ],
      },
    },
    features: {
      eyebrow: 'Capabilities & Roadmap Honesty',
      title: 'Ten thoughtful pillars, clearly labeled by readiness',
      subtitle:
        'We distinguish between capabilities working today, active prototypes, and planned future modules so families always know what is ready.',
      items: [
        {
          id: 'personal-memory',
          title: 'Personal Memory System',
          description:
            'Organize cherished photos, captions, voice notes, and stories in a calm archive built around family context.',
          status: 'implemented',
          tag: 'Core Archive',
        },
        {
          id: 'family-memories',
          title: 'Family Memories',
          description:
            'Dedicated introductions for loved ones with preferred names, relationships, photos, and familiar voice greetings.',
          status: 'implemented',
          tag: 'People & Faces',
        },
        {
          id: 'memory-graph',
          title: 'Memory Knowledge Graph',
          description:
            'Connects people, places, and life events so caregivers can see how memories relate and prepare meaningful prompts.',
          status: 'implemented',
          tag: 'Context Links',
        },
        {
          id: 'memory-films',
          title: 'Memory Films & Guided Journeys',
          description:
            'Combines approved photos and gentle narration into unhurried visual journeys and memory video jobs.',
          status: 'implemented',
          tag: 'Storytelling',
        },
        {
          id: 'native-companion',
          title: 'Native-Language Patient Companion',
          description:
            'Supports English, Telugu, and mixed Tenglish expressions so loved ones hear and read words that feel like home.',
          status: 'implemented',
          tag: 'EN • TE • Tenglish',
        },
        {
          id: 'musical-memories',
          title: 'Musical Memories',
          description:
            'Curate meaningful songs and devotional or classical melodies linked to life eras, with caregiver-controlled playback.',
          status: 'prototype',
          tag: 'Audio & Era',
        },
        {
          id: 'everyday-care',
          title: 'Everyday Care & Find My Things',
          description:
            'Caregiver planning for routines and usual item locations exists today; the patient-facing feed remains gated pending publication-rule checks.',
          status: 'prototype',
          tag: 'Gated Patient Feed',
        },
        {
          id: 'caregiver-intelligence',
          title: 'Caregiver Intelligence',
          description:
            'Activity summaries and gentle drafting assistance for caregivers — strictly non-clinical with zero cognitive scoring.',
          status: 'implemented',
          tag: 'Caregiver Aid',
        },
        {
          id: 'care-academy',
          title: 'Care Academy',
          description:
            'Practical, respectful guides for family caregivers on communication, pacing, and creating comforting memory prompts.',
          status: 'planned',
          tag: 'Learning Hub',
        },
        {
          id: 'family-coordination',
          title: 'Family Coordination',
          description:
            'Shared family roles and handover notes so siblings and relatives can contribute memories without confusion.',
          status: 'prototype',
          tag: 'Shared Care',
        },
      ],
    },
    architecture: {
      eyebrow: 'System Architecture',
      title: 'Designed for calm reliability and strict caregiver boundaries',
      subtitle:
        'Memora separates caregiver curation from patient presentation, with a planned Central Intelligence Orchestrator (ICO) and Adaptive Interface Engine (MAIE) guiding future personalization.',
      visionBadge: 'Includes Implemented Foundations + Planned ICO / MAIE Vision',
      nodes: [
        {
          id: 'ico',
          title: 'Central Intelligence Orchestrator (ICO)',
          role: 'Coordinates context across memory, routine, and safety rules before anything reaches the patient.',
          status: 'planned',
        },
        {
          id: 'pms',
          title: 'Personal Memory System',
          role: 'Stores caregiver-curated photos, stories, voice notes, and approval states.',
          status: 'implemented',
        },
        {
          id: 'mkg',
          title: 'Memory Knowledge Graph',
          role: 'Maps relationships between family members, places, and milestone stories.',
          status: 'implemented',
        },
        {
          id: 'maie',
          title: 'Memora Adaptive Interface Engine (MAIE)',
          role: 'Adapts text scale, spacing, pacing, and contrast based on comfort preferences.',
          status: 'prototype',
        },
        {
          id: 'personalization',
          title: 'Personalization Engine',
          role: 'Aligns language (EN/TE/Tenglish) and gentle topic suggestions with caregiver settings.',
          status: 'planned',
        },
        {
          id: 'companion',
          title: 'Patient Companion',
          role: 'Delivers the distraction-free patient view with Stop & Help controls always accessible.',
          status: 'implemented',
        },
      ],
      disclaimer:
        'Architectural note: Core memory storage, caregiver review, knowledge graph, and patient session views are implemented today. ICO orchestration and full MAIE automation are part of the documented roadmap.',
    },
    howItWorks: {
      eyebrow: 'How Memora Works',
      title: 'Six gentle steps from family archive to shared moment',
      subtitle:
        'Every step keeps the caregiver in control and respects the loved one’s pace.',
      steps: [
        {
          stepNumber: '01',
          title: 'Create a calm caregiver space',
          description:
            'Sign in as a caregiver, set language preferences (English, Telugu, or mixed), and configure comfort settings.',
          status: 'implemented',
        },
        {
          stepNumber: '02',
          title: 'Add family members & cherished memories',
          description:
            'Upload photos, familiar voice clips, and short stories about people and milestones.',
          status: 'implemented',
        },
        {
          stepNumber: '03',
          title: 'Review AI-assisted drafts',
          description:
            'Edit or approve suggested captions and Memory Graph links. Nothing unreviewed goes live.',
          status: 'implemented',
        },
        {
          stepNumber: '04',
          title: 'Prepare journeys or daily notes',
          description:
            'Create Memory Films and organize everyday reminders in the caregiver workspace.',
          status: 'prototype',
        },
        {
          stepNumber: '05',
          title: 'Open a private Patient Session',
          description:
            'Launch a dedicated session view with large touch targets, familiar faces, and zero clutter.',
          status: 'implemented',
        },
        {
          stepNumber: '06',
          title: 'Enjoy together or at their own pace',
          description:
            'Converse gently, pause anytime with Stop & Rest, and keep shared family moments warm.',
          status: 'implemented',
        },
      ],
    },
    modes: {
      eyebrow: 'Four Interaction Modes',
      title: 'Adapts to how each family shares time together',
      subtitle:
        'Choose the interaction style that fits the moment — whether independent browsing or sitting side-by-side.',
      note: 'Interaction modes are independent of UI complexity and Comfort Mode settings, and Memora never scores or grades memory performance.',
      items: [
        {
          id: 'independent',
          title: 'Independent Mode',
          audience: 'For loved ones exploring comfortably on their own',
          description:
            'Large, predictable cards for viewing approved memories, family introductions, and calm audio without confusing menus.',
          status: 'implemented',
        },
        {
          id: 'ai_guided',
          title: 'AI-Guided Mode',
          audience: 'For gentle, voice-friendly reminiscence',
          description:
            'Warm, unhurried prompts in English, Telugu, or Tenglish anchored strictly to caregiver-approved stories.',
          status: 'implemented',
        },
        {
          id: 'together',
          title: 'Caregiver-Assisted & Memora Together',
          audience: 'For shared sessions side-by-side',
          description:
            'Caregivers guide the pace, trigger Memory Films, or explore the Memory Graph together with their loved one.',
          status: 'implemented',
        },
        {
          id: 'caregiver_operated',
          title: 'Caregiver-Operated Mode',
          audience: 'For full caregiver-led presentation',
          description:
            'The caregiver selects and presents specific photos, music, or comfort screens directly while the loved one simply watches and listens.',
          status: 'prototype',
        },
      ],
    },
    trust: {
      eyebrow: 'Privacy, Safety & Trust',
      title: 'Built around dignity, consent, and caregiver oversight',
      subtitle:
        'Every safeguard is designed to protect vulnerable adults and keep families informed about what is active today versus planned.',
      principles: [
        {
          title: 'Caregiver-reviewed information',
          description:
            'AI-drafted captions and suggestions carry an unverified label and never reach the patient view without caregiver approval.',
          status: 'implemented',
        },
        {
          title: 'Consent-aware processing',
          description:
            'Speech and cloud voice preferences record explicit consent choices before optional voice processing is used.',
          status: 'implemented',
        },
        {
          title: 'Patient choice & pacing',
          description:
            'Loved ones can pause, switch topics, or exit at any moment without timers or forced prompts.',
          status: 'implemented',
        },
        {
          title: 'Clear uncertainty & honesty',
          description:
            'When an answer or detail is not in approved memories, Memora avoids guessing and clearly reflects uncertainty.',
          status: 'implemented',
        },
        {
          title: 'Private media access',
          description:
            'Family photos and voice recordings are scoped to authenticated caregiver accounts and active patient sessions.',
          status: 'implemented',
        },
        {
          title: 'Restricted sharing & no public feeds',
          description:
            'Memories are never published to public feeds, social networks, or external advertising systems.',
          status: 'implemented',
        },
        {
          title: 'Always-visible Stop & Help controls',
          description:
            'Patient screens keep calm Stop & Exit and Help actions visible so no one ever feels trapped in a flow.',
          status: 'implemented',
        },
        {
          title: 'No continuous mic or camera monitoring',
          description:
            'Memora never runs silent background audio recording or continuous camera surveillance.',
          status: 'implemented',
        },
        {
          title: 'No memory quizzes or cognitive grading',
          description:
            'Memora never tests, scores, or grades a person’s recall; planned Caregiver Intelligence remains strictly non-clinical.',
          status: 'planned',
        },
      ],
    },
    faq: {
      eyebrow: 'Frequently Asked Questions',
      title: 'Clear answers for families and caregivers',
      subtitle:
        'Straightforward details about what Memora is, how it works, and how personal stories stay protected.',
      items: [
        {
          id: 'what-is-memora',
          question: 'What is Memora?',
          answer:
            'Memora is a calm, caregiver-guided memory companion and everyday support space. It helps families organize personal photos, familiar voices, and life stories so loved ones experiencing memory changes can enjoy warm, familiar moments.',
        },
        {
          id: 'who-is-it-for',
          question: 'Who is Memora designed for?',
          answer:
            'Memora is designed for families, care partners, and older adults — including people living with dementia or memory changes — who want a respectful, distraction-free way to revisit cherished memories and daily routines.',
        },
        {
          id: 'medical-treatment',
          question: 'Is Memora a medical treatment or diagnostic tool?',
          answer:
            'No. Memora is a non-clinical family companion. It does not diagnose, treat, cure, or score cognition, and it should never replace medical advice or professional care.',
        },
        {
          id: 'memory-review',
          question: 'How are memories and AI suggestions reviewed?',
          answer:
            'Every AI-generated caption or suggestion is marked as unverified until a caregiver reviews, edits, or approves it. Unapproved drafts are withheld from the patient experience.',
        },
        {
          id: 'replace-caregivers',
          question: 'Does Memora replace human caregivers?',
          answer:
            'Never. Memora is built to reduce repetitive strain on caregivers and create shared moments together — human presence, warmth, and judgment always remain at the center.',
        },
        {
          id: 'languages-supported',
          question: 'Which languages are supported?',
          answer:
            'The interface supports English and Telugu, and the patient companion supports English, Telugu, and mixed Telugu-English (Tenglish) conversations.',
        },
        {
          id: 'personal-info',
          question: 'How is personal information handled?',
          answer:
            'Caregiver accounts are authenticated, patient sessions use dedicated session tokens, and Memora does not run continuous microphone or camera monitoring. Everyday Care patient feeds remain gated until full publication-rule verification is complete.',
        },
      ],
    },
    teamFooter: {
      teamTitle: 'Crafted by',
      teamName: 'Team Spirit',
      eventName: 'HackOverflow 2K26',
      teamDescription:
        'Built with empathy for families navigating memory care — combining warm editorial design, Telugu & English accessibility, and caregiver-first safety.',
      navHeading: 'Explore',
      routesHeading: 'App Access',
      disclaimer:
        'Memora is a non-clinical reminiscence and family support prototype. Interactive previews on this page use 100% fictional synthetic data.',
      copyright: '© 2026 Memora • Team Spirit (HackOverflow 2K26)',
    },
  },
  te: {
    nav: {
      home: 'హోమ్',
      features: 'ఫీచర్లు',
      howItWorks: 'ఎలా పనిచేస్తుంది',
      about: 'మా గురించి',
      patientAccess: 'పేషెంట్ యాక్సెస్',
      signIn: 'సైన్ ఇన్',
      getStarted: 'ప్రారంభించండి',
      openMenu: 'నావిగేషన్ మెనూ తెరవండి',
      closeMenu: 'నావిగేషన్ మెనూ మూసివేయండి',
      skipToContent: 'ప్రధాన విషయానికి వెళ్ళండి',
      dashboardShortcut: 'సంరక్షకుల డ్యాష్‌బోర్డ్',
    },
    hero: {
      eyebrow: 'సంరక్షకుల మార్గదర్శకత్వంలో జ్ఞాపకాల నేస్తం',
      headline: 'ప్రతి జ్ఞాపకంలో ఒక ఆత్మీయ కథ ఉంది.',
      subheadline:
        'వ్యక్తిగత జ్ఞాపకాలు, పరిచితమైన గొంతులు మరియు రోజువారీ ఆలోచనాత్మక సహాయం — అన్నీ ఒకే ఆత్మీయ వేదికపై.',
      primaryCta: 'ప్రారంభించండి',
      secondaryCta: 'మెమోరాను చూడండి',
      trustNote:
        'ఇది వైద్య పరికరం కాదు, కుటుంబ సహాయక వేదిక మాత్రమే. ప్రతి AI సూచనను సంరక్షకులు సమీక్షించి ఆమోదించిన తర్వాతే చూపబడుతుంది.',
      albumCaption: 'ఆదివారం వరండాలో టీ — కల్పిత నమూనా',
      albumDate: 'కల్పిత కుటుంబ ఆల్బమ్ • నమూనా ప్రదర్శన',
    },
    problemSolution: {
      eyebrow: 'కుటుంబాలకు మెమోరా ఎందుకు అవసరం',
      title: 'రోజువారీ క్షణాలకు వైద్య గందరగోళం కాదు, ఆత్మీయ కొనసాగింపు కావాలి.',
      subtitle:
        'జ్ఞాపకశక్తిలో మార్పులు వచ్చినప్పుడు కుటుంబాలు భావోద్వేగ భారాన్ని, రోజువారీ సమన్వయాన్ని మోస్తాయి. మానవ స్పర్శకు బదులుగా కాకుండా, ప్రశాంతమైన అనుబంధానికి మెమోరా తోడుగా ఉంటుంది.',
      challenges: [
        {
          title: 'పరిచితుల పేర్లు మరియు మధుర ఘట్టాలను గుర్తుచేసుకోవడం',
          description:
            'ముఖాలు, పేర్లు మరియు కుటుంబ వేడుకలు అప్పటికప్పుడు గుర్తుకు రాకపోవచ్చు; ఫోటోలు, పరిచిత గొంతులు ప్రశాంతమైన సహాయం అందిస్తాయి.',
        },
        {
          title: 'రోజువారీ ప్రశ్నలు మళ్ళీ మళ్ళీ అడగడం',
          description:
            'రోజు ప్రణాళికలు లేదా ఇటీవలి కలయికల గురించి తరచూ అడిగినప్పుడు, సంరక్షకులు ఆమోదించిన స్థిరమైన సమాధానాలు అందరికీ ఉపశమనం కలిగిస్తాయి.',
        },
        {
          title: 'వస్తువులు ఎక్కడ ఉన్నాయో మరియు దినచర్యను గుర్తుంచడం',
          description:
            'కళ్ళద్దాలు లేదా తాళాలు సాధారణంగా ఎక్కడ పెడతారో, తర్వాత ఏమి చేయాలో సున్నితంగా గుర్తుచేయడం రోజును సులభతరం చేస్తుంది.',
        },
        {
          title: 'కుటుంబ సభ్యుల మధ్య సంరక్షణ సమన్వయం',
          description:
            'ఫోటోలు మరియు గమనికలు వేర్వేరు చాట్లలో చెల్లాచెదురుగా కాకుండా ఒకే సురక్షితమైన సంరక్షకుల వేదికలో ఉంటాయి.',
        },
        {
          title: 'తమ సొంత భాషలో జీవిత కథలను భద్రపరచడం',
          description:
            'తెలుగు లేదా ఇంగ్లీష్‌లో ఉన్న కుటుంబ కథలు, పాటలు మరియు ఆత్మీయ మాటలు ప్రియమైన వారి గొంతుల్లోనే భద్రంగా ఉండాలి.',
        },
      ],
      positioningTitle: 'ఆత్మీయ సహాయక వేదిక — వైద్య చికిత్స కాదు',
      positioningBody:
        'మెమోరా వ్యాధి నిర్ధారణ చేయదు, చికిత్స అందించదు, జ్ఞాపకశక్తికి మార్కులు వేయదు. ఆమోదించిన జ్ఞాపకాలను అందించడానికి మరియు రోజువారీ సహాయాన్ని నిర్వహించడానికి కుటుంబాలకు ఇది ఒక ప్రశాంతమైన సాధనం.',
    },
    preview: {
      eyebrow: 'ఇంటరాక్టివ్ ప్రొడక్ట్ ప్రివ్యూ',
      title: 'ప్రియమైన వారికి మరియు సంరక్షకులకు మెమోరా ఎలా అనిపిస్తుందో చూడండి',
      subtitle:
        'కల్పిత నమూనా వివరాలతో పేషెంట్ అనుభవం, సంరక్షకుల వేదిక మరియు జ్ఞాపకాల ప్రయాణాన్ని మార్చి చూడండి.',
      demoBadge: 'ఇంటరాక్టివ్ కల్పిత ప్రదర్శన — అసలు డేటా కాదు',
      tabs: {
        patient: 'పేషెంట్ అనుభవం',
        caregiver: 'సంరక్షకుల వేదిక',
        continuity: 'జ్ఞాపకాల ప్రయాణం',
      },
      statusLabels: {
        implemented: 'అందుబాటులో ఉంది',
        prototype: 'ప్రోటోటైప్',
        planned: 'ప్రణాళికలో ఉంది',
      },
      patient: {
        panelTitle: 'ప్రశాంతమైన పేషెంట్ సహాయకుడు',
        panelSubtitle:
          'తెలుగు లేదా ఇంగ్లీష్‌లో పెద్ద కార్డులు, ఎల్లప్పుడూ కనిపించే సహాయం & ఆపండి బటన్లు.',
        greetingLabel: 'శుభోదయం, ఆనంద్ రావు గారు',
        myMemoriesTitle: 'నా జ్ఞాపకాలు',
        myFamilyTitle: 'నా కుటుంబం',
        talkTitle: 'మెమోరాతో మాట్లాడండి',
        talkPrompt: 'ఒక ఫోటో లేదా కుటుంబ కథ గురించి అడగండి',
        talkReply:
          '“ఇది హైదరాబాద్‌లోని మీరా గారి వరండా తోట. ఆదివారం అందరూ కలిసి కాఫీ తాగిన మధుర క్షణం ఇది.”',
        musicTitle: 'సంగీత జ్ఞాపకాలు',
        musicNote: 'దృశ్య నమూనా మాత్రమే — ఈ పేజీలో ఆడియో స్వయంచాలకంగా ప్లే కాదు.',
        playLabel: 'ప్రివ్యూ ప్లే',
        pauseLabel: 'ఆపండి',
        myDayTitle: 'నా దినచర్య',
        myDayNote:
          'సంరక్షకుల సమీక్ష నియమాలు పూర్తయ్యే వరకు పేషెంట్ ఎవ్రీడే కేర్ ఫీడ్ ప్రస్తుతం నిలిపివేయబడింది (ప్రోటోటైప్).',
        helpTitle: 'సహాయం & ప్రశాంత నియంత్రణలు',
        comfortLabel: 'ప్రశాంత మోడ్',
        calmActiveLabel: 'ప్రశాంత వీక్షణ సక్రియంగా ఉంది',
        stopLabel: 'ఆపి విశ్రాంతి తీసుకోండి',
        helpLabel: 'మీరా సహాయం అడగండి',
        calmMessage:
          'అన్నీ సున్నితంగా ఆపబడ్డాయి. మీకు నచ్చినప్పుడు మీరా సహాయం చేయడానికి సిద్ధంగా ఉన్నారు.',
      },
      caregiver: {
        panelTitle: 'సంరక్షకుల సమీక్ష & నిర్వహణ',
        panelSubtitle:
          'ఏ జ్ఞాపకం ఆమోదించాలో లేదా నిలిపివేయాలో పూర్తి నియంత్రణ సంరక్షకుల చేతిలోనే ఉంటుంది.',
        overviewTitle: 'ప్రియమైన వారి వివరాలు',
        memoryManagementTitle: 'జ్ఞాపకాల నిర్వహణ',
        approvalTitle: 'AI సూచనల ఆమోద వరుస',
        aiSuggestionBadge: 'AI సూచన — ఇంకా నిర్ధారించబడలేదు',
        approveBtn: 'ఆమోదించు',
        rejectBtn: 'నిలిపివేయి',
        resetBtn: 'నమూనా రీసెట్',
        approvedStateLabel: 'పేషెంట్ వీక్షణకు ఆమోదించబడింది',
        rejectedStateLabel: 'సంరక్షకులచే నిలిపివేయబడింది',
        pendingStateLabel: 'సంరక్షకుల సమీక్ష కోసం వేచి ఉంది',
        graphTitle: 'మెమరీ నాలెడ్జ్ గ్రాఫ్ ప్రివ్యూ',
        graphSubtitle: 'వ్యక్తులు, ప్రదేశాలు మరియు ఆమోదించిన కథల మధ్య అనుబంధాన్ని చూపే నమూనా.',
        everydayTitle: 'రోజువారీ సంరక్షణ ప్రణాళిక',
        everydayGateNote:
          'సంరక్షకుల ప్రణాళిక అందుబాటులో ఉంది; ప్రచురణ నియమాల తనిఖీ పూర్తయ్యే వరకు పేషెంట్ ఫీడ్ నిలిపివేయబడింది (HTTP 503).',
        assistantTitle: 'సంరక్షకుల సహాయక బుద్ధిమత్త',
        assistantNote:
          'వినియోగ సారాంశాలను మరియు సున్నితమైన శీర్షికలను సూచిస్తుంది — జ్ఞాపకశక్తికి మార్కులు వేయదు.',
      },
      continuity: {
        panelTitle: '5-దశల జ్ఞాపకాల కొనసాగింపు ప్రయాణం',
        panelSubtitle:
          'సంరక్షకులు జతచేసిన కథ ప్రశాంతమైన పేషెంట్ అనుభవంగా ఎలా మారుతుందో చూడండి.',
        stepLabel: 'దశ',
        prevStep: 'మునుపటి దశ',
        nextStep: 'తరువాతి దశ',
        steps: [
          {
            id: 'capture',
            title: 'సంరక్షకుల సేకరణ',
            actor: 'సంరక్షకురాలు (మీరా)',
            status: 'implemented',
            summary: 'మీరా ఒక కుటుంబ ఫోటోను అప్‌లోడ్ చేసి చిన్న ఆడియో లేదా టెక్స్ట్ గమనికను జతచేస్తారు.',
            detail: 'ఇది సంరక్షకుల వ్యక్తిగత ఖాతాలో సురక్షితంగా భద్రపరచబడుతుంది.',
          },
          {
            id: 'ai-draft',
            title: 'AI సూచన',
            actor: 'మెమరీ ఇంటెలిజెన్స్',
            status: 'implemented',
            summary:
              'మెమోరా ఒక ఆత్మీయ శీర్షికను మరియు వ్యక్తుల అనుబంధాన్ని “నిర్ధారించబడని AI సూచన”గా సిద్ధం చేస్తుంది.',
            detail: 'సమీక్షించని వివరాలు ఎప్పుడూ పేషెంట్‌కు నేరుగా కనిపించవు.',
          },
          {
            id: 'review',
            title: 'సంరక్షకుల సమీక్ష',
            actor: 'సంరక్షకుల ఆమోదం',
            status: 'implemented',
            summary: 'మీరా పేర్లను సరిచూసి, కథ ప్రశాంతంగా ఉందని నిర్ధారించి ఆమోదిస్తారు.',
            detail: 'తర్వాత ఏదైనా మార్పు చేస్తే మళ్ళీ సమీక్ష అవసరం అవుతుంది.',
          },
          {
            id: 'approved',
            title: 'ఆమోదించిన జ్ఞాపకం & గ్రాఫ్ అనుబంధం',
            actor: 'పర్సనల్ మెమరీ సిస్టమ్',
            status: 'implemented',
            summary: 'నిర్ధారించిన కథ మెమరీ నాలెడ్జ్ గ్రాఫ్ మరియు మెమరీ ఫిల్మ్స్‌లో చేరుతుంది.',
            detail: 'ఆమోదించబడిన జ్ఞాపకాలు మాత్రమే పేషెంట్ సెషన్లలో కనిపిస్తాయి.',
          },
          {
            id: 'present',
            title: 'పేషెంట్ వీక్షణ',
            actor: 'పేషెంట్ సహాయకుడు',
            status: 'implemented',
            summary:
              'ఆనంద్ గారు తమకు నచ్చిన భాషలో ఆపండి & సహాయం బటన్లతో ఆ జ్ఞాపకాన్ని చూస్తారు.',
            detail: 'పరీక్షలు లేదా టైమర్లు లేకుండా ప్రశాంతంగా అందించబడుతుంది.',
          },
        ],
      },
    },
    features: {
      eyebrow: 'సామర్థ్యాలు & నిజాయితీ ప్రణాళిక',
      title: 'స్పష్టమైన స్థితి గుర్తులతో పది ఆలోచనాత్మక విభాగాలు',
      subtitle:
        'ఈరోజు పనిచేస్తున్న ఫీచర్లు, ప్రోటోటైప్‌లు మరియు భవిష్యత్ ప్రణాళికలను స్పష్టంగా వేరు చేసి చూపిస్తున్నాము.',
      items: [
        {
          id: 'personal-memory',
          title: 'వ్యక్తిగత జ్ఞాపకాల వ్యవస్థ',
          description:
            'కుటుంబ ఫోటోలు, శీర్షికలు, వాయిస్ నోట్స్ మరియు కథలను ఒక ప్రశాంతమైన ఆర్కైవ్‌లో నిర్వహించండి.',
          status: 'implemented',
          tag: 'ప్రధాన ఆర్కైవ్',
        },
        {
          id: 'family-memories',
          title: 'కుటుంబ సభ్యుల పరిచయాలు',
          description:
            'ప్రియమైన వారి పేర్లు, సంబంధాలు, ఫోటోలు మరియు పరిచిత గొంతుతో కూడిన ప్రత్యేక కార్డులు.',
          status: 'implemented',
          tag: 'కుటుంబ బంధం',
        },
        {
          id: 'memory-graph',
          title: 'మెమరీ నాలెడ్జ్ గ్రాఫ్',
          description:
            'వ్యక్తులు, ప్రదేశాలు మరియు సంఘటనల మధ్య ఉన్న సంబంధాలను సంరక్షకులకు స్పష్టంగా చూపిస్తుంది.',
          status: 'implemented',
          tag: 'అనుబంధాలు',
        },
        {
          id: 'memory-films',
          title: 'మెమరీ ఫిల్మ్స్ & మార్గదర్శక ప్రయాణాలు',
          description:
            'ఆమోదించిన ఫోటోలు మరియు సున్నితమైన కథనంతో కూడిన ప్రశాంత వీడియో ప్రయాణాలు.',
          status: 'implemented',
          tag: 'కథనం',
        },
        {
          id: 'native-companion',
          title: 'సొంత భాషలో పేషెంట్ సహాయకుడు',
          description:
            'తెలుగు, ఇంగ్లీష్ మరియు తెంగ్లిష్ సంభాషణలకు మద్దతుతో ఇంటి వాతావరణాన్ని అందిస్తుంది.',
          status: 'implemented',
          tag: 'EN • TE • తెంగ్లిష్',
        },
        {
          id: 'musical-memories',
          title: 'సంగీత జ్ఞాపకాలు',
          description:
            'జీవిత కాలాలతో ముడిపడిన మధుర గీతాలను సంరక్షకుల నియంత్రణలో అందించే విభాగం.',
          status: 'prototype',
          tag: 'సంగీతం',
        },
        {
          id: 'everyday-care',
          title: 'రోజువారీ సంరక్షణ & వస్తువుల జాడ',
          description:
            'సంరక్షకుల ప్రణాళిక అందుబాటులో ఉంది; ప్రచురణ నియమాల తనిఖీ పూర్తయ్యే వరకు పేషెంట్ ఫీడ్ నిలిపివేయబడింది.',
          status: 'prototype',
          tag: 'నియంత్రిత ఫీడ్',
        },
        {
          id: 'caregiver-intelligence',
          title: 'సంరక్షకుల సహాయక బుద్ధిమత్త',
          description:
            'వినియోగ సారాంశాలు మరియు కథన సూచనలు అందిస్తుంది — జ్ఞాపకశక్తికి ఎటువంటి మార్కులు వేయదు.',
          status: 'implemented',
          tag: 'సంరక్షక సహాయం',
        },
        {
          id: 'care-academy',
          title: 'కేర్ అకాడమీ',
          description:
            'సంరక్షకుల కోసం ఆత్మీయ సంభాషణ మరియు జ్ఞాపకాల తయారీపై సులభమైన మార్గదర్శకాలు.',
          status: 'planned',
          tag: 'అభ్యాస కేంద్రం',
        },
        {
          id: 'family-coordination',
          title: 'కుటుంబ సమన్వయం',
          description:
            'కుటుంబ సభ్యులందరూ కలిసి జ్ఞాపకాలను మరియు బాధ్యతలను సమన్వయం చేసుకునే సదుపాయం.',
          status: 'prototype',
          tag: 'ఉమ్మడి సంరక్షణ',
        },
      ],
    },
    architecture: {
      eyebrow: 'సిస్టమ్ ఆర్కిటెక్చర్',
      title: 'ప్రశాంతమైన విశ్వసనీయత మరియు సంరక్షకుల నియంత్రణ కోసం నిర్మాణం',
      subtitle:
        'సంరక్షకుల నిర్వహణను పేషెంట్ అనుభవం నుండి వేరుగా ఉంచుతూ, భవిష్యత్ వ్యక్తిగతీకరణ కోసం ICO మరియు MAIE నమూనాలను ప్రణాళిక చేసాము.',
      visionBadge: 'అమలులో ఉన్న పునాది + ప్రణాళికాబద్ధమైన ICO / MAIE దృష్టి',
      nodes: [
        {
          id: 'ico',
          title: 'సెంట్రల్ ఇంటెలిజెన్స్ ఆర్కెస్ట్రేటర్ (ICO)',
          role: 'పేషెంట్‌కు ఏదైనా చేరే ముందు జ్ఞాపకాలు, దినచర్య మరియు భద్రతా నియమాలను సమన్వయం చేస్తుంది.',
          status: 'planned',
        },
        {
          id: 'pms',
          title: 'పర్సనల్ మెమరీ సిస్టమ్',
          role: 'సంరక్షకులు ఆమోదించిన ఫోటోలు, కథలు మరియు వాయిస్ నోట్స్‌ను భద్రపరుస్తుంది.',
          status: 'implemented',
        },
        {
          id: 'mkg',
          title: 'మెమరీ నాలెడ్జ్ గ్రాఫ్',
          role: 'కుటుంబ సభ్యులు, ప్రదేశాలు మరియు ముఖ్య సంఘటనల మధ్య బంధాలను చూపిస్తుంది.',
          status: 'implemented',
        },
        {
          id: 'maie',
          title: 'మెమోరా అడాప్టివ్ ఇంటర్‌ఫేస్ ఇంజిన్ (MAIE)',
          role: 'సౌకర్యాన్ని బట్టి అక్షరాల పరిమాణం, ఖాళీ మరియు వేగాన్ని సర్దుబాటు చేస్తుంది.',
          status: 'prototype',
        },
        {
          id: 'personalization',
          title: 'పర్సనలైజేషన్ ఇంజిన్',
          role: 'భాష (EN/TE/తెంగ్లిష్) మరియు ఆమోదించిన అంశాలను సంరక్షకుల సెట్టింగ్స్‌కు అనుగుణంగా ఉంచుతుంది.',
          status: 'planned',
        },
        {
          id: 'companion',
          title: 'పేషెంట్ సహాయకుడు',
          role: 'ఆపండి & సహాయం బటన్లతో ప్రశాంతమైన పేషెంట్ తెరను అందిస్తుంది.',
          status: 'implemented',
        },
      ],
      disclaimer:
        'గమనిక: ప్రధాన జ్ఞాపకాల నిల్వ, సంరక్షకుల సమీక్ష, నాలెడ్జ్ గ్రాఫ్ మరియు పేషెంట్ సెషన్లు ప్రస్తుతం పనిచేస్తున్నాయి. ICO మరియు పూర్తి MAIE స్వయంచాలకత ప్రణాళికాబద్ధమైన దశలో ఉన్నాయి.',
    },
    howItWorks: {
      eyebrow: 'మెమోరా ఎలా పనిచేస్తుంది',
      title: 'కుటుంబ ఆల్బమ్ నుండి ఆత్మీయ క్షణం వరకు ఆరు సులభమైన దశలు',
      subtitle: 'ప్రతి దశ సంరక్షకుల నియంత్రణలో, ప్రియమైన వారి వేగానికి అనుగుణంగా ఉంటుంది.',
      steps: [
        {
          stepNumber: '01',
          title: 'సంరక్షకుల ఖాతాను సిద్ధం చేయండి',
          description:
            'తెలుగు లేదా ఇంగ్లీష్ భాషను ఎంచుకుని, సౌకర్యవంతమైన వీక్షణ సెట్టింగ్స్‌ను ఏర్పాటు చేయండి.',
          status: 'implemented',
        },
        {
          stepNumber: '02',
          title: 'కుటుంబ సభ్యులు & జ్ఞాపకాలను జతచేయండి',
          description:
            'ఫోటోలు, పరిచిత గొంతులు మరియు మధురమైన కథలను సురక్షితంగా అప్‌లోడ్ చేయండి.',
          status: 'implemented',
        },
        {
          stepNumber: '03',
          title: 'AI సూచనలను సమీక్షించండి',
          description:
            'సూచించిన శీర్షికలను సరిచూసి ఆమోదించండి. సమీక్ష లేకుండా ఏదీ పేషెంట్‌కు వెళ్ళదు.',
          status: 'implemented',
        },
        {
          stepNumber: '04',
          title: 'ప్రయాణాలు లేదా రోజువారీ గమనికలు సిద్ధం చేయండి',
          description:
            'మెమరీ ఫిల్మ్స్ మరియు రోజువారీ సహాయక గమనికలను సంరక్షకుల వేదికలో నిర్వహించండి.',
          status: 'prototype',
        },
        {
          stepNumber: '05',
          title: 'ప్రత్యేక పేషెంట్ సెషన్ తెరవండి',
          description:
            'పెద్ద బటన్లు మరియు పరిచిత ముఖాలతో ప్రశాంతమైన సెషన్‌ను ప్రారంభించండి.',
          status: 'implemented',
        },
        {
          stepNumber: '06',
          title: 'ఆత్మీయంగా మాట్లాడండి లేదా విశ్రాంతి తీసుకోండి',
          description:
            'ఎప్పుడైనా ఆపండి బటన్‌తో విరామం తీసుకుంటూ ప్రశాంతంగా సమయం గడపండి.',
          status: 'implemented',
        },
      ],
    },
    modes: {
      eyebrow: 'నాలుగు వినియోగ విధానాలు',
      title: 'ప్రతి కుటుంబ అవసరానికి తగిన విధంగా మారుతుంది',
      subtitle:
        'స్వతంత్రంగా చూడాలన్నా లేదా పక్కనే కూర్చుని పంచుకోవాలన్నా తగిన విధానాన్ని ఎంచుకోండి.',
      note: 'ఈ విధానాలు కంఫర్ట్ మోడ్ సెట్టింగ్స్ నుండి వేరుగా ఉంటాయి; మెమోరా ఎప్పుడూ జ్ఞాపకశక్తికి మార్కులు వేయదు.',
      items: [
        {
          id: 'independent',
          title: 'స్వతంత్ర విధానం (Independent)',
          audience: 'తమంతట తాము ప్రశాంతంగా చూసేవారికి',
          description:
            'గందరగోళం లేని పెద్ద కార్డులతో ఆమోదించిన జ్ఞాపకాలు మరియు కుటుంబ పరిచయాలను సులభంగా చూడవచ్చు.',
          status: 'implemented',
        },
        {
          id: 'ai_guided',
          title: 'AI-మార్గదర్శక విధానం (AI-Guided)',
          audience: 'ఆత్మీయ సంభాషణ కోసం',
          description:
            'సంరక్షకులు ఆమోదించిన కథల ఆధారంగా తెలుగు, ఇంగ్లీష్ లేదా తెంగ్లిష్‌లో ప్రశాంతమైన మాటలు.',
          status: 'implemented',
        },
        {
          id: 'together',
          title: 'సంరక్షకుల సహాయంతో & మెమోరా టుగెదర్',
          audience: 'కలిసి కూర్చుని పంచుకునే క్షణాల కోసం',
          description:
            'కుటుంబ సభ్యులు పక్కనే ఉండి మెమరీ ఫిల్మ్స్ లేదా నాలెడ్జ్ గ్రాఫ్‌ను కలిసి చూపించవచ్చు.',
          status: 'implemented',
        },
        {
          id: 'caregiver_operated',
          title: 'సంరక్షకులు నడిపే విధానం',
          audience: 'పూర్తిగా సంరక్షకుల నియంత్రణలో',
          description:
            'సంరక్షకులు ఫోటోలు లేదా సంగీతాన్ని ఎంచుకుని చూపిస్తుంటే, ప్రియమైన వారు ప్రశాంతంగా ఆస్వాదిస్తారు.',
          status: 'prototype',
        },
      ],
    },
    trust: {
      eyebrow: 'గోప్యత, భద్రత & విశ్వాసం',
      title: 'గౌరవం, సమ్మతి మరియు సంరక్షకుల పర్యవేక్షణకు ప్రాధాన్యం',
      subtitle:
        'ప్రస్తుతం అమలులో ఉన్న భద్రతా నియమాలను మరియు రాబోయే ప్రణాళికలను స్పష్టంగా తెలియజేస్తున్నాము.',
      principles: [
        {
          title: 'సంరక్షకులు సమీక్షించిన సమాచారం',
          description:
            'AI సూచనలు నిర్ధారించబడనివిగా గుర్తించబడతాయి; సంరక్షకుల ఆమోదం తర్వాతే పేషెంట్‌కు కనిపిస్తాయి.',
          status: 'implemented',
        },
        {
          title: 'సమ్మతి-ఆధారిత ప్రక్రియ',
          description:
            'వాయిస్ మరియు క్లౌడ్ ప్రాసెసింగ్ ఎంపికలకు ముందు స్పష్టమైన సమ్మతి నమోదు చేయబడుతుంది.',
          status: 'implemented',
        },
        {
          title: 'పేషెంట్ ఎంపిక & వేగం',
          description:
            'టైమర్లు లేదా బలవంతపు ప్రశ్నలు లేకుండా ఎప్పుడైనా ఆపడానికి లేదా వేరే అంశానికి మారడానికి వీలుంటుంది.',
          status: 'implemented',
        },
        {
          title: 'స్పష్టమైన నిజాయితీ',
          description:
            'ఆమోదించిన జ్ఞాపకాలలో లేని వివరాలను ఊహించి చెప్పకుండా స్పష్టంగా తెలియజేస్తుంది.',
          status: 'implemented',
        },
        {
          title: 'వ్యక్తిగత మీడియా రక్షణ',
          description:
            'కుటుంబ ఫోటోలు మరియు ఆడియో క్లిప్‌లు సంరక్షకుల ఖాతా మరియు చురుకైన సెషన్లకు మాత్రమే పరిమితం.',
          status: 'implemented',
        },
        {
          title: 'బహిరంగ షేరింగ్ లేని సురక్షిత వేదిక',
          description:
            'జ్ఞాపకాలు ఎప్పుడూ సోషల్ మీడియాకు లేదా ప్రకటనల వ్యవస్థలకు పంపబడవు.',
          status: 'implemented',
        },
        {
          title: 'ఎల్లప్పుడూ కనిపించే ఆపండి & సహాయం బటన్లు',
          description:
            'పేషెంట్ తెరపై ఆపండి మరియు సహాయం బటన్లు ఎల్లప్పుడూ సులభంగా అందుబాటులో ఉంటాయి.',
          status: 'implemented',
        },
        {
          title: 'నిరంతర మైక్ లేదా కెమెరా నిఘా లేదు',
          description:
            'మెమోరా బ్యాక్‌గ్రౌండ్‌లో రహస్యంగా ఆడియో లేదా వీడియో రికార్డింగ్ చేయదు.',
          status: 'implemented',
        },
        {
          title: 'జ్ఞాపకశక్తి పరీక్షలు లేదా మార్కులు లేవు',
          description:
            'వ్యక్తి జ్ఞాపకశక్తిని పరీక్షించడం లేదా గ్రేడ్ చేయడం ఎప్పుడూ జరగదు.',
          status: 'planned',
        },
      ],
    },
    faq: {
      eyebrow: 'తరచుగా అడిగే ప్రశ్నలు',
      title: 'కుటుంబాలు మరియు సంరక్షకుల కోసం స్పష్టమైన సమాధానాలు',
      subtitle: 'మెమోరా ఉద్దేశ్యం, సమీక్ష విధానం మరియు గోప్యత గురించి వివరాలు.',
      items: [
        {
          id: 'what-is-memora',
          question: 'మెమోరా అంటే ఏమిటి?',
          answer:
            'మెమోరా అనేది సంరక్షకుల మార్గదర్శకత్వంలో నడిచే ఒక ఆత్మీయ జ్ఞాపకాల సహాయక వేదిక. ఇది కుటుంబ ఫోటోలు, పరిచిత గొంతులు మరియు జీవిత కథలను ప్రశాంతంగా నిర్వహించి పంచుకోవడానికి సహాయపడుతుంది.',
        },
        {
          id: 'who-is-it-for',
          question: 'మెమోరా ఎవరి కోసం రూపొందించబడింది?',
          answer:
            'జ్ఞాపకశక్తిలో మార్పులు ఎదుర్కొంటున్న పెద్దలు మరియు వారిని ప్రేమతో చూసుకునే కుటుంబ సంరక్షకుల కోసం మెమోరా రూపొందించబడింది.',
        },
        {
          id: 'medical-treatment',
          question: 'ఇది వైద్య చికిత్స లేదా రోగనిర్ధారణ సాధనమా?',
          answer:
            'కాదు. మెమోరా వైద్య చికిత్స అందించదు, వ్యాధి నిర్ధారణ చేయదు మరియు వైద్య సలహాకు ప్రత్యామ్నాయం కాదు.',
        },
        {
          id: 'memory-review',
          question: 'జ్ఞాపకాలు మరియు AI సూచనలు ఎలా సమీక్షించబడతాయి?',
          answer:
            'ప్రతి AI సూచన సంరక్షకుల సమీక్ష పూర్తయ్యే వరకు నిర్ధారించబడనిదిగా ఉంటుంది. సంరక్షకులు ఆమోదించిన తర్వాత మాత్రమే పేషెంట్‌కు కనిపిస్తుంది.',
        },
        {
          id: 'replace-caregivers',
          question: 'మెమోరా సంరక్షకులకు ప్రత్యామ్నాయమా?',
          answer:
            'ఎప్పటికీ కాదు. కుటుంబ సభ్యుల ఆత్మీయత మరియు సంరక్షణే ప్రధానం; మెమోరా కేవలం రోజువారీ సహాయాన్ని సులభతరం చేస్తుంది.',
        },
        {
          id: 'languages-supported',
          question: 'ఏ భాషలకు మద్దతు ఉంది?',
          answer:
            'ఇంటర్‌ఫేస్ తెలుగు మరియు ఇంగ్లీష్‌లో అందుబాటులో ఉంది. పేషెంట్ సహాయకుడు తెలుగు, ఇంగ్లీష్ మరియు తెంగ్లిష్‌కు మద్దతు ఇస్తుంది.',
        },
        {
          id: 'personal-info',
          question: 'వ్యక్తిగత వివరాలు ఎలా భద్రపరచబడతాయి?',
          answer:
            'సంరక్షకుల ఖాతాలు మరియు పేషెంట్ సెషన్లు ప్రత్యేక టోకెన్లతో రక్షించబడతాయి. నిరంతర మైక్ లేదా కెమెరా నిఘా ఉండదు.',
        },
      ],
    },
    teamFooter: {
      teamTitle: 'రూపకల్పన',
      teamName: 'Team Spirit',
      eventName: 'HackOverflow 2K26',
      teamDescription:
        'జ్ఞాపకాల సంరక్షణలో ఉన్న కుటుంబాల కోసం ఆత్మీయ డిజైన్, తెలుగు & ఇంగ్లీష్ సౌలభ్యం మరియు సంరక్షకుల భద్రతతో రూపొందించబడింది.',
      navHeading: 'విభాగాలు',
      routesHeading: 'యాప్ ప్రవేశం',
      disclaimer:
        'మెమోరా ఒక వైద్యేతర కుటుంబ సహాయక ప్రోటోటైప్. ఈ పేజీలోని నమూనా ప్రదర్శనలు పూర్తిగా కల్పిత వివరాలను ఉపయోగిస్తాయి.',
      copyright: '© 2026 Memora • Team Spirit (HackOverflow 2K26)',
    },
  },
};
