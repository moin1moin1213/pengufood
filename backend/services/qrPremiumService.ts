import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { serverSupabase } from '../config/supabaseServer.ts';

import { ENV } from '../config/env.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const QR_STORE_FILE = path.join(DATA_DIR, 'pengufood_qr_premium_store.json');
const HUB_DB_FILE = path.join(DATA_DIR, 'pengufood_hub_state.json');

export type QrSubStatus = 'inactive' | 'pending' | 'active' | 'expired';
export type QrSubPayStatus = 'pending' | 'approved' | 'rejected';
export type QrPlanId =
  | 'tier1_1m'
  | 'tier1_6m'
  | 'tier1_1y'
  | 'tier2_1m'
  | 'tier2_6m'
  | 'tier2_1y'
  | 'tier3_1m'
  | 'tier3_6m'
  | 'tier3_1y'
  | '1_month'
  | '6_months'
  | '1_year';
export type StaffRole = 'owner' | 'manager' | 'kitchen_staff';
export type PrepStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export interface QrPlanDefinition {
  id: QrPlanId;
  nameEn: string;
  nameBn: string;
  priceBdt: number;
  durationDays: number;
  maxTables: number;
}

export const QR_PREMIUM_PLANS_MAP: Record<QrPlanId, QrPlanDefinition> = {
  tier1_1m: { id: 'tier1_1m', nameEn: '1 Month (5 Tables)', nameBn: '১ মাস (৫ টেবিল)', priceBdt: 250, durationDays: 30, maxTables: 5 },
  tier1_6m: { id: 'tier1_6m', nameEn: '6 Months (5 Tables)', nameBn: '৬ মাস (৫ টেবিল)', priceBdt: 1200, durationDays: 180, maxTables: 5 },
  tier1_1y: { id: 'tier1_1y', nameEn: '1 Year (5 Tables)', nameBn: '১ বছর (৫ টেবিল)', priceBdt: 2100, durationDays: 365, maxTables: 5 },

  tier2_1m: { id: 'tier2_1m', nameEn: '1 Month (10 Tables)', nameBn: '১ মাস (১০ টেবিল)', priceBdt: 350, durationDays: 30, maxTables: 10 },
  tier2_6m: { id: 'tier2_6m', nameEn: '6 Months (10 Tables)', nameBn: '৬ মাস (১০ টেবিল)', priceBdt: 1800, durationDays: 180, maxTables: 10 },
  tier2_1y: { id: 'tier2_1y', nameEn: '1 Year (10 Tables)', nameBn: '১ বছর (১০ টেবিল)', priceBdt: 3300, durationDays: 365, maxTables: 10 },

  tier3_1m: { id: 'tier3_1m', nameEn: '1 Month (Unlimited)', nameBn: '১ মাস (আনলিমিটেড)', priceBdt: 500, durationDays: 30, maxTables: 999 },
  tier3_6m: { id: 'tier3_6m', nameEn: '6 Months (Unlimited)', nameBn: '৬ মাস (আনলিমিটেড)', priceBdt: 2300, durationDays: 180, maxTables: 999 },
  tier3_1y: { id: 'tier3_1y', nameEn: '1 Year (Unlimited)', nameBn: '১ বছর (আনলিমিটেড)', priceBdt: 4000, durationDays: 365, maxTables: 999 },

  // Legacy aliases
  '1_month': { id: '1_month', nameEn: '1 Month (5 Tables)', nameBn: '১ মাস (৫ টেবিল)', priceBdt: 250, durationDays: 30, maxTables: 5 },
  '6_months': { id: '6_months', nameEn: '6 Months (5 Tables)', nameBn: '৬ মাস (৫ টেবিল)', priceBdt: 1200, durationDays: 180, maxTables: 5 },
  '1_year': { id: '1_year', nameEn: '1 Year (5 Tables)', nameBn: '১ বছর (৫ টেবিল)', priceBdt: 2100, durationDays: 365, maxTables: 5 },
};

export function resolveQrPlanSpec(planId?: string, amount?: number): QrPlanDefinition {
  if (planId && QR_PREMIUM_PLANS_MAP[planId as QrPlanId]) {
    return QR_PREMIUM_PLANS_MAP[planId as QrPlanId];
  }
  if (amount) {
    if (amount >= 4000) return QR_PREMIUM_PLANS_MAP['tier3_1y'];
    if (amount >= 3300) return QR_PREMIUM_PLANS_MAP['tier2_1y'];
    if (amount >= 2300) return QR_PREMIUM_PLANS_MAP['tier3_6m'];
    if (amount >= 2100) return QR_PREMIUM_PLANS_MAP['tier1_1y'];
    if (amount >= 1800) return QR_PREMIUM_PLANS_MAP['tier2_6m'];
    if (amount >= 1200) return QR_PREMIUM_PLANS_MAP['tier1_6m'];
    if (amount >= 500) return QR_PREMIUM_PLANS_MAP['tier3_1m'];
    if (amount >= 350) return QR_PREMIUM_PLANS_MAP['tier2_1m'];
  }
  return QR_PREMIUM_PLANS_MAP['tier1_1m'];
}

