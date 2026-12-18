import type { PatientLanguage } from '../../types';

export interface PatientTranslationSet {
  brandName: string;
  tagline: string;
  memorySpace: string;
  home: string;
  languageLabel: string;
  languageNames: Record<PatientLanguage, string>;

  // Safety & Comfort
  takeABreak: string;
  stopAndExit: string;
  iNeedHelp: string;
  caregiverAccess: string;
  breakTitle: string;
  breakSubtitle: string;
  resumeActivity: string;
  returnHome: string;
  contactCaregiver: string;

  // Help Modal
  helpTitle: string;
  helpSubtitle: string;
  helpRecorded: string;
  helpNotRecorded: string;
  helpCallLabel: string;
  helpNoContactConfigured: string;
  close: string;

  // Home & Orientation
  greetingHello: string;
  greetingPrompt: string;
  hideOrientation: string;
  showOrientation: string;
  myMemoriesTitle: string;
  myMemoriesDesc: string;
  openMemories: string;
  letsTalkTitle: string;
  letsTalkDesc: string;
  startTalking: string;
  myFamilyTitle: string;
  myFamilyDesc: string;
  openFamily: string;
  guidedJourneyTitle: string;
  guidedJourneyDesc: string;
  startJourney: string;

  // Memories & Video Player
  memoryCount: string;
  previousMemory: string;
  nextMemory: string;
  listenToStory: string;
  pauseNarration: string;
  listenAgain: string;
  watchMemoryVideo: string;
  memoryVideosTitle: string;
  originalLanguageNote: string;
  noPhotoPlaceholder: string;
  loadingMemories: string;
  noMemoriesTitle: string;
  noMemoriesDesc: string;

  // Video Player
  play: string;
  pause: string;
  replay: string;
  mute: string;
  unmute: string;
  volume: string;
  fullscreen: string;
  exitFullscreen: string;
  exitVideo: string;
  stopPlayback: string;
  aiVideoDisclosure: string;
  originalVideoBadge: string;
  slideshowVideoBadge: string;
  videoErrorTitle: string;
  videoErrorDesc: string;
  backToMemories: string;

  // Family Album
  familyAlbumTitle: string;
  familyAlbumSubtitle: string;
  listen: string;
  listenIntroduction: string;
  sharedMemories: string;
  noFamilyTitle: string;
  noFamilyDesc: string;
  backToFamily: string;

  // Celebrations
  todaysCelebrationsTitle: string;
  upcomingCelebrationsTitle: string;
  playFamilyMessage: string;
  pauseFamilyMessage: string;
  hearAnnouncement: string;
  inDaysLabel: string;
  tomorrowLabel: string;

  // Family Connections & Video Calling
  listenToMessage: string;
  videoCall: string;
  callUnavailable: string;
  callStateCalling: string;
  callStateRinging: string;
  callStateConnected: string;
  callStateDeclined: string;
  callStateUnavailable: string;
  callStateEnded: string;
  callStateFailed: string;
  endCall: string;
  muteMic: string;
  unmuteMic: string;
  turnOffCamera: string;
  turnOnCamera: string;
  cameraPermissionHint: string;
  cameraPermissionDenied: string;

  // Guided Memory Journey
  journeyTitle: string;
  journeyStep: string;
  continueLabel: string;
  skipLabel: string;
  journeyCompleteTitle: string;
  journeyCompleteDesc: string;

  // Voice Companion
  talkWithMemora: string;
  voiceSubtitle: string;
  orbIdle: string;
  orbRequestingPermission: string;
  orbListening: string;
  orbProcessing: string;
  orbSpeaking: string;
  orbPaused: string;
  orbError: string;
  orbOffline: string;
  tapToSpeak: string;
  stopListening: string;
  cancelSpeech: string;
  replayResponse: string;
  speakSlowly: string;
  normalSpeed: string;
  resumeConversation: string;
  endConversation: string;
  muteAudio: string;
  unmuteAudio: string;
  typePlaceholder: string;
  send: string;
  suggestionsLabel: string;
  suggestionFamily: string;
  suggestionMemory: string;
  suggestionStory: string;
  micDeniedTitle: string;
  micDeniedDesc: string;
  transcriptToggle: string;
  youLabel: string;
  memoraLabel: string;

  // Shared States
  connectionErrorTitle: string;
  connectionErrorDesc: string;
  tryAgain: string;
  sessionAuthError: string;
  caregiverSignIn: string;
  patientDashboardTitle: string;
  patientDashboardDesc: string;
  noPatientProfileTitle: string;
  noPatientProfileDesc: string;
  createPatientProfile: string;
  openingSpace: string;

