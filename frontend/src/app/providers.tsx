import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AuthProvider } from '../features/auth/AuthProvider';
import { translations } from '../lib/i18n/translations';
import type { Language } from '../types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

export type CaregiverTheme = 'day' | 'night';

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof translations)['en'];
  selectedPatientId: string;
  setSelectedPatientId: (id: string) => void;
  caregiverTheme: CaregiverTheme;
  toggleCaregiverTheme: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('en');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [caregiverTheme, setCaregiverTheme] = useState<CaregiverTheme>(() => {
    try {
      return localStorage.getItem('memora-caregiver-theme') === 'night' ? 'night' : 'day';
    } catch {
      return 'day';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('memora-caregiver-theme', caregiverTheme);
    } catch {
      // ignore storage errors
    }
  }, [caregiverTheme]);

  const toggleCaregiverTheme = () => {
    setCaregiverTheme((prev) => (prev === 'day' ? 'night' : 'day'));
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppContext.Provider
          value={{
            language,
            setLanguage,
            t: translations[language],
            selectedPatientId,
            setSelectedPatientId,
            caregiverTheme,
            toggleCaregiverTheme,
          }}
        >
          {children}
        </AppContext.Provider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProviders');
  return ctx;
}
