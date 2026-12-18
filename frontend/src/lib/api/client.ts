import { APP_CONFIG } from '../../app/config';
import { supabase } from '../supabase/client';

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    request_id?: string;
  };
}

export class ApiError extends Error {
  status: number;
  code: string;
  requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/**
 * Typed fetch wrapper that attaches the current Supabase Bearer token,
 * parses the standard MemoryBridge error envelope, and signs out on 401.
 */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const {
    data: { session: currentSession },
  } = await supabase.auth.getSession();

  let session = currentSession;
  if (
    session?.expires_at &&
    session.expires_at * 1000 - Date.now() < 30_000 &&
    !(init.headers as Record<string, string> | undefined)?.['X-Session-Token']
  ) {
    const refreshed = await supabase.auth.refreshSession().catch(() => null);
    if (refreshed?.data?.session) {
      session = refreshed.data.session;
    }
  }

  const headers: Record<string, string> = {
    ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init.headers as Record<string, string> | undefined),
  };

  if (session?.access_token && !headers.Authorization) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  let response = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 401 && !headers['X-Session-Token']) {
    const refreshed = await supabase.auth.refreshSession().catch(() => null);
    if (refreshed?.data?.session?.access_token) {
      headers.Authorization = `Bearer ${refreshed.data.session.access_token}`;
      response = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, {
        ...init,
        headers,
      });
    }
    if (response.status === 401) {
      await supabase.auth.signOut();
    }
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorPayload;
    throw new ApiError(
      response.status,
      body.error?.code || 'REQUEST_FAILED',
      body.error?.message || `Request failed (${response.status})`,
      body.error?.request_id,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}
