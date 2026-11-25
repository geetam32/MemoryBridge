import { createClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '../../app/config';

const isConfigured = Boolean(APP_CONFIG.SUPABASE_URL && APP_CONFIG.SUPABASE_ANON_KEY);

/**
 * Public Supabase client using only VITE_ public environment variables.
 * Never store service-role keys or secrets in frontend code.
 */
export const supabase = createClient(
  APP_CONFIG.SUPABASE_URL || 'https://placeholder.supabase.co',
  APP_CONFIG.SUPABASE_ANON_KEY || 'public-anon-placeholder',
);

export const supabaseConfig = {
  isConfigured,
};
