import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { SAMPLE_MEMORIES, SAMPLE_PATIENTS } from '../data/sampleData';
import { AuthProvider } from '../features/auth/AuthProvider';
import { translations } from '../lib/i18n/translations';
import type { Language, MemoryItem, PatientProfile } from '../types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof translations)['en'];
  patients: PatientProfile[];
  selectedPatientId: string;
  setSelectedPatientId: (id: string) => void;
  selectedPatient: PatientProfile;
  memories: MemoryItem[];
  updateMemoryStatus: (
    memoryId: string,
    status: 'approved' | 'rejected',
    edits?: Partial<Pick<MemoryItem, 'title' | 'caption' | 'category'>>,
  ) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('en');
  const [patients] = useState<PatientProfile[]>(SAMPLE_PATIENTS);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(SAMPLE_PATIENTS[0].id);
  const [memories, setMemories] = useState<MemoryItem[]>(SAMPLE_MEMORIES);

  const selectedPatient = patients.find((p) => p.id === selectedPatientId) || patients[0];

  const updateMemoryStatus: AppContextValue['updateMemoryStatus'] = (
    memoryId,
    status,
    edits,
  ) => {
    setMemories((prev) =>
      prev.map((m) =>
        m.id === memoryId
          ? {
              ...m,
              ...edits,
              approvalStatus: status,
              aiSuggested: status === 'approved' ? false : m.aiSuggested,
            }
          : m,
      ),
    );
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppContext.Provider
          value={{
            language,
            setLanguage,
            t: translations[language],
            patients,
            selectedPatientId,
            setSelectedPatientId,
            selectedPatient,
            memories,
            updateMemoryStatus,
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
