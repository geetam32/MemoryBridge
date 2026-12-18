import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  patientTranslations,
  type PatientTranslationSet,
} from '../../lib/i18n/patientTranslations';
import { apiRequest } from '../../lib/api/client';
import type {
  AccessibilityPreferences,
  PatientLanguage,
  VoiceNavigationAction,
  VoiceNavigationContext,
  VoiceNavigationResult,
} from '../../types';

export type VoiceActionHandler = (
  action: VoiceNavigationAction,
  result: VoiceNavigationResult,
) => boolean;

export function withSessionToken(route: string, token?: string): string {
  if (!token) return route;
  const sep = route.includes('?') ? '&' : '?';
  return `${route}${sep}token=${encodeURIComponent(token)}`;
}

interface PatientSessionContextValue {
  language: PatientLanguage;
  setLanguage: (lang: PatientLanguage) => void;
  t: PatientTranslationSet;
  preferences: AccessibilityPreferences;
  setPreferences: (prefs: AccessibilityPreferences) => void;
  paused: boolean;
  activateBreak: () => void;
  resumeFromBreak: () => void;
  helpOpen: boolean;
  openHelp: () => void;
  closeHelp: () => void;
  registerCleanup: (id: string, fn: () => void) => () => void;
  stopAllMedia: () => void;
  stopAndExit: (opts?: { sessionId?: string; token?: string; completeSession?: boolean }) => Promise<void>;
  showOrientation: boolean;
  toggleOrientation: () => void;
  sessionId?: string;
  token?: string;
  setSessionMeta: (meta: { sessionId?: string; token?: string }) => void;
  voiceContext: VoiceNavigationContext;
  setVoiceContext: (patch: Partial<VoiceNavigationContext>) => void;
  lastVoiceResult: VoiceNavigationResult | null;
  setLastVoiceResult: (result: VoiceNavigationResult | null) => void;
  registerVoiceActionHandler: (fn: VoiceActionHandler) => () => void;
  executeVoiceResult: (result: VoiceNavigationResult) => void;
}

const defaultPrefs: AccessibilityPreferences = {
  large_text: false,
  high_contrast: false,
  reduced_motion: false,
  notes: '',
  interface_mode: 'independent',
  text_scale: 'normal',
  speech_speed: 'normal',
  show_orientation: true,
  enable_family_album: true,
  enable_guided_journey: true,
  enable_suggestions: true,
  enable_narration: true,
  assisted_activity: 'memories',
};

const PatientContext = createContext<PatientSessionContextValue | null>(null);

