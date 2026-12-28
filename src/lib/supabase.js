import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
export const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let adminClientInstance = null;

/**
 * Cliente Supabase para el Panel Administrativo.
 * Usa exclusivamente la llave pública (VITE_SUPABASE_ANON_KEY).
 * Almacena la sesión únicamente en sessionStorage de la pestaña activa.
 */
export function getAdminSupabase() {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Faltan variables de entorno VITE_SUPABASE_URL y/o VITE_SUPABASE_ANON_KEY. Revisa tu archivo .env.'
    );
  }
  if (!adminClientInstance) {
    adminClientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
      },
    });
  }
  return adminClientInstance;
}

/**
 * Endpoint de la Edge Function para el registro público.
 */
export function getPublicRegistrationEndpoint() {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Configuración de Supabase incompleta. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.'
    );
  }
  const cleanUrl = supabaseUrl.replace(/\/+$/, '');
  return `${cleanUrl}/functions/v1/submit-public-registration`;
}
