/**
 * Central application configuration.
 * Change BRAND_NAME here to rename the platform everywhere in the frontend.
 */
export const APP_CONFIG = {
  BRAND_NAME: 'MemoryBridge',
  IS_TEMPORARY_NAME: true,
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
} as const;
