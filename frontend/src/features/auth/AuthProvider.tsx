import type { Session, User } from '@supabase/supabase-js';
import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiRequest } from '../../lib/api/client';
import { supabase, supabaseConfig } from '../../lib/supabase/client';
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
        } else if (
          import.meta.env.DEV &&
          import.meta.env.VITE_DEV_AUTO_LOGIN_EMAIL &&
          import.meta.env.VITE_DEV_AUTO_LOGIN_PASSWORD &&
          sessionStorage.getItem('mb_manual_signout') !== '1'
        ) {
          const { data: autoData, error: autoErr } = await supabase.auth.signInWithPassword({
            email: String(import.meta.env.VITE_DEV_AUTO_LOGIN_EMAIL),
            password: String(import.meta.env.VITE_DEV_AUTO_LOGIN_PASSWORD),
          });
          if (!active) return;
          if (!autoErr && autoData.session) {
            setSession(autoData.session);
            await fetchProfile();
          } else {
            setCaregiver(null);
            currentCaregiverIdRef.current = null;
          }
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
    if (!supabaseConfig.isConfigured) {
      throw new Error('Authentication is not configured (missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY).');
    }
    sessionStorage.removeItem('mb_manual_signout');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    if (!supabaseConfig.isConfigured) {
      throw new Error('Authentication is not configured (missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY).');
    }
    await apiRequest('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        display_name: displayName,
      }),
    });
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { needsEmailConfirmation: false };
  };

  const signOut = async () => {
    sessionStorage.setItem('mb_manual_signout', '1');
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
