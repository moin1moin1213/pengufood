import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ENV } from '../config/env.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const PAYMENTS_STORE_FILE = path.join(DATA_DIR, 'payments-store.json');

export type PaymentOrderType = 'regular' | 'preorder';
export type PaymentRecordStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type ZiniPayMethodChannel =
  | 'bkash'
  | 'nagad'
  | 'rocket'
  | 'upay'
  | 'card'
  | 'zinipay'
  | 'cod';

export interface ServerPaymentTransaction {
  id: string;
  order_id: string;
  order_code: string;
  order_type: PaymentOrderType;
  invoice_id: string;
  transaction_id?: string;
  provider: 'zinipay' | 'cod';
  payment_method: ZiniPayMethodChannel;
  amount: number;
  currency: 'BDT';
  status: PaymentRecordStatus;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  preorder_date?: string;
  preorder_slot?: string;
  preorder_slot_id?: string;
  payment_url?: string;
  verified_at?: string;
  verified_by?: 'webhook' | 'manual';
  refunded_at?: string;
  refund_reason?: string;
  failure_reason?: string;
  raw_response?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ServerPaymentAuditLog {
  id: string;
  transaction_id?: string;
  invoice_id?: string;
  order_id?: string;
  order_code: string;
  event_type:
    | 'PAYMENT_INITIATED'
    | 'SLOT_RESERVED'
    | 'PAYMENT_VERIFIED_PAID'
    | 'PAYMENT_FAILED'
    | 'PAYMENT_CANCELLED'
    | 'DUPLICATE_PAYMENT_BLOCKED'
    | 'WEBHOOK_RECEIVED'
    | 'PAYMENT_REFUNDED'
    | 'COD_RECORDED';
  actor: 'customer' | 'system' | 'zinipay_webhook' | 'admin' | 'rider';
  previous_status?: string;
  new_status: string;
  amount: number;
  details: string;
  ip_address?: string;
  created_at: string;
}

export interface ServerSlotHold {
  invoice_id: string;
  order_id: string;
  order_code: string;
  slot_key: string;
  preorder_date: string;
  preorder_slot: string;
  status: 'held' | 'confirmed' | 'released';
  expires_at: number; // 15-minute hold for unpaid/pending pre-orders; permanent when 'confirmed'
  created_at: string;
}

interface PersistentPaymentStore {
  transactions: ServerPaymentTransaction[];
  auditLogs: ServerPaymentAuditLog[];
  slotHolds: ServerSlotHold[];
  consumedTrxIds: string[];
}

export const PREORDER_TIME_SLOTS = [
  { id: 'slot-shop-open', labelEn: 'When Shop Opens', labelBn: 'দোকান খুললেই ডেলিভারি', capacity: 100 },
  { id: 'slot-12-13', labelEn: '12:00 PM - 01:00 PM', labelBn: 'দুপুর ১২:০০ - ০১:০০', capacity: 8 },
  { id: 'slot-13-14', labelEn: '01:00 PM - 02:00 PM', labelBn: 'দুপুর ০১:০০ - ০২:০০', capacity: 8 },
  { id: 'slot-14-15', labelEn: '02:00 PM - 03:00 PM', labelBn: 'দুপুর ০২:০০ - ০৩:০০', capacity: 8 },
  { id: 'slot-16-17', labelEn: '04:00 PM - 05:00 PM', labelBn: 'বিকাল ০৪:০০ - ০৫:০০', capacity: 8 },
  { id: 'slot-18-19', labelEn: '06:00 PM - 07:00 PM', labelBn: 'সন্ধ্যা ০৬:০০ - ০৭:০০', capacity: 8 },
  { id: 'slot-19-20', labelEn: '07:00 PM - 08:00 PM', labelBn: 'রাত ০৭:০০ - ০৮:০০', capacity: 8 },
  { id: 'slot-20-21', labelEn: '08:00 PM - 09:00 PM', labelBn: 'রাত ০৮:০০ - ০৯:০০', capacity: 8 },
  { id: 'slot-21-22', labelEn: '09:00 PM - 10:00 PM', labelBn: 'রাত ০৯:০০ - ১০:০০', capacity: 8 },
];

const HOLD_DURATION_MS = 15 * 60 * 1000; // 15 minutes reservation hold for pending pre-orders

let memoryStore: PersistentPaymentStore = {
  transactions: [],
  auditLogs: [],
  slotHolds: [],
  consumedTrxIds: [],
};

function loadPaymentStoreFromDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(PAYMENTS_STORE_FILE)) {
      const raw = fs.readFileSync(PAYMENTS_STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memoryStore = {
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          slotHolds: Array.isArray(parsed.slotHolds) ? parsed.slotHolds : [],
          consumedTrxIds: Array.isArray(parsed.consumedTrxIds) ? parsed.consumedTrxIds : [],
        };
      }
    }
  } catch (err) {
    console.warn('Could not load payments store from disk:', err);
  }
}

function getServerSupabase() {
  if (!ENV.SUPABASE_URL || !ENV.SUPABASE_SERVICE_KEY) return null;
  if (ENV.SUPABASE_URL.includes('your-project-id')) return null;
  try {
    return createClient(ENV.SUPABASE_URL, ENV.SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false },
    });
  } catch {
    return null;
  }
}