export function PatientProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [language, setLanguageState] = useState<PatientLanguage>('en');
  const [preferences, setPreferencesState] = useState<AccessibilityPreferences>(defaultPrefs);
  const [paused, setPaused] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [showOrientation, setShowOrientation] = useState(true);
  const [sessionMeta, setSessionMetaState] = useState<{ sessionId?: string; token?: string }>({});
  const [voiceContext, setVoiceContextState] = useState<VoiceNavigationContext>({
    current_route: 'home',
  });
  const [lastVoiceResult, setLastVoiceResult] = useState<VoiceNavigationResult | null>(null);

  const cleanupRegistryRef = useRef<Map<string, () => void>>(new Map());
  const voiceActionHandlerRef = useRef<VoiceActionHandler | null>(null);

  const registerCleanup = useCallback((id: string, fn: () => void) => {
    cleanupRegistryRef.current.set(id, fn);
    return () => {
      cleanupRegistryRef.current.delete(id);
    };
  }, []);

  const stopAllMedia = useCallback(() => {
    cleanupRegistryRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore cleanup errors during emergency/break stop
      }
    });
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, []);

  const activateBreak = useCallback(() => {
    stopAllMedia();
    setPaused(true);
  }, [stopAllMedia]);

  const resumeFromBreak = useCallback(() => {
    setPaused(false);
  }, []);

  const openHelp = useCallback(() => {
    setHelpOpen(true);
  }, []);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
  }, []);

  const setLanguage = useCallback((lang: PatientLanguage) => {
    setLanguageState(lang);
  }, []);

  const setPreferences = useCallback((prefs: AccessibilityPreferences) => {
    setPreferencesState({ ...defaultPrefs, ...prefs });
    if (typeof prefs.show_orientation === 'boolean') {
      setShowOrientation(prefs.show_orientation);
    }
  }, []);

  const toggleOrientation = useCallback(() => {
    setShowOrientation((prev) => !prev);
  }, []);

  const setSessionMeta = useCallback((meta: { sessionId?: string; token?: string }) => {
    setSessionMetaState(meta);
  }, []);

  const setVoiceContext = useCallback((patch: Partial<VoiceNavigationContext>) => {
    setVoiceContextState((prev) => {
      const next = { ...prev, ...patch };
      if (
        prev.current_route === next.current_route &&
        prev.active_memory_id === next.active_memory_id &&
        prev.active_family_member_id === next.active_family_member_id &&
        prev.active_video_id === next.active_video_id &&
        prev.active_filter_category === next.active_filter_category &&
        prev.active_filter_person === next.active_filter_person &&
        prev.active_filter_topic === next.active_filter_topic &&
        prev.slide_index === next.slide_index &&
        prev.memory_index === next.memory_index
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const registerVoiceActionHandler = useCallback((fn: VoiceActionHandler) => {
    voiceActionHandlerRef.current = fn;
    return () => {
      if (voiceActionHandlerRef.current === fn) {
        voiceActionHandlerRef.current = null;
      }
    };
  }, []);

  const executeVoiceResult = useCallback(
    (result: VoiceNavigationResult) => {
      setLastVoiceResult(result);
      const { action } = result;
      if (result.status !== 'executed') {
        if (action.route) {
          navigate(withSessionToken(action.route, sessionMeta.token));
        }
        return;
      }

      if (action.action_type === 'stop') {
        stopAllMedia();
      }

      const handled = voiceActionHandlerRef.current?.(action, result) ?? false;
      if (handled) return;

      if (action.route) {
        navigate(withSessionToken(action.route, sessionMeta.token));
        return;
      }

      if (action.action_type === 'go_back' && sessionMeta.sessionId) {
        navigate(withSessionToken(`/experience/${sessionMeta.sessionId}`, sessionMeta.token));
      }
    },
    [navigate, sessionMeta.sessionId, sessionMeta.token, stopAllMedia],
  );

  const stopAndExit = useCallback(
    async (opts?: { sessionId?: string; token?: string; completeSession?: boolean }) => {
      stopAllMedia();
      setPaused(false);
      setHelpOpen(false);
      setLastVoiceResult(null);
      const sid = opts?.sessionId || sessionMeta.sessionId;
      const tok = opts?.token ?? sessionMeta.token ?? '';
      if (sid && opts?.completeSession) {
        const qs = tok ? `?token=${encodeURIComponent(tok)}` : '';
        try {
          await apiRequest(`/api/v1/sessions/${sid}${qs}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'completed' }),
          });
        } catch {
          // Non-blocking: still exit cleanly
        }
      }
      navigate('/', { replace: true });
    },
    [navigate, sessionMeta.sessionId, sessionMeta.token, stopAllMedia],
  );

  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, [stopAllMedia]);

  return (
    <PatientContext.Provider
      value={{
        language,
        setLanguage,
        t: patientTranslations[language],
        preferences,
        setPreferences,
        paused,
        activateBreak,
        resumeFromBreak,
        helpOpen,
        openHelp,
        closeHelp,
        registerCleanup,
        stopAllMedia,
        stopAndExit,
        showOrientation,
        toggleOrientation,
        sessionId: sessionMeta.sessionId,
        token: sessionMeta.token,
        setSessionMeta,
        voiceContext,
        setVoiceContext,
        lastVoiceResult,
        setLastVoiceResult,
        registerVoiceActionHandler,
        executeVoiceResult,
      }}
    >
      {children}
    </PatientContext.Provider>
  );
}

export function usePatientContext() {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error('usePatientContext must be used inside PatientProvider');
  return ctx;
}
