import 'dotenv/config';

/**
 * Dedicated Backend Server Configuration
 * Strictly server-side only. Never imported by frontend / client bundles.
 */

export const ENV = {
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',

  // Server-only Supabase credentials (never exposed to browser or APK)
  SUPABASE_URL: (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim(),

  SUPABASE_SERVICE_KEY: (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim(),

  // Server-only Admin Session Secret & Initial Password
  ADMIN_SESSION_SECRET: (process.env.ADMIN_SESSION_SECRET || '').trim(),
  ADMIN_MASTER_PASSWORD: (process.env.ADMIN_MASTER_PASSWORD || '').trim() || 'admin123',
};
