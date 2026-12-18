import { useAppContext } from '../../../app/providers';
import type { ApiPatient } from '../../../types';
import { useAuth } from '../../auth/useAuth';
import { usePatientsQuery } from './usePatients';

export type ActivePatientStatus = 'unauthenticated' | 'loading' | 'empty' | 'ready';

export interface ActivePatientResolution {
  activePatientId: string | null;
  activePatient: ApiPatient | null;
  status: ActivePatientStatus;
}

/**
 * Resolve the active backend patient ID strictly from authenticated API patients.
 * Never returns sample/placeholder IDs (e.g. 'pat-1') for backend calls.
 */
export function resolveActivePatient({
  isAuthenticated,
  patients,
  patientsLoading,
  selectedPatientId,
}: {
  isAuthenticated: boolean;
  patients: ApiPatient[] | undefined;
  patientsLoading: boolean;
  selectedPatientId: string | null | undefined;
}): ActivePatientResolution {
  if (!isAuthenticated) {
    return { activePatientId: null, activePatient: null, status: 'unauthenticated' };
  }

  if (patientsLoading) {
    return { activePatientId: null, activePatient: null, status: 'loading' };
  }

  if (!patients || patients.length === 0) {
    return { activePatientId: null, activePatient: null, status: 'empty' };
  }

  const matched = patients.find((p) => p.id === selectedPatientId) ?? patients[0];
  return {
    activePatientId: matched.id,
    activePatient: matched,
    status: 'ready',
  };
}

export function useActivePatient(): ActivePatientResolution & {
  patients: ApiPatient[] | undefined;
  patientsError: Error | null;
  refetchPatients: () => Promise<unknown>;
  setSelectedPatientId: (id: string) => void;
} {
  const { user } = useAuth();
  const { selectedPatientId, setSelectedPatientId } = useAppContext();
  const { data: apiPatients, isLoading, error, refetch } = usePatientsQuery();

  const resolution = resolveActivePatient({
    isAuthenticated: Boolean(user),
    patients: apiPatients,
    patientsLoading: Boolean(user) && isLoading,
    selectedPatientId,
  });

  return {
    ...resolution,
    patients: apiPatients,
    patientsError: (error as Error | null) ?? null,
    refetchPatients: refetch,
    setSelectedPatientId,
  };
}