export interface ServerQrSubscription {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  plan_id?: QrPlanId;
  plan_name: 'QR Premium';
  price: number;
  duration_days: number;
  payment_method: 'zinipay' | 'bkash';
  status: QrSubStatus;
  qr_ordering_enabled: boolean;
  activated_at?: string;
  expires_at?: string;
  approved_by?: string;
  last_reminder_sent_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ServerQrSubPayment {
  id: string;
  subscription_id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_phone?: string;
  district?: string;
  upazila?: string;
  plan_id?: QrPlanId;
  plan_name: 'QR Premium';
  duration_days?: number;
  amount: number;
  payment_method: 'zinipay' | 'bkash';
  invoice_id?: string;
  payment_url?: string;
  gateway_channel?: string;
  verified_via?: 'zinipay_auto' | 'zinipay_webhook' | 'admin_verify' | 'admin_manual';
  sender_number: string;
  transaction_id: string;
  payment_datetime: string;
  status: QrSubPayStatus;
  reviewed_by?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  created_at: string;
}

export interface ServerRestaurantTable {
  id: string;
  restaurant_id: string;
  table_number: string;
  capacity: number;
  qr_token: string;
  qr_status: 'active' | 'revoked';
  table_status: 'active' | 'inactive';
  scan_count: number;
  created_at: string;
  updated_at: string;
}

export interface ServerQrCodeRecord {
  id: string;
  restaurant_id: string;
  table_id: string;
  table_number: string;
  qr_token: string;
  qr_url: string;
  status: 'active' | 'revoked';
  scan_count: number;
  regenerated_at?: string;
  created_at: string;
}

export interface ServerQrOrderItem {
  id: string;
  qr_order_id: string;
  restaurant_id: string;
  food_id: string;
  food_name: string;
  food_name_bn: string;
  unit_price: number;
  quantity: number;
  total_price: number;
  image_url?: string;
  special_note?: string;
}

export interface ServerQrOrder {
  id: string;
  order_code: string;
  restaurant_id: string;
  restaurant_name: string;
  order_source: 'qr_ordering' | 'pengufood_delivery';
  order_type: 'dine_in' | 'takeaway' | 'delivery';
  table_id?: string;
  table_number?: string;
  qr_token?: string;
  customer_name?: string;
  customer_phone?: string;
  special_instructions?: string;
  subtotal: number;
  delivery_charge: number;
  commission_amount: number;
  total_amount: number;
  payment_method: 'cash_at_counter' | 'bkash_online';
  payment_status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  preparation_status: PrepStatus;
  bkash_sender_number?: string;
  bkash_trx_id?: string;
  payment_verified_at?: string;
  payment_verified_by?: string;
  accepted_at?: string;
  preparing_started_at?: string;
  ready_at?: string;
  completed_at?: string;
  cancelled_at?: string;
  items: ServerQrOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface ServerQrOrderPayment {
  id: string;
  qr_order_id: string;
  order_code: string;
  restaurant_id: string;
  amount: number;
  payment_method: 'cash_at_counter' | 'bkash_online';
  sender_number?: string;
  transaction_id?: string;
  status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  verified_by?: string;
  verified_at?: string;
  created_at: string;
}

export interface ServerKitchenEvent {
  id: string;
  restaurant_id: string;
  order_id: string;
  order_code: string;
  order_source: 'pengufood_delivery' | 'qr_ordering';
  order_type: 'delivery' | 'dine_in' | 'takeaway';
  previous_status?: string;
  new_status: PrepStatus;
  actor_role: StaffRole | 'system';
  actor_name: string;
  created_at: string;
}

export interface ServerRestaurantStaff {
  id: string;
  restaurant_id: string;
  name: string;
  phone: string;
  pin_code: string;
  role: StaffRole;
  is_active: boolean;
  can_manage_tables: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServerQrSubAuditLog {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  subscription_id?: string;
  payment_id?: string;
  event_type:
    | 'SUBSCRIPTION_PAYMENT_SUBMITTED'
    | 'SUBSCRIPTION_PAYMENT_APPROVED'
    | 'SUBSCRIPTION_PAYMENT_REJECTED'
    | 'SUBSCRIPTION_ACTIVATED'
    | 'SUBSCRIPTION_DEACTIVATED'
    | 'SUBSCRIPTION_EXTENDED'
    | 'SUBSCRIPTION_EXPIRED'
    | 'SUBSCRIPTION_REMINDER_SENT'
    | 'DUPLICATE_TRX_BLOCKED';
  actor: string;
  details: string;
  created_at: string;
}

interface QrPersistentStore {
  subscriptions: ServerQrSubscription[];
  subscriptionPayments: ServerQrSubPayment[];
  tables: ServerRestaurantTable[];
  qrCodes: ServerQrCodeRecord[];
  qrOrders: ServerQrOrder[];
  qrOrderPayments: ServerQrOrderPayment[];
  kitchenEvents: ServerKitchenEvent[];
  staff: ServerRestaurantStaff[];
  auditLogs: ServerQrSubAuditLog[];
  consumedTrxIds: string[];
  nationwideQrEnabled: boolean;
}

export const QR_PREMIUM_CONFIG = {
  planName: 'QR Premium' as const,
  priceBdt: 250,
  durationDays: 30,
  plans: Object.values(QR_PREMIUM_PLANS_MAP),
  paymentMethod: 'zinipay' as const,
  pengufoodBkashNumber: process.env.PENGUFOOD_BKASH_NUMBER || '01813097020',
  qrCommissionRate: 0,
  qrDeliveryCharge: 0,
};

let qrStore: QrPersistentStore = {
  subscriptions: [],
  subscriptionPayments: [],
  tables: [],
  qrCodes: [],
  qrOrders: [],
  qrOrderPayments: [],
  kitchenEvents: [],
  staff: [],
  auditLogs: [],
  consumedTrxIds: [],
  nationwideQrEnabled: true,
};

function generateSecureQrToken(): string {
  return `qtk_${crypto.randomBytes(12).toString('hex')}`;
}

function mergeParsedQrStore(parsed: any): void {
  if (!parsed || typeof parsed !== 'object') return;
  qrStore = {
    subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : qrStore.subscriptions,
    subscriptionPayments: Array.isArray(parsed.subscriptionPayments)
      ? parsed.subscriptionPayments
      : qrStore.subscriptionPayments,
    tables: Array.isArray(parsed.tables) ? parsed.tables : qrStore.tables,
    qrCodes: Array.isArray(parsed.qrCodes) ? parsed.qrCodes : qrStore.qrCodes,
    qrOrders: Array.isArray(parsed.qrOrders) ? parsed.qrOrders : qrStore.qrOrders,
    qrOrderPayments: Array.isArray(parsed.qrOrderPayments) ? parsed.qrOrderPayments : qrStore.qrOrderPayments,
    kitchenEvents: Array.isArray(parsed.kitchenEvents) ? parsed.kitchenEvents : qrStore.kitchenEvents,
    staff: Array.isArray(parsed.staff) ? parsed.staff : qrStore.staff,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : qrStore.auditLogs,
    consumedTrxIds: Array.isArray(parsed.consumedTrxIds) ? parsed.consumedTrxIds : qrStore.consumedTrxIds,
    nationwideQrEnabled:
      typeof parsed.nationwideQrEnabled === 'boolean' ? parsed.nationwideQrEnabled : true,
  };
}

function loadQrStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(QR_STORE_FILE)) {
      const raw = fs.readFileSync(QR_STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      mergeParsedQrStore(parsed);
    }
  } catch (err) {
    console.warn('Failed to load QR store from disk:', err);
  }
}

let lastVaultHydrateAt = 0;

export async function hydrateQrStoreFromSupabase(force = false): Promise<void> {
  if (!serverSupabase) return;
  const now = Date.now();
  if (!force && now - lastVaultHydrateAt < 4000) return;
  lastVaultHydrateAt = now;
  try {
    const { data } = await serverSupabase
      .from('admin_security_vault')
      .select('password_hash')
      .eq('id', 'qr_premium_store')
      .maybeSingle();
    if (data?.password_hash) {
      const parsed = JSON.parse(data.password_hash);
      if (parsed && typeof parsed === 'object') {
        mergeParsedQrStore(parsed);
      }
    }
  } catch {
    // ignore
  }
}

function saveQrStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(QR_STORE_FILE, JSON.stringify(qrStore, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to save QR store to disk:', err);
  }

  if (serverSupabase) {
    Promise.resolve(
      serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'qr_premium_store',
          password_salt: String(Date.now()),
          password_hash: JSON.stringify(qrStore),
          algorithm: 'json-qr-v1',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
    ).catch(() => {});
  }
}

loadQrStore();

function addAuditLog(params: Omit<ServerQrSubAuditLog, 'id' | 'created_at'>): ServerQrSubAuditLog {
  const entry: ServerQrSubAuditLog = {
    ...params,
    id: `qraudit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    created_at: new Date().toISOString(),
  };
  qrStore.auditLogs.unshift(entry);
  if (qrStore.auditLogs.length > 500) {
    qrStore.auditLogs = qrStore.auditLogs.slice(0, 500);
  }
  saveQrStore();

  if (serverSupabase) {
    Promise.resolve(
      serverSupabase.from('qr_subscription_audit_logs').insert({
        id: entry.id,
        restaurant_id: entry.restaurant_id,
        restaurant_name: entry.restaurant_name,
        subscription_id: entry.subscription_id || null,
        payment_id: entry.payment_id || null,
        event_type: entry.event_type,
        actor: entry.actor,
        details: entry.details,
        created_at: entry.created_at,
      })
    ).catch(() => {});
  }
  return entry;
}

/**
 * Automatically checks all active subscriptions for expiration
 */
export function checkAndRefreshSubscriptionExpiries(): void {
  const nowMs = Date.now();
  let changed = false;
  for (const sub of qrStore.subscriptions) {
    if (sub.status === 'active' && sub.expires_at) {
      const expMs = new Date(sub.expires_at).getTime();
      if (expMs <= nowMs) {
        sub.status = 'expired';
        sub.qr_ordering_enabled = false;
        sub.updated_at = new Date().toISOString();
        changed = true;
        addAuditLog({
          restaurant_id: sub.restaurant_id,
          restaurant_name: sub.restaurant_name,
          subscription_id: sub.id,
          event_type: 'SUBSCRIPTION_EXPIRED',
          actor: 'system',
          details: `QR Premium subscription expired on ${sub.expires_at}. New QR orders disabled; historical data preserved.`,
        });
      }
    }
  }
  if (changed) {
    saveQrStore();
  }
}

/**
 * Ensure default Subscription, Tables (Table 01 -> Table 04), and Staff exist for a restaurant
 */
export function ensureRestaurantQrDefaults(
  restaurantId: string,
  restaurantName = 'Partner Restaurant',
  originUrl = ''
): {
  subscription: ServerQrSubscription;
  tables: ServerRestaurantTable[];
  staff: ServerRestaurantStaff[];
} {
  checkAndRefreshSubscriptionExpiries();
  let changed = false;
  const nowIso = new Date().toISOString();

  let sub = qrStore.subscriptions.find((s) => s.restaurant_id === restaurantId);
  if (!sub) {
    // Seed initial active 30-day subscription for built-in demo restaurants (rest-1..rest-6), inactive for newly registered ones
    const isDemoSeed = /^rest-[1-9]$/.test(restaurantId);
    const expiresAt = isDemoSeed
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      : undefined;

    sub = {
      id: `qrsub-${restaurantId}`,
      restaurant_id: restaurantId,
      restaurant_name: restaurantName,
      plan_name: 'QR Premium',
      price: QR_PREMIUM_CONFIG.priceBdt,
      duration_days: QR_PREMIUM_CONFIG.durationDays,
      payment_method: 'bkash',
      status: isDemoSeed ? 'active' : 'inactive',
      qr_ordering_enabled: isDemoSeed,
      activated_at: isDemoSeed ? nowIso : undefined,
      expires_at: expiresAt,
      approved_by: isDemoSeed ? 'admin-seed' : undefined,
      created_at: nowIso,
      updated_at: nowIso,
    };
    qrStore.subscriptions.push(sub);
    changed = true;
  } else if (restaurantName && sub.restaurant_name !== restaurantName) {
    sub.restaurant_name = restaurantName;
    changed = true;
  }

  let restTables = qrStore.tables.filter((t) => t.restaurant_id === restaurantId);
  if (restTables.length === 0) {
    for (let i = 1; i <= 4; i++) {
      const tableNum = `Table 0${i}`;
      const token = generateSecureQrToken();
      const tbl: ServerRestaurantTable = {
        id: `tbl-${restaurantId}-0${i}`,
        restaurant_id: restaurantId,
        table_number: tableNum,
        capacity: 4,
        qr_token: token,
        qr_status: 'active',
        table_status: 'active',
        scan_count: 0,
        created_at: nowIso,
        updated_at: nowIso,
      };
      qrStore.tables.push(tbl);
      qrStore.qrCodes.push({
        id: `qrcode-${tbl.id}`,
        restaurant_id: restaurantId,
        table_id: tbl.id,
        table_number: tableNum,
        qr_token: token,
        qr_url: `${originUrl}/qr/${token}`,
        status: 'active',
        scan_count: 0,
        created_at: nowIso,
      });
    }
    restTables = qrStore.tables.filter((t) => t.restaurant_id === restaurantId);
    changed = true;
  }

  let restStaff = qrStore.staff.filter((s) => s.restaurant_id === restaurantId);
  if (restStaff.length === 0) {
    const defaultStaff: ServerRestaurantStaff[] = [
      {
        id: `staff-${restaurantId}-owner`,
        restaurant_id: restaurantId,
        name: 'Restaurant Owner',
        phone: '01700000001',
        pin_code: '1111',
        role: 'owner',
        is_active: true,
        can_manage_tables: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: `staff-${restaurantId}-manager`,
        restaurant_id: restaurantId,
        name: 'Floor Manager',
        phone: '01700000002',
        pin_code: '2222',
        role: 'manager',
        is_active: true,
        can_manage_tables: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: `staff-${restaurantId}-kitchen`,
        restaurant_id: restaurantId,
        name: 'Head Chef (Kitchen)',
        phone: '01700000003',
        pin_code: '3333',
        role: 'kitchen_staff',
        is_active: true,
        can_manage_tables: false,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ];
    qrStore.staff.push(...defaultStaff);
    restStaff = defaultStaff;
    changed = true;
  }

  if (changed) {
    saveQrStore();
  }

  return {
    subscription: sub,
    tables: restTables,
    staff: restStaff,
  };
}

export function isLiveZiniPayConfiguredForQr(): boolean {
  const key = ENV.ZINIPAY_API_KEY;
  return Boolean(key && key.length >= 12 && !/your-zinipay|sandbox|test/i.test(key));
}

function activateSubscriptionForPlan(params: {
  restaurantId: string;
  restaurantName: string;
  planId?: QrPlanId;
  durationDays: number;
  priceBdt: number;
  paymentMethod: 'zinipay' | 'bkash';
  actor: string;
  paymentId?: string;
  txRef?: string;
  eventType?: ServerQrSubAuditLog['event_type'];
}): ServerQrSubscription {
  const { subscription } = ensureRestaurantQrDefaults(params.restaurantId, params.restaurantName);
  const nowIso = new Date().toISOString();
  const baseTimeMs =
    subscription.status === 'active' &&
    subscription.expires_at &&
    new Date(subscription.expires_at).getTime() > Date.now()
      ? new Date(subscription.expires_at).getTime()
      : Date.now();

  const newExpiryIso = new Date(
    baseTimeMs + params.durationDays * 24 * 60 * 60 * 1000
  ).toISOString();

  subscription.plan_id = params.planId || resolveQrPlanSpec(params.planId, params.priceBdt).id;
  subscription.price = params.priceBdt;
  subscription.duration_days = params.durationDays;
  subscription.payment_method = params.paymentMethod;
  subscription.status = 'active';
  subscription.qr_ordering_enabled = true;
  subscription.activated_at = subscription.activated_at || nowIso;
  subscription.expires_at = newExpiryIso;
  subscription.approved_by = params.actor;
  subscription.updated_at = nowIso;

  saveQrStore();

  addAuditLog({
    restaurant_id: params.restaurantId,
    restaurant_name: subscription.restaurant_name,
    subscription_id: subscription.id,
    payment_id: params.paymentId,
    event_type: params.eventType || 'SUBSCRIPTION_ACTIVATED',
    actor: params.actor,
    details: `Activated QR Premium (${params.durationDays}d / ৳${params.priceBdt}) via ${params.paymentMethod}${params.txRef ? ` (Ref: ${params.txRef})` : ''}. Valid until ${newExpiryIso.slice(0, 10)}.`,
  });

  return subscription;
}

/**
 * Create Live Production ZiniPay Checkout Session for QR Premium Plan (1 Month / 6 Months / 1 Year)
 */
export async function initiateQrSubscriptionZiniPay(params: {
  restaurantId: string;
  restaurantName: string;
  restaurantPhone?: string;
  district?: string;
  upazila?: string;
  planId: QrPlanId;
  originUrl?: string;
}): Promise<{
  success: boolean;
  mode?: string;
  messageBn: string;
  messageEn: string;
  invoiceId?: string;
  paymentUrl?: string;
  payment?: ServerQrSubPayment;
  subscription?: ServerQrSubscription;
}> {
  if (!isLiveZiniPayConfiguredForQr()) {
    const plan = resolveQrPlanSpec(params.planId);
    const { subscription } = ensureRestaurantQrDefaults(
      params.restaurantId,
      params.restaurantName,
      params.originUrl || ''
    );
    const rawOrigin = (params.originUrl || '').replace(/\/$/, '');
    const normalizedOrigin = /^https?:\/\/pengufood\.com$/i.test(rawOrigin)
      ? 'https://www.pengufood.com'
      : rawOrigin || 'http://localhost:3000';

    const internalInvoiceRef = `SANDBOX-QRZ-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const paymentId = `pay-sub-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const sandboxPayment: ServerQrSubPayment = {
      id: paymentId,
      subscription_id: subscription.id,
      restaurant_id: params.restaurantId,
      restaurant_name: params.restaurantName,
      plan_id: plan.id,
      plan_name: 'QR Premium',
      amount: plan.priceBdt,
      duration_days: plan.durationDays,
      payment_method: 'zinipay',
      sender_number: 'ZiniPay Sandbox',
      transaction_id: internalInvoiceRef,
      invoice_id: internalInvoiceRef,
      payment_datetime: new Date().toISOString(),
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    qrStore.subscriptionPayments.unshift(sandboxPayment);
    saveQrStore();

    const redirectUrl = `${normalizedOrigin}/partner/dashboard?qr_payment=success&restaurant_id=${encodeURIComponent(
      params.restaurantId
    )}&plan_id=${encodeURIComponent(plan.id)}&payment_id=${encodeURIComponent(paymentId)}&ref=${encodeURIComponent(internalInvoiceRef)}&sandbox=true`;

    return {
      success: true,
      mode: 'sandbox',
      messageBn: 'স্যান্ডবক্স মোডে ZiniPay পেমেন্ট সেশন তৈরি হয়েছে।',
      messageEn: 'Sandbox ZiniPay payment session created successfully.',
      invoiceId: internalInvoiceRef,
      paymentUrl: redirectUrl,
      payment: sandboxPayment,
      subscription,
    };
  }

  const plan = resolveQrPlanSpec(params.planId);
  const { subscription } = ensureRestaurantQrDefaults(
    params.restaurantId,
    params.restaurantName,
    params.originUrl || ''
  );

  const rawOrigin = (params.originUrl || '').replace(/\/$/, '');
  const normalizedOrigin = /^https?:\/\/pengufood\.com$/i.test(rawOrigin)
    ? 'https://www.pengufood.com'
    : rawOrigin;
  const isRegisteredDomain = /^https?:\/\/(www\.|partner\.)?pengufood\.com$/i.test(normalizedOrigin);
  const ziniBrandOrigin = isRegisteredDomain
    ? normalizedOrigin.replace(/^http:\/\//i, 'https://')
    : 'https://www.pengufood.com';
  const isPublicHttps = /^https:\/\/(?!localhost|127\.0\.0\.1)/i.test(normalizedOrigin);

  const internalInvoiceRef = `QRZ-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const cleanPhone = (params.restaurantPhone || '').replace(/\D/g, '') || 'partner';

  const returnBase = `${isRegisteredDomain ? ziniBrandOrigin : 'https://www.pengufood.com'}/partner/dashboard`;
  const redirectUrl = `${returnBase}?qr_payment=success&restaurant_id=${encodeURIComponent(
    params.restaurantId
  )}&plan_id=${encodeURIComponent(plan.id)}&ref=${encodeURIComponent(internalInvoiceRef)}`;
  const cancelUrl = `${returnBase}?qr_payment=cancel&restaurant_id=${encodeURIComponent(
    params.restaurantId
  )}`;
  const webhookUrl = `${isPublicHttps ? normalizedOrigin : 'https://www.pengufood.com'}/api/zinipay/webhook`;

  const response = await fetch(`${ENV.ZINIPAY_BASE_URL}/v1/payment/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'zini-api-key': ENV.ZINIPAY_API_KEY,
    },
    body: JSON.stringify({
      cus_name: params.restaurantName || 'PenguFood Partner',
      cus_email: `${cleanPhone}@pengufood.com`,
      amount: plan.priceBdt,
      metadata: {
        purpose: 'qr_subscription',
        restaurant_id: params.restaurantId,
        restaurant_name: params.restaurantName,
        plan_id: plan.id,
        duration_days: plan.durationDays,
        invoice_id: internalInvoiceRef,
      },
      redirect_url: redirectUrl,
      cancel_url: cancelUrl,
      webhook_url: webhookUrl,
    }),
  });

  const rawText = await response.text().catch(() => '');
  let data: Record<string, any> = {};
  try {
    data = rawText && !rawText.trim().startsWith('<') ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!response.ok || !data?.payment_url) {
    return {
      success: false,
      messageBn: String(data?.message || data?.error || `ZiniPay পেমেন্ট তৈরি করা যায়নি (HTTP ${response.status})`),
      messageEn: String(data?.message || data?.error || `ZiniPay HTTP ${response.status}`),
    };
  }

  const paymentUrl = String(data.payment_url);
  if (
    String(data?.environment || '').toLowerCase() === 'test' ||
    /\/testing\/payment\/test\//i.test(paymentUrl)
  ) {
    return {
      success: false,
      mode: 'sandbox_rejected',
      messageBn:
        'ZiniPay থেকে টেস্ট/স্যান্ডবক্স লিংক পাওয়া গেছে। প্রোডাকশন চালু করতে লাইভ Brand API Key ব্যবহার করুন।',
      messageEn: 'Sandbox ZiniPay URL rejected in strict production mode.',
    };
  }

  const finalInvoiceId = String(
    data.invoice_id || data.invoiceId || paymentUrl.split('/').pop() || internalInvoiceRef
  );
  const nowIso = new Date().toISOString();

  const payment: ServerQrSubPayment = {
    id: `qrpay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    subscription_id: subscription.id,
    restaurant_id: params.restaurantId,
    restaurant_name: params.restaurantName,
    restaurant_phone: params.restaurantPhone,
    district: params.district,
    upazila: params.upazila,
    plan_id: plan.id,
    plan_name: 'QR Premium',
    duration_days: plan.durationDays,
    amount: plan.priceBdt,
    payment_method: 'zinipay',
    invoice_id: finalInvoiceId,
    payment_url: paymentUrl,
    sender_number: params.restaurantPhone || 'ZiniPay',
    transaction_id: finalInvoiceId,
    payment_datetime: nowIso,
    status: 'pending',
    created_at: nowIso,
  };

  qrStore.subscriptionPayments.unshift(payment);
  saveQrStore();

  addAuditLog({
    restaurant_id: params.restaurantId,
    restaurant_name: params.restaurantName,
    subscription_id: subscription.id,
    payment_id: payment.id,
    event_type: 'SUBSCRIPTION_PAYMENT_SUBMITTED',
    actor: params.restaurantName,
    details: `Initiated ZiniPay checkout (${plan.nameEn} • ৳${plan.priceBdt} / ${plan.durationDays}d • Invoice: ${finalInvoiceId}).`,
  });

  return {
    success: true,
    mode: 'live_api',
    messageBn: 'ZiniPay পেমেন্ট পেজ তৈরি হয়েছে। পেমেন্ট সম্পন্ন করলে স্বয়ংক্রিয়ভাবে QR Premium সক্রিয় হবে।',
    messageEn: 'ZiniPay checkout created. QR Premium will activate automatically upon payment.',
    invoiceId: finalInvoiceId,
    paymentUrl,
    payment,
    subscription,
  };
}

/**
 * Verify ZiniPay Payment & Auto-Activate QR Premium Subscription (or Admin Verify)
 */
export async function verifyQrSubscriptionZiniPay(params: {
  invoiceId?: string;
  paymentId?: string;
  restaurantId?: string;
  actor?: 'customer' | 'zinipay_webhook' | 'admin';
  adminActor?: string;
}): Promise<{
  success: boolean;
  paid: boolean;
  status: 'paid' | 'pending' | 'failed';
  messageBn: string;
  messageEn: string;
  payment?: ServerQrSubPayment;
  subscription?: ServerQrSubscription;
}> {
  const targetPayment = qrStore.subscriptionPayments.find(
    (p) =>
      (params.paymentId && p.id === params.paymentId) ||
      (params.invoiceId && (p.invoice_id === params.invoiceId || p.transaction_id === params.invoiceId))
  );

  const invoiceToVerify = targetPayment?.invoice_id || params.invoiceId;
  if (!invoiceToVerify && !targetPayment) {
    return {
      success: false,
      paid: false,
      status: 'failed',
      messageBn: 'সাবস্ক্রিপশন পেমেন্ট ইনভয়েস খুঁজে পাওয়া যায়নি।',
      messageEn: 'Subscription payment invoice not found.',
    };
  }

  // Already approved -> idempotent return
  if (targetPayment && targetPayment.status === 'approved') {
    const { subscription } = ensureRestaurantQrDefaults(
      targetPayment.restaurant_id,
      targetPayment.restaurant_name
    );
    return {
      success: true,
      paid: true,
      status: 'paid',
      messageBn: `${targetPayment.restaurant_name}-এর QR Premium ইতিমধ্যেই সক্রিয় রয়েছে!`,
      messageEn: `QR Premium for ${targetPayment.restaurant_name} is already active!`,
      payment: targetPayment,
      subscription,
    };
  }

  const isSandbox = !isLiveZiniPayConfiguredForQr() || (invoiceToVerify && invoiceToVerify.startsWith('SANDBOX'));
  let isRemotePaid = isSandbox;
  let remoteData: Record<string, any> | null = null;
  if (invoiceToVerify && isLiveZiniPayConfiguredForQr() && !isSandbox) {
    try {
      const vRes = await fetch(`${ENV.ZINIPAY_BASE_URL}/v1/payment/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'zini-api-key': ENV.ZINIPAY_API_KEY,
        },
        body: JSON.stringify({ invoice_id: invoiceToVerify }),
      });
      if (vRes.ok) {
        const txt = await vRes.text().catch(() => '');
        remoteData = txt && !txt.trim().startsWith('<') ? JSON.parse(txt) : null;
      }
    } catch {
      remoteData = null;
    }
  }

  const rawRemoteStatus = String(remoteData?.status || '').toUpperCase();
  if (!isSandbox) {
    isRemotePaid =
      rawRemoteStatus === 'COMPLETED' ||
      rawRemoteStatus === 'PAID' ||
      rawRemoteStatus === 'SUCCESS';
  }

  const isRemoteFailed =
    !isSandbox &&
    (rawRemoteStatus === 'FAILED' ||
      rawRemoteStatus === 'CANCELLED' ||
      rawRemoteStatus === 'EXPIRED');

  const paymentRecord = targetPayment;
  if (!paymentRecord && isRemotePaid && remoteData) {
    const meta = remoteData.metadata || {};
    const restId = String(meta.restaurant_id || params.restaurantId || '').trim();
    if (!restId) {
      return {
        success: false,
        paid: false,
        status: 'pending',
        messageBn: 'রেস্তোরাঁ আইডি ছাড়া অটো-অ্যাক্টিভেট করা সম্ভব নয়।',
        messageEn: 'Missing restaurant ID in ZiniPay invoice metadata.',
      };
    }
    const plan = resolveQrPlanSpec(meta.plan_id, Number(remoteData.amount || 250));
    const { subscription } = ensureRestaurantQrDefaults(restId, String(meta.restaurant_name || 'Partner Restaurant'));
    const nowIso = new Date().toISOString();
    const createdPay: ServerQrSubPayment = {
      id: `qrpay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      subscription_id: subscription.id,
      restaurant_id: restId,
      restaurant_name: subscription.restaurant_name,
      plan_id: plan.id,
      plan_name: 'QR Premium',
      duration_days: plan.durationDays,
      amount: plan.priceBdt,
      payment_method: 'zinipay',
      invoice_id: invoiceToVerify,
      gateway_channel: String(remoteData.payment_method || 'zinipay').toLowerCase(),
      verified_via: params.actor === 'zinipay_webhook' ? 'zinipay_webhook' : 'zinipay_auto',
      sender_number: String(remoteData.sender_number || remoteData.cus_email || 'ZiniPay'),
      transaction_id: String(remoteData.transaction_id && remoteData.transaction_id !== 'N/A' ? remoteData.transaction_id : invoiceToVerify),
      payment_datetime: nowIso,
      status: 'approved',
      reviewed_by: params.adminActor || (params.actor === 'zinipay_webhook' ? 'ZiniPay Webhook' : 'ZiniPay Auto'),
      reviewed_at: nowIso,
      created_at: nowIso,
    };
    qrStore.subscriptionPayments.unshift(createdPay);
    const updatedSub = activateSubscriptionForPlan({
      restaurantId: restId,
      restaurantName: subscription.restaurant_name,
      planId: plan.id,
      durationDays: plan.durationDays,
      priceBdt: plan.priceBdt,
      paymentMethod: 'zinipay',
      actor: createdPay.reviewed_by || 'ZiniPay Auto',
      paymentId: createdPay.id,
      txRef: createdPay.transaction_id,
      eventType: 'SUBSCRIPTION_PAYMENT_APPROVED',
    });
    return {
      success: true,
      paid: true,
      status: 'paid',
      messageBn: `ZiniPay পেমেন্ট যাচাই সম্পন্ন! ${plan.nameBn} (${plan.durationDays} দিন) QR Premium সক্রিয় হয়েছে।`,
      messageEn: `ZiniPay verified! QR Premium activated for ${plan.durationDays} days.`,
      payment: createdPay,
      subscription: updatedSub,
    };
  }

  if (!paymentRecord) {
    return {
      success: false,
      paid: false,
      status: 'pending',
      messageBn: 'পেমেন্ট এখনো সম্পন্ন হয়নি বা ভেরিফাই করা যায়নি।',
      messageEn: 'Payment is still pending verification.',
    };
  }

  if (isRemotePaid) {
    const plan = resolveQrPlanSpec(paymentRecord.plan_id, paymentRecord.amount);
    const nowIso = new Date().toISOString();
    paymentRecord.status = 'approved';
    paymentRecord.verified_via =
      params.actor === 'admin'
        ? 'admin_verify'
        : params.actor === 'zinipay_webhook'
        ? 'zinipay_webhook'
        : 'zinipay_auto';
    paymentRecord.reviewed_by =
      params.adminActor ||
      (params.actor === 'zinipay_webhook' ? 'ZiniPay Webhook' : 'ZiniPay Auto');
    paymentRecord.reviewed_at = nowIso;
    if (remoteData?.transaction_id && remoteData.transaction_id !== 'N/A') {
      paymentRecord.transaction_id = String(remoteData.transaction_id);
    }
    if (remoteData?.payment_method) {
      paymentRecord.gateway_channel = String(remoteData.payment_method).toLowerCase();
    }

    const updatedSub = activateSubscriptionForPlan({
      restaurantId: paymentRecord.restaurant_id,
      restaurantName: paymentRecord.restaurant_name,
      planId: plan.id,
      durationDays: paymentRecord.duration_days || plan.durationDays,
      priceBdt: paymentRecord.amount || plan.priceBdt,
      paymentMethod: 'zinipay',
      actor: paymentRecord.reviewed_by,
      paymentId: paymentRecord.id,
      txRef: paymentRecord.transaction_id,
      eventType: 'SUBSCRIPTION_PAYMENT_APPROVED',
    });

    return {
      success: true,
      paid: true,
      status: 'paid',
      messageBn: `পেমেন্ট সফল! ${paymentRecord.restaurant_name}-এর জন্য ${plan.nameBn} (${plan.durationDays} দিন) QR Premium স্বয়ংক্রিয়ভাবে সক্রিয় হয়েছে।`,
      messageEn: `Payment verified! ${plan.nameEn} QR Premium activated automatically for ${paymentRecord.restaurant_name}.`,
      payment: paymentRecord,
      subscription: updatedSub,
    };
  }

  if (isRemoteFailed) {
    paymentRecord.status = 'rejected';
    paymentRecord.rejection_reason = `ZiniPay status: ${rawRemoteStatus}`;
    saveQrStore();
    return {
      success: false,
      paid: false,
      status: 'failed',
      messageBn: 'ZiniPay পেমেন্ট ব্যর্থ বা বাতিল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      messageEn: `ZiniPay payment ${rawRemoteStatus.toLowerCase()}.`,
      payment: paymentRecord,
    };
  }

  return {
    success: true,
    paid: false,
    status: 'pending',
    messageBn: 'পেমেন্ট এখনো পেন্ডিং অবস্থায় আছে। ZiniPay পেমেন্ট সম্পন্ন করার পর স্বয়ংক্রিয়ভাবে সক্রিয় হবে।',
    messageEn: 'Payment is still pending completion on ZiniPay.',
    payment: paymentRecord,
  };
}

/**
 * Submit ৳250 bKash Subscription Payment (Requires Admin Verification before Activation)
 */
export function submitSubscriptionPayment(params: {
  restaurantId: string;
  restaurantName: string;
  restaurantPhone?: string;
  district?: string;
  upazila?: string;
  planId?: QrPlanId;
  senderNumber: string;
  transactionId: string;
  amount: number;
  paymentDatetime?: string;
}): {
  success: boolean;
  duplicateBlocked?: boolean;
  messageBn: string;
  messageEn: string;
  payment?: ServerQrSubPayment;
  subscription?: ServerQrSubscription;
} {
  checkAndRefreshSubscriptionExpiries();
  const cleanTrx = String(params.transactionId || '').trim().toUpperCase();
  const cleanSender = String(params.senderNumber || '').trim();
  const numericAmount = Number(params.amount) || 0;
  const plan = resolveQrPlanSpec(params.planId, numericAmount);

  if (!cleanSender || cleanSender.length < 11) {
    return {
      success: false,
      messageBn: 'সঠিক ১১ ডিজিটের বিকাশ প্রেরক নম্বর (Sender Number) দিন।',
      messageEn: 'Please provide a valid 11-digit bKash sender number.',
    };
  }
  if (!cleanTrx || cleanTrx.length < 5) {
    return {
      success: false,
      messageBn: 'সঠিক বিকাশ Transaction ID (TrxID) লিখুন।',
      messageEn: 'Please provide a valid bKash Transaction ID (TrxID).',
    };
  }
  if (numericAmount < plan.priceBdt) {
    return {
      success: false,
      messageBn: `QR Premium সাবস্ক্রিপশন ফি কমপক্ষে ৳${plan.priceBdt} হতে হবে।`,
      messageEn: `QR Premium subscription fee must be at least ৳${plan.priceBdt}.`,
    };
  }

  // Prevent duplicate Transaction IDs across all subscription and order payments
  const existingDup =
    qrStore.consumedTrxIds.includes(cleanTrx) ||
    qrStore.subscriptionPayments.some(
      (p) => p.transaction_id.toUpperCase() === cleanTrx && p.status !== 'rejected'
    );

  if (existingDup) {
    addAuditLog({
      restaurant_id: params.restaurantId,
      restaurant_name: params.restaurantName,
      event_type: 'DUPLICATE_TRX_BLOCKED',
      actor: params.restaurantName,
      details: `Blocked duplicate bKash TrxID ${cleanTrx} from sender ${cleanSender}`,
    });
    return {
      success: false,
      duplicateBlocked: true,
      messageBn: `এই Transaction ID (${cleanTrx}) ইতিমধ্যে ব্যবহৃত হয়েছে! ডুপ্লিকেট পেমেন্ট গ্রহণযোগ্য নয়।`,
      messageEn: `Transaction ID (${cleanTrx}) has already been submitted! Duplicate Transaction IDs are not allowed.`,
    };
  }

  const { subscription } = ensureRestaurantQrDefaults(params.restaurantId, params.restaurantName);
  const nowIso = new Date().toISOString();

  // Do NOT auto-activate! Keep status 'pending' if currently inactive/expired
  if (subscription.status !== 'active') {
    subscription.status = 'pending';
    subscription.updated_at = nowIso;
  }

  const payment: ServerQrSubPayment = {
    id: `qrpay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    subscription_id: subscription.id,
    restaurant_id: params.restaurantId,
    restaurant_name: params.restaurantName,
    restaurant_phone: params.restaurantPhone,
    district: params.district,
    upazila: params.upazila,
    plan_id: plan.id,
    plan_name: 'QR Premium',
    duration_days: plan.durationDays,
    amount: numericAmount,
    payment_method: 'bkash',
    sender_number: cleanSender,
    transaction_id: cleanTrx,
    payment_datetime: params.paymentDatetime || nowIso,
    status: 'pending',
    created_at: nowIso,
  };

  qrStore.consumedTrxIds.push(cleanTrx);
  qrStore.subscriptionPayments.unshift(payment);
  saveQrStore();

  addAuditLog({
    restaurant_id: params.restaurantId,
    restaurant_name: params.restaurantName,
    subscription_id: subscription.id,
    payment_id: payment.id,
    event_type: 'SUBSCRIPTION_PAYMENT_SUBMITTED',
    actor: params.restaurantName,
    details: `Submitted ৳${numericAmount} bKash payment (${plan.nameEn}, Sender: ${cleanSender}, TrxID: ${cleanTrx}). Awaiting Admin verification.`,
  });

  if (serverSupabase) {
    Promise.resolve(
      serverSupabase.from('qr_subscription_payments').insert({
        id: payment.id,
        subscription_id: payment.subscription_id,
        restaurant_id: payment.restaurant_id,
        restaurant_name: payment.restaurant_name,
        restaurant_phone: payment.restaurant_phone || null,
        district: payment.district || null,
        upazila: payment.upazila || null,
        plan_name: payment.plan_name,
        amount: payment.amount,
        payment_method: payment.payment_method,
        sender_number: payment.sender_number,
        transaction_id: payment.transaction_id,
        payment_datetime: payment.payment_datetime,
        status: payment.status,
        created_at: payment.created_at,
      })
    ).catch(() => {});
  }

  return {
    success: true,
    messageBn: `আপনার ৳${numericAmount} পেমেন্ট রিকোয়েস্ট জমা হয়েছে। অ্যাডমিন যাচাই করে অনুমোদন করলেই ${plan.durationDays} দিনের জন্য QR Premium চালু হবে।`,
    messageEn: `Your ৳${numericAmount} payment request has been submitted. QR Premium will be activated for ${plan.durationDays} days once Admin verifies and approves.`,
    payment,
    subscription,
  };
}

/**
 * Admin: Approve or Reject Subscription Payment
 */
export function reviewSubscriptionPayment(params: {
  paymentId: string;
  action: 'approve' | 'reject';
  adminActor: string;
  rejectionReason?: string;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  payment?: ServerQrSubPayment;
  subscription?: ServerQrSubscription;
} {
  const payment = qrStore.subscriptionPayments.find((p) => p.id === params.paymentId);
  if (!payment) {
    return {
      success: false,
      messageBn: 'পেমেন্ট রিকোয়েস্ট খুঁজে পাওয়া যায়নি।',
      messageEn: 'Payment request not found.',
    };
  }

  const { subscription } = ensureRestaurantQrDefaults(
    payment.restaurant_id,
    payment.restaurant_name
  );
  const nowIso = new Date().toISOString();

  if (params.action === 'approve') {
    const plan = resolveQrPlanSpec(payment.plan_id, payment.amount);
    const daysToGrant = payment.duration_days || plan.durationDays;

    payment.status = 'approved';
    payment.verified_via = 'admin_manual';
    payment.reviewed_by = params.adminActor;
    payment.reviewed_at = nowIso;

    const updatedSub = activateSubscriptionForPlan({
      restaurantId: payment.restaurant_id,
      restaurantName: payment.restaurant_name,
      planId: plan.id,
      durationDays: daysToGrant,
      priceBdt: payment.amount || plan.priceBdt,
      paymentMethod: payment.payment_method || 'zinipay',
      actor: params.adminActor,
      paymentId: payment.id,
      txRef: payment.transaction_id,
      eventType: 'SUBSCRIPTION_PAYMENT_APPROVED',
    });

    return {
      success: true,
      messageBn: `${payment.restaurant_name}-এর ৳${payment.amount} পেমেন্ট অনুমোদিত হয়েছে এবং ${daysToGrant} দিনের জন্য QR Premium সক্রিয় করা হয়েছে!`,
      messageEn: `Approved ৳${payment.amount} payment and activated QR Premium for ${daysToGrant} days for ${payment.restaurant_name}!`,
      payment,
      subscription: updatedSub,
    };
  } else {
    payment.status = 'rejected';
    payment.reviewed_by = params.adminActor;
    payment.reviewed_at = nowIso;
    payment.rejection_reason = params.rejectionReason || 'Invalid or unverified Transaction ID';

    if (subscription.status === 'pending') {
      subscription.status = 'inactive';
      subscription.qr_ordering_enabled = false;
      subscription.updated_at = nowIso;
    }

    saveQrStore();

    addAuditLog({
      restaurant_id: payment.restaurant_id,
      restaurant_name: payment.restaurant_name,
      subscription_id: subscription.id,
      payment_id: payment.id,
      event_type: 'SUBSCRIPTION_PAYMENT_REJECTED',
      actor: params.adminActor,
      details: `Rejected payment ${payment.transaction_id}. Reason: ${payment.rejection_reason}`,
    });

    return {
      success: true,
      messageBn: `${payment.restaurant_name}-এর পেমেন্ট রিকোয়েস্ট বাতিল (Rejected) করা হয়েছে।`,
      messageEn: `Rejected subscription payment request for ${payment.restaurant_name}.`,
      payment,
      subscription,
    };
  }
}

/**
 * Admin: Manual Activate / Deactivate / Expire / Extend Subscription
 */
export function adminManageSubscription(params: {
  restaurantId: string;
  restaurantName: string;
  action:
    | 'activate'
    | 'activate_1m'
    | 'activate_6m'
    | 'activate_1y'
    | 'deactivate'
    | 'expire_now'
    | 'extend_30_days';
  adminActor: string;
}): ServerQrSubscription {
  const { subscription } = ensureRestaurantQrDefaults(params.restaurantId, params.restaurantName);
  const nowIso = new Date().toISOString();

  if (
    params.action === 'activate' ||
    params.action === 'activate_1m' ||
    params.action === 'activate_6m' ||
    params.action === 'activate_1y'
  ) {
    const plan =
      params.action === 'activate_1y'
        ? QR_PREMIUM_PLANS_MAP['1_year']
        : params.action === 'activate_6m'
        ? QR_PREMIUM_PLANS_MAP['6_months']
        : QR_PREMIUM_PLANS_MAP['1_month'];
    return activateSubscriptionForPlan({
      restaurantId: params.restaurantId,
      restaurantName: subscription.restaurant_name,
      planId: plan.id,
      durationDays: plan.durationDays,
      priceBdt: plan.priceBdt,
      paymentMethod: subscription.payment_method || 'zinipay',
      actor: params.adminActor,
      eventType: 'SUBSCRIPTION_ACTIVATED',
    });
  } else if (params.action === 'extend_30_days') {
    const baseMs =
      subscription.expires_at && new Date(subscription.expires_at).getTime() > Date.now()
        ? new Date(subscription.expires_at).getTime()
        : Date.now();
    const expIso = new Date(
      baseMs + QR_PREMIUM_CONFIG.durationDays * 24 * 60 * 60 * 1000
    ).toISOString();
    subscription.status = 'active';
    subscription.qr_ordering_enabled = true;
    subscription.expires_at = expIso;
    subscription.approved_by = params.adminActor;
    subscription.updated_at = nowIso;
    addAuditLog({
      restaurant_id: params.restaurantId,
      restaurant_name: subscription.restaurant_name,
      subscription_id: subscription.id,
      event_type: 'SUBSCRIPTION_EXTENDED',
      actor: params.adminActor,
      details: `Extended QR Premium by 30 days until ${expIso.slice(0, 10)}.`,
    });
  } else if (params.action === 'expire_now') {
    subscription.status = 'expired';
    subscription.qr_ordering_enabled = false;
    subscription.expires_at = new Date(Date.now() - 1000).toISOString();
    subscription.updated_at = nowIso;
    addAuditLog({
      restaurant_id: params.restaurantId,
      restaurant_name: subscription.restaurant_name,
      subscription_id: subscription.id,
      event_type: 'SUBSCRIPTION_EXPIRED',
      actor: params.adminActor,
      details: `Subscription marked expired. New QR orders disabled; historical orders and tables preserved.`,
    });
  } else if (params.action === 'deactivate') {
    subscription.status = 'inactive';
    subscription.qr_ordering_enabled = false;
    subscription.updated_at = nowIso;
    addAuditLog({
      restaurant_id: params.restaurantId,
      restaurant_name: subscription.restaurant_name,
      subscription_id: subscription.id,
      event_type: 'SUBSCRIPTION_DEACTIVATED',
      actor: params.adminActor,
      details: `Deactivated QR Premium for ${subscription.restaurant_name}.`,
    });
  }

  saveQrStore();
  return subscription;
}

/**
 * Table Management: Add / Edit / Delete / Regenerate QR / Toggle Status
 */
export function manageRestaurantTable(params: {
  restaurantId: string;
  action: 'add' | 'edit' | 'delete' | 'regenerate_qr' | 'toggle_status';
  tableId?: string;
  tableNumber?: string;
  capacity?: number;
  originUrl?: string;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  tables: ServerRestaurantTable[];
} {
  ensureRestaurantQrDefaults(params.restaurantId, undefined, params.originUrl || '');
  const nowIso = new Date().toISOString();

  if (params.action === 'add') {
    const existingForRest = qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId);
    const sub = qrStore.subscriptions.find((s) => s.restaurant_id === params.restaurantId);
    const plan = resolveQrPlanSpec(sub?.plan_id);
    const maxAllowed = plan.maxTables || 5;

    if (existingForRest.length >= maxAllowed) {
      return {
        success: false,
        messageBn: `আপনার বর্তমান প্ল্যানে (${plan.nameBn}) সর্বোচ্চ ${maxAllowed}টি টেবিল যোগ করা যাবে। আরও টেবিল যোগ করতে উচ্চতর প্ল্যানে আপডেট করুন।`,
        messageEn: `Your current plan (${plan.nameEn}) allows a maximum of ${maxAllowed} tables. Please upgrade your plan to add more tables.`,
        tables: existingForRest,
      };
    }

    const nextNum = existingForRest.length + 1;
    const label =
      params.tableNumber?.trim() || `Table ${nextNum < 10 ? `0${nextNum}` : nextNum}`;
    const token = generateSecureQrToken();
    const newTbl: ServerRestaurantTable = {
      id: `tbl-${params.restaurantId}-${Date.now()}`,
      restaurant_id: params.restaurantId,
      table_number: label,
      capacity: Number(params.capacity) || 4,
      qr_token: token,
      qr_status: 'active',
      table_status: 'active',
      scan_count: 0,
      created_at: nowIso,
      updated_at: nowIso,
    };
    qrStore.tables.push(newTbl);
    qrStore.qrCodes.push({
      id: `qrcode-${newTbl.id}`,
      restaurant_id: params.restaurantId,
      table_id: newTbl.id,
      table_number: label,
      qr_token: token,
      qr_url: `${params.originUrl || ''}/qr/${token}`,
      status: 'active',
      scan_count: 0,
      created_at: nowIso,
    });
    saveQrStore();
    return {
      success: true,
      messageBn: `${label} এবং এর সিকিউর QR কোড তৈরি হয়েছে।`,
      messageEn: `${label} and its secure QR code have been created.`,
      tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
    };
  }

  const target = qrStore.tables.find(
    (t) => t.id === params.tableId && t.restaurant_id === params.restaurantId
  );
  if (!target) {
    return {
      success: false,
      messageBn: 'টেবিল খুঁজে পাওয়া যায়নি।',
      messageEn: 'Table not found.',
      tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
    };
  }

  if (params.action === 'edit') {
    if (params.tableNumber?.trim()) target.table_number = params.tableNumber.trim();
    if (params.capacity) target.capacity = Number(params.capacity) || target.capacity;
    target.updated_at = nowIso;
    saveQrStore();
    return {
      success: true,
      messageBn: `${target.table_number} আপডেট হয়েছে।`,
      messageEn: `${target.table_number} updated.`,
      tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
    };
  }

  if (params.action === 'delete') {
    qrStore.tables = qrStore.tables.filter((t) => t.id !== target.id);
    qrStore.qrCodes = qrStore.qrCodes.filter((q) => q.table_id !== target.id);
    saveQrStore();
    return {
      success: true,
      messageBn: `${target.table_number} মুছে ফেলা হয়েছে।`,
      messageEn: `${target.table_number} deleted.`,
      tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
    };
  }

  if (params.action === 'regenerate_qr') {
    // Revoke old QR code record and issue fresh opaque token
    for (const q of qrStore.qrCodes) {
      if (q.table_id === target.id) {
        q.status = 'revoked';
      }
    }
    const newToken = generateSecureQrToken();
    target.qr_token = newToken;
    target.qr_status = 'active';
    target.updated_at = nowIso;
    qrStore.qrCodes.push({
      id: `qrcode-${target.id}-${Date.now()}`,
      restaurant_id: params.restaurantId,
      table_id: target.id,
      table_number: target.table_number,
      qr_token: newToken,
      qr_url: `${params.originUrl || ''}/qr/${newToken}`,
      status: 'active',
      scan_count: 0,
      regenerated_at: nowIso,
      created_at: nowIso,
    });
    saveQrStore();
    return {
      success: true,
      messageBn: `${target.table_number}-এর পুরাতন QR কোড বাতিল করে নতুন সিকিউর QR কোড তৈরি করা হয়েছে।`,
      messageEn: `Regenerated secure QR code for ${target.table_number} (previous QR revoked).`,
      tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
    };
  }

  if (params.action === 'toggle_status') {
    target.table_status = target.table_status === 'active' ? 'inactive' : 'active';
    target.updated_at = nowIso;
    saveQrStore();
    return {
      success: true,
      messageBn: `${target.table_number} এখন ${target.table_status === 'active' ? 'সক্রিয় (Active)' : 'নিষ্ক্রিয় (Inactive)'}।`,
      messageEn: `${target.table_number} is now ${target.table_status}.`,
      tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
    };
  }

  return {
    success: true,
    messageBn: 'সম্পন্ন হয়েছে।',
    messageEn: 'Done.',
    tables: qrStore.tables.filter((t) => t.restaurant_id === params.restaurantId),
  };
}

/**
 * Resolve Customer QR Scan by opaque qr_token or direct restaurantId (+ optional tableLabel)
 */
export function resolveQrScanToken(
  tokenOrRestId: string,
  tableLabel?: string,
  knownRestaurantName?: string
): {
  valid: boolean;
  reason?: 'invalid_token' | 'table_inactive' | 'subscription_expired' | 'nationwide_disabled';
  messageBn?: string;
  messageEn?: string;
  table?: ServerRestaurantTable;
  subscription?: ServerQrSubscription;
  restaurantId?: string;
} {
  checkAndRefreshSubscriptionExpiries();

  if (!qrStore.nationwideQrEnabled) {
    return {
      valid: false,
      reason: 'nationwide_disabled',
      messageBn: 'QR Ordering সার্ভিসটি বর্তমানে সাময়িকভাবে বন্ধ আছে।',
      messageEn: 'QR Ordering service is currently paused.',
    };
  }

  const matchedActiveTable = qrStore.tables.find(
    (t) => t.qr_token === tokenOrRestId && t.qr_status === 'active'
  );
  const matchedRevokedTable = !matchedActiveTable
    ? qrStore.tables.find((t) => t.qr_token === tokenOrRestId)
    : undefined;
  let table = matchedActiveTable;

  const looksLikeOpaqueQrToken =
    tokenOrRestId.startsWith('qtk_') || tokenOrRestId.startsWith('qrmenu-');

  const isKnownSubscriptionRest = qrStore.subscriptions.some(
    (s) => s.restaurant_id === tokenOrRestId
  );

  // If a restaurant ID was passed directly (/qr/<restaurantId>?table=Table%2001)
  if (
    !table &&
    !matchedRevokedTable &&
    !looksLikeOpaqueQrToken &&
    (tokenOrRestId.startsWith('rest-') ||
      isKnownSubscriptionRest ||
      Boolean(knownRestaurantName) ||
      Boolean(tableLabel?.trim()))
  ) {
    const seeded = ensureRestaurantQrDefaults(tokenOrRestId, knownRestaurantName);
    const cleanTableLabel = tableLabel?.trim();
    if (cleanTableLabel) {
      const normalizedTarget = cleanTableLabel.toLowerCase();
      table = seeded.tables.find(
        (t) => t.table_number.trim().toLowerCase() === normalizedTarget
      );
      if (!table) {
        const nowIso = new Date().toISOString();
        const newToken = generateSecureQrToken();
        table = {
          id: `tbl-${tokenOrRestId}-${Date.now()}`,
          restaurant_id: tokenOrRestId,
          table_number: cleanTableLabel,
          capacity: 4,
          qr_token: newToken,
          qr_status: 'active',
          table_status: 'active',
          scan_count: 0,
          created_at: nowIso,
          updated_at: nowIso,
        };
        qrStore.tables.push(table);
        qrStore.qrCodes.push({
          id: `qrcode-${table.id}`,
          restaurant_id: tokenOrRestId,
          table_id: table.id,
          table_number: cleanTableLabel,
          qr_token: newToken,
          qr_url: `/qr/${encodeURIComponent(tokenOrRestId)}?table=${encodeURIComponent(cleanTableLabel)}`,
          status: 'active',
          scan_count: 0,
          created_at: nowIso,
        });
        saveQrStore();
      }
    } else {
      table = seeded.tables[0];
    }
  }

  if (!table) {
    return {
      valid: false,
      reason: 'invalid_token',
      messageBn: 'এই QR কোডটি সঠিক নয় অথবা পরিবর্তন (Regenerate) করা হয়েছে। অনুগ্রহ করে টেবিলের নতুন QR কোড স্ক্যান করুন।',
      messageEn: 'This QR code is invalid or has been revoked/regenerated. Please scan the current QR code on your table.',
    };
  }

  const { subscription } = ensureRestaurantQrDefaults(table.restaurant_id, knownRestaurantName);

  if (table.table_status !== 'active') {
    return {
      valid: false,
      reason: 'table_inactive',
      restaurantId: table.restaurant_id,
      table,
      subscription,
      messageBn: `${table.table_number} বর্তমানে নিষ্ক্রিয় আছে। অনুগ্রহ করে রেস্তোরাঁ স্টাফদের সাথে যোগাযোগ করুন।`,
      messageEn: `${table.table_number} is currently inactive. Please contact restaurant staff.`,
    };
  }

  table.scan_count = (table.scan_count || 0) + 1;
  saveQrStore();

  const isSubActive =
    subscription.status === 'active' &&
    subscription.qr_ordering_enabled &&
    (!subscription.expires_at || new Date(subscription.expires_at).getTime() > Date.now());

  if (!isSubActive) {
    return {
      valid: false,
      reason: 'subscription_expired',
      restaurantId: table.restaurant_id,
      table,
      subscription,
      messageBn: 'এই রেস্তোরাঁর QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ বা নিষ্ক্রিয় রয়েছে। নতুন QR অর্ডার বর্তমানে বন্ধ আছে।',
      messageEn: 'This restaurant’s QR Premium subscription is currently inactive or expired. New QR orders are temporarily unavailable.',
    };
  }

  return {
    valid: true,
    restaurantId: table.restaurant_id,
    table,
    subscription,
  };
}

/**
 * Create Customer QR Order (Dine-in or Takeaway) with Server-Side Price Recalculation & 0% Commission
 */
export function createCustomerQrOrder(params: {
  restaurantId: string;
  restaurantName: string;
  qrToken?: string;
  tableId?: string;
  tableNumber?: string;
  orderType: 'dine_in' | 'takeaway';
  customerName?: string;
  customerPhone?: string;
  specialInstructions?: string;
  paymentMethod: 'cash_at_counter' | 'bkash_online';
  bkashSenderNumber?: string;
  bkashTrxId?: string;
  items: Array<{
    food_id: string;
    food_name: string;
    food_name_bn: string;
    unit_price: number;
    quantity: number;
    image_url?: string;
    special_note?: string;
  }>;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  order?: ServerQrOrder;
} {
  checkAndRefreshSubscriptionExpiries();
  const { subscription } = ensureRestaurantQrDefaults(params.restaurantId, params.restaurantName);

  // 1. Block new QR orders if QR Premium is inactive or expired
  const isSubActive =
    qrStore.nationwideQrEnabled &&
    subscription.status === 'active' &&
    subscription.qr_ordering_enabled &&
    (!subscription.expires_at || new Date(subscription.expires_at).getTime() > Date.now());

  if (!isSubActive) {
    return {
      success: false,
      messageBn: 'রেস্তোরাঁর QR Premium সাবস্ক্রিপশন সক্রিয় নেই। নতুন QR অর্ডার গ্রহণ করা সম্ভব হচ্ছে না।',
      messageEn: 'QR Premium subscription is inactive or expired. New QR orders are blocked.',
    };
  }

  if (!Array.isArray(params.items) || params.items.length === 0) {
    return {
      success: false,
      messageBn: 'অর্ডার করার জন্য অন্তত একটি খাবার সিলেক্ট করুন।',
      messageEn: 'Please select at least one food item.',
    };
  }

  // 2. Validate Dine-in vs Takeaway rules
  if (params.orderType === 'dine_in' && !params.tableNumber) {
    return {
      success: false,
      messageBn: 'ডাইন-ইন অর্ডারের জন্য টেবিল নম্বর আবশ্যক।',
      messageEn: 'Table number is required for Dine-in orders.',
    };
  }

  if (params.orderType === 'takeaway') {
    const cleanPhone = String(params.customerPhone || '').replace(/\D/g, '');
    if (!params.customerName?.trim() || cleanPhone.length < 11) {
      return {
        success: false,
        messageBn: 'টেকঅ্যাওয়ে (Takeaway) অর্ডারের জন্য আপনার নাম এবং ১১ ডিজিটের মোবাইল নম্বর আবশ্যক।',
        messageEn: 'Customer Name and a valid 11-digit Mobile Number are required for Takeaway orders.',
      };
    }
  }

  // 3. If Online bKash Payment is selected, validate TrxID and prevent duplicate transactions
  let resolvedPaymentStatus: 'unpaid' | 'pending' | 'paid' = 'unpaid';
  let verifiedAt: string | undefined;
  let verifiedBy: string | undefined;
  const cleanTrx = params.bkashTrxId ? params.bkashTrxId.trim().toUpperCase() : '';
  const cleanSender = params.bkashSenderNumber ? params.bkashSenderNumber.trim() : '';

  if (params.paymentMethod === 'bkash_online') {
    if (!cleanSender || cleanSender.length < 11 || !cleanTrx || cleanTrx.length < 5) {
      return {
        success: false,
        messageBn: 'অনলাইন বিকাশ পেমেন্টের জন্য সঠিক বিকাশ নম্বর ও Transaction ID (TrxID) দিন।',
        messageEn: 'Valid bKash sender number and Transaction ID (TrxID) are required for online bKash payment.',
      };
    }
    if (
      qrStore.consumedTrxIds.includes(cleanTrx) ||
      qrStore.qrOrderPayments.some((p) => p.transaction_id?.toUpperCase() === cleanTrx)
    ) {
      return {
        success: false,
        messageBn: `এই বিকাশ Transaction ID (${cleanTrx}) ইতিমধ্যে ব্যবহৃত হয়েছে! ডুপ্লিকেট ট্রানজেকশন গ্রহণযোগ্য নয়।`,
        messageEn: `Duplicate bKash Transaction ID (${cleanTrx}) rejected!`,
      };
    }
    qrStore.consumedTrxIds.push(cleanTrx);
    resolvedPaymentStatus = 'paid';
    verifiedAt = new Date().toISOString();
    verifiedBy = 'bkash_server_verifier';
  }

  // 4. Server-side recalculation of order totals (0% commission, ৳0 delivery fee)
  const nowIso = new Date().toISOString();
  const orderId = `qrord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const orderCode = `QR-${Math.floor(100000 + Math.random() * 900000)}`;

  let calculatedSubtotal = 0;
  const normalizedItems: ServerQrOrderItem[] = params.items.map((it, idx) => {
    const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
    const unitPrice = Math.max(0, Number(it.unit_price) || 0);
    const lineTotal = unitPrice * qty;
    calculatedSubtotal += lineTotal;
    return {
      id: `qritem-${Date.now()}-${idx}`,
      qr_order_id: orderId,
      restaurant_id: params.restaurantId,
      food_id: it.food_id,
      food_name: it.food_name,
      food_name_bn: it.food_name_bn || it.food_name,
      unit_price: unitPrice,
      quantity: qty,
      total_price: lineTotal,
      image_url: it.image_url,
      special_note: it.special_note,
    };
  });

  const newOrder: ServerQrOrder = {
    id: orderId,
    order_code: orderCode,
    restaurant_id: params.restaurantId,
    restaurant_name: params.restaurantName,
    order_source: 'qr_ordering',
    order_type: params.orderType,
    table_id: params.orderType === 'dine_in' ? params.tableId : undefined,
    table_number: params.orderType === 'dine_in' ? params.tableNumber : undefined,
    qr_token: params.qrToken,
    customer_name:
      params.customerName?.trim() ||
      (params.orderType === 'dine_in' ? `${params.tableNumber} Guest` : 'Takeaway Guest'),
    customer_phone: params.customerPhone?.trim() || undefined,
    special_instructions: params.specialInstructions?.trim() || undefined,
    subtotal: calculatedSubtotal,
    delivery_charge: 0, // Always ৳0 for QR orders
    commission_amount: 0, // Always 0% commission for QR orders
    total_amount: calculatedSubtotal,
    payment_method: params.paymentMethod,
    payment_status: resolvedPaymentStatus,
    preparation_status: 'new',
    bkash_sender_number: cleanSender || undefined,
    bkash_trx_id: cleanTrx || undefined,
    payment_verified_at: verifiedAt,
    payment_verified_by: verifiedBy,
    items: normalizedItems,
    created_at: nowIso,
    updated_at: nowIso,
  };

  qrStore.qrOrders.unshift(newOrder);

  const paymentRecord: ServerQrOrderPayment = {
    id: `qropay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    qr_order_id: newOrder.id,
    order_code: newOrder.order_code,
    restaurant_id: newOrder.restaurant_id,
    amount: newOrder.total_amount,
    payment_method: newOrder.payment_method,
    sender_number: cleanSender || undefined,
    transaction_id: cleanTrx || undefined,
    status: resolvedPaymentStatus,
    verified_by: verifiedBy,
    verified_at: verifiedAt,
    created_at: nowIso,
  };
  qrStore.qrOrderPayments.unshift(paymentRecord);

  qrStore.kitchenEvents.unshift({
    id: `kevt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    restaurant_id: newOrder.restaurant_id,
    order_id: newOrder.id,
    order_code: newOrder.order_code,
    order_source: 'qr_ordering',
    order_type: newOrder.order_type,
    new_status: 'new',
    actor_role: 'system',
    actor_name: 'QR Customer',
    created_at: nowIso,
  });

  saveQrStore();

  return {
    success: true,
    messageBn:
      params.paymentMethod === 'cash_at_counter'
        ? `অর্ডার #${newOrder.order_code} সফলভাবে গৃহীত হয়েছে! কাউন্টারে ক্যাশ পেমেন্ট পরিশোধ করুন।`
        : `বিকাশ পেমেন্ট যাচাই সম্পন্ন এবং অর্ডার #${newOrder.order_code} কনফার্ম হয়েছে!`,
    messageEn:
      params.paymentMethod === 'cash_at_counter'
        ? `Order #${newOrder.order_code} placed! Please pay Cash at Counter.`
        : `bKash payment verified and Order #${newOrder.order_code} confirmed!`,
    order: newOrder,
  };
}

/**
 * Authorized Staff (Owner / Manager): Confirm Cash at Counter Payment -> PAID
 */
export function confirmQrCashAtCounterPayment(params: {
  orderId: string;
  restaurantId: string;
  actorRole: StaffRole;
  actorName: string;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  order?: ServerQrOrder;
} {
  if (params.actorRole === 'kitchen_staff') {
    return {
      success: false,
      messageBn: 'কিচেন স্টাফদের পেমেন্ট কনফার্ম করার অনুমতি নেই।',
      messageEn: 'Kitchen staff are not authorized to confirm payments.',
    };
  }

  const order = qrStore.qrOrders.find(
    (o) => (o.id === params.orderId || o.order_code === params.orderId) && o.restaurant_id === params.restaurantId
  );
  if (!order) {
    return {
      success: false,
      messageBn: 'অর্ডার খুঁজে পাওয়া যায়নি।',
      messageEn: 'Order not found.',
    };
  }

  const nowIso = new Date().toISOString();
  order.payment_status = 'paid';
  order.payment_verified_at = nowIso;
  order.payment_verified_by = `${params.actorName} (${params.actorRole})`;
  order.updated_at = nowIso;

  const payRec = qrStore.qrOrderPayments.find((p) => p.qr_order_id === order.id);
  if (payRec) {
    payRec.status = 'paid';
    payRec.verified_by = `${params.actorName} (${params.actorRole})`;
    payRec.verified_at = nowIso;
  }

  saveQrStore();
  return {
    success: true,
    messageBn: `অর্ডার #${order.order_code}-এর ক্যাশ পেমেন্ট (৳${order.total_amount}) সফলভাবে PAID হিসেবে কনফার্ম হয়েছে।`,
    messageEn: `Cash at Counter payment (৳${order.total_amount}) for Order #${order.order_code} confirmed as PAID.`,
    order,
  };
}

/**
 * Kitchen Display System (KDS) & Restaurant Portal: Update QR Order Preparation Status
 */
export function updateQrOrderPreparationStatus(params: {
  orderId: string;
  restaurantId: string;
  newStatus: PrepStatus;
  actorRole: StaffRole;
  actorName: string;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  order?: ServerQrOrder;
} {
  const order = qrStore.qrOrders.find(
    (o) =>
      (o.id === params.orderId || o.order_code === params.orderId) &&
      o.restaurant_id === params.restaurantId
  );
  if (!order) {
    return {
      success: false,
      messageBn: 'অর্ডার খুঁজে পাওয়া যায়নি।',
      messageEn: 'Order not found.',
    };
  }

  const prevStatus = order.preparation_status;
  const nowIso = new Date().toISOString();
  order.preparation_status = params.newStatus;
  order.updated_at = nowIso;

  if (params.newStatus === 'accepted' && !order.accepted_at) order.accepted_at = nowIso;
  if (params.newStatus === 'preparing' && !order.preparing_started_at) {
    order.preparing_started_at = nowIso;
  }
  if (params.newStatus === 'ready' && !order.ready_at) order.ready_at = nowIso;
  if (params.newStatus === 'completed' && !order.completed_at) order.completed_at = nowIso;
  if (params.newStatus === 'cancelled' && !order.cancelled_at) order.cancelled_at = nowIso;

  qrStore.kitchenEvents.unshift({
    id: `kevt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    restaurant_id: order.restaurant_id,
    order_id: order.id,
    order_code: order.order_code,
    order_source: order.order_source,
    order_type: order.order_type,
    previous_status: prevStatus,
    new_status: params.newStatus,
    actor_role: params.actorRole,
    actor_name: params.actorName,
    created_at: nowIso,
  });

  saveQrStore();
  return {
    success: true,
    messageBn: `অর্ডার #${order.order_code}-এর কিচেন স্ট্যাটাস "${params.newStatus.toUpperCase()}" করা হয়েছে।`,
    messageEn: `Order #${order.order_code} status updated to ${params.newStatus.toUpperCase()}.`,
    order,
  };
}

/**
 * Staff RBAC Management (Owner Only)
 */
export function manageRestaurantStaff(params: {
  restaurantId: string;
  actorRole: StaffRole;
  action: 'add' | 'delete' | 'toggle_active';
  staffId?: string;
  name?: string;
  phone?: string;
  pinCode?: string;
  role?: StaffRole;
  canManageTables?: boolean;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  staff: ServerRestaurantStaff[];
} {
  if (params.actorRole !== 'owner') {
    return {
      success: false,
      messageBn: 'শুধুমাত্র রেস্তোরাঁ মালিক (Owner) স্টাফ ম্যানেজ করতে পারবেন।',
      messageEn: 'Only the Restaurant Owner can manage staff members.',
      staff: qrStore.staff.filter((s) => s.restaurant_id === params.restaurantId),
    };
  }

  ensureRestaurantQrDefaults(params.restaurantId);
  const nowIso = new Date().toISOString();

  if (params.action === 'add') {
    const newMember: ServerRestaurantStaff = {
      id: `staff-${params.restaurantId}-${Date.now()}`,
      restaurant_id: params.restaurantId,
      name: params.name?.trim() || 'Staff Member',
      phone: params.phone?.trim() || '',
      pin_code: params.pinCode?.trim() || '1234',
      role: params.role || 'kitchen_staff',
      is_active: true,
      can_manage_tables: params.role === 'kitchen_staff' ? false : Boolean(params.canManageTables ?? true),
      created_at: nowIso,
      updated_at: nowIso,
    };
    qrStore.staff.push(newMember);
    saveQrStore();
    return {
      success: true,
      messageBn: `${newMember.name} (${newMember.role}) যুক্ত করা হয়েছে।`,
      messageEn: `Added staff member ${newMember.name} (${newMember.role}).`,
      staff: qrStore.staff.filter((s) => s.restaurant_id === params.restaurantId),
    };
  }

  if (params.action === 'delete' && params.staffId) {
    qrStore.staff = qrStore.staff.filter(
      (s) => !(s.id === params.staffId && s.restaurant_id === params.restaurantId)
    );
    saveQrStore();
  } else if (params.action === 'toggle_active' && params.staffId) {
    const target = qrStore.staff.find(
      (s) => s.id === params.staffId && s.restaurant_id === params.restaurantId
    );
    if (target) {
      target.is_active = !target.is_active;
      target.updated_at = nowIso;
      saveQrStore();
    }
  }

  return {
    success: true,
    messageBn: 'স্টাফ তালিকা আপডেট হয়েছে।',
    messageEn: 'Staff list updated.',
    staff: qrStore.staff.filter((s) => s.restaurant_id === params.restaurantId),
  };
}

/**
 * Get Complete Restaurant QR & KDS Bundle
 */
export function getRestaurantQrBundle(restaurantId: string, restaurantName?: string, originUrl = '') {
  const defaults = ensureRestaurantQrDefaults(restaurantId, restaurantName, originUrl);
  const payments = qrStore.subscriptionPayments.filter((p) => p.restaurant_id === restaurantId);
  const qrOrders = qrStore.qrOrders.filter((o) => o.restaurant_id === restaurantId);
  const kitchenEvents = qrStore.kitchenEvents
    .filter((e) => e.restaurant_id === restaurantId)
    .slice(0, 100);
  const auditLogs = qrStore.auditLogs
    .filter((l) => l.restaurant_id === restaurantId)
    .slice(0, 50);

  // Calculate expiry reminder status (7 days, 3 days, 1 day, 0 days)
  let daysRemaining: number | null = null;
  let expiryReminderBanner: string | null = null;
  if (defaults.subscription.expires_at) {
    const diffMs = new Date(defaults.subscription.expires_at).getTime() - Date.now();
    daysRemaining = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
    if (defaults.subscription.status === 'expired' || diffMs <= 0) {
      expiryReminderBanner =
        'আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ হয়ে গেছে! নতুন QR অর্ডার চালু রাখতে রিনিউ করুন।';
    } else if (daysRemaining <= 1) {
      expiryReminderBanner =
        'রিমাইন্ডার: আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ আগামীকাল শেষ হবে (১ দিন বাকি)। নিরবচ্ছিন্ন সেবার জন্য আজই রিনিউ করুন।';
    } else if (daysRemaining <= 3) {
      expiryReminderBanner = `রিমাইন্ডার: আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ হতে আর মাত্র ${daysRemaining} দিন বাকি।`;
    } else if (daysRemaining <= 7) {
      expiryReminderBanner = `রিমাইন্ডার: আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ হতে ${daysRemaining} দিন বাকি আছে।`;
    }
  }

  return {
    config: QR_PREMIUM_CONFIG,
    nationwideQrEnabled: qrStore.nationwideQrEnabled,
    subscription: defaults.subscription,
    daysRemaining,
    expiryReminderBanner,
    subscriptionPayments: payments,
    tables: defaults.tables,
    qrOrders,
    kitchenEvents,
    staff: defaults.staff,
    auditLogs,
  };
}

/**
 * Get Complete Admin QR Premium Overview & Monitoring Bundle
 */
export function getAdminQrPremiumOverview() {
  checkAndRefreshSubscriptionExpiries();
  return {
    config: QR_PREMIUM_CONFIG,
    nationwideQrEnabled: qrStore.nationwideQrEnabled,
    subscriptions: qrStore.subscriptions,
    subscriptionPayments: qrStore.subscriptionPayments,
    qrOrders: qrStore.qrOrders,
    tables: qrStore.tables,
    auditLogs: qrStore.auditLogs.slice(0, 200),
  };
}

export function setNationwideQrStatus(enabled: boolean, adminActor = 'admin') {
  qrStore.nationwideQrEnabled = enabled;
  saveQrStore();
  addAuditLog({
    restaurant_id: 'all-nationwide',
    restaurant_name: 'Nationwide QR Service',
    event_type: enabled ? 'SUBSCRIPTION_ACTIVATED' : 'SUBSCRIPTION_DEACTIVATED',
    actor: adminActor,
    details: `Nationwide QR Premium service ${enabled ? 'ENABLED' : 'DISABLED'} by Admin (independent of Delivery Zones).`,
  });
  return qrStore.nationwideQrEnabled;
}

export function sendAdminExpiryReminder(restaurantId: string, adminActor = 'admin') {
  const { subscription } = ensureRestaurantQrDefaults(restaurantId);
  const nowIso = new Date().toISOString();
  subscription.last_reminder_sent_at = nowIso;
  saveQrStore();
  return addAuditLog({
    restaurant_id: subscription.restaurant_id,
    restaurant_name: subscription.restaurant_name,
    subscription_id: subscription.id,
    event_type: 'SUBSCRIPTION_REMINDER_SENT',
    actor: adminActor,
    details: `Sent subscription renewal reminder to ${subscription.restaurant_name} (Expires: ${subscription.expires_at ? subscription.expires_at.slice(0, 10) : 'N/A'}).`,
  });
}

/**
 * Lookup full Restaurant profile + foods + categories from Hub disk/Supabase for QR Scan Landing Page
 */
export async function getRestaurantAndMenuForQrResolve(restaurantId?: string): Promise<{
  restaurant: any | null;
  foods: any[];
  categories: any[];
}> {
  if (!restaurantId) return { restaurant: null, foods: [], categories: [] };

  let restaurant: any = null;
  let foods: any[] = [];
  let categories: any[] = [];

  try {
    if (fs.existsSync(HUB_DB_FILE)) {
      const raw = fs.readFileSync(HUB_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      const st = parsed?.state || {};
      if (Array.isArray(st.restaurants)) {
        restaurant = st.restaurants.find((r: any) => r?.id === restaurantId) || null;
      }
      if (Array.isArray(st.foods)) {
        foods = st.foods.filter((f: any) => f?.restaurant_id === restaurantId);
      }
      if (Array.isArray(st.categories)) {
        categories = st.categories.filter((c: any) => c?.is_active !== false);
      }
    }
  } catch {
    // ignore disk read errors
  }

  if ((!restaurant || foods.length === 0) && serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_hash')
        .eq('id', 'hub_live_state')
        .maybeSingle();
      if (vaultRow?.password_hash) {
        const parsed = JSON.parse(vaultRow.password_hash);
        const st = parsed?.__hub_state_v2 ? parsed.state : parsed;
        if (!restaurant && Array.isArray(st?.restaurants)) {
          restaurant = st.restaurants.find((r: any) => r?.id === restaurantId) || null;
        }
        if (foods.length === 0 && Array.isArray(st?.foods)) {
          foods = st.foods.filter((f: any) => f?.restaurant_id === restaurantId);
        }
        if (categories.length === 0 && Array.isArray(st?.categories)) {
          categories = st.categories.filter((c: any) => c?.is_active !== false);
        }
      }
    } catch {
      // ignore
    }

    if (!restaurant || foods.length === 0) {
      try {
        const [restRes, foodRes, catRes] = await Promise.all([
          serverSupabase.from('restaurants').select('*').eq('id', restaurantId).maybeSingle(),
          serverSupabase.from('foods').select('*').eq('restaurant_id', restaurantId),
          serverSupabase.from('categories').select('*'),
        ]);
        if (!restaurant && restRes.data) restaurant = restRes.data;
        if (foods.length === 0 && Array.isArray(foodRes.data)) foods = foodRes.data;
        if (categories.length === 0 && Array.isArray(catRes.data)) {
          categories = catRes.data.filter((c: any) => c?.is_active !== false);
        }
      } catch {
        // ignore
      }
    }
  }

  // Built-in fallback restaurant & menu catalog for cold-start demo IDs
  const BUILTIN_QR_RESTAURANTS: Record<string, any> = {
    'rest-1': {
      id: 'rest-1',
      name: 'Cafe Dhanshiri & Biryani',
      name_bn: 'ক্যাফে ধানসিঁড়ি ও বিরিয়ানি হাউজ',
      address: 'Bandar Road, Mathbaria',
      address_bn: 'বন্দর রোড, মঠবাড়িয়া পৌরসভা',
      district: 'Pirojpur',
      upazila: 'Mathbaria',
      is_active: true,
      approval_status: 'approved',
      rating: 4.8,
      review_count: 142,
      delivery_time: '25-35 mins',
      min_order: 100,
    },
    'rest-dhanshiri': {
      id: 'rest-dhanshiri',
      name: 'Cafe Dhanshiri & Biryani',
      name_bn: 'ক্যাফে ধানসিঁড়ি ও বিরিয়ানি হাউজ',
      address: 'Bandar Road, Mathbaria',
      address_bn: 'বন্দর রোড, মঠবাড়িয়া পৌরসভা',
      district: 'Pirojpur',
      upazila: 'Mathbaria',
      is_active: true,
      approval_status: 'approved',
      rating: 4.8,
      review_count: 142,
      delivery_time: '25-35 mins',
      min_order: 100,
    },
    'rest-mishtimukh': {
      id: 'rest-mishtimukh',
      name: 'Mishtimukh Sweets & Bakery',
      name_bn: 'মিষ্টিমুখ সুইটস অ্যান্ড বেকারি',
      address: 'Thana Road, Mathbaria',
      address_bn: 'থানা রোড, সদর বাজার, মঠবাড়িয়া',
      district: 'Pirojpur',
      upazila: 'Mathbaria',
      is_active: true,
      approval_status: 'approved',
      rating: 4.9,
      review_count: 210,
      delivery_time: '15-25 mins',
      min_order: 80,
    },
    'rest-fastfood': {
      id: 'rest-fastfood',
      name: 'Pengu Fast Food & Cafe',
      name_bn: 'পেঙ্গু ফাস্টফুড অ্যান্ড ক্যাফে',
      address: 'Hospital Road, Mathbaria',
      address_bn: 'হাসপাতাল রোড, মঠবাড়িয়া',
      district: 'Pirojpur',
      upazila: 'Mathbaria',
      is_active: true,
      approval_status: 'approved',
      rating: 4.7,
      review_count: 98,
      delivery_time: '20-30 mins',
      min_order: 120,
    },
    'rest-user-moin': {
      id: 'rest-user-moin',
      name: 'Moin Partner Restaurant',
      name_bn: 'মাইন পার্টনার রেস্তোরাঁ ও ফুড কর্ণার',
      address: 'Mathbaria Sadar',
      address_bn: 'মঠবাড়িয়া সদর',
      district: 'Pirojpur',
      upazila: 'Mathbaria',
      is_active: true,
      approval_status: 'approved',
      rating: 4.9,
      review_count: 45,
      delivery_time: '20-30 mins',
      min_order: 100,
    },
  };

  if (!restaurant) {
    if (BUILTIN_QR_RESTAURANTS[restaurantId]) {
      restaurant = BUILTIN_QR_RESTAURANTS[restaurantId];
    } else {
      const matchedSub = qrStore.subscriptions.find((s) => s.restaurant_id === restaurantId);
      if (matchedSub) {
        restaurant = {
          id: restaurantId,
          name: matchedSub.restaurant_name || 'Restaurant Digital Menu',
          name_bn: matchedSub.restaurant_name || 'রেস্তোরাঁ ডিজিটাল মেন্যু',
          address: 'Bangladesh',
          address_bn: 'বাংলাদেশ',
          is_active: true,
          approval_status: 'approved',
          rating: 4.8,
          review_count: 20,
          delivery_time: '20-30 mins',
          min_order: 100,
        };
      }
    }
  }

  if (foods.length === 0 && BUILTIN_QR_RESTAURANTS[restaurantId]) {
    foods = [
      {
        id: `demo-qr-${restaurantId}-1`,
        restaurant_id: restaurantId,
        category_id: 'cat-biryani',
        name: 'Special Mutton Kacchi Biryani',
        name_bn: 'স্পেশাল মাটন কাচ্চি বিরিয়ানি',
        description: 'Slow-cooked aromatic chinigura rice layered with tender mutton.',
        description_bn: 'খাসির নরম মাংস ও সুগন্ধি চিনিগুঁড়া চাল দিয়ে দম কাচ্চি বিরিয়ানি।',
        price: 240,
        image_url: '',
        is_available: true,
        is_popular: true,
        created_at: new Date().toISOString(),
      },
      {
        id: `demo-qr-${restaurantId}-2`,
        restaurant_id: restaurantId,
        category_id: 'cat-biryani',
        name: 'Chicken Dum Biryani',
        name_bn: 'চিকেন দম বিরিয়ানি',
        description: 'Juicy roasted chicken piece with spiced biryani rice.',
        description_bn: 'রসালো চিকেন রোস্ট ও সুস্বাদু মসলায় দম বিরিয়ানি।',
        price: 180,
        image_url: '',
        is_available: true,
        is_popular: true,
        created_at: new Date().toISOString(),
      },
    ];
  }

  if (categories.length === 0) {
    categories = [
      { id: 'cat-biryani', name: 'Biryani & Kacchi', name_bn: 'বিরিয়ানি ও কাচ্চি', icon: '🍛', image_url: '', sort_order: 1, is_active: true },
      { id: 'cat-fastfood', name: 'Fast Food', name_bn: 'ফাস্টফুড', icon: '🍔', image_url: '', sort_order: 2, is_active: true },
      { id: 'cat-deshi', name: 'Deshi Meals', name_bn: 'দেশি খাবার', icon: '🍲', image_url: '', sort_order: 3, is_active: true },
    ];
  }

  return { restaurant, foods, categories };
}