  // Voice Navigation
  voiceNavPrompt: string;
  voiceNavSpeakBtn: string;
  voiceNavListening: string;
  voiceNavProcessing: string;
  voiceNavTypePlaceholder: string;
  voiceNavQuickFamily: string;
  voiceNavQuickWedding: string;
  voiceNavQuickVideo: string;
  voiceNavClarifyTitle: string;
  voiceNavShowingFiltered: string;
  voiceNavShowAll: string;
  voiceNavGoBack: string;
  voiceNavDismiss: string;
  voiceNavHeardLabel: string;
}

export const patientTranslations: Record<PatientLanguage, PatientTranslationSet> = {
  en: {
    brandName: 'Memora AI',
    tagline: 'Every Memory Matters.',
    memorySpace: 'My Memory Space',
    home: 'Home',
    languageLabel: 'Language',
    languageNames: { en: 'English', te: 'తెలుగు', mixed: 'Tenglish' },

    takeABreak: 'Take a Break',
    stopAndExit: 'Stop & Exit',
    iNeedHelp: 'I Need Help',
    caregiverAccess: 'Caregiver Access',
    breakTitle: 'Would you like a break?',
    breakSubtitle: 'We can stop here. Take all the time you need.',
    resumeActivity: 'Resume activity',
    returnHome: 'Return home',
    contactCaregiver: 'Contact my caregiver',

    helpTitle: 'Caregiver Assistance',
    helpSubtitle: 'You are safe. Here is how to reach your caregiver.',
    helpRecorded: 'A help note has been saved for your caregiver.',
    helpNotRecorded: 'Could not save an online note right now. Please use the contact details below.',
    helpCallLabel: 'Call',
    helpNoContactConfigured: 'No caregiver phone number is saved yet. Ask someone nearby or open Caregiver Access.',
    close: 'Close',

    greetingHello: 'Hello',
    greetingPrompt: 'What would you like to do?',
    hideOrientation: 'Hide date',
    showOrientation: 'Show date',
    myMemoriesTitle: 'My Memories',
    myMemoriesDesc: 'Photos, stories and videos.',
    openMemories: 'Open Memories',
    letsTalkTitle: "Let's Talk",
    letsTalkDesc: 'Talk with your companion.',
    startTalking: 'Start Talking',
    myFamilyTitle: 'My Family',
    myFamilyDesc: 'Photos and introductions from loved ones.',
    openFamily: 'Open Family Album',
    guidedJourneyTitle: 'Guided Memory Journey',
    guidedJourneyDesc: 'Step through memories gently, one at a time.',
    startJourney: 'Start Journey',

    memoryCount: 'Memory',
    previousMemory: 'Previous memory',
    nextMemory: 'Next memory',
    listenToStory: 'Listen to this story',
    pauseNarration: 'Pause narration',
    listenAgain: 'Listen again',
    watchMemoryVideo: 'Watch memory video',
    memoryVideosTitle: 'My Memory Videos',
    originalLanguageNote: 'Shown in the original language shared by your family.',
    noPhotoPlaceholder: 'Family memory story',
    loadingMemories: 'Getting your memories ready.',
    noMemoriesTitle: 'Your memories will appear here when they are ready.',
    noMemoriesDesc: 'Your caregiver can add and approve photos and stories anytime.',

    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    mute: 'Mute',
    unmute: 'Unmute',
    volume: 'Volume',
    fullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    exitVideo: 'Exit video',
    stopPlayback: 'Stop',
    aiVideoDisclosure: 'A recreated video made from family photographs.',
    originalVideoBadge: 'Original family recording',
    slideshowVideoBadge: 'Photo-based memory slideshow',
    videoErrorTitle: "This video couldn't play.",
    videoErrorDesc: 'You can try again or go back to your memories.',
    backToMemories: 'Back to Memories',

    familyAlbumTitle: 'My Family',
    familyAlbumSubtitle: 'People who care about you.',
    listen: 'Listen',
    listenIntroduction: 'Listen to introduction',
    sharedMemories: 'Shared memories',
    noFamilyTitle: 'Family profiles will appear here when ready.',
    noFamilyDesc: 'Your caregiver can add family photos and introductions.',
    backToFamily: 'Back to My Family',
    todaysCelebrationsTitle: "Today's Celebrations",
    upcomingCelebrationsTitle: 'Upcoming Celebrations',
    playFamilyMessage: 'Play Family Message',
    pauseFamilyMessage: 'Pause Message',
    hearAnnouncement: 'Hear Announcement',
    inDaysLabel: 'In {days} days',
    tomorrowLabel: 'Tomorrow',
    listenToMessage: 'Listen to Message',
    videoCall: 'Video Call',
    callUnavailable: 'Video call not set up',
    callStateCalling: 'Calling...',
    callStateRinging: 'Ringing...',
    callStateConnected: 'Connected',
    callStateDeclined: 'Could not answer right now',
    callStateUnavailable: 'Not available right now',
    callStateEnded: 'Call Ended',
    callStateFailed: 'Connection lost. Please try again.',
    endCall: 'End Call',
    muteMic: 'Mute',
    unmuteMic: 'Unmute',
    turnOffCamera: 'Camera Off',
    turnOnCamera: 'Camera On',
    cameraPermissionHint: 'Please allow your camera and microphone so your family can see and hear you.',
    cameraPermissionDenied: 'Camera or microphone access was not allowed. Please check browser permissions and try again.',

    journeyTitle: 'Guided Memory Journey',
    journeyStep: 'Step',
    continueLabel: 'Continue',
    skipLabel: 'Skip',
    journeyCompleteTitle: 'You have reached the end of this journey.',
    journeyCompleteDesc: 'You can return home or take a rest whenever you like.',

    talkWithMemora: 'Talk with Memora',
    voiceSubtitle: 'Speak calmly at your own pace, or type below.',
    orbIdle: 'Ready to talk',
    orbRequestingPermission: 'Waiting for microphone access',
    orbListening: "I'm listening",
    orbProcessing: 'One moment',
    orbSpeaking: 'Memora is speaking',
    orbPaused: 'Conversation paused',
    orbError: "Let's try again",
    orbOffline: 'Connection unavailable',
    tapToSpeak: 'Tap to speak',
    stopListening: 'Stop listening',
    cancelSpeech: 'Cancel',
    replayResponse: 'Replay response',
    speakSlowly: 'Speak slowly',
    normalSpeed: 'Normal speed',
    resumeConversation: 'Resume',
    endConversation: 'End conversation',
    muteAudio: 'Mute voice',
    unmuteAudio: 'Unmute voice',
    typePlaceholder: 'Or type a message here...',
    send: 'Send',
    suggestionsLabel: 'Gentle ideas to talk about',
    suggestionFamily: 'Tell me about my family',
    suggestionMemory: 'Show me a memory',
    suggestionStory: 'Tell me a favorite story',
    micDeniedTitle: 'Microphone access is turned off.',
    micDeniedDesc: 'You can allow microphone access in your browser settings, or type your message below.',
    transcriptToggle: 'Conversation transcript',
    youLabel: 'You',
    memoraLabel: 'Memora',

    connectionErrorTitle: "We couldn't connect right now.",
    connectionErrorDesc: 'Please check your connection and try again.',
    tryAgain: 'Try Again',
    sessionAuthError: 'This memory space needs a valid caregiver link or sign-in.',
    caregiverSignIn: 'Caregiver Sign In',
    patientDashboardTitle: 'Memora AI — Patient Space',
    patientDashboardDesc: 'Sign in as a caregiver to open a memory space, or use a session link shared by your caregiver.',
    noPatientProfileTitle: 'No Patient Profile Yet',
    noPatientProfileDesc: 'Create a patient profile first so memories and conversations can be personalized.',
    createPatientProfile: 'Create Patient Profile',
    openingSpace: 'Opening your memory space...',

    voiceNavPrompt: 'Ask Memora to open photos, messages, or videos',
    voiceNavSpeakBtn: 'Speak command',
    voiceNavListening: 'Listening for your command...',
    voiceNavProcessing: 'Finding that memory...',
    voiceNavTypePlaceholder: 'Ask: Show photos with my daughter...',
    voiceNavQuickFamily: 'Family photos',
    voiceNavQuickWedding: 'Wedding memories',
    voiceNavQuickVideo: 'Play memory video',
    voiceNavClarifyTitle: 'Please choose one',
    voiceNavShowingFiltered: 'Filtered view',
    voiceNavShowAll: 'Show all memories',
    voiceNavGoBack: 'Go back',
    voiceNavDismiss: 'Dismiss',
    voiceNavHeardLabel: 'Heard',
  },

  te: {
    brandName: 'మెమోరా AI',
    tagline: 'ప్రతి జ్ఞాపకం విలువైనది.',
    memorySpace: 'నా జ్ఞాపకాల గది',
    home: 'హోమ్',
    languageLabel: 'భాష',
    languageNames: { en: 'English', te: 'తెలుగు', mixed: 'Tenglish' },

    takeABreak: 'విశ్రాంతి తీసుకోండి',
    stopAndExit: 'ఆపి బయటకు వెళ్ళండి',
    iNeedHelp: 'నాకు సహాయం కావాలి',
    caregiverAccess: 'సంరక్షకుల యాక్సెస్',
    breakTitle: 'మీరు కొద్దిగా విశ్రాంతి తీసుకుంటారా?',
    breakSubtitle: 'మనం ఇక్కడే ఆపవచ్చు. మీకు కావలసినంత సమయం తీసుకోండి.',
    resumeActivity: 'మళ్ళీ కొనసాగించండి',
    returnHome: 'హోమ్‌కు వెళ్ళండి',
    contactCaregiver: 'సంరక్షకులను సంప్రదించండి',

    helpTitle: 'సంరక్షకుల సహాయం',
    helpSubtitle: 'మీరు సురక్షితంగా ఉన్నారు. మీ సంరక్షకులను ఇలా సంప్రదించవచ్చు.',
    helpRecorded: 'మీ సంరక్షకులకు సహాయ సందేశం నమోదు చేయబడింది.',
    helpNotRecorded: 'ఇప్పుడు ఆన్‌లైన్ సందేశం పంపలేకపోయాము. దయచేసి క్రింది వివరాలను ఉపయోగించండి.',
    helpCallLabel: 'కాల్ చేయండి',
    helpNoContactConfigured: 'సంరక్షకుల ఫోన్ నంబర్ ఇంకా చేర్చబడలేదు. దగ్గరలో ఉన్నవారిని అడగండి.',
    close: 'మూసివేయండి',

    greetingHello: 'నమస్కారం',
    greetingPrompt: 'మీరు ఏమి చేయాలనుకుంటున్నారు?',
    hideOrientation: 'తేదీ దాచండి',
    showOrientation: 'తేదీ చూపండి',
    myMemoriesTitle: 'నా జ్ఞాపకాలు',
    myMemoriesDesc: 'ఫోటోలు, కథలు మరియు వీడియోలు.',
    openMemories: 'జ్ఞాపకాలు చూడండి',
    letsTalkTitle: 'మాట్లాడుకుందాం',
    letsTalkDesc: 'మీ సహచరుడితో మాట్లాడండి.',
    startTalking: 'మాట్లాడటం ప్రారంభించండి',
    myFamilyTitle: 'నా కుటుంబం',
    myFamilyDesc: 'కుటుంబ సభ్యుల ఫోటోలు మరియు పరిచయాలు.',
    openFamily: 'కుటుంబ ఆల్బమ్ తెరవండి',
    guidedJourneyTitle: 'మార్గదర్శక జ్ఞాపకాల ప్రయాణం',
    guidedJourneyDesc: 'ఒక్కొక్క జ్ఞాపకాన్ని ప్రశాంతంగా చూడండి.',
    startJourney: 'ప్రయాణం ప్రారంభించండి',

    memoryCount: 'జ్ఞాపకం',
    previousMemory: 'ముందటి జ్ఞాపకం',
    nextMemory: 'తరువాతి జ్ఞాపకం',
    listenToStory: 'ఈ కథ వినండి',
    pauseNarration: 'ఆపండి',
    listenAgain: 'మళ్ళీ వినండి',
    watchMemoryVideo: 'జ్ఞాపక వీడియో చూడండి',
    memoryVideosTitle: 'నా జ్ఞాపకాల వీడియోలు',
    originalLanguageNote: 'మీ కుటుంబం పంచుకున్న అసలు భాషలో చూపబడింది.',
    noPhotoPlaceholder: 'కుటుంబ జ్ఞాపక కథ',
    loadingMemories: 'మీ జ్ఞాపకాలను సిద్ధం చేస్తున్నాము.',
    noMemoriesTitle: 'సిద్ధమైనప్పుడు మీ జ్ఞాపకాలు ఇక్కడ కనిపిస్తాయి.',
    noMemoriesDesc: 'మీ సంరక్షకులు ఫోటోలు మరియు కథలను చేర్చగలరు.',

    play: 'ప్లే',
    pause: 'పాజ్',
    replay: 'మళ్ళీ ప్లే చేయండి',
    mute: 'మ్యూట్',
    unmute: 'అన్‌మ్యూట్',
    volume: 'వాల్యూమ్',
    fullscreen: 'పూర్తి స్క్రీన్',
    exitFullscreen: 'పూర్తి స్క్రీన్ ఆపండి',
    exitVideo: 'వీడియో ఆపి వెళ్ళండి',
    stopPlayback: 'ఆపండి',
    aiVideoDisclosure: 'కుటుంబ ఫోటోల నుండి రూపొందించిన వీడియో.',
    originalVideoBadge: 'అసలు కుటుంబ వీడియో',
    slideshowVideoBadge: 'ఫోటోల స్లైడ్‌షో',
    videoErrorTitle: 'ఈ వీడియో ప్లే కాలేదు.',
    videoErrorDesc: 'మీరు మళ్ళీ ప్రయత్నించవచ్చు లేదా జ్ఞాపకాలకు తిరిగి వెళ్ళవచ్చు.',
    backToMemories: 'జ్ఞాపకాలకు తిరిగి వెళ్ళండి',

    familyAlbumTitle: 'నా కుటుంబం',
    familyAlbumSubtitle: 'మిమ్మల్ని ప్రేమించే వ్యక్తులు.',
    listen: 'వినండి',
    listenIntroduction: 'పరిచయం వినండి',
    sharedMemories: 'కలిసిన జ్ఞాపకాలు',
    noFamilyTitle: 'సిద్ధమైనప్పుడు కుటుంబ వివరాలు ఇక్కడ కనిపిస్తాయి.',
    noFamilyDesc: 'మీ సంరక్షకులు కుటుంబ ఫోటోలు మరియు పరిచయాలను చేర్చగలరు.',
    backToFamily: 'నా కుటుంబానికి తిరిగి వెళ్ళండి',
    todaysCelebrationsTitle: 'ఈరోజు వేడుకలు',
    upcomingCelebrationsTitle: 'రాబోయే వేడుకలు',
    playFamilyMessage: 'కుటుంబ సందేశం వినండి',
    pauseFamilyMessage: 'సందేశం ఆపండి',
    hearAnnouncement: 'ప్రకటన వినండి',
    inDaysLabel: '{days} రోజుల్లో',
    tomorrowLabel: 'రేపు',
    listenToMessage: 'సందేశం వినండి',
    videoCall: 'వీడియో కాల్',
    callUnavailable: 'వీడియో కాల్ అందుబాటులో లేదు',
    callStateCalling: 'కాల్ చేస్తోంది...',
    callStateRinging: 'రింగ్ అవుతోంది...',
    callStateConnected: 'కనెక్ట్ అయింది',
    callStateDeclined: 'ఇప్పుడు మాట్లాడలేకపోయారు',
    callStateUnavailable: 'ప్రస్తుతం అందుబాటులో లేరు',
    callStateEnded: 'కాల్ ముగిసింది',
    callStateFailed: 'కనెక్షన్ పోయింది. మళ్ళీ ప్రయత్నించండి.',
    endCall: 'కాల్ ఆపండి',
    muteMic: 'మ్యూట్',
    unmuteMic: 'అన్‌మ్యూట్',
    turnOffCamera: 'కెమెరా ఆఫ్',
    turnOnCamera: 'కెమెరా ఆన్',
    cameraPermissionHint: 'మీ కుటుంబం మిమ్మల్ని చూడటానికి కెమెరా మరియు మైక్రోఫోన్ అనుమతి ఇవ్వండి.',
    cameraPermissionDenied: 'కెమెరా లేదా మైక్రోఫోన్ అనుమతి ఇవ్వబడలేదు. దయచేసి సెట్టింగ్స్ తనిఖీ చేయండి.',

    journeyTitle: 'మార్గదర్శక జ్ఞాపకాల ప్రయాణం',
    journeyStep: 'దశ',
    continueLabel: 'కొనసాగించండి',
    skipLabel: 'దాటవేయండి',
    journeyCompleteTitle: 'ఈ ప్రయాణం పూర్తయింది.',
    journeyCompleteDesc: 'మీరు హోమ్‌కు వెళ్ళవచ్చు లేదా విశ్రాంతి తీసుకోవచ్చు.',

    talkWithMemora: 'మెమోరాతో మాట్లాడండి',
    voiceSubtitle: 'మీకు వీలైనంత నెమ్మదిగా మాట్లాడండి లేదా క్రింద టైప్ చేయండి.',
    orbIdle: 'మాట్లాడటానికి సిద్ధంగా ఉంది',
    orbRequestingPermission: 'మైక్రోఫోన్ అనుమతి కోసం వేచి ఉంది',
    orbListening: 'నేను వింటున్నాను',
    orbProcessing: 'ఒక్క క్షణం',
    orbSpeaking: 'మెమోరా మాట్లాడుతోంది',
    orbPaused: 'మాటలు ఆపబడ్డాయి',
    orbError: 'మళ్ళీ ప్రయత్నిద్దాం',
    orbOffline: 'కనెక్షన్ అందుబాటులో లేదు',
    tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
    stopListening: 'వినడం ఆపండి',
    cancelSpeech: 'రద్దు చేయండి',
    replayResponse: 'మళ్ళీ వినండి',
    speakSlowly: 'నెమ్మదిగా మాట్లాడండి',
    normalSpeed: 'సాధారణ వేగం',
    resumeConversation: 'కొనసాగించండి',
    endConversation: 'మాటలు ముగించండి',
    muteAudio: 'శబ్దం ఆపండి',
    unmuteAudio: 'శబ్దం ఆన్ చేయండి',
    typePlaceholder: 'లేదా ఇక్కడ టైప్ చేయండి...',
    send: 'పంపండి',
    suggestionsLabel: 'మాట్లాడటానికి కొన్ని సూచనలు',
    suggestionFamily: 'నా కుటుంబం గురించి చెప్పండి',
    suggestionMemory: 'ఒక జ్ఞాపకం చూపించండి',
    suggestionStory: 'ఒక మంచి కథ చెప్పండి',
    micDeniedTitle: 'మైక్రోఫోన్ అనుమతి ఆఫ్‌లో ఉంది.',
    micDeniedDesc: 'బ్రౌజర్ సెట్టింగ్స్‌లో మైక్రోఫోన్ అనుమతించండి లేదా క్రింద టైప్ చేయండి.',
    transcriptToggle: 'సంభాషణ వివరాలు',
    youLabel: 'మీరు',
    memoraLabel: 'మెమోరా',

    connectionErrorTitle: 'ప్రస్తుతం కనెక్ట్ కాలేకపోయాము.',
    connectionErrorDesc: 'దయచేసి ఇంటర్నెట్ తనిఖీ చేసి మళ్ళీ ప్రయత్నించండి.',
    tryAgain: 'మళ్ళీ ప్రయత్నించండి',
    sessionAuthError: 'ఈ జ్ఞాపకాల గదికి సంరక్షకుల లింక్ లేదా సైన్-ఇన్ అవసరం.',
    caregiverSignIn: 'సంరక్షకుల సైన్ ఇన్',
    patientDashboardTitle: 'మెమోరా AI — పేషెంట్ గది',
    patientDashboardDesc: 'జ్ఞాపకాల గదిని తెరవడానికి సంరక్షకులుగా సైన్ ఇన్ చేయండి.',
    noPatientProfileTitle: 'పేషెంట్ వివరాలు ఇంకా లేవు',
    noPatientProfileDesc: 'ముందుగా పేషెంట్ ప్రొఫైల్‌ను రూపొందించండి.',
    createPatientProfile: 'పేషెంట్ ప్రొఫైల్ సృష్టించండి',
    openingSpace: 'మీ జ్ఞాపకాల గదిని తెరుస్తున్నాము...',

    voiceNavPrompt: 'ఫోటోలు, సందేశాలు లేదా వీడియోలు చూడటానికి అడగండి',
    voiceNavSpeakBtn: 'మాట్లాడి తెరవండి',
    voiceNavListening: 'మీ మాటలు వింటున్నాను...',
    voiceNavProcessing: 'ఆ జ్ఞాపకాన్ని వెతుకుతున్నాము...',
    voiceNavTypePlaceholder: 'అడగండి: నా కూతురి ఫోటోలు చూపించు...',
    voiceNavQuickFamily: 'కుటుంబ ఫోటోలు',
    voiceNavQuickWedding: 'పెళ్లి జ్ఞాపకాలు',
    voiceNavQuickVideo: 'వీడియో ప్లే చేయి',
    voiceNavClarifyTitle: 'దయచేసి ఒకటి ఎంచుకోండి',
    voiceNavShowingFiltered: 'ఎంచుకున్న జ్ఞాపకాలు',
    voiceNavShowAll: 'అన్ని జ్ఞాపకాలు చూడండి',
    voiceNavGoBack: 'వెనక్కి వెళ్ళు',
    voiceNavDismiss: 'మూసివేయండి',
    voiceNavHeardLabel: 'మీరు చెప్పింది',
  },

  mixed: {
    brandName: 'Memora AI',
    tagline: 'Every Memory Matters.',
    memorySpace: 'My Memory Space',
    home: 'Home',
    languageLabel: 'Language',
    languageNames: { en: 'English', te: 'తెలుగు', mixed: 'Tenglish' },

    takeABreak: 'Take a Break',
    stopAndExit: 'Stop & Exit',
    iNeedHelp: 'I Need Help',
    caregiverAccess: 'Caregiver Access',
    breakTitle: 'Break teesukuntara?',
    breakSubtitle: 'Manam ikkade aapachu. Mee time teesukondi.',
    resumeActivity: 'Continue cheyandi',
    returnHome: 'Home ki vellandi',
    contactCaregiver: 'Caregiver ni contact cheyandi',

    helpTitle: 'Caregiver Help',
    helpSubtitle: 'Meeru safe ga unnaru. Mee caregiver details ikkada unnayi.',
    helpRecorded: 'Mee caregiver ki help note save ayyindi.',
    helpNotRecorded: 'Online note save avaledu. Kindha unna contact details use cheyandi.',
    helpCallLabel: 'Call',
    helpNoContactConfigured: 'Caregiver phone number inka add cheyaledu.',
    close: 'Close',

    greetingHello: 'Hello',
    greetingPrompt: 'Meeru em cheyali anukuntunnaru?',
    hideOrientation: 'Date hide cheyandi',
    showOrientation: 'Date chupinchandi',
    myMemoriesTitle: 'My Memories',
    myMemoriesDesc: 'Photos, stories mariyu videos.',
    openMemories: 'Memories chudandi',
    letsTalkTitle: "Let's Talk",
    letsTalkDesc: 'Mee companion tho maatladandi.',
    startTalking: 'Maatladadam start cheyandi',
    myFamilyTitle: 'My Family',
    myFamilyDesc: 'Family photos mariyu parichayalu.',
    openFamily: 'Family Album open cheyandi',
    guidedJourneyTitle: 'Guided Memory Journey',
    guidedJourneyDesc: 'Okkokka memory prashantanga chudandi.',
    startJourney: 'Journey start cheyandi',

    memoryCount: 'Memory',
    previousMemory: 'Previous memory',
    nextMemory: 'Next memory',
    listenToStory: 'Ee story vinandi',
    pauseNarration: 'Pause cheyandi',
    listenAgain: 'Malli vinandi',
    watchMemoryVideo: 'Memory video chudandi',
    memoryVideosTitle: 'My Memory Videos',
    originalLanguageNote: 'Mee family share chesina original language lo chupinchabadindi.',
    noPhotoPlaceholder: 'Family memory story',
    loadingMemories: 'Mee memories ready chestunnamu.',
    noMemoriesTitle: 'Memories ready ayyaka ikkada kanipistayi.',
    noMemoriesDesc: 'Mee caregiver photos mariyu stories add cheyagalaru.',

    play: 'Play',
    pause: 'Pause',
    replay: 'Replay',
    mute: 'Mute',
    unmute: 'Unmute',
    volume: 'Volume',
    fullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    exitVideo: 'Exit video',
    stopPlayback: 'Stop',
    aiVideoDisclosure: 'Family photos nundi create chesina recreated video.',
    originalVideoBadge: 'Original family recording',
    slideshowVideoBadge: 'Photo memory slideshow',
    videoErrorTitle: 'Ee video play avaledu.',
    videoErrorDesc: 'Malli try cheyandi leda memories ki vellandi.',
    backToMemories: 'Memories ki vellandi',

    familyAlbumTitle: 'My Family',
    familyAlbumSubtitle: 'Mimmalni preminche vallu.',
    listen: 'Vinandi',
    listenIntroduction: 'Introduction vinandi',
    sharedMemories: 'Shared memories',
    noFamilyTitle: 'Family profiles ready ayyaka ikkada kanipistayi.',
    noFamilyDesc: 'Mee caregiver family photos add cheyagalaru.',
    backToFamily: 'My Family ki vellandi',
    todaysCelebrationsTitle: 'Eeroju Celebrations',
    upcomingCelebrationsTitle: 'Upcoming Celebrations',
    playFamilyMessage: 'Play Family Message',
    pauseFamilyMessage: 'Pause Message',
    hearAnnouncement: 'Announcement Vinandi',
    inDaysLabel: '{days} days lo',
    tomorrowLabel: 'Repu',
    listenToMessage: 'Message Vinandi',
    videoCall: 'Video Call',
    callUnavailable: 'Video call available ledu',
    callStateCalling: 'Calling...',
    callStateRinging: 'Ringing...',
    callStateConnected: 'Connected',
    callStateDeclined: 'Ippudu answer cheyalekapoyaru',
    callStateUnavailable: 'Ippudu available leru',
    callStateEnded: 'Call Mugisindi',
    callStateFailed: 'Connection fail aindi. Malli try cheyandi.',
    endCall: 'Call Aapandi',
    muteMic: 'Mute',
    unmuteMic: 'Unmute',
    turnOffCamera: 'Camera Off',
    turnOnCamera: 'Camera On',
    cameraPermissionHint: 'Mee family mimmalni chudadaniki camera & mic permission ivvandi.',
    cameraPermissionDenied: 'Camera leda mic permission ivvaledu. Browser settings check cheyandi.',

    journeyTitle: 'Guided Memory Journey',
    journeyStep: 'Step',
    continueLabel: 'Continue',
    skipLabel: 'Skip',
    journeyCompleteTitle: 'Ee journey complete ayyindi.',
    journeyCompleteDesc: 'Meeru home ki vellachu leda rest teesukovachu.',

    talkWithMemora: 'Talk with Memora',
    voiceSubtitle: 'Mee pace lo maatladandi, leda kindha type cheyandi.',
    orbIdle: 'Maatladataniki ready',
    orbRequestingPermission: 'Microphone permission kosam waiting',
    orbListening: 'Nenu vintunnanu',
    orbProcessing: 'Oka nimisham',
    orbSpeaking: 'Memora maatladutondi',
    orbPaused: 'Conversation paused',
    orbError: 'Malli try cheddam',
    orbOffline: 'Connection unavailable',
    tapToSpeak: 'Maatladataniki tap cheyandi',
    stopListening: 'Listening aapandi',
    cancelSpeech: 'Cancel',
    replayResponse: 'Malli vinandi',
    speakSlowly: 'Slow ga maatladandi',
    normalSpeed: 'Normal speed',
    resumeConversation: 'Resume',
    endConversation: 'End conversation',
    muteAudio: 'Mute voice',
    unmuteAudio: 'Unmute voice',
    typePlaceholder: 'Leda ikkada type cheyandi...',
    send: 'Send',
    suggestionsLabel: 'Maatladataniki ideas',
    suggestionFamily: 'Naa family gurinchi cheppandi',
    suggestionMemory: 'Oka memory chupinchandi',
    suggestionStory: 'Oka manchi story cheppandi',
    micDeniedTitle: 'Microphone access off lo undi.',
    micDeniedDesc: 'Browser settings lo microphone allow cheyandi leda kindha type cheyandi.',
    transcriptToggle: 'Conversation transcript',
    youLabel: 'Meeru',
    memoraLabel: 'Memora',

    connectionErrorTitle: 'Ippudu connect avalekapoyamu.',
    connectionErrorDesc: 'Connection check chesi malli try cheyandi.',
    tryAgain: 'Try Again',
    sessionAuthError: 'Ee memory space ki caregiver link leda sign-in kavali.',
    caregiverSignIn: 'Caregiver Sign In',
    patientDashboardTitle: 'Memora AI — Patient Space',
    patientDashboardDesc: 'Memory space open cheyadaniki caregiver ga sign in cheyandi.',
    noPatientProfileTitle: 'Patient Profile Inka Ledu',
    noPatientProfileDesc: 'Munduga patient profile create cheyandi.',
    createPatientProfile: 'Create Patient Profile',
    openingSpace: 'Mee memory space open chestunnamu...',

    voiceNavPrompt: 'Photos, messages leda videos chudataniki adagandi',
    voiceNavSpeakBtn: 'Speak command',
    voiceNavListening: 'Mee command vintunnanu...',
    voiceNavProcessing: 'Aa memory vetukutunnamu...',
    voiceNavTypePlaceholder: 'Adagandi: Show photos with my daughter...',
    voiceNavQuickFamily: 'Family photos',
    voiceNavQuickWedding: 'Wedding memories',
    voiceNavQuickVideo: 'Play memory video',
    voiceNavClarifyTitle: 'Oka choice select cheyandi',
    voiceNavShowingFiltered: 'Selected memories',
    voiceNavShowAll: 'Show all memories',
    voiceNavGoBack: 'Go back',
    voiceNavDismiss: 'Dismiss',
    voiceNavHeardLabel: 'Heard',
  },
};

export function formatPatientDate(language: PatientLanguage, date = new Date()): string {
  const locale = language === 'te' ? 'te-IN' : 'en-IN';
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}
