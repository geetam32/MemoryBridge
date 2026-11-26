import type { Session, User } from '@supabase/supabase-js';
import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiRequest } from '../../lib/api/client';
import { supabase } from '../../lib/supabase/client';
import type { CaregiverProfile } from '../../types';

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  caregiver: CaregiverProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [caregiver, setCaregiver] = useState<CaregiverProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const currentCaregiverIdRef = useRef<string | null>(null);

  const fetchProfile = useCallback(async () => {
    try {
      const profile = await apiRequest<CaregiverProfile>('/api/v1/me');
      setCaregiver(profile);
      currentCaregiverIdRef.current = profile.id;
    } catch (err) {
      // Non-fatal: if backend is temporarily unreachable or token expired (which apiRequest handles),
      // log warning without hanging the loading state
      console.warn('Could not fetch caregiver profile from /api/v1/me:', err);
      setCaregiver(null);
      currentCaregiverIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const initialSession = data.session ?? null;
        setSession(initialSession);

        if (initialSession?.access_token) {
          await fetchProfile();
        } else {
          setCaregiver(null);
          currentCaregiverIdRef.current = null;
        }
        if (active) {
          setLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Error reading Supabase session:', err);
        if (active) {
          setLoading(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);

      if (!nextSession) {
        setCaregiver(null);
        currentCaregiverIdRef.current = null;
        setLoading(false);
        return;
      }

      // Avoid redundant /api/v1/me calls if caregiver is already loaded for this user (e.g., on TOKEN_REFRESHED)
      if (currentCaregiverIdRef.current !== nextSession.user.id) {
        await fetchProfile();
      }
      if (active) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
      },
    });
    if (error) throw error;
    return { needsEmailConfirmation: !data.session };
  };

  const signOut = async () => {
    setCaregiver(null);
    currentCaregiverIdRef.current = null;
    setSession(null);
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        caregiver,
        loading,
        signIn,
        signUp,
        signOut,
        refreshProfile: fetchProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