function syncStoreSnapshotToSupabase(): void {
  const sb = getServerSupabase();
  if (!sb) return;
  Promise.resolve(
    sb.from('admin_security_vault').upsert(
      {
        id: 'zinipay_payments_store',
        password_salt: String(Date.now()),
        password_hash: JSON.stringify({
          transactions: memoryStore.transactions.slice(0, 500),
          auditLogs: memoryStore.auditLogs.slice(0, 500),
        }),
        algorithm: 'json-payments-v1',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
  ).catch(() => {});
}

function savePaymentStoreToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(PAYMENTS_STORE_FILE, JSON.stringify(memoryStore, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not write payments store to disk:', err);
  }
  syncStoreSnapshotToSupabase();
}

let supabasePaymentsHydrated = false;

export async function hydratePaymentStoreFromSupabase(force = false): Promise<void> {
  if (supabasePaymentsHydrated && !force && memoryStore.transactions.length > 0) return;
  const sb = getServerSupabase();
  if (!sb) return;
  try {
    const { data } = await sb
      .from('admin_security_vault')
      .select('password_hash')
      .eq('id', 'zinipay_payments_store')
      .maybeSingle();
    if (data?.password_hash) {
      const parsed = JSON.parse(data.password_hash);
      if (parsed && Array.isArray(parsed.transactions)) {
        const existingTxIds = new Set(memoryStore.transactions.map((t) => t.invoice_id || t.id));
        for (const remoteTx of parsed.transactions) {
          const key = remoteTx?.invoice_id || remoteTx?.id;
          if (key && !existingTxIds.has(key)) {
            memoryStore.transactions.push(remoteTx);
            existingTxIds.add(key);
          }
        }
      }
      if (parsed && Array.isArray(parsed.auditLogs)) {
        const existingLogIds = new Set(memoryStore.auditLogs.map((l) => l.id));
        for (const remoteLog of parsed.auditLogs) {
          if (remoteLog?.id && !existingLogIds.has(remoteLog.id)) {
            memoryStore.auditLogs.push(remoteLog);
            existingLogIds.add(remoteLog.id);
          }
        }
        memoryStore.auditLogs.sort(
          (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
      }
    }
    supabasePaymentsHydrated = true;
  } catch {
    // ignore
  }
}

loadPaymentStoreFromDisk();
hydratePaymentStoreFromSupabase();

export function isRealZiniPayKeyConfigured(): boolean {
  const key = ENV.ZINIPAY_API_KEY;
  return Boolean(
    key &&
      key.length > 10 &&
      key !== 'your-zinipay-brand-api-key' &&
      !key.startsWith('your-') &&
      !key.toLowerCase().startsWith('sandbox_')
  );
}

export function recordPaymentAuditLog(
  entry: Omit<ServerPaymentAuditLog, 'id' | 'created_at'>
): ServerPaymentAuditLog {
  const log: ServerPaymentAuditLog = {
    ...entry,
    id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    created_at: new Date().toISOString(),
  };
  memoryStore.auditLogs.unshift(log);
  if (memoryStore.auditLogs.length > 1000) {
    memoryStore.auditLogs = memoryStore.auditLogs.slice(0, 1000);
  }
  savePaymentStoreToDisk();

  const sb = getServerSupabase();
  if (sb) {
    Promise.resolve(
      sb.from('payment_audit_logs').insert({
        id: log.id,
        transaction_id: log.transaction_id || null,
        invoice_id: log.invoice_id || null,
        order_id: log.order_id || null,
        order_code: log.order_code,
        event_type: log.event_type,
        actor: log.actor,
        previous_status: log.previous_status || null,
        new_status: log.new_status,
        amount: log.amount,
        details: log.details,
        ip_address: log.ip_address || null,
        created_at: log.created_at,
      })
    ).catch(() => {});
  }

  return log;
}

function syncTransactionToSupabase(tx: ServerPaymentTransaction): void {
  const sb = getServerSupabase();
  if (!sb) return;
  Promise.resolve(
    sb.from('payment_transactions').upsert(
      {
        id: tx.id,
        order_id: tx.order_id,
        order_code: tx.order_code,
        order_type: tx.order_type,
        invoice_id: tx.invoice_id,
        transaction_id: tx.transaction_id || null,
        provider: tx.provider,
        payment_method: tx.payment_method,
        amount: tx.amount,
        currency: tx.currency,
        status: tx.status,
        customer_name: tx.customer_name,
        customer_phone: tx.customer_phone,
        preorder_date: tx.preorder_date || null,
        preorder_slot: tx.preorder_slot || null,
        preorder_slot_id: tx.preorder_slot_id || null,
        verified_at: tx.verified_at || null,
        refunded_at: tx.refunded_at || null,
        refund_reason: tx.refund_reason || null,
        failure_reason: tx.failure_reason || null,
        raw_response: tx.raw_response || null,
        created_at: tx.created_at,
        updated_at: tx.updated_at,
      },
      { onConflict: 'invoice_id' }
    )
  ).catch(() => {});
}

// Clean expired slot holds
function cleanExpiredSlotHolds(): void {
  const now = Date.now();
  let changed = false;
  for (const hold of memoryStore.slotHolds) {
    if (hold.status === 'held' && hold.expires_at <= now) {
      hold.status = 'released';
      changed = true;
    }
  }
  if (changed) {
    savePaymentStoreToDisk();
  }
}

export function getPreorderSlotsAvailability(preorderDate: string) {
  cleanExpiredSlotHolds();
  return PREORDER_TIME_SLOTS.map((slot) => {
    const slotKey = `${preorderDate}__${slot.id}`;
    const activeCount = memoryStore.slotHolds.filter(
      (h) =>
        h.slot_key === slotKey &&
        (h.status === 'confirmed' || (h.status === 'held' && h.expires_at > Date.now()))
    ).length;
    const remaining = Math.max(0, slot.capacity - activeCount);
    return {
      ...slot,
      slot_key: slotKey,
      preorder_date: preorderDate,
      reserved_count: activeCount,
      remaining_capacity: remaining,
      is_full: remaining <= 0,
    };
  });
}

export function reservePreorderSlot(params: {
  preorderDate: string;
  preorderSlotId: string;
  preorderSlotLabel: string;
  orderId: string;
  orderCode: string;
  invoiceId: string;
}): { success: boolean; message?: string; slotKey: string; remaining: number } {
  cleanExpiredSlotHolds();
  const slotDef =
    PREORDER_TIME_SLOTS.find((s) => s.id === params.preorderSlotId) || PREORDER_TIME_SLOTS[0];
  const slotKey = `${params.preorderDate}__${slotDef.id}`;

  // Check if this order already has an active hold on this slot
  const existingHold = memoryStore.slotHolds.find(
    (h) =>
      (h.order_id === params.orderId || h.order_code === params.orderCode) &&
      h.slot_key === slotKey &&
      h.status !== 'released'
  );
  if (existingHold) {
    existingHold.invoice_id = params.invoiceId;
    if (existingHold.status === 'held') {
      existingHold.expires_at = Date.now() + HOLD_DURATION_MS;
    }
    savePaymentStoreToDisk();
    const activeCount = memoryStore.slotHolds.filter(
      (h) => h.slot_key === slotKey && h.status !== 'released'
    ).length;
    return {
      success: true,
      slotKey,
      remaining: Math.max(0, slotDef.capacity - activeCount),
    };
  }

  const activeCount = memoryStore.slotHolds.filter(
    (h) =>
      h.slot_key === slotKey &&
      (h.status === 'confirmed' || (h.status === 'held' && h.expires_at > Date.now()))
  ).length;

  if (activeCount >= slotDef.capacity) {
    return {
      success: false,
      message: 'এই ডেলিভারি স্লটটি ইতিমধ্যে পূর্ণ হয়ে গেছে। অনুগ্রহ করে অন্য একটি সময় নির্বাচন করুন। (Selected delivery slot is full)',
      slotKey,
      remaining: 0,
    };
  }

  // Release any previous held slots for the same order before creating the new hold
  for (const h of memoryStore.slotHolds) {
    if (
      (h.order_id === params.orderId || h.order_code === params.orderCode) &&
      h.status === 'held'
    ) {
      h.status = 'released';
    }
  }

  memoryStore.slotHolds.push({
    invoice_id: params.invoiceId,
    order_id: params.orderId,
    order_code: params.orderCode,
    slot_key: slotKey,
    preorder_date: params.preorderDate,
    preorder_slot: params.preorderSlotLabel || slotDef.labelBn,
    status: 'held',
    expires_at: Date.now() + HOLD_DURATION_MS,
    created_at: new Date().toISOString(),
  });
  savePaymentStoreToDisk();

  return {
    success: true,
    slotKey,
    remaining: Math.max(0, slotDef.capacity - (activeCount + 1)),
  };
}

export function confirmSlotHoldForOrder(orderCode: string, invoiceId?: string): void {
  let changed = false;
  for (const h of memoryStore.slotHolds) {
    if (
      (h.order_code === orderCode || (invoiceId && h.invoice_id === invoiceId)) &&
      h.status !== 'released'
    ) {
      h.status = 'confirmed';
      h.expires_at = Number.MAX_SAFE_INTEGER;
      changed = true;
    }
  }
  if (changed) savePaymentStoreToDisk();
}

export function releaseSlotHoldForOrder(orderCode: string, invoiceId?: string): void {
  let changed = false;
  for (const h of memoryStore.slotHolds) {
    if (
      (h.order_code === orderCode || (invoiceId && h.invoice_id === invoiceId)) &&
      h.status === 'held'
    ) {
      h.status = 'released';
      changed = true;
    }
  }
  if (changed) savePaymentStoreToDisk();
}

/**
 * Extract invoice ID from ZiniPay v1.0 payment_url ("https://secure.zinipay.com/payment/INVOICE_ID")
 */
function extractInvoiceIdFromPaymentUrl(paymentUrl?: string): string | undefined {
  if (!paymentUrl || typeof paymentUrl !== 'string') return undefined;
  try {
    const parsed = new URL(paymentUrl);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const lastSegment = segments[segments.length - 1];
    if (lastSegment && lastSegment.toLowerCase() !== 'payment') {
      return decodeURIComponent(lastSegment);
    }
  } catch {
    const parts = paymentUrl.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && last.toLowerCase() !== 'payment') return last;
  }
  return undefined;
}

/**
 * Call ZiniPay API v1.0 (`POST https://api.zinipay.com/v1/payment/create`)
 * Preferred Auth Header: `zini-api-key`
 * Also Supported Header: `zinipay-api-key`
 */
async function callZiniPayCreateApi(payload: {
  cus_name?: string;
  cus_email?: string;
  cus_telegram?: string | number;
  amount: number;
  metadata?: Record<string, unknown>;
  redirect_url: string;
  cancel_url?: string;
  webhook_url?: string;
}): Promise<{
  ok: boolean;
  payment_url?: string;
  invoice_id?: string;
  raw?: Record<string, unknown>;
  error?: string;
}> {
  if (!isRealZiniPayKeyConfigured()) {
    return { ok: false, error: 'ZINIPAY_API_KEY_NOT_CONFIGURED' };
  }

  const baseUrl = (ENV.ZINIPAY_BASE_URL || 'https://api.zinipay.com').replace(/\/+$/, '');

  // Ensure metadata stays within 1 KB JSON limit per ZiniPay Common Rules
  const cleanBody: Record<string, unknown> = {
    cus_name: payload.cus_name || 'Customer',
    cus_email: payload.cus_email || 'customer@pengufood.com',
    amount: Number(payload.amount),
    metadata: payload.metadata || {},
    redirect_url: payload.redirect_url,
    cancel_url: payload.cancel_url,
    webhook_url: payload.webhook_url,
  };

  if (
    payload.cus_telegram !== undefined &&
    payload.cus_telegram !== null &&
    String(payload.cus_telegram).trim().length > 0 &&
    String(payload.cus_telegram).trim().length <= 64
  ) {
    cleanBody.cus_telegram = String(payload.cus_telegram).trim();
  }

  try {
    const res = await fetch(`${baseUrl}/v1/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'zini-api-key': ENV.ZINIPAY_API_KEY,
      },
      body: JSON.stringify(cleanBody),
      signal: AbortSignal.timeout(8000),
    });
    const rawText = await res.text().catch(() => '');
    let data: Record<string, unknown> = {};
    try {
      if (rawText && !rawText.trim().startsWith('<')) {
        data = JSON.parse(rawText) as Record<string, unknown>;
      }
    } catch {
      data = {};
    }
    const paymentUrl =
      (data.payment_url as string) ||
      (data.paymentUrl as string) ||
      ((data.data as Record<string, unknown>)?.payment_url as string);

    if (
      res.ok &&
      (data.status === true || data.status === 'true' || Boolean(paymentUrl)) &&
      paymentUrl
    ) {
      if (
        String(data.environment || '').toLowerCase() === 'test' ||
        /\/testing\/payment\/test\//i.test(paymentUrl)
      ) {
        return {
          ok: false,
          error: 'ZiniPay API returned a sandbox/test URL instead of production checkout.',
          raw: data,
        };
      }
      const remoteInvoiceId =
        (data.invoice_id as string) ||
        (data.invoiceId as string) ||
        ((data.data as Record<string, unknown>)?.invoice_id as string) ||
        extractInvoiceIdFromPaymentUrl(paymentUrl) ||
        (data.val_id as string);
      return {
        ok: true,
        payment_url: paymentUrl,
        invoice_id: remoteInvoiceId,
        raw: data,
      };
    }

    return {
      ok: false,
      error: String(data.message || data.error || `ZiniPay HTTP ${res.status}`),
      raw: data,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'ZiniPay API unreachable' };
  }
}

/**
 * Call ZiniPay Verify API v1.0 (`POST https://api.zinipay.com/v1/payment/verify`)
 * Request Body: `{ "invoice_id": "INVOICE_ID" }`
 * Response:
 * {
 *   "cus_name": "John Doe",
 *   "cus_email": "john@example.com",
 *   "amount": 1200,
 *   "invoice_id": "INVOICE_ID",
 *   "payment_method": "bkash",
 *   "transaction_id": "TXN123456789",
 *   "status": "COMPLETED"
 * }
 */
export async function callZiniPayVerifyApi(params: {
  invoiceId?: string;
  transactionId?: string;
  expectedAmount?: number;
}): Promise<{
  ok: boolean;
  verifiedPaid: boolean;
  status: 'paid' | 'pending' | 'failed';
  amount?: number;
  currency?: string;
  invoice_id?: string;
  transaction_id?: string;
  payment_method?: ZiniPayMethodChannel;
  cus_name?: string;
  cus_email?: string;
  metadata?: Record<string, unknown>;
  raw?: Record<string, unknown>;
}> {
  if (!isRealZiniPayKeyConfigured()) {
    return { ok: false, verifiedPaid: false, status: 'pending' };
  }

  const baseUrl = (ENV.ZINIPAY_BASE_URL || 'https://api.zinipay.com').replace(/\/+$/, '');

  try {
    const endpoint = params.invoiceId
      ? `${baseUrl}/v1/payment/verify`
      : `${baseUrl}/api/trx/verify`;
    const bodyPayload = params.invoiceId
      ? { invoice_id: params.invoiceId }
      : {
          transaction_id: params.transactionId,
          amount: params.expectedAmount,
        };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'zini-api-key': ENV.ZINIPAY_API_KEY,
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(8000),
    });

    const rawText = await res.text().catch(() => '');
    let data: Record<string, unknown> = {};
    try {
      if (rawText && !rawText.trim().startsWith('<')) {
        data = JSON.parse(rawText) as Record<string, unknown>;
      }
    } catch {
      data = {};
    }
    if (res.ok && data && (data.status || data.invoice_id || data.transaction_id)) {
      const rawStatus = String(
        data.status || (data.data as Record<string, unknown>)?.status || ''
      ).toUpperCase();
      const isPaid =
        rawStatus === 'COMPLETED' ||
        rawStatus === 'PAID' ||
        rawStatus === 'SUCCESS' ||
        rawStatus === 'TRUE' ||
        data.verified === true;
      const isFailed =
        rawStatus === 'FAILED' || rawStatus === 'CANCELLED' || rawStatus === 'EXPIRED';

      const verifiedAmount = Number(
        data.amount ?? (data.data as Record<string, unknown>)?.amount ?? params.expectedAmount
      );
      const rawTrxId = String(
        data.transaction_id ||
          data.transactionId ||
          data.trx_id ||
          (data.data as Record<string, unknown>)?.transaction_id ||
          params.transactionId ||
          ''
      ).trim();
      const trxId =
        rawTrxId && rawTrxId.toUpperCase() !== 'N/A' && rawTrxId.toLowerCase() !== 'unknown'
          ? rawTrxId
          : '';

      const rawMethod = String(
        data.payment_method ||
          data.paymentMethod ||
          (data.data as Record<string, unknown>)?.payment_method ||
          'zinipay'
      ).toLowerCase();

      const methodChannel: ZiniPayMethodChannel = rawMethod.includes('bkash')
        ? 'bkash'
        : rawMethod.includes('nagad')
        ? 'nagad'
        : rawMethod.includes('rocket')
        ? 'rocket'
        : rawMethod.includes('upay')
        ? 'upay'
        : rawMethod.includes('card')
        ? 'card'
        : 'zinipay';

      const metadata =
        ((data.metadata || (data.data as Record<string, unknown>)?.metadata) as Record<
          string,
          unknown
        >) || {};

      return {
        ok: true,
        verifiedPaid: isPaid,
        status: isPaid ? 'paid' : isFailed ? 'failed' : 'pending',
        amount: verifiedAmount,
        currency: String(data.currency || 'BDT').toUpperCase(),
        invoice_id: String(data.invoice_id || params.invoiceId || ''),
        transaction_id: trxId || undefined,
        payment_method: methodChannel,
        cus_name: data.cus_name ? String(data.cus_name) : undefined,
        cus_email: data.cus_email ? String(data.cus_email) : undefined,
        metadata,
        raw: data,
      };
    }
  } catch {
    // Network or timeout error
  }

  return { ok: false, verifiedPaid: false, status: 'pending' };
}

/**
 * Create a new ZiniPay Online Payment Session (or record a COD transaction for Regular orders)
 */
export async function initiateOrderPayment(params: {
  orderId: string;
  orderCode: string;
  orderType: PaymentOrderType;
  paymentMethod: 'cod' | 'zinipay';
  preferredChannel?: ZiniPayMethodChannel;
  amount: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerTelegram?: string | number;
  preorderDate?: string;
  preorderSlotId?: string;
  preorderSlotLabel?: string;
  originUrl: string;
  ipAddress?: string;
}): Promise<{
  success: boolean;
  message?: string;
  transaction?: ServerPaymentTransaction;
  paymentUrl?: string;
  invoiceId?: string;
  slotRemaining?: number;
}> {
  const numericAmount = Number(params.amount);
  if (!numericAmount || isNaN(numericAmount) || numericAmount <= 0) {
    return { success: false, message: 'Invalid order payment amount.' };
  }

  // STRICT RULE: Pre-orders MUST use 100% online advance payment via ZiniPay. COD is forbidden!
  if (params.orderType === 'preorder' && params.paymentMethod === 'cod') {
    return {
      success: false,
      message:
        'প্রি-অর্ডারের জন্য ক্যাশ অন ডেলিভারি (COD) প্রযোজ্য নয়। ১০০% অনলাইন অগ্রিম পেমেন্ট আবশ্যক। (COD is not allowed for pre-orders)',
    };
  }

  // Prevent duplicate payment initiation if order is already paid
  const existingPaidTx = memoryStore.transactions.find(
    (t) =>
      (t.order_code === params.orderCode || t.order_id === params.orderId) &&
      t.status === 'paid'
  );
  if (existingPaidTx) {
    recordPaymentAuditLog({
      transaction_id: existingPaidTx.transaction_id,
      invoice_id: existingPaidTx.invoice_id,
      order_id: params.orderId,
      order_code: params.orderCode,
      event_type: 'DUPLICATE_PAYMENT_BLOCKED',
      actor: 'system',
      previous_status: 'paid',
      new_status: 'paid',
      amount: numericAmount,
      details: `Blocked duplicate payment initiation for already paid order #${params.orderCode}`,
      ip_address: params.ipAddress,
    });
    return {
      success: false,
      message: 'এই অর্ডারের পেমেন্ট ইতিমধ্যে সম্পন্ন হয়েছে। (Order is already paid)',
      transaction: existingPaidTx,
      invoiceId: existingPaidTx.invoice_id,
    };
  }

  const nowIso = new Date().toISOString();
  const invoiceId = `ZINI-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  // Handle COD for Regular Orders
  if (params.paymentMethod === 'cod') {
    const codTx: ServerPaymentTransaction = {
      id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      order_id: params.orderId,
      order_code: params.orderCode,
      order_type: 'regular',
      invoice_id: `COD-${params.orderCode}`,
      provider: 'cod',
      payment_method: 'cod',
      amount: numericAmount,
      currency: 'BDT',
      status: 'unpaid',
      customer_name: params.customerName,
      customer_phone: params.customerPhone,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const existingIdx = memoryStore.transactions.findIndex(
      (t) => t.order_code === params.orderCode && t.provider === 'cod'
    );
    if (existingIdx >= 0) {
      memoryStore.transactions[existingIdx] = codTx;
    } else {
      memoryStore.transactions.unshift(codTx);
    }
    savePaymentStoreToDisk();
    syncTransactionToSupabase(codTx);

    recordPaymentAuditLog({
      invoice_id: codTx.invoice_id,
      order_id: params.orderId,
      order_code: params.orderCode,
      event_type: 'COD_RECORDED',
      actor: 'customer',
      new_status: 'unpaid',
      amount: numericAmount,
      details: `Regular COD order #${params.orderCode} placed (Payable on delivery: ৳${numericAmount})`,
      ip_address: params.ipAddress,
    });

    return {
      success: true,
      transaction: codTx,
      invoiceId: codTx.invoice_id,
    };
  }

  // Reserve delivery slot in background if Pre-order
  let slotRemaining: number | undefined;
  const resolvedPreorderDate =
    params.preorderDate || new Date().toISOString().slice(0, 10);
  const resolvedPreorderSlotId = params.preorderSlotId || 'slot-shop-open';
  const resolvedPreorderSlotLabel =
    params.preorderSlotLabel || 'দোকান খুললেই ডেলিভারি';

  if (params.orderType === 'preorder') {
    const slotRes = reservePreorderSlot({
      preorderDate: resolvedPreorderDate,
      preorderSlotId: resolvedPreorderSlotId,
      preorderSlotLabel: resolvedPreorderSlotLabel,
      orderId: params.orderId,
      orderCode: params.orderCode,
      invoiceId,
    });
    if (!slotRes.success) {
      return {
        success: false,
        message: slotRes.message,
      };
    }
    slotRemaining = slotRes.remaining;

    recordPaymentAuditLog({
      invoice_id: invoiceId,
      order_id: params.orderId,
      order_code: params.orderCode,
      event_type: 'SLOT_RESERVED',
      actor: 'system',
      new_status: 'held',
      amount: numericAmount,
      details: `Reserved pre-order slot ${resolvedPreorderDate} (${resolvedPreorderSlotLabel}) for 15 minutes awaiting payment`,
      ip_address: params.ipAddress,
    });
  }

  // ZiniPay Common Rule: redirect_url domain must match the brand website domain.
  // Use canonical https://www.pengufood.com to avoid HTTP 308 apex->www redirects on webhooks and callbacks.
  const normalizedOrigin = /^https?:\/\/pengufood\.com$/i.test(params.originUrl)
    ? 'https://www.pengufood.com'
    : params.originUrl;
  const isRegisteredBrandOrigin = /^https?:\/\/(www\.)?pengufood\.com$/i.test(normalizedOrigin);
  const ziniBrandOrigin = isRegisteredBrandOrigin
    ? normalizedOrigin.replace(/^http:\/\//i, 'https://')
    : 'https://www.pengufood.com';
  const isPublicHttpsOrigin =
    typeof normalizedOrigin === 'string' &&
    /^https:\/\/(?!localhost|127\.0\.0\.1)/i.test(normalizedOrigin);

  const redirectUrl = `${ziniBrandOrigin}/orders/${encodeURIComponent(
    params.orderCode
  )}?payment_callback=success`;
  const cancelUrl = `${ziniBrandOrigin}/orders/${encodeURIComponent(
    params.orderCode
  )}?payment_callback=cancel`;
  const webhookUrl = `${isPublicHttpsOrigin ? normalizedOrigin : ziniBrandOrigin}/api/zinipay/webhook`;

  if (!isRealZiniPayKeyConfigured()) {
    if (params.orderType === 'preorder') {
      releaseSlotHoldForOrder(params.orderCode, invoiceId);
    }
    return {
      success: false,
      message:
        'প্রোডাকশন ZiniPay API Key (ZINIPAY_API_KEY) সার্ভারে সেট করা নেই। অনুগ্রহ করে লাইভ API Key কনফিগার করুন।',
    };
  }

  // Live Production ZiniPay API v1.0 call
  let paymentUrl = '';
  let finalInvoiceId = invoiceId;
  let rawCreateResponse: Record<string, unknown> = {
    mode: 'live_zinipay_api',
  };

  const cleanPhoneForEmail =
    String(params.customerPhone || '').replace(/\D/g, '') || 'customer';
  const apiResult = await callZiniPayCreateApi({
    cus_name: params.customerName || 'Customer',
    cus_email: params.customerEmail || `${cleanPhoneForEmail}@pengufood.com`,
    cus_telegram: params.customerTelegram,
    amount: numericAmount,
    metadata: {
      order_id: params.orderId,
      order_code: params.orderCode,
      customer_id: cleanPhoneForEmail,
      order_type: params.orderType,
      invoice_id: invoiceId,
    },
    redirect_url: redirectUrl,
    cancel_url: cancelUrl,
    webhook_url: webhookUrl,
  });

  if (!apiResult.ok || !apiResult.payment_url) {
    if (params.orderType === 'preorder') {
      releaseSlotHoldForOrder(params.orderCode, invoiceId);
    }
    return {
      success: false,
      message:
        apiResult.error && apiResult.error !== 'ZINIPAY_API_KEY_NOT_CONFIGURED'
          ? `ZiniPay গেটওয়ে ত্রুটি: ${apiResult.error}`
          : 'ZiniPay প্রোডাকশন পেমেন্ট সেশন তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
    };
  }

  paymentUrl = apiResult.payment_url;
  if (apiResult.invoice_id) {
    finalInvoiceId = apiResult.invoice_id;
  }
  if (apiResult.raw) {
    rawCreateResponse = apiResult.raw;
  }

  const newTx: ServerPaymentTransaction = {
    id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    order_id: params.orderId,
    order_code: params.orderCode,
    order_type: params.orderType,
    invoice_id: finalInvoiceId,
    provider: 'zinipay',
    payment_method: params.preferredChannel || 'zinipay',
    amount: numericAmount,
    currency: 'BDT',
    status: 'pending',
    customer_name: params.customerName,
    customer_phone: params.customerPhone,
    customer_email: params.customerEmail,
    preorder_date: params.preorderDate,
    preorder_slot: params.preorderSlotLabel,
    preorder_slot_id: params.preorderSlotId,
    payment_url: paymentUrl,
    raw_response: rawCreateResponse,
    created_at: nowIso,
    updated_at: nowIso,
  };

  memoryStore.transactions.unshift(newTx);
  savePaymentStoreToDisk();
  syncTransactionToSupabase(newTx);

  recordPaymentAuditLog({
    invoice_id: finalInvoiceId,
    order_id: params.orderId,
    order_code: params.orderCode,
    event_type: 'PAYMENT_INITIATED',
    actor: 'customer',
    previous_status: 'unpaid',
    new_status: 'pending',
    amount: numericAmount,
    details: `ZiniPay payment session initiated (${params.orderType.toUpperCase()}) for ৳${numericAmount}`,
    ip_address: params.ipAddress,
  });

  return {
    success: true,
    transaction: newTx,
    paymentUrl,
    invoiceId: finalInvoiceId,
    slotRemaining,
  };
}

/**
 * Server-Side Verification & State Transition (Never trusts frontend redirect alone)
 */
export async function verifyAndFinalizePayment(params: {
  invoiceId?: string;
  orderCode?: string;
  transactionId?: string;
  simulatedOutcome?: 'paid' | 'failed' | 'pending' | 'cancelled' | 'duplicate';
  selectedChannel?: ZiniPayMethodChannel;
  actor?: 'customer' | 'system' | 'zinipay_webhook' | 'admin';
  ipAddress?: string;
}): Promise<{
  success: boolean;
  alreadyPaid?: boolean;
  duplicatePrevented?: boolean;
  status: PaymentRecordStatus;
  orderStatusShouldBe: 'confirmed' | 'pending' | 'cancelled';
  messageBn: string;
  messageEn: string;
  transaction?: ServerPaymentTransaction;
}> {
  await hydratePaymentStoreFromSupabase();
  let tx = memoryStore.transactions.find(
    (t) =>
      (params.invoiceId &&
        (t.invoice_id === params.invoiceId ||
          String((t.raw_response as Record<string, unknown>)?.val_id || '') === params.invoiceId)) ||
      (params.orderCode && t.order_code === params.orderCode)
  );

  // If transaction was initiated on another instance/session, verify directly with ZiniPay API and hydrate it
  if (!tx && params.invoiceId && isRealZiniPayKeyConfigured()) {
    const remoteCheck = await callZiniPayVerifyApi({
      invoiceId: params.invoiceId,
      transactionId: params.transactionId,
    });
    if (remoteCheck.ok) {
      const nowIso = new Date().toISOString();
      const meta = (remoteCheck.metadata || {}) as Record<string, unknown>;
      const resolvedCode = String(
        meta.order_code || params.orderCode || `PF-${params.invoiceId.slice(0, 6).toUpperCase()}`
      );
      tx = {
        id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        order_id: String(meta.order_id || resolvedCode),
        order_code: resolvedCode,
        order_type: meta.order_type === 'preorder' ? 'preorder' : 'regular',
        invoice_id: remoteCheck.invoice_id || params.invoiceId,
        transaction_id: remoteCheck.transaction_id,
        provider: 'zinipay',
        payment_method: remoteCheck.payment_method || 'zinipay',
        amount: Number(remoteCheck.amount || 0),
        currency: 'BDT',
        status: 'pending',
        customer_name: remoteCheck.cus_name || 'Customer',
        customer_phone: String(meta.customer_id || ''),
        customer_email: remoteCheck.cus_email,
        raw_response: remoteCheck.raw,
        created_at: nowIso,
        updated_at: nowIso,
      };
      memoryStore.transactions.unshift(tx);
      savePaymentStoreToDisk();
    }
  }

  if (!tx) {
    return {
      success: false,
      status: 'unpaid',
      orderStatusShouldBe: 'pending',
      messageBn: 'পেমেন্ট ইনভয়েস খুঁজে পাওয়া যায়নি।',
      messageEn: 'Payment invoice not found.',
    };
  }

  // 1. Check Duplicate / Already Paid Idempotency Lock
  if (tx.status === 'paid' || params.simulatedOutcome === 'duplicate') {
    const cleanTrx = (params.transactionId || tx.transaction_id || '').trim().toUpperCase();
    if (tx.status === 'paid') {
      recordPaymentAuditLog({
        transaction_id: tx.transaction_id,
        invoice_id: tx.invoice_id,
        order_id: tx.order_id,
        order_code: tx.order_code,
        event_type: 'DUPLICATE_PAYMENT_BLOCKED',
        actor: params.actor || 'system',
        previous_status: 'paid',
        new_status: 'paid',
        amount: tx.amount,
        details: `Idempotency guard prevented duplicate confirmation for invoice ${tx.invoice_id} (TrxID: ${cleanTrx || 'N/A'})`,
        ip_address: params.ipAddress,
      });

      return {
        success: true,
        alreadyPaid: true,
        duplicatePrevented: true,
        status: 'paid',
        orderStatusShouldBe: 'confirmed',
        messageBn: 'এই পেমেন্টটি ইতিমধ্যে ভেরিফাই ও কনফার্ম করা হয়েছে (ডুপ্লিকেট পেমেন্ট প্রতিরোধ করা হয়েছে)।',
        messageEn: 'Payment already verified and confirmed (Duplicate payment prevented).',
        transaction: tx,
      };
    }
  }

  // Check if a provided transactionId was already consumed by a DIFFERENT order
  if (params.transactionId) {
    const normTrx = params.transactionId.trim().toUpperCase();
    const usedByOther = memoryStore.transactions.find(
      (other) =>
        other.id !== tx.id &&
        other.status === 'paid' &&
        other.transaction_id?.toUpperCase() === normTrx
    );
    if (usedByOther || memoryStore.consumedTrxIds.includes(`${normTrx}__OTHER`)) {
      recordPaymentAuditLog({
        transaction_id: normTrx,
        invoice_id: tx.invoice_id,
        order_id: tx.order_id,
        order_code: tx.order_code,
        event_type: 'DUPLICATE_PAYMENT_BLOCKED',
        actor: params.actor || 'system',
        previous_status: tx.status,
        new_status: tx.status,
        amount: tx.amount,
        details: `Rejected reused Transaction ID ${normTrx} (already consumed on order #${usedByOther?.order_code || 'another'})`,
        ip_address: params.ipAddress,
      });

      return {
        success: false,
        duplicatePrevented: true,
        status: tx.status,
        orderStatusShouldBe: 'pending',
        messageBn: `এই ট্রানজেকশন আইডি (${normTrx}) ইতিমধ্যে অন্য অর্ডারে ব্যবহৃত হয়েছে! ডুপ্লিকেট ট্রানজেকশন ব্লক করা হয়েছে।`,
        messageEn: `Transaction ID (${normTrx}) has already been used! Duplicate transaction blocked.`,
        transaction: tx,
      };
    }
  }

  // 2. Enforce Production ZiniPay API verification; never allow customer-side simulatedOutcome to bypass gateway verification
  const allowAdminOverride = params.actor === 'admin' && Boolean(params.simulatedOutcome);
  let resolvedOutcome: 'paid' | 'failed' | 'pending' | 'cancelled' =
    params.simulatedOutcome === 'cancelled' || params.simulatedOutcome === 'failed'
      ? params.simulatedOutcome
      : allowAdminOverride
      ? params.simulatedOutcome === 'duplicate'
        ? 'paid'
        : params.simulatedOutcome || 'pending'
      : 'pending';
  let verifiedMethod: ZiniPayMethodChannel = params.selectedChannel || tx.payment_method;
  let verifiedTrxId = params.transactionId?.trim().toUpperCase() || tx.transaction_id;
  let verifiedAmount = tx.amount;
  let verifiedCurrency = 'BDT';

  if (tx.provider === 'zinipay' && isRealZiniPayKeyConfigured() && !allowAdminOverride) {
    const remoteVerify = await callZiniPayVerifyApi({
      invoiceId: tx.invoice_id,
      transactionId: verifiedTrxId,
      expectedAmount: tx.amount,
    });
    if (remoteVerify.ok) {
      if (
        remoteVerify.status === 'paid' ||
        remoteVerify.status === 'failed' ||
        resolvedOutcome !== 'cancelled'
      ) {
        resolvedOutcome = remoteVerify.status;
      }
      if (remoteVerify.payment_method) verifiedMethod = remoteVerify.payment_method;
      if (remoteVerify.transaction_id) verifiedTrxId = remoteVerify.transaction_id;
      if (remoteVerify.amount !== undefined) verifiedAmount = remoteVerify.amount;
      if (remoteVerify.currency) verifiedCurrency = remoteVerify.currency;

      // Verify metadata order_id / order_code if present
      if (
        remoteVerify.metadata?.order_code &&
        String(remoteVerify.metadata.order_code) !== tx.order_code
      ) {
        return {
          success: false,
          status: 'failed',
          orderStatusShouldBe: 'pending',
          messageBn: 'অর্ডার আইডি অমিল! পেমেন্ট ভেরিফিকেশন ব্যর্থ হয়েছে।',
          messageEn: 'Order ID mismatch during server-side verification.',
          transaction: tx,
        };
      }
    }
  }

  // 3. Strictly verify Amount and Currency before marking Paid
  if (resolvedOutcome === 'paid') {
    if (Math.abs(Number(verifiedAmount) - Number(tx.amount)) > 0.01 || verifiedCurrency !== 'BDT') {
      tx.status = 'failed';
      tx.failure_reason = `Amount/Currency mismatch: expected ${tx.amount} BDT, got ${verifiedAmount} ${verifiedCurrency}`;
      tx.updated_at = new Date().toISOString();
      savePaymentStoreToDisk();
      syncTransactionToSupabase(tx);

      recordPaymentAuditLog({
        transaction_id: verifiedTrxId,
        invoice_id: tx.invoice_id,
        order_id: tx.order_id,
        order_code: tx.order_code,
        event_type: 'PAYMENT_FAILED',
        actor: params.actor || 'system',
        previous_status: 'pending',
        new_status: 'failed',
        amount: tx.amount,
        details: tx.failure_reason,
        ip_address: params.ipAddress,
      });

      return {
        success: false,
        status: 'failed',
        orderStatusShouldBe: 'pending',
        messageBn: 'পেমেন্টের পরিমাণ সঠিক নয়! ভেরিফিকেশন ব্যর্থ হয়েছে।',
        messageEn: 'Payment amount or currency mismatch! Verification failed.',
        transaction: tx,
      };
    }

    const finalTrxId =
      verifiedTrxId ||
      `ZP${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const prevStatus = tx.status;
    const verificationSource: 'webhook' | 'manual' =
      params.actor === 'zinipay_webhook' ? 'webhook' : 'manual';
    tx.status = 'paid';
    tx.payment_method = verifiedMethod;
    tx.transaction_id = finalTrxId;
    tx.verified_at = new Date().toISOString();
    tx.verified_by = verificationSource;
    tx.updated_at = tx.verified_at;
    tx.failure_reason = undefined;

    if (!memoryStore.consumedTrxIds.includes(finalTrxId)) {
      memoryStore.consumedTrxIds.push(finalTrxId);
    }

    confirmSlotHoldForOrder(tx.order_code, tx.invoice_id);
    savePaymentStoreToDisk();
    syncTransactionToSupabase(tx);

    recordPaymentAuditLog({
      transaction_id: finalTrxId,
      invoice_id: tx.invoice_id,
      order_id: tx.order_id,
      order_code: tx.order_code,
      event_type: 'PAYMENT_VERIFIED_PAID',
      actor: params.actor || 'system',
      previous_status: prevStatus,
      new_status: 'paid',
      amount: tx.amount,
      details: `Verified ZiniPay payment (${verifiedMethod.toUpperCase()}) via ${
        verificationSource === 'webhook' ? 'ZiniPay Webhook' : 'Manual Verification'
      } — TrxID: ${finalTrxId} for Order #${tx.order_code} (৳${tx.amount} BDT)`,
      ip_address: params.ipAddress,
    });

    return {
      success: true,
      status: 'paid',
      orderStatusShouldBe: 'confirmed',
      messageBn: `পেমেন্ট সফলভাবে ভেরিফাই হয়েছে! (TrxID: ${finalTrxId})`,
      messageEn: `Payment verified successfully! (TrxID: ${finalTrxId})`,
      transaction: tx,
    };
  }

  if (resolvedOutcome === 'failed' || resolvedOutcome === 'cancelled') {
    const prevStatus = tx.status;
    tx.status = 'failed';
    tx.payment_method = verifiedMethod;
    tx.failure_reason =
      resolvedOutcome === 'cancelled'
        ? 'Customer cancelled payment on ZiniPay gateway'
        : 'Payment declined or expired on ZiniPay gateway';
    tx.updated_at = new Date().toISOString();

    releaseSlotHoldForOrder(tx.order_code, tx.invoice_id);
    savePaymentStoreToDisk();
    syncTransactionToSupabase(tx);

    recordPaymentAuditLog({
      invoice_id: tx.invoice_id,
      order_id: tx.order_id,
      order_code: tx.order_code,
      event_type: resolvedOutcome === 'cancelled' ? 'PAYMENT_CANCELLED' : 'PAYMENT_FAILED',
      actor: params.actor || 'customer',
      previous_status: prevStatus,
      new_status: 'failed',
      amount: tx.amount,
      details: `${tx.failure_reason} — Order #${tx.order_code} kept unpaid for retry.`,
      ip_address: params.ipAddress,
    });

    return {
      success: false,
      status: 'failed',
      orderStatusShouldBe: 'pending',
      messageBn:
        resolvedOutcome === 'cancelled'
          ? 'পেমেন্ট বাতিল করা হয়েছে। অর্ডারটি আনপেইড অবস্থায় আছে, আপনি পুনরায় পেমেন্ট করতে পারবেন।'
          : 'পেমেন্ট ব্যর্থ হয়েছে। আপনি পুনরায় চেষ্টা (Retry) করতে পারবেন।',
      messageEn:
        resolvedOutcome === 'cancelled'
          ? 'Payment was cancelled. Order remains unpaid and you can retry payment.'
          : 'Payment failed. Order remains unpaid and you can retry payment.',
      transaction: tx,
    };
  }

  // Pending state
  tx.status = 'pending';
  tx.payment_method = verifiedMethod;
  if (verifiedTrxId) tx.transaction_id = verifiedTrxId;
  tx.updated_at = new Date().toISOString();
  savePaymentStoreToDisk();
  syncTransactionToSupabase(tx);

  return {
    success: true,
    status: 'pending',
    orderStatusShouldBe: 'pending',
    messageBn: 'পেমেন্ট এখনো পেন্ডিং অবস্থায় আছে। যাচাই সম্পন্ন হলে অর্ডার কনফার্ম হবে।',
    messageEn: 'Payment is currently pending verification.',
    transaction: tx,
  };
}

