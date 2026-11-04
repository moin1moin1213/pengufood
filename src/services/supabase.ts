import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_CONFIG_KEY = 'pengufood_supabase_config';

// 1. Read environment variables from .env via Vite import.meta.env
const envSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const envSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

// 2. Initialize and export Supabase client directly using environment variables
export const supabase: SupabaseClient | null =
  envSupabaseUrl && envSupabaseAnonKey
    ? createClient(envSupabaseUrl, envSupabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  isCustom: boolean;
}

export function getSupabaseConfig(): SupabaseConfig {
  if (typeof window === 'undefined') {
    return {
      url: envSupabaseUrl,
      anonKey: envSupabaseAnonKey,
      isCustom: false,
    };
  }

  try {
    const saved = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.url && parsed.anonKey) {
        return {
          url: parsed.url,
          anonKey: parsed.anonKey,
          isCustom: true,
        };
      }
    }
  } catch {
    // fallback
  }

  return {
    url: envSupabaseUrl,
    anonKey: envSupabaseAnonKey,
    isCustom: false,
  };
}

let customSupabaseInstance: SupabaseClient | null = null;

export function saveSupabaseConfig(url: string, anonKey: string): void {
  if (typeof window === 'undefined') return;
  if (!url || !anonKey) {
    localStorage.removeItem(SUPABASE_CONFIG_KEY);
    customSupabaseInstance = null;
  } else {
    localStorage.setItem(
      SUPABASE_CONFIG_KEY,
      JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() })
    );
    try {
      customSupabaseInstance = createClient(url.trim(), anonKey.trim(), {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      });
    } catch {
      customSupabaseInstance = null;
    }
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  // If static instance from .env exists, use it
  if (supabase) return supabase;

  // Otherwise check if a custom instance is saved in localStorage
  if (customSupabaseInstance) return customSupabaseInstance;

  const config = getSupabaseConfig();
  if (config.url && config.anonKey) {
    try {
      customSupabaseInstance = createClient(config.url, config.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      });
      return customSupabaseInstance;
    } catch (e) {
      console.warn('Failed to initialize Supabase client:', e);
      return null;
    }
  }

  return null;
}

export function isSupabaseConnected(): boolean {
  if (supabase) return true;
  const config = getSupabaseConfig();
  return Boolean(config.url && config.anonKey);
}

export async function testSupabaseConnection(
  url: string,
  anonKey: string
): Promise<{ success: boolean; message: string }> {
  try {
    if (!url.startsWith('https://')) {
      return { success: false, message: 'Supabase URL must start with https://' };
    }
    const client = createClient(url, anonKey);
    // Ping site_settings or check database connection
    const { error } = await client.from('site_settings').select('id').limit(1);
    if (error && error.code !== 'PGRST116') {
      if (error.message.includes('relation "public.site_settings" does not exist')) {
        return {
          success: true,
          message: 'Connected to Supabase! Note: Please run the SQL schema migration in Supabase SQL Editor.',
        };
      }
      return { success: false, message: error.message };
    }
    return { success: true, message: 'Successfully connected and verified Supabase database!' };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown network error';
    return { success: false, message: errorMsg };
  }
}

export async function uploadImageToSupabase(
  file: File,
  bucketName = 'pengufood'
): Promise<{ success: boolean; url?: string; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Supabase client is not connected' };
  }

  try {
    const fileExt = file.name.split('.').pop() || 'jpg';
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${fileExt}`;
    const filePath = `public/${fileName}`;

    const { error: uploadError } = await client.storage
      .from(bucketName)
      .upload(filePath, file, { upsert: true, contentType: file.type });

    if (uploadError) {
      return { success: false, error: uploadError.message };
    }

    const { data } = client.storage.from(bucketName).getPublicUrl(filePath);
    return { success: true, url: data.publicUrl };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Upload failed' };
  }
}
