import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../lib/api/client';
import type { ApiPatient, PatientCreateInput, PatientUpdateInput } from '../../../types';
import { useAuth } from '../../auth/useAuth';

export const PATIENTS_QUERY_KEY = ['patients'] as const;

export function usePatientsQuery() {
  const { user } = useAuth();

  return useQuery({
    queryKey: PATIENTS_QUERY_KEY,
    queryFn: () => apiRequest<ApiPatient[]>('/api/v1/patients'),
    enabled: Boolean(user),
  });
}

export function useCreatePatientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: PatientCreateInput) =>
      apiRequest<ApiPatient>('/api/v1/patients', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData<ApiPatient[]>(PATIENTS_QUERY_KEY, (prev) =>
        prev ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated],
      );
      await queryClient.invalidateQueries({ queryKey: PATIENTS_QUERY_KEY });
    },
  });
}

export function useUpdatePatientMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: PatientUpdateInput }) =>
      apiRequest<ApiPatient>(`/api/v1/patients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData<ApiPatient[]>(PATIENTS_QUERY_KEY, (prev) =>
        prev ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated],
      );
      await queryClient.invalidateQueries({ queryKey: PATIENTS_QUERY_KEY });
    },
  });
}
