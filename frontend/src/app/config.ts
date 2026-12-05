/**
 * Central application configuration.
 */
export const APP_CONFIG = {
  BRAND_NAME: 'Memora AI',
  BRAND_TAGLINE: 'Every Memory Matters.',
  TEAM_NAME: 'Spirit',
  IS_TEMPORARY_NAME: false,
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
} as const;
