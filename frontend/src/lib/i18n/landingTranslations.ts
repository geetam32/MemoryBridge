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
    title: string;
    emphasis: string;
    subtitle: string;
    explore: string;
    close: string;
    previous: string;
    next: string;
    stories: [string, string][];
  };
  preview: {
    emphasis: string;
    delivered: string;
    unchanged: string;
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
    title: string;
    emphasis: string;
    list: string;
    orbit: string;
    previous: string;
    next: string;
    pause: string;
    play: string;
    items: Array<{
      id: string;
      title: string;
      description: string;
      status: CapabilityStatus;
      tag: string;
    }>;
  };
  architecture: {
    title: string;
    emphasis: string;
    subtitle: string;
    pause: string;
    play: string;
    nodes: Array<{
      id: string;
      title: string;
      role: string;
      status: CapabilityStatus;
    }>;
  };
  howItWorks: {
    title: string;
    emphasis: string;
    album: string;
    draft: string;
    approved: string;
    caption: string;
    steps: Array<{ title: string; description: string }>;
  };
  modes: {
    title: string;
    emphasis: string;
    language: string;
    play: string;
    pause: string;
    sample: string;
    error: string;
    eyebrow: string;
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
    emphasis: string;
    review: string;
    consent: string;
    control: string;
    open: string;
    close: string;
    principles: Array<{
      title: string;
      description: string;
      status: 'implemented' | 'planned';
    }>;
  };
  faq: {
    title: string;
    emphasis: string;
    items: Array<{
      id: string;
      question: string;
      answer: string;
    }>;
  };
  teamFooter: {
    title: string;
    emphasis: string;
    story: string;
    privacy: string;
    back: string;
    faq: string;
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
      eyebrow: 'A memory companion for families',
      headline: 'Every memory holds a story.',
      subheadline:
        'Bring familiar faces, voices and routines together to help a loved one remember the people and moments that matter.',
      primaryCta: 'Get Started',
      secondaryCta: 'Explore Memora',
      trustNote:
        'Caregivers review every AI suggestion.',
      albumCaption: 'Sunday Courtyard Tea — Fictional Preview',
      albumDate: 'Fictional Family Archive • Synthetic Demo',
    },
    problemSolution: {
      title: 'Some moments are',
      emphasis: 'too precious to fade.',
      subtitle: 'A photo can bring back a face. A familiar voice can bring back the whole day. Memora helps families keep them together.',
      explore: 'Explore the memories',
      close: 'Close memory',
      previous: 'Previous memory',
      next: 'Next memory',
      stories: [
        ['Sunday mornings', 'Grandpa always saved me the seat beside him. Before anyone could take a photo, he would whisper a joke. That’s why we’re both laughing.'],
        ['The flower market', 'Amma taught me to string jasmine here. She could tie a whole garland in the time it took me to finish the first knot.'],
        ['Our wedding', 'My hands were shaking. Just as the knot slipped, you leaned over and said, “We have all day.”'],
        ['After school', 'We raced each other to the gate every afternoon. Whoever got there first got to ring the bicycle bell all the way home.'],
        ['Across the river', 'Dad always woke us before the train crossed the Godavari. We pressed our noses to the window and counted the arches.'],
        ['Diwali at home', 'Every year, Grandma left one lamp for me to light. Even when I came home late, it was waiting by the door.'],
      ],
    },
    preview: {
      demoBadge: 'Interactive demo with a fictional family',
      title: 'Two experiences.',
      emphasis: 'One shared connection.',
      subtitle: 'Approve a photo as the caregiver to see it on the patient’s phone.',
      delivered: 'Now on the patient’s phone',
      unchanged: 'No change on the patient’s phone',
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
          'Explore familiar stories, family voices and everyday support.',
        greetingLabel: 'Good morning, Ravi',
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
        approvalTitle: 'Review a memory',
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
              'Ravi sees the warm card in his preferred language with Stop & Help always visible.',
            detail:
              'Presented calmly without quizzes, timers, or memory grading.',
          },
        ],
      },
    },
    features: {
      title: 'How Memora',
      emphasis: 'helps families.',
      list: 'All features',
      orbit: 'Orbit view',
      previous: 'Previous feature',
      next: 'Next feature',
      pause: 'Pause orbit',
      play: 'Play orbit',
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
      title: 'The living',
      emphasis: 'memory network.',
      subtitle: 'Select a branch to see how Memora connects family stories, caregiver decisions and the patient experience.',
      pause: 'Pause tree animation',
      play: 'Play tree animation',
      nodes: [
        {
          id: 'pms',
          title: 'Personal Memory System',
          role: 'Keeps family photos, stories and voice notes together and records which memories a caregiver has approved.',
          status: 'implemented',
        },
        {
          id: 'mkg',
          title: 'Memory Knowledge Graph',
          role: 'Links people, places and events. A photo from the flower market can connect a mother, her daughter and their Sunday tradition.',
          status: 'implemented',
        },
        {
          id: 'companion',
          title: 'Patient Companion',
          role: 'Shows approved memories in a simple view where the patient can pause or ask for help at any time.',
          status: 'implemented',
        },
        {
          id: 'maie',
          title: 'Memora Adaptive Interface Engine (MAIE)',
          role: 'The prototype explores adjusting text size, spacing, pace and contrast to suit the patient’s preferences.',
          status: 'prototype',
        },
        {
          id: 'personalization',
          title: 'Personalization Engine',
          role: 'This planned feature would use caregiver preferences to suggest familiar topics in English, Telugu or a mix of both.',
          status: 'planned',
        },
        {
          id: 'ico',
          title: 'Central Intelligence Orchestrator (ICO)',
          role: 'This planned system would check memories and routines against caregiver rules before sharing them with a patient.',
          status: 'planned',
        },
      ],
    },
    howItWorks: {
      title: 'From a photo to',
      emphasis: 'a familiar moment.',
      album: 'Family memories',
      draft: 'Suggested caption',
      approved: 'Approved by caregiver',
      caption: 'Sunday at the flower market',
      steps: [
        {
          title: 'Choose a photo',
          description: 'The caregiver picks a family photo and adds a few words about the day. Here, a mother and daughter are choosing jasmine.',
        },
        {
          title: 'Find the connections',
          description: 'Memora suggests a caption and links to people and places. The photo stays private while the caregiver checks the details.',
        },
        {
          title: 'Tell the story in your words',
          description: 'The caregiver edits the caption to include a detail the family remembers. Every Sunday, they bought jasmine together.',
        },
        {
          title: 'Decide what to share',
          description: 'The caregiver approves the photo and its story. Only reviewed memories can appear in the patient’s session.',
        },
        {
          title: 'Revisit the moment',
          description: 'The patient can enjoy the photo in their preferred language, talk about it or pause whenever they like.',
        },
      ],
    },
    modes: {
      title: 'In the language',
      emphasis: 'of home.',
      language: 'Sample language',
      play: 'Play voice sample',
      pause: 'Pause voice sample',
      sample: 'Synthetic voice sample',
      error: 'Audio unavailable. Select play to try again.',
      eyebrow: 'Ways to share a memory',
      note: 'Comfort settings work across all four modes. Memora never grades memory.',
      items: [
        {
          id: 'independent',
          title: 'On your own',
          audience: 'For loved ones exploring comfortably on their own',
          description:
            'Large, predictable cards for viewing approved memories, family introductions, and calm audio without confusing menus.',
          status: 'implemented',
        },
        {
          id: 'ai_guided',
          title: 'AI-guided',
          audience: 'For gentle, voice-friendly reminiscence',
          description:
            'Warm, unhurried prompts in English, Telugu, or Tenglish anchored strictly to caregiver-approved stories.',
          status: 'implemented',
        },
        {
          id: 'together',
          title: 'Together',
          audience: 'For shared sessions side-by-side',
          description:
            'Caregivers guide the pace, trigger Memory Films, or explore the Memory Graph together with their loved one.',
          status: 'implemented',
        },
        {
          id: 'caregiver_operated',
          title: 'Caregiver-led',
          audience: 'For full caregiver-led presentation',
          description:
            'The caregiver selects and presents specific photos, music, or comfort screens directly while the loved one simply watches and listens.',
          status: 'prototype',
        },
      ],
    },
    trust: {
      eyebrow: 'Privacy, safety & trust',
      title: 'Your family’s memories,',
      emphasis: 'in your hands.',
      review: 'Caregivers review AI suggestions before patients see them.',
      consent: 'Voice processing is optional and requires consent.',
      control: 'Patients can pause or leave a session at any time.',
      open: 'Explore all safeguards',
      close: 'Close safeguards',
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
      title: 'Things you might be',
      emphasis: 'wondering.',
      items: [
        {
          id: 'what-is-memora',
          question: 'What is Memora?',
          answer:
            'Memora helps families bring photos, voice recordings and stories together. A caregiver chooses what to share, and a loved one can revisit those memories at their own pace.',
        },
        {
          id: 'who-is-it-for',
          question: 'Who is Memora for?',
          answer:
            'It’s for people experiencing memory changes, including those living with dementia, and the family members and caregivers who support them.',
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
            'Memora marks AI suggestions as unverified. A caregiver can edit, approve or hold back a draft. Only approved content appears in the patient’s view.',
        },
        {
          id: 'replace-caregivers',
          question: 'Does Memora replace human caregivers?',
          answer:
            'No. Memora helps caregivers organize stories and revisit familiar moments together. The caregiver decides what to share and when.',
        },
        {
          id: 'languages-supported',
          question: 'Which languages are supported?',
          answer:
            'You can use the app in English or Telugu. The patient companion also supports Tenglish, a mix of Telugu and English.',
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
      title: 'Let’s keep their',
      emphasis: 'stories alive.',
      story: 'We built Memora to help families stay connected as memory changes. A familiar voice, an old photo or a story about a Sunday morning can give a family a place to start a conversation.',
      privacy: 'Privacy & safety',
      back: 'Back to top',
      faq: 'Questions',
      teamTitle: 'Crafted by',
      teamName: 'Team Spirit',
      eventName: 'HackOverflow 2K26',
      teamDescription: 'We designed Memora for families who move between English and Telugu, sometimes in the same sentence.',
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
      title: 'కొన్ని క్షణాలు',
      emphasis: 'ఎప్పటికీ మనసులోనే.',
      subtitle: 'ఒక ఫోటో ముఖాన్ని గుర్తు చేస్తుంది. పరిచయమైన గొంతు ఆ రోజంతా గుర్తు చేస్తుంది. మెమోరాలో మీ కుటుంబం ఆ రెండింటినీ కలిపి దాచుకోవచ్చు.',
      explore: 'జ్ఞాపకాలు చూడండి',
      close: 'మూసివేయండి',
      previous: 'మునుపటి జ్ఞాపకం',
      next: 'తర్వాతి జ్ఞాపకం',
      stories: [
        ['ఆదివారం ఉదయం', 'తాతయ్య పక్కన సీటు ఎప్పుడూ నాదే. ఫోటో తీసే ముందు నా చెవిలో జోక్ చెప్పేవారు. అందుకే ఇద్దరం అంతగా నవ్వుతున్నాం.'],
        ['పూల సంత', 'అమ్మ నాకు ఇక్కడే మల్లెపూలు కట్టడం నేర్పింది. నేను మొదటి ముడి వేసేలోపే అమ్మ దండంతా కట్టేసేది.'],
        ['మన పెళ్లి', 'నా చేతులు వణికాయి. ముడి జారగానే నువ్వు దగ్గరికి వచ్చి “కంగారెందుకు, రోజంతా మనదే” అన్నావు.'],
        ['బడి తర్వాత', 'ప్రతి సాయంత్రం గేటు వరకు పరిగెత్తేవాళ్లం. ముందుగా చేరినవాళ్లకే ఇంటిదాకా సైకిల్ గంట కొట్టే అవకాశం.'],
        ['నది దాటుతూ', 'రైలు గోదావరి దాటే ముందు నాన్న మమ్మల్ని నిద్ర లేపేవారు. కిటికీకి ముఖాలు ఆనించి వంతెన కమానులు లెక్కపెట్టేవాళ్లం.'],
        ['ఇంట్లో దీపావళి', 'ప్రతి ఏడాది అమ్మమ్మ ఒక దీపం నా కోసం ఉంచేది. ఎంత ఆలస్యంగా వచ్చినా గుమ్మం దగ్గర ఆ దీపం నాకోసం ఎదురుచూసేది.'],
      ],
    },
    preview: {
      demoBadge: 'కల్పిత కుటుంబంతో డెమో',
      title: 'రెండు అనుభవాలు.',
      emphasis: 'ఒకే అనుబంధం.',
      subtitle: 'సంరక్షకుడిగా ఫోటోను ఆమోదించి, అది పేషెంట్ ఫోన్‌లో ఎలా కనిపిస్తుందో చూడండి.',
      delivered: 'పేషెంట్ ఫోన్‌లో కనిపిస్తోంది',
      unchanged: 'పేషెంట్ ఫోన్‌లో మార్పు లేదు',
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
        greetingLabel: 'శుభోదయం, రవి గారు',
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
              'రవి గారు తమకు నచ్చిన భాషలో ఆపండి & సహాయం బటన్లతో ఆ జ్ఞాపకాన్ని చూస్తారు.',
            detail: 'పరీక్షలు లేదా టైమర్లు లేకుండా ప్రశాంతంగా అందించబడుతుంది.',
          },
        ],
      },
    },
    features: {
      title: 'కుటుంబాలకు మెమోరా',
      emphasis: 'ఎలా తోడ్పడుతుంది?',
      list: 'అన్ని ఫీచర్లు',
      orbit: 'జ్ఞాపకాల ప్రపంచం',
      previous: 'మునుపటి ఫీచర్',
      next: 'తర్వాతి ఫీచర్',
      pause: 'యానిమేషన్ ఆపండి',
      play: 'యానిమేషన్ ప్రారంభించండి',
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
      title: 'జ్ఞాపకాల',
      emphasis: 'అనుబంధం.',
      subtitle: 'కుటుంబ కథలు, సంరక్షకుల నిర్ణయాలు, పేషెంట్ అనుభవం ఎలా కలుస్తాయో తెలుసుకోవడానికి ఒక కొమ్మను ఎంచుకోండి.',
      pause: 'యానిమేషన్ ఆపండి',
      play: 'యానిమేషన్ ప్రారంభించండి',
      nodes: [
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
          id: 'companion',
          title: 'పేషెంట్ సహాయకుడు',
          role: 'ఆపండి & సహాయం బటన్లతో ప్రశాంతమైన పేషెంట్ తెరను అందిస్తుంది.',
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
          id: 'ico',
          title: 'సెంట్రల్ ఇంటెలిజెన్స్ ఆర్కెస్ట్రేటర్ (ICO)',
          role: 'పేషెంట్‌కు ఏదైనా చేరే ముందు జ్ఞాపకాలు, దినచర్య మరియు భద్రతా నియమాలను సమన్వయం చేస్తుంది.',
          status: 'planned',
        },
      ],
    },
    howItWorks: {
      title: 'ఒక ఫోటో నుంచి',
      emphasis: 'ఆత్మీయ క్షణం వరకు.',
      album: 'కుటుంబ జ్ఞాపకాలు',
      draft: 'సూచించిన శీర్షిక',
      approved: 'సంరక్షకులు ఆమోదించారు',
      caption: 'ఆదివారం పూల సంతలో',
      steps: [
        {
          title: 'ఫోటోను ఎంచుకోండి',
          description: 'సంరక్షకులు కుటుంబ ఫోటోను ఎంచుకుని ఆ రోజు గురించి కొన్ని మాటలు రాస్తారు. ఇక్కడ తల్లీకూతుళ్లు మల్లెపూలు ఎంచుకుంటున్నారు.',
        },
        {
          title: 'అనుబంధాలను గుర్తించండి',
          description: 'మెమోరా ఒక శీర్షికను, వ్యక్తులు మరియు ప్రదేశాలతో సంబంధాలను సూచిస్తుంది. సంరక్షకులు వివరాలు పరిశీలించే వరకు ఫోటో వ్యక్తిగతంగానే ఉంటుంది.',
        },
        {
          title: 'మీ మాటల్లో కథ చెప్పండి',
          description: 'సంరక్షకులు కుటుంబానికి గుర్తున్న వివరాన్ని శీర్షికలో చేరుస్తారు. ప్రతి ఆదివారం ఇద్దరూ కలిసి మల్లెపూలు కొనేవారు.',
        },
        {
          title: 'ఏం పంచుకోవాలో నిర్ణయించండి',
          description: 'ఫోటోను, దాని కథను సంరక్షకులు ఆమోదిస్తారు. సమీక్షించిన జ్ఞాపకాలు మాత్రమే పేషెంట్‌కు కనిపిస్తాయి.',
        },
        {
          title: 'ఆ క్షణాన్ని మళ్లీ ఆస్వాదించండి',
          description: 'పేషెంట్ తమకు నచ్చిన భాషలో ఫోటోను చూడవచ్చు, దాని గురించి మాట్లాడవచ్చు లేదా ఎప్పుడైనా విరామం తీసుకోవచ్చు.',
        },
      ],
    },
    modes: {
      title: 'మన ఇంటి',
      emphasis: 'మాటల్లో.',
      language: 'నమూనా భాష',
      play: 'గొంతు నమూనా వినండి',
      pause: 'ఆడియో ఆపండి',
      sample: 'కృత్రిమ గొంతు నమూనా',
      error: 'ఆడియో వినిపించడం లేదు. మళ్లీ ప్రయత్నించండి.',
      eyebrow: 'జ్ఞాపకం పంచుకునే విధానాలు',
      note: 'నాలుగు విధానాల్లోనూ కంఫర్ట్ సెట్టింగ్స్ పని చేస్తాయి. మెమోరా జ్ఞాపకశక్తికి మార్కులు వేయదు.',
      items: [
        {
          id: 'independent',
          title: 'స్వయంగా',
          audience: 'తమంతట తాము ప్రశాంతంగా చూసేవారికి',
          description:
            'గందరగోళం లేని పెద్ద కార్డులతో ఆమోదించిన జ్ఞాపకాలు మరియు కుటుంబ పరిచయాలను సులభంగా చూడవచ్చు.',
          status: 'implemented',
        },
        {
          id: 'ai_guided',
          title: 'ఏఐ సహాయంతో',
          audience: 'ఆత్మీయ సంభాషణ కోసం',
          description:
            'సంరక్షకులు ఆమోదించిన కథల ఆధారంగా తెలుగు, ఇంగ్లీష్ లేదా తెంగ్లిష్‌లో ప్రశాంతమైన మాటలు.',
          status: 'implemented',
        },
        {
          id: 'together',
          title: 'కలిసి',
          audience: 'కలిసి కూర్చుని పంచుకునే క్షణాల కోసం',
          description:
            'కుటుంబ సభ్యులు పక్కనే ఉండి మెమరీ ఫిల్మ్స్ లేదా నాలెడ్జ్ గ్రాఫ్‌ను కలిసి చూపించవచ్చు.',
          status: 'implemented',
        },
        {
          id: 'caregiver_operated',
          title: 'సంరక్షకుల నేతృత్వంలో',
          audience: 'పూర్తిగా సంరక్షకుల నియంత్రణలో',
          description:
            'సంరక్షకులు ఫోటోలు లేదా సంగీతాన్ని ఎంచుకుని చూపిస్తుంటే, ప్రియమైన వారు ప్రశాంతంగా ఆస్వాదిస్తారు.',
          status: 'prototype',
        },
      ],
    },
    trust: {
      eyebrow: 'గోప్యత, భద్రత & విశ్వాసం',
      title: 'మీ కుటుంబ జ్ఞాపకాలు,',
      emphasis: 'మీ చేతుల్లోనే.',
      review: 'పేషెంట్‌కు చూపించే ముందు సంరక్షకులు ఏఐ సూచనలను సమీక్షిస్తారు.',
      consent: 'వాయిస్ ప్రాసెసింగ్ ఐచ్ఛికం. దీనికి సమ్మతి అవసరం.',
      control: 'పేషెంట్ ఎప్పుడైనా విరామం తీసుకోవచ్చు లేదా సెషన్ నుంచి బయటకు రావచ్చు.',
      open: 'అన్ని భద్రతా చర్యలు చూడండి',
      close: 'మూసివేయండి',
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
      title: 'మీకు వచ్చే',
      emphasis: 'సందేహాలు.',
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
      title: 'మనవారి కథలను',
      emphasis: 'సజీవంగా ఉంచుదాం.',
      story: 'జ్ఞాపకశక్తిలో మార్పులు వచ్చినా కుటుంబ సభ్యుల మధ్య అనుబంధం కొనసాగాలని మెమోరాను రూపొందించాం. పరిచయమైన గొంతు, పాత ఫోటో లేదా ఆదివారం ఉదయం జరిగిన ఓ సంఘటన మళ్లీ మాటలు కలపడానికి తోడ్పడతాయి.',
      privacy: 'గోప్యత & భద్రత',
      back: 'పైకి వెళ్లండి',
      faq: 'ప్రశ్నలు',
      teamTitle: 'రూపకల్పన',
      teamName: 'Team Spirit',
      eventName: 'HackOverflow 2K26',
      teamDescription: 'మాటల్లో తెలుగు, ఇంగ్లీష్ కలిపి మాట్లాడే కుటుంబాలను దృష్టిలో పెట్టుకుని మెమోరాను రూపొందించాం.',
      navHeading: 'విభాగాలు',
      routesHeading: 'యాప్ ప్రవేశం',
      disclaimer:
        'మెమోరా ఒక వైద్యేతర కుటుంబ సహాయక ప్రోటోటైప్. ఈ పేజీలోని నమూనా ప్రదర్శనలు పూర్తిగా కల్పిత వివరాలను ఉపయోగిస్తాయి.',
      copyright: '© 2026 Memora • Team Spirit (HackOverflow 2K26)',
    },
  },
};
