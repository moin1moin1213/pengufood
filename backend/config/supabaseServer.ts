import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ENV } from './env.ts';

/**
 * Server-Side Isolated Supabase Database Connection
 * Uses server environment credentials exclusively.
 * Zero keys or tokens are ever transmitted to the client.
 */

export const serverSupabase: SupabaseClient | null =
  ENV.SUPABASE_URL && ENV.SUPABASE_SERVICE_KEY
    ? createClient(ENV.SUPABASE_URL, ENV.SUPABASE_SERVICE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

export const ALLOWED_TABLES = new Set([
  'site_settings',
  'locations',
  'delivery_areas',
  'categories',
  'restaurants',
  'foods',
  'riders',
  'rider_locations',
  'promotions',
  'campaigns',
  'delivery_rules',
  'delivery_settings',
  'orders',
  'order_items',
  'profiles',
  'restaurant_reviews',
  'custom_notifications',
  'restaurant_payouts',
  'rider_payouts',
]);

// Tables that ONLY a verified Admin session token can modify (insert/update/upsert/delete)
export const ADMIN_WRITE_ONLY_TABLES = new Set([
  'site_settings',
  'locations',
  'delivery_areas',
  'categories',
  'restaurants',
  'foods',
  'riders',
  'promotions',
  'campaigns',
  'delivery_rules',
  'delivery_settings',
]);

/**
 * Strips any sensitive password hashes or internal secret columns before sending data to frontend
 */
export function stripSensitiveFields(data: any): any {
  if (!data) return data;
  if (Array.isArray(data)) {
    return data.map((row) => stripSensitiveFields(row));
  }
  if (typeof data === 'object') {
    const copy = { ...data };
    delete copy.admin_password_hash;
    delete copy.password_hash;
    delete copy.password_verifier;
    return copy;
  }
  return data;
}
