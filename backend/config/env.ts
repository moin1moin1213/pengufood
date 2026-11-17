import 'dotenv/config';

/**
 * Dedicated Backend Server Configuration
 * Strictly server-side only. Never imported by frontend / client bundles.
 */

function resolveZiniPayProductionBaseUrl(rawUrl?: string): string {
  const cleaned = (rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/v1$/i, '');
  if (!cleaned || /sandbox|test/i.test(cleaned) || !/^https:\/\//i.test(cleaned)) {
    return 'https://api.zinipay.com';
  }
  return cleaned;
}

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

  // RTCOM SMS Gateway Credentials (https://api.rtcom.xyz/onetomany)
  RTCOM_ACODE: (process.env.RTCOM_ACODE || '30000562').trim(),
  RTCOM_API_KEY: (
    process.env.RTCOM_API_KEY || '3d61d3b0d1aa1ae67c853d82ac3d497c830884ca'
  ).trim(),
  RTCOM_SENDER_ID: (process.env.RTCOM_SENDER_ID || '8809648906860').trim(),

  // ZiniPay Production Payment Gateway Credentials (Strictly Server-Only)
  ZINIPAY_ENV: 'production' as const,
  ZINIPAY_API_KEY: (
    process.env.ZINIPAY_API_KEY ||
    process.env.ZINI_API_KEY ||
    process.env.ZINIPAY_LIVE_API_KEY ||
    process.env.ZINIPAY_PRODUCTION_API_KEY ||
    ''
  ).trim(),
  ZINIPAY_BASE_URL: resolveZiniPayProductionBaseUrl(process.env.ZINIPAY_BASE_URL),
  ZINIPAY_BRAND_ID: (process.env.ZINIPAY_BRAND_ID || '').trim(),
  ZINIPAY_WEBHOOK_SECRET: (process.env.ZINIPAY_WEBHOOK_SECRET || '').trim(),
};