/**
 * Admin Refund Management
 */
export function refundPaymentTransaction(params: {
  invoiceId?: string;
  orderCode?: string;
  reason: string;
  ipAddress?: string;
}): {
  success: boolean;
  messageBn: string;
  messageEn: string;
  transaction?: ServerPaymentTransaction;
} {
  const tx = memoryStore.transactions.find(
    (t) =>
      (params.invoiceId && t.invoice_id === params.invoiceId) ||
      (params.orderCode && t.order_code === params.orderCode)
  );

  if (!tx) {
    return {
      success: false,
      messageBn: 'ট্রানজেকশন খুঁজে পাওয়া যায়নি।',
      messageEn: 'Transaction not found.',
    };
  }

  if (tx.status === 'refunded') {
    return {
      success: false,
      messageBn: 'এই পেমেন্টটি ইতিমধ্যে রিফান্ড করা হয়েছে।',
      messageEn: 'This payment has already been refunded.',
      transaction: tx,
    };
  }

  const prevStatus = tx.status;
  const nowIso = new Date().toISOString();
  tx.status = 'refunded';
  tx.refunded_at = nowIso;
  tx.refund_reason = params.reason.trim() || 'Admin initiated refund';
  tx.updated_at = nowIso;

  releaseSlotHoldForOrder(tx.order_code, tx.invoice_id);
  savePaymentStoreToDisk();
  syncTransactionToSupabase(tx);

  recordPaymentAuditLog({
    transaction_id: tx.transaction_id,
    invoice_id: tx.invoice_id,
    order_id: tx.order_id,
    order_code: tx.order_code,
    event_type: 'PAYMENT_REFUNDED',
    actor: 'admin',
    previous_status: prevStatus,
    new_status: 'refunded',
    amount: tx.amount,
    details: `Refunded ৳${tx.amount} BDT for Order #${tx.order_code}. Reason: ${tx.refund_reason}`,
    ip_address: params.ipAddress,
  });

  return {
    success: true,
    messageBn: `অর্ডার #${tx.order_code}-এর ৳${tx.amount} সফলভাবে রিফান্ড হিসেবে মার্ক করা হয়েছে।`,
    messageEn: `Order #${tx.order_code} (৳${tx.amount}) marked as refunded.`,
    transaction: tx,
  };
}

export function getAllPaymentTransactions(): ServerPaymentTransaction[] {
  return memoryStore.transactions;
}

export function getTransactionByInvoiceOrOrder(
  idOrCode: string
): ServerPaymentTransaction | undefined {
  return memoryStore.transactions.find(
    (t) =>
      t.invoice_id === idOrCode ||
      t.order_code === idOrCode ||
      t.order_id === idOrCode ||
      t.id === idOrCode
  );
}

export function getAllPaymentAuditLogs(): ServerPaymentAuditLog[] {
  return memoryStore.auditLogs;
}
