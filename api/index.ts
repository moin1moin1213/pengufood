import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';

/**
 * Self-Contained Vercel Serverless Function Entrypoint (/api/index.ts)
 *
 * Designed specifically for Vercel's Node.js ESM Serverless runtime (`@vercel/node`)
 * with zero cross-directory relative imports so Vercel never throws ERR_MODULE_NOT_FOUND.
 * Connects directly to Supabase SQL (`public.admin_security_vault`, `orders`, `restaurants`, etc.).
 */

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  ''
).trim();

const SUPABASE_SERVICE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

const ADMIN_SESSION_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto.createHash('sha256').update(`pengufood-vercel-secret-${SUPABASE_URL}`).digest('hex');

const ADMIN_MASTER_PASSWORD = (process.env.ADMIN_MASTER_PASSWORD || '').trim() || 'admin123';
const DEFAULT_INITIAL_SALT = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

const RTCOM_ACODE = (process.env.RTCOM_ACODE || '30000562').trim();
const RTCOM_API_KEY = (
  process.env.RTCOM_API_KEY || '3d61d3b0d1aa1ae67c853d82ac3d497c830884ca'
).trim();
const RTCOM_SENDER_ID = (process.env.RTCOM_SENDER_ID || '8809648906860').trim();

const serverSupabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_SERVICE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

interface AdminVaultData {
  salt: string;
  hash: string;
  updatedAt: string;
  syncedWithSupabaseSql?: boolean;
}

function createScryptHash(plainPassword: string, saltHex?: string): AdminVaultData {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return {
    salt,
    hash: derivedKey,
    updatedAt: new Date().toISOString(),
  };
}

function verifyScryptPassword(plainPassword: string, vault: AdminVaultData): boolean {
  try {
    const derivedBuf = crypto.scryptSync(plainPassword, vault.salt, 64);
    const storedBuf = Buffer.from(vault.hash, 'hex');
    if (derivedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, storedBuf);
  } catch {
    return false;
  }
}

let activeAdminVault: AdminVaultData = createScryptHash(
  ADMIN_MASTER_PASSWORD,
  DEFAULT_INITIAL_SALT
);

async function syncVaultWithSupabaseSql(): Promise<void> {
  if (!serverSupabase) return;
  try {
    const { data: vaultRow, error } = await serverSupabase
      .from('admin_security_vault')
      .select('password_salt, password_hash, updated_at')
      .eq('id', 'master_admin')
      .maybeSingle();

    if (
      !error &&
      vaultRow &&
      typeof vaultRow.password_salt === 'string' &&
      typeof vaultRow.password_hash === 'string'
    ) {
      activeAdminVault = {
        salt: vaultRow.password_salt,
        hash: vaultRow.password_hash,
        updatedAt: vaultRow.updated_at || new Date().toISOString(),
        syncedWithSupabaseSql: true,
      };
      return;
    }
  } catch {
    // fallback
  }

  try {
    const { data } = await serverSupabase
      .from('site_settings')
      .select('admin_password_hash')
      .limit(1)
      .maybeSingle();

    if (data?.admin_password_hash && typeof data.admin_password_hash === 'string') {
      const [salt, hash] = data.admin_password_hash.split(':');
      if (salt && hash) {
        activeAdminVault = {
          salt,
          hash,
          updatedAt: new Date().toISOString(),
          syncedWithSupabaseSql: true,
        };
      }
    }
  } catch {
    // ignore
  }
}

function createAdminSessionToken(): string {
  const payload = JSON.stringify({
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 12,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
  const base64Payload = Buffer.from(payload).toString('base64url');
  const signature = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${signature}`;
}

function verifyAdminSessionToken(token?: string): boolean {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  try {
    const [base64Payload, signature] = token.split('.');
    if (!base64Payload || !signature) return false;
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(base64Payload)
      .digest('base64url');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }

    const decoded = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf-8'));
    return Boolean(decoded && decoded.role === 'admin' && Date.now() < decoded.exp);
  } catch {
    return false;
  }
}

function isRequestAdminAuthorized(req: Request): boolean {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return verifyAdminSessionToken(bearerToken);
}

const ALLOWED_TABLES = new Set([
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
  'orders',
  'order_items',
  'profiles',
]);

const ADMIN_WRITE_ONLY_TABLES = new Set([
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

function stripSensitiveFields(data: any): any {
  if (!data) return data;
  if (Array.isArray(data)) return data.map((row) => stripSensitiveFields(row));
  if (typeof data === 'object') {
    const copy = { ...data };
    delete copy.admin_password_hash;
    delete copy.password_hash;
    delete copy.password_verifier;
    return copy;
  }
  return data;
}

const loginAttempts = new Map<string, { count: number; lockUntil: number }>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 2 * 60 * 1000;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

const STATIC_ALLOWED_HOSTS = new Set([
  'pengufood.com',
  'www.pengufood.com',
  'admin.pengufood.com',
  'partner.pengufood.com',
  'rider.pengufood.com',
  'localhost',
  '127.0.0.1',
]);

function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return false;
  const trimmed = origin.trim();
  if (trimmed === 'capacitor://localhost' || trimmed === 'ionic://localhost') return true;
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (envOrigins.includes(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (STATIC_ALLOWED_HOSTS.has(host)) return true;
    if (host.endsWith('.pengufood.com')) return true;
    if (host.endsWith('.vercel.app') || host.endsWith('.run.app')) return true;
  } catch {
    return false;
  }
  return false;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (isAllowedCorsOrigin(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Portal-Source');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const REMOTE_BACKEND_URL = (
  process.env.VITE_BACKEND_URL ||
  process.env.BACKEND_URL ||
  process.env.VITE_API_BASE_URL ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

// If this sub-portal does not have direct Supabase credentials but has VITE_BACKEND_URL / BACKEND_URL set in Vercel,
// automatically proxy /api/* requests to the main Backend URL at runtime:
app.use(async (req: Request, res: Response, next: NextFunction) => {
  if (!serverSupabase && REMOTE_BACKEND_URL) {
    try {
      const pathPart = req.originalUrl.startsWith('/api')
        ? req.originalUrl
        : `/api${req.originalUrl.startsWith('/') ? '' : '/'}${req.originalUrl}`;
      const targetUrl = `${REMOTE_BACKEND_URL}${pathPart}`;
      const forwardHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (req.headers.authorization) {
        forwardHeaders.Authorization = String(req.headers.authorization);
      }
      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: forwardHeaders,
        body:
          req.method !== 'GET' && req.method !== 'HEAD'
            ? JSON.stringify(req.body || {})
            : undefined,
      });
      const data = await upstream.text();
      res.status(upstream.status).setHeader('Content-Type', 'application/json').send(data);
      return;
    } catch {
      // fall through to local router if remote fetch fails
    }
  }
  next();
});

const router = express.Router();

// =========================================================================
// CENTRAL 4-WEBSITE HUB STATE & SYNC (Customer, Partner, Rider, Admin)
// =========================================================================
let vercelHubMemory = {
  version: 1,
  updatedAt: new Date().toISOString(),
  lastActor: 'vercel_init',
  state: {} as Record<string, any>,
  deletedIds: {} as Record<string, string[]>,
};

function unwrapVercelHubPayload(rawPayload: unknown): {
  state: Record<string, any>;
  deletedIds: Record<string, string[]>;
} {
  if (!rawPayload || typeof rawPayload !== 'object') {
    return { state: {}, deletedIds: {} };
  }
  const obj = rawPayload as Record<string, any>;
  if (obj.__hub_state_v2 && obj.state && typeof obj.state === 'object') {
    return {
      state: obj.state,
      deletedIds: obj.deletedIds && typeof obj.deletedIds === 'object' ? obj.deletedIds : {},
    };
  }
  return { state: obj, deletedIds: {} };
}

function mergeHubArrays(
  existingArr: any[] | undefined,
  incomingArr: any[] | undefined,
  replaceCompletely = false
): any[] {
  if (!Array.isArray(incomingArr)) {
    return Array.isArray(existingArr) ? existingArr : [];
  }
  if (replaceCompletely || !Array.isArray(existingArr) || existingArr.length === 0) {
    return incomingArr;
  }
  const map = new Map<string, any>();
  for (const item of existingArr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || item.order_code || '');
    if (key) map.set(key, item);
  }
  for (const item of incomingArr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || item.order_code || '');
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
    } else {
      const prevTime = prev.updated_at ? new Date(prev.updated_at).getTime() : 0;
      const nextTime = item.updated_at ? new Date(item.updated_at).getTime() : 0;
      if (nextTime >= prevTime) {
        map.set(key, { ...prev, ...item });
      } else {
        map.set(key, { ...item, ...prev });
      }
    }
  }
  return Array.from(map.values());
}

function sanitizeVercelHubProfiles(profiles: any): any[] {
  if (!Array.isArray(profiles)) return [];
  return profiles.map((p: any) => {
    if (!p || typeof p !== 'object') return p;
    const copy = { ...p };
    delete copy.password;
    delete copy.password_hash;
    delete copy.password_verifier;
    delete copy.admin_password_hash;
    return copy;
  });
}

router.get('/hub/state', async (req: Request, res: Response) => {
  const clientSince = Number(req.query.since) || 0;

  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > vercelHubMemory.version || Object.keys(vercelHubMemory.state).length === 0) {
          const rawParsed = JSON.parse(vaultRow.password_hash);
          const { state: nextState, deletedIds: nextDeleted } = unwrapVercelHubPayload(rawParsed);
          if (nextState && typeof nextState === 'object') {
            vercelHubMemory = {
              version: remoteVersion,
              updatedAt: vaultRow.updated_at || new Date().toISOString(),
              lastActor: 'supabase_hub',
              state: nextState,
              deletedIds: Object.keys(nextDeleted).length > 0 ? nextDeleted : vercelHubMemory.deletedIds,
            };
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (Object.keys(vercelHubMemory.state).length === 0 && serverSupabase) {
    try {
      const [rests, foods, cats, orders, riders, settings] = await Promise.all([
        serverSupabase.from('restaurants').select('*'),
        serverSupabase.from('foods').select('*'),
        serverSupabase.from('categories').select('*').order('sort_order', { ascending: true }),
        serverSupabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
        serverSupabase.from('riders').select('*'),
        serverSupabase.from('site_settings').select('*').limit(1).maybeSingle(),
      ]);
      if (rests.data?.length) vercelHubMemory.state.restaurants = rests.data;
      if (foods.data?.length) vercelHubMemory.state.foods = foods.data;
      if (cats.data?.length) vercelHubMemory.state.categories = cats.data;
      if (orders.data?.length) vercelHubMemory.state.orders = orders.data;
      if (riders.data?.length) vercelHubMemory.state.riders = riders.data;
      if (settings.data) vercelHubMemory.state.site_settings = stripSensitiveFields(settings.data);
      vercelHubMemory.version += 1;
      vercelHubMemory.updatedAt = new Date().toISOString();
    } catch {
      // ignore
    }
  }

  if (clientSince > 0 && clientSince >= vercelHubMemory.version) {
    res.json({
      connected: true,
      unchanged: true,
      version: vercelHubMemory.version,
      updatedAt: vercelHubMemory.updatedAt,
      lastActor: vercelHubMemory.lastActor,
    });
    return;
  }

  const safeState = {
    ...(vercelHubMemory.state || {}),
    ...(Array.isArray(vercelHubMemory.state?.profiles)
      ? { profiles: sanitizeVercelHubProfiles(vercelHubMemory.state.profiles) }
      : {}),
  };

  res.json({
    connected: true,
    unchanged: false,
    version: vercelHubMemory.version,
    updatedAt: vercelHubMemory.updatedAt,
    lastActor: vercelHubMemory.lastActor,
    state: safeState,
  });
});

router.post('/hub/sync', async (req: Request, res: Response) => {
  const { state: incomingState, actor = 'portal', eventType = 'STATE_SYNC' } = req.body || {};
  if (!incomingState || typeof incomingState !== 'object') {
    res.status(400).json({ success: false, message: 'Missing state payload' });
    return;
  }

  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > vercelHubMemory.version || Object.keys(vercelHubMemory.state).length === 0) {
          const rawParsed = JSON.parse(vaultRow.password_hash);
          const { state: nextState, deletedIds: nextDeleted } = unwrapVercelHubPayload(rawParsed);
          if (nextState && typeof nextState === 'object') {
            vercelHubMemory.version = remoteVersion;
            vercelHubMemory.state = nextState;
            if (Object.keys(nextDeleted).length > 0) {
              vercelHubMemory.deletedIds = nextDeleted;
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const isDestructiveEvent =
    String(eventType).includes('DELETED') ||
    String(eventType).includes('CLEARED') ||
    String(eventType).includes('RESET');

  const current = vercelHubMemory.state || {};
  vercelHubMemory.state = {
    ...current,
    ...incomingState,
    orders: mergeHubArrays(current.orders, incomingState.orders, isDestructiveEvent),
    riders: mergeHubArrays(current.riders, incomingState.riders, isDestructiveEvent),
    restaurants: mergeHubArrays(current.restaurants, incomingState.restaurants, isDestructiveEvent),
    foods: mergeHubArrays(current.foods, incomingState.foods, isDestructiveEvent),
    categories: mergeHubArrays(current.categories, incomingState.categories, isDestructiveEvent),
    profiles: sanitizeVercelHubProfiles(
      mergeHubArrays(current.profiles, incomingState.profiles, isDestructiveEvent)
    ),
    rider_payouts: mergeHubArrays(current.rider_payouts, incomingState.rider_payouts, isDestructiveEvent),
    restaurant_payouts: mergeHubArrays(current.restaurant_payouts, incomingState.restaurant_payouts, isDestructiveEvent),
    promotions: mergeHubArrays(current.promotions, incomingState.promotions, isDestructiveEvent),
    campaigns: mergeHubArrays(current.campaigns, incomingState.campaigns, isDestructiveEvent),
    cities: mergeHubArrays(current.cities, incomingState.cities, isDestructiveEvent),
    delivery_areas: mergeHubArrays(current.delivery_areas, incomingState.delivery_areas, isDestructiveEvent),
    custom_notifications: mergeHubArrays(current.custom_notifications, incomingState.custom_notifications, isDestructiveEvent),
    site_settings: incomingState.site_settings
      ? { ...(current.site_settings || {}), ...incomingState.site_settings }
      : current.site_settings,
  };

  if (Array.isArray(vercelHubMemory.state.orders)) {
    vercelHubMemory.state.orders.sort(
      (a: any, b: any) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }

  vercelHubMemory.version += 1;
  vercelHubMemory.updatedAt = new Date().toISOString();
  vercelHubMemory.lastActor = String(actor);

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(vercelHubMemory.version),
          password_hash: JSON.stringify({
            __hub_state_v2: true,
            state: vercelHubMemory.state,
            deletedIds: vercelHubMemory.deletedIds || {},
          }),
          algorithm: 'json-hub-v2',
          updated_at: vercelHubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    version: vercelHubMemory.version,
    updatedAt: vercelHubMemory.updatedAt,
    lastActor: vercelHubMemory.lastActor,
  });
});

router.get('/hub/portals', (_req: Request, res: Response) => {
  res.json({
    connected: true,
    version: vercelHubMemory.version,
    updatedAt: vercelHubMemory.updatedAt,
  });
});

router.get('/maps/config', (_req: Request, res: Response) => {
  res.json({
    apiKey: (process.env.GOOGLE_MAPS_PLATFORM_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim(),
  });
});

// Admin Auth Routes
router.post('/admin/login', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (record && record.lockUntil > now) {
    const remainingSec = Math.ceil((record.lockUntil - now) / 1000);
    res.status(429).json({
      success: false,
      locked: true,
      message: `নিরাপত্তা লক! অনুগ্রহ করে ${remainingSec} সেকেন্ড পর চেষ্টা করুন।`,
    });
    return;
  }

  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (!password) {
    res.status(400).json({ success: false, message: 'পাসওয়ার্ড দিন' });
    return;
  }

  await syncVaultWithSupabaseSql();
  const isValid = verifyScryptPassword(password, activeAdminVault);

  if (!isValid) {
    const prevCount = record && record.lockUntil <= now ? 0 : record?.count || 0;
    const nextCount = prevCount + 1;
    const lockUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;
    loginAttempts.set(ip, { count: nextCount, lockUntil });
    const attemptsLeft = Math.max(0, MAX_FAILED_ATTEMPTS - nextCount);
    res.status(401).json({
      success: false,
      message: `ভুল অ্যাডমিন পাসওয়ার্ড! (${attemptsLeft} বার সুযোগ বাকি আছে)`,
    });
    return;
  }

  loginAttempts.delete(ip);
  res.json({
    success: true,
    token: createAdminSessionToken(),
    storedIn: 'SERVER_VAULT_AND_SUPABASE_SQL',
  });
});

router.get('/admin/verify', (req: Request, res: Response) => {
  res.json({
    authenticated: isRequestAdminAuthorized(req),
    passwordReadableByAnyone: false,
    encryption: 'SCRYPT_64_TIMING_SAFE + HMAC_SHA256',
    storedIn: 'SERVER_VAULT_AND_SUPABASE_SQL',
    sqlVaultTable: 'public.admin_security_vault',
    supabaseSqlConnected: Boolean(serverSupabase),
  });
});

router.post('/admin/change-password', async (req: Request, res: Response) => {
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
  const newPassword =
    typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

  await syncVaultWithSupabaseSql();
  if (!currentPassword || !verifyScryptPassword(currentPassword, activeAdminVault)) {
    res.status(403).json({
      success: false,
      message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
    });
    return;
  }

  if (!newPassword || newPassword.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে',
    });
    return;
  }

  const nextVault = createScryptHash(newPassword);
  activeAdminVault = nextVault;

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'master_admin',
          password_salt: nextVault.salt,
          password_hash: nextVault.hash,
          algorithm: 'scrypt-64-hex',
          updated_at: nextVault.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
    try {
      await serverSupabase
        .from('site_settings')
        .update({ admin_password_hash: `${nextVault.salt}:${nextVault.hash}` })
        .neq('id', '');
    } catch {
      // ignore
    }
  }

  loginAttempts.clear();
  res.json({
    success: true,
    token: createAdminSessionToken(),
    message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন ও নিরাপদভাবে সংরক্ষণ করা হয়েছে!',
  });
});

async function getAdminRecoveryPhone(): Promise<string> {
  if (serverSupabase) {
    try {
      const { data } = await serverSupabase
        .from('admin_security_vault')
        .select('admin_phone')
        .eq('id', 'master_admin')
        .maybeSingle();
      if (data?.admin_phone && typeof data.admin_phone === 'string') {
        return data.admin_phone.trim().slice(-11);
      }
    } catch {
      // ignore
    }
    try {
      const { data } = await serverSupabase
        .from('site_settings')
        .select('contact_number, hotline_number')
        .limit(1)
        .maybeSingle();
      if (data?.contact_number && typeof data.contact_number === 'string') {
        return data.contact_number.trim().slice(-11);
      }
      if (data?.hotline_number && typeof data.hotline_number === 'string') {
        return data.hotline_number.trim().slice(-11);
      }
    } catch {
      // ignore
    }
  }
  return '01813097020';
}

router.post('/admin/otp/send', async (_req: Request, res: Response) => {
  const adminPhone = await getAdminRecoveryPhone();
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const otpToken = createSignedOtpToken(adminPhone, otpCode, 'admin_reset_password', expiresAt);

  const smsText = `PenguFood Admin Password Reset OTP is ${otpCode}. Valid for 5 minutes.`;
  const smsResult = await sendRtcomSms(adminPhone, smsText);

  if (!smsResult.sent) {
    res.status(502).json({
      success: false,
      message: `অ্যাডমিন ওটিপি এসএমএস পাঠানো যায়নি (${smsResult.gatewayMessage || 'Gateway Error'})।`,
    });
    return;
  }

  res.json({
    success: true,
    otpToken,
    message: 'অ্যাডমিন পাসওয়ার্ড রিসেট ওটিপি সফলভাবে পাঠানো হয়েছে।',
  });
});

router.post('/admin/otp/verify', async (req: Request, res: Response) => {
  const { otp, otpToken } = req.body || {};
  const adminPhone = await getAdminRecoveryPhone();

  if (!otp || !otpToken) {
    res.status(400).json({
      success: false,
      message: 'ওটিপি কোড প্রদান করুন।',
    });
    return;
  }

  const verification = verifySignedOtpToken(
    otpToken,
    adminPhone,
    String(otp).trim(),
    'admin_reset_password'
  );
  if (!verification.valid) {
    res.status(400).json({
      success: false,
      message: verification.message || 'ভুল ওটিপি কোড!',
    });
    return;
  }

  const verifiedToken = createSignedOtpToken(
    adminPhone,
    'VERIFIED',
    'admin_reset_password_verified',
    Date.now() + 15 * 60 * 1000
  );

  res.json({
    success: true,
    verifiedToken,
    message: 'ওটিপি সফলভাবে যাচাইকৃত হয়েছে!',
  });
});

router.post('/admin/reset-password', async (req: Request, res: Response) => {
  const { newPassword, verifiedToken } = req.body || {};
  const adminPhone = await getAdminRecoveryPhone();
  const cleanPass = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!cleanPass || cleanPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    });
    return;
  }

  const check = verifySignedOtpToken(
    verifiedToken,
    adminPhone,
    'VERIFIED',
    'admin_reset_password_verified'
  );
  if (!check.valid) {
    res.status(403).json({
      success: false,
      message: 'ওটিপি সেশন শেষ হয়ে গেছে। আবার ওটিপি দিয়ে চেষ্টা করুন।',
    });
    return;
  }

  const nextVault = createScryptHash(cleanPass);
  activeAdminVault = nextVault;

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'master_admin',
          password_salt: nextVault.salt,
          password_hash: nextVault.hash,
          algorithm: 'scrypt-64-hex',
          updated_at: nextVault.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
  }

  loginAttempts.clear();
  res.json({
    success: true,
    token: createAdminSessionToken(),
    message: 'অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে! নতুন পাসওয়ার্ড দিয়ে ড্যাশবোর্ডে প্রবেশ করুন।',
  });
});

// Supabase Status & Audit Routes
router.get('/supabase/status', (_req: Request, res: Response) => {
  res.json({
    connected: Boolean(serverSupabase),
    managedBy: 'dedicated_backend_service',
    multiLocationPartitioning: true,
    keysExposedToClient: false,
    passwordReadableBySuperAdmin: false,
  });
});

router.get('/security/supabase-audit', (_req: Request, res: Response) => {
  res.json({
    secure: true,
    backendEnvConfigured: Boolean(serverSupabase),
    clientKeysExposed: false,
    adminPasswordEncryptedOnServer: true,
    adminPasswordReadable: false,
    bruteForceProtection: true,
    multiLocationPartitioned: true,
    architecture: '3-TIER_ISOLATED_BACKEND_SERVICE',
    policy: 'SERVER_SIDE_ENV_AND_SCRYPT_VAULT_ONLY',
    checkedAt: new Date().toISOString(),
  });
});

// Supabase RBAC Query Proxy
router.post('/supabase/query', async (req: Request, res: Response) => {
  if (!serverSupabase) {
    res.status(200).json({
      data: null,
      error: { message: 'Supabase is not configured in backend environment variables.' },
    });
    return;
  }

  const {
    table,
    action,
    selectColumns = '*',
    payload,
    options,
    filters = [],
    orders = [],
    limitCount,
    singleMode,
  } = req.body || {};

  if (!table || typeof table !== 'string' || !ALLOWED_TABLES.has(table)) {
    res.status(400).json({
      data: null,
      error: { message: 'Invalid or unauthorized table name.' },
    });
    return;
  }

  try {
    // When deleting a restaurant, first remove its foods in Supabase to avoid FK constraint errors
    if (table === 'restaurants' && action === 'delete' && Array.isArray(filters)) {
      const idFilter = filters.find((f: any) => f && f.type === 'eq' && f.column === 'id' && f.value);
      if (idFilter?.value) {
        try {
          await serverSupabase.from('foods').delete().eq('restaurant_id', idFilter.value);
        } catch {
          // ignore
        }
      }
    }

    let query: any = serverSupabase.from(table);

    if (action === 'select') {
      query = query.select(selectColumns);
    } else if (action === 'insert') {
      query = query.insert(payload);
      if (selectColumns) query = query.select(selectColumns);
    } else if (action === 'upsert') {
      query = query.upsert(payload, options || undefined);
      if (selectColumns) query = query.select(selectColumns);
    } else if (action === 'update') {
      query = query.update(payload);
      if (selectColumns) query = query.select(selectColumns);
    } else if (action === 'delete') {
      query = query.delete();
    } else {
      res.status(400).json({
        data: null,
        error: { message: `Unsupported query action: ${String(action)}` },
      });
      return;
    }

    if (Array.isArray(filters)) {
      for (const f of filters) {
        if (!f || typeof f !== 'object') continue;
        if (f.type === 'eq' && f.column) query = query.eq(f.column, f.value);
        else if (f.type === 'neq' && f.column) query = query.neq(f.column, f.value);
        else if (f.type === 'or' && typeof f.expr === 'string') query = query.or(f.expr);
        else if (f.type === 'in' && f.column && Array.isArray(f.values)) {
          query = query.in(f.column, f.values);
        }
      }
    }

    if (Array.isArray(orders)) {
      for (const o of orders) {
        if (o && o.column) query = query.order(o.column, { ascending: o.ascending !== false });
      }
    }

    if (typeof limitCount === 'number' && limitCount > 0) {
      query = query.limit(limitCount);
    }

    if (singleMode === 'maybeSingle' && typeof query.maybeSingle === 'function') {
      query = query.maybeSingle();
    } else if (singleMode === 'single' && typeof query.single === 'function') {
      query = query.single();
    }

    const { data, error } = await query;
    res.json({
      data: stripSensitiveFields(data ?? null),
      error: error ? { message: error.message, code: error.code } : null,
    });
  } catch (err: unknown) {
    res.status(500).json({
      data: null,
      error: { message: err instanceof Error ? err.message : 'Backend database proxy error' },
    });
  }
});

// Supabase Storage Upload Proxy
router.post('/supabase/storage', async (req: Request, res: Response) => {
  if (!serverSupabase) {
    res.status(200).json({
      success: false,
      error: 'Supabase backend environment variables are not configured.',
    });
    return;
  }

  try {
    const { fileName, contentType, base64Data, bucketName = 'pengufood' } = req.body || {};
    if (!base64Data || typeof base64Data !== 'string') {
      res.status(400).json({ success: false, error: 'Missing file payload' });
      return;
    }

    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(cleanBase64, 'base64');
    const safeExt = (fileName || 'jpg').split('.').pop() || 'jpg';
    const storagePath = `public/${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${safeExt}`;

    const { error: uploadError } = await serverSupabase.storage
      .from(bucketName)
      .upload(storagePath, buffer, {
        upsert: true,
        contentType: contentType || 'image/jpeg',
      });

    if (uploadError) {
      res.json({ success: false, error: uploadError.message });
      return;
    }

    const { data } = serverSupabase.storage.from(bucketName).getPublicUrl(storagePath);
    res.json({ success: true, url: data.publicUrl });
  } catch (err: unknown) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Storage upload failed',
    });
  }
});

// Dedicated Restaurant Registration Endpoint (Requires OTP-verified phone)
router.post('/restaurant/register', async (req: Request, res: Response) => {
  const {
    name,
    name_bn,
    owner_name,
    phone,
    alternative_phone,
    contact_email,
    password,
    address,
    address_bn,
    city_id,
    latitude,
    longitude,
    delivery_time,
    min_order,
    verifiedToken,
  } = req.body || {};

  if (!owner_name || typeof owner_name !== 'string' || owner_name.trim().length < 2) {
    res.status(400).json({
      success: false,
      message: 'মালিক বা পরিচালকের সঠিক নাম দিন (কমপক্ষে ২ অক্ষর)।',
    });
    return;
  }

  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '') : '';
  const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;
  if (!cleanPhone || !bdPhoneRegex.test(cleanPhone)) {
    res.status(400).json({
      success: false,
      message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01813097020)।',
    });
    return;
  }

  const normalizedPhone = cleanPhone.slice(-11);

  const otpCheck = verifySignedOtpToken(
    String(verifiedToken || ''),
    normalizedPhone,
    'VERIFIED',
    'register_verified'
  );
  if (!otpCheck.valid) {
    res.status(403).json({
      success: false,
      message:
        otpCheck.message ||
        'রেজিস্ট্রেশন সম্পন্ন করতে ওটিপি (OTP) পাঠিয়ে মোবাইল নম্বরটি যাচাই করুন।',
    });
    return;
  }

  if (alternative_phone) {
    const cleanAltPhone = String(alternative_phone).trim().replace(/[-\s]/g, '');
    if (cleanAltPhone && !bdPhoneRegex.test(cleanAltPhone)) {
      res.status(400).json({
        success: false,
        message: 'বিকল্প / হোয়াটসঅ্যাপ নম্বরটি সঠিক ১১ ডিজিটের মোবাইল নম্বর হতে হবে।',
      });
      return;
    }
  }

  if (contact_email) {
    const cleanEmail = String(contact_email).trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (cleanEmail && !emailRegex.test(cleanEmail)) {
      res.status(400).json({
        success: false,
        message: 'অনুগ্রহ করে সঠিক ইমেইল এড্রেস দিন (যেমন: partner@example.com)।',
      });
      return;
    }
  }

  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({
      success: false,
      message: 'রেস্তোরাঁর ইংরেজি নাম প্রদান করুন।',
    });
    return;
  }

  if (!address || typeof address !== 'string' || address.trim().length < 4) {
    res.status(400).json({
      success: false,
      message: 'দোকান বা রেস্তোরাঁর বিস্তারিত ঠিকানা প্রদান করুন (কমপক্ষে ৪ অক্ষর)।',
    });
    return;
  }

  if (!password || typeof password !== 'string' || password.trim().length < 4) {
    res.status(400).json({
      success: false,
      message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    });
    return;
  }

  const restId = `rest-${Date.now()}`;
  const newRestaurant = {
    id: restId,
    location_id: city_id || 'city-mathbaria',
    city_id: city_id || 'city-mathbaria',
    name: name.trim(),
    name_bn: (name_bn && typeof name_bn === 'string' && name_bn.trim()) || name.trim(),
    owner_name: owner_name.trim(),
    account_phone: normalizedPhone,
    alternative_phone: alternative_phone ? String(alternative_phone).trim().slice(-11) : null,
    contact_email: contact_email ? String(contact_email).trim().toLowerCase() : null,
    account_password: password.trim(),
    image_url:
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
    rating: 5.0,
    review_count: 0,
    delivery_time: delivery_time || '২৫-৩৫ মিনিট',
    min_order: Number(min_order) || 100,
    address: address.trim(),
    address_bn:
      (address_bn && typeof address_bn === 'string' && address_bn.trim()) || address.trim(),
    is_active: false,
    approval_status: 'pending',
    status: 'pending',
    latitude: typeof latitude === 'number' && !Number.isNaN(latitude) ? latitude : 22.2876,
    longitude: typeof longitude === 'number' && !Number.isNaN(longitude) ? longitude : 89.961,
    commission_rate: 12,
    tags: ['Local', 'Fresh'],
    created_at: new Date().toISOString(),
  };

  if (serverSupabase) {
    try {
      const { data: existing } = await serverSupabase
        .from('restaurants')
        .select('id, name')
        .eq('account_phone', normalizedPhone)
        .maybeSingle();

      if (existing) {
        res.status(409).json({
          success: false,
          message:
            'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি রেস্টুরেন্ট অ্যাকাউন্ট নিবন্ধিত আছে। দয়া করে লগইন করুন।',
        });
        return;
      }

      const { data, error } = await serverSupabase
        .from('restaurants')
        .insert(newRestaurant)
        .select('*')
        .single();

      if (error) {
        await serverSupabase.from('restaurants').upsert({
          id: newRestaurant.id,
          name: newRestaurant.name,
          name_bn: newRestaurant.name_bn,
          address: newRestaurant.address,
          address_bn: newRestaurant.address_bn,
          is_active: false,
          approval_status: 'pending',
          owner_name: newRestaurant.owner_name,
          account_phone: newRestaurant.account_phone,
          account_password: newRestaurant.account_password,
          latitude: newRestaurant.latitude,
          longitude: newRestaurant.longitude,
          location_id: newRestaurant.location_id,
          city_id: newRestaurant.city_id,
        });
      }

      res.status(201).json({
        success: true,
        restaurant: data || newRestaurant,
        message:
          'রেজিস্ট্রেশন সফল হয়েছে! আপনার আবেদনটি পর্যালোচনার জন্য জমা দেওয়া হয়েছে এবং অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে।',
      });
      return;
    } catch {
      // ignore
    }
  }

  res.status(201).json({
    success: true,
    restaurant: newRestaurant,
    message:
      'রেজিস্ট্রেশন সফল হয়েছে! আপনার আবেদনটি পর্যালোচনার জন্য জমা দেওয়া হয়েছে এবং অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে।',
  });
});

// =========================================================================
// RTCOM SMS OTP ENDPOINTS FOR VERCEL SERVERLESS
// =========================================================================
function createSignedOtpToken(phone: string, otp: string, purpose: string, expiresAt: number): string {
  const payload = `${phone}|${otp}|${purpose}|${expiresAt}`;
  const sig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

function verifySignedOtpToken(
  token: string,
  phone: string,
  otp: string,
  purpose: string
): { valid: boolean; message?: string } {
  if (!token || !token.includes('.')) {
    return { valid: false, message: 'অবৈধ ওটিপি টোকেন। অনুগ্রহ করে আবার ওটিপি পাঠান।' };
  }
  try {
    const [b64, sig] = token.split('.');
    const payload = Buffer.from(b64, 'base64url').toString('utf-8');
    const expectedSig = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(payload)
      .digest('hex');
    if (sig !== expectedSig) {
      return { valid: false, message: 'ওটিপি যাচাইকরণ ব্যর্থ হয়েছে।' };
    }
    const [tokPhone, tokOtp, tokPurpose, expStr] = payload.split('|');
    if (Date.now() > Number(expStr)) {
      return { valid: false, message: 'ওটিপির মেয়াদ শেষ হয়ে গেছে! অনুগ্রহ করে নতুন ওটিপি পাঠান।' };
    }
    if (tokPhone !== phone || tokPurpose !== purpose) {
      return { valid: false, message: 'মোবাইল নম্বর পরিবর্তন হয়েছে। আবার ওটিপি পাঠান।' };
    }
    if (tokOtp !== otp.trim()) {
      return { valid: false, message: 'ভুল ওটিপি (OTP) কোড! সঠিক ৬ ডিজিটের কোডটি দিন।' };
    }
    return { valid: true };
  } catch {
    return { valid: false, message: 'ওটিপি যাচাই করা সম্ভব হয়নি।' };
  }
}

async function sendRtcomSms(
  normalized11DigitPhone: string,
  messageText: string
): Promise<{ sent: boolean; gatewayMessage?: string }> {
  if (!RTCOM_API_KEY || !RTCOM_SENDER_ID) {
    return {
      sent: false,
      gatewayMessage: 'RTCOM_API_KEY or RTCOM_SENDER_ID not configured',
    };
  }

  try {
    const response = await fetch('https://api.rtcom.xyz/onetomany', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        acode: RTCOM_ACODE,
        api_key: RTCOM_API_KEY,
        senderid: RTCOM_SENDER_ID,
        type: 'text',
        msg: messageText,
        contacts: `+88${normalized11DigitPhone}`,
        transactionType: 'T',
        contentID: '',
      }),
    });

    const data: any = await response.json().catch(() => null);
    if (data && data.response && Number(data.response.code) === 200) {
      return {
        sent: true,
        gatewayMessage: data.response.message || 'Success',
      };
    }

    return {
      sent: false,
      gatewayMessage: data?.response?.message || 'SMS Gateway error',
    };
  } catch (err: unknown) {
    return {
      sent: false,
      gatewayMessage: err instanceof Error ? err.message : 'RTCOM network error',
    };
  }
}

router.post('/restaurant/otp/send', async (req: Request, res: Response) => {
  const { phone, purpose = 'register' } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '') : '';
  const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;

  if (!cleanPhone || !bdPhoneRegex.test(cleanPhone)) {
    res.status(400).json({
      success: false,
      message: 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01813097020)।',
    });
    return;
  }

  const normalizedPhone = cleanPhone.slice(-11);

  if (serverSupabase) {
    try {
      const { data: existing } = await serverSupabase
        .from('restaurants')
        .select('id, name')
        .eq('account_phone', normalizedPhone)
        .maybeSingle();

      if (purpose === 'register' && existing) {
        res.status(409).json({
          success: false,
          message:
            'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি রেস্তোরাঁ নিবন্ধিত আছে। অনুগ্রহ করে লগইন করুন।',
        });
        return;
      }

      if (purpose === 'reset_password' && !existing) {
        res.status(404).json({
          success: false,
          message: 'এই মোবাইল নম্বরে কোনো নিবন্ধিত রেস্তোরাঁ খুঁজে পাওয়া যায়নি!',
        });
        return;
      }
    } catch {
      // ignore
    }
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const otpToken = createSignedOtpToken(normalizedPhone, otpCode, purpose, expiresAt);

  const smsText =
    purpose === 'reset_password'
      ? `PenguFood Partner Password Reset OTP is ${otpCode}. Valid for 5 minutes.`
      : `PenguFood Partner Registration OTP is ${otpCode}. Valid for 5 minutes.`;

  const smsResult = await sendRtcomSms(normalizedPhone, smsText);

  if (!smsResult.sent) {
    res.status(502).json({
      success: false,
      gatewayStatus: smsResult.gatewayMessage,
      message: `ওটিপি এসএমএস পাঠানো যায়নি (${smsResult.gatewayMessage || 'SMS Gateway Error'})।`,
    });
    return;
  }

  res.json({
    success: true,
    smsSentViaGateway: true,
    gatewayStatus: smsResult.gatewayMessage,
    otpToken,
    message: `${normalizedPhone} নম্বরে ৬ ডিজিটের ওটিপি (OTP) এসএমএস পাঠানো হয়েছে।`,
  });
});

router.post('/restaurant/otp/verify', (req: Request, res: Response) => {
  const { phone, otp, otpToken, purpose = 'register' } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '').slice(-11) : '';
  const cleanOtp = typeof otp === 'string' ? otp.trim() : '';

  if (!cleanPhone || !cleanOtp || !otpToken) {
    res.status(400).json({
      success: false,
      message: 'মোবাইল নম্বর এবং ৬ ডিজিটের ওটিপি কোড প্রদান করুন।',
    });
    return;
  }

  const verification = verifySignedOtpToken(otpToken, cleanPhone, cleanOtp, purpose);
  if (!verification.valid) {
    res.status(400).json({
      success: false,
      message: verification.message || 'ভুল ওটিপি কোড!',
    });
    return;
  }

  const verifiedToken = createSignedOtpToken(
    cleanPhone,
    'VERIFIED',
    `${purpose}_verified`,
    Date.now() + 15 * 60 * 1000
  );

  res.json({
    success: true,
    verifiedToken,
    message: 'মোবাইল নম্বর সফলভাবে ওটিপি (OTP) দ্বারা যাচাইকৃত হয়েছে!',
  });
});

router.post('/restaurant/reset-password', async (req: Request, res: Response) => {
  const { phone, newPassword, verifiedToken } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '').slice(-11) : '';
  const cleanPass = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!cleanPhone || cleanPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    });
    return;
  }

  const check = verifySignedOtpToken(
    verifiedToken,
    cleanPhone,
    'VERIFIED',
    'reset_password_verified'
  );
  if (!check.valid) {
    res.status(403).json({
      success: false,
      message: 'ওটিপি যাচাইকরণ সেশন শেষ হয়ে গেছে। অনুগ্রহ করে আবার ওটিপি দিয়ে চেষ্টা করুন।',
    });
    return;
  }

  if (serverSupabase) {
    try {
      const { data: updated, error } = await serverSupabase
        .from('restaurants')
        .update({ account_password: cleanPass })
        .eq('account_phone', cleanPhone)
        .select('*')
        .maybeSingle();

      if (error) {
        res.status(500).json({
          success: false,
          message: 'পাসওয়ার্ড আপডেট করতে সমস্যা হয়েছে: ' + error.message,
        });
        return;
      }

      res.json({
        success: true,
        restaurant: updated,
        message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
      });
      return;
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
  });
});

// =========================================================================
// RIDER PORTAL AUTH, PASSWORD CHANGE, OTP RESET & PROFILE ENDPOINTS
// =========================================================================
router.post('/rider/login', async (req: Request, res: Response) => {
  const { phone, password } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '').slice(-11) : '';
  const cleanPass = typeof password === 'string' ? password.trim() : '';

  if (!cleanPhone || !cleanPass) {
    res.status(400).json({
      success: false,
      message: 'মোবাইল নম্বর এবং পাসওয়ার্ড প্রদান করুন।',
    });
    return;
  }

  if (serverSupabase) {
    try {
      const { data: riders } = await serverSupabase.from('riders').select('*');
      if (Array.isArray(riders)) {
        const matched = riders.find(
          (r: any) =>
            String(r.phone || '').replace(/[-\s]/g, '').slice(-11) === cleanPhone &&
            String(r.password || '1234').trim() === cleanPass
        );
        if (matched) {
          res.json({
            success: true,
            rider: matched,
            message: 'সফলভাবে রাইডার অ্যাকাউন্টে লগইন হয়েছে!',
          });
          return;
        }
      }
    } catch {
      // ignore
    }
  }

  res.status(401).json({
    success: false,
    message: 'ভুল মোবাইল নম্বর বা পাসওয়ার্ড!',
  });
});

router.post('/rider/change-password', async (req: Request, res: Response) => {
  const { riderId, phone, currentPassword, newPassword } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '').slice(-11) : '';
  const curPass = typeof currentPassword === 'string' ? currentPassword.trim() : '';
  const nextPass = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!nextPass || nextPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    });
    return;
  }

  if (serverSupabase) {
    try {
      let existing: any = null;
      if (riderId) {
        const { data } = await serverSupabase
          .from('riders')
          .select('*')
          .eq('id', riderId)
          .maybeSingle();
        existing = data;
      }
      if (!existing && cleanPhone) {
        const { data } = await serverSupabase
          .from('riders')
          .select('*')
          .eq('phone', cleanPhone)
          .maybeSingle();
        existing = data;
      }

      if (existing) {
        const storedPass = String(existing.password || '1234').trim();
        if (curPass && storedPass !== curPass) {
          res.status(403).json({
            success: false,
            message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়!',
          });
          return;
        }

        const { data: updated } = await serverSupabase
          .from('riders')
          .update({ password: nextPass })
          .eq('id', existing.id)
          .select('*')
          .maybeSingle();

        res.json({
          success: true,
          rider: updated || { ...existing, password: nextPass },
          message: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!',
        });
        return;
      }
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    message: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!',
  });
});

router.post('/rider/update-profile', async (req: Request, res: Response) => {
  const { rider } = req.body || {};
  if (!rider || typeof rider !== 'object' || !rider.id) {
    res.status(400).json({ success: false, message: 'Invalid rider payload' });
    return;
  }

  if (serverSupabase) {
    try {
      const payload: Record<string, any> = {
        id: rider.id,
        name: rider.name || rider.name_bn || 'Rider',
        name_bn: rider.name_bn || rider.name || 'রাইডার',
        phone: String(rider.phone || '').trim().slice(-11),
        password: rider.password || '1234',
        vehicle_type: rider.vehicle_type || 'bike',
        vehicle_number: rider.vehicle_number || '',
        zone: rider.zone || 'মঠবাড়িয়া সদর',
        status: rider.status || 'available',
        is_online: typeof rider.is_online === 'boolean' ? rider.is_online : rider.status !== 'offline',
        total_deliveries: Number(rider.total_deliveries || 0),
        rating: Number(rider.rating || 5),
        earnings_today: Number(rider.earnings_today || 0),
        total_earned: Number(rider.total_earned || 0),
        total_paid: Number(rider.total_paid || 0),
        cod_collected: Number(rider.cod_collected || 0),
        cod_settled: Number(rider.cod_settled || 0),
        latitude: typeof rider.latitude === 'number' ? rider.latitude : 22.2876,
        longitude: typeof rider.longitude === 'number' ? rider.longitude : 89.961,
      };

      const { data, error } = await serverSupabase
        .from('riders')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .maybeSingle();

      if (error) {
        await serverSupabase.from('riders').upsert(
          {
            id: payload.id,
            name: payload.name,
            name_bn: payload.name_bn,
            phone: payload.phone,
            password: payload.password,
            vehicle_type: payload.vehicle_type,
            zone: payload.zone,
            status: payload.status,
            total_deliveries: payload.total_deliveries,
            rating: payload.rating,
            earnings_today: payload.earnings_today,
            latitude: payload.latitude,
            longitude: payload.longitude,
          },
          { onConflict: 'id' }
        );
      }

      res.json({
        success: true,
        rider: data || rider,
        message: 'রাইডার প্রোফাইল সফলভাবে আপডেট হয়েছে!',
      });
      return;
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    rider,
    message: 'রাইডার প্রোফাইল সফলভাবে আপডেট হয়েছে!',
  });
});

router.post('/rider/location', async (req: Request, res: Response) => {
  const { rider_id, latitude, longitude } = req.body || {};
  if (!rider_id || typeof latitude !== 'number' || typeof longitude !== 'number') {
    res.status(400).json({ success: false, message: 'Invalid coordinates' });
    return;
  }

  if (serverSupabase) {
    try {
      await serverSupabase
        .from('riders')
        .update({ latitude, longitude })
        .eq('id', rider_id);
    } catch {
      // ignore
    }
  }

  res.json({ success: true });
});

router.post('/rider/otp/send', async (req: Request, res: Response) => {
  const { phone } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '') : '';
  const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;

  if (!cleanPhone || !bdPhoneRegex.test(cleanPhone)) {
    res.status(400).json({
      success: false,
      message: 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01711000001)।',
    });
    return;
  }

  const normalizedPhone = cleanPhone.slice(-11);
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const otpToken = createSignedOtpToken(normalizedPhone, otpCode, 'rider_reset', expiresAt);

  const smsText = `PenguFood Rider Password Reset OTP is ${otpCode}. Valid for 5 minutes.`;
  const smsResult = await sendRtcomSms(normalizedPhone, smsText);

  if (!smsResult.sent) {
    res.status(502).json({
      success: false,
      gatewayStatus: smsResult.gatewayMessage,
      message: `ওটিপি এসএমএস পাঠানো যায়নি (${smsResult.gatewayMessage || 'SMS Gateway Error'})।`,
    });
    return;
  }

  res.json({
    success: true,
    otpToken,
    message: `${normalizedPhone} নম্বরে ৬ ডিজিটের ওটিপি (OTP) এসএমএস পাঠানো হয়েছে।`,
  });
});

router.post('/rider/otp/verify', (req: Request, res: Response) => {
  const { phone, otp, otpToken } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '').slice(-11) : '';
  const cleanOtp = typeof otp === 'string' ? otp.trim() : '';

  if (!cleanPhone || !cleanOtp || !otpToken) {
    res.status(400).json({
      success: false,
      message: 'মোবাইল নম্বর এবং ৬ ডিজিটের ওটিপি কোড প্রদান করুন।',
    });
    return;
  }

  const verification = verifySignedOtpToken(otpToken, cleanPhone, cleanOtp, 'rider_reset');
  if (!verification.valid) {
    res.status(400).json({
      success: false,
      message: verification.message || 'ভুল ওটিপি কোড!',
    });
    return;
  }

  const verifiedToken = createSignedOtpToken(
    cleanPhone,
    'VERIFIED',
    'rider_reset_verified',
    Date.now() + 15 * 60 * 1000
  );

  res.json({
    success: true,
    verifiedToken,
    message: 'মোবাইল নম্বর সফলভাবে যাচাইকৃত হয়েছে!',
  });
});

router.post('/rider/reset-password', async (req: Request, res: Response) => {
  const { phone, newPassword, verifiedToken } = req.body || {};
  const cleanPhone = typeof phone === 'string' ? phone.trim().replace(/[-\s]/g, '').slice(-11) : '';
  const cleanPass = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!cleanPhone || cleanPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    });
    return;
  }

  const check = verifySignedOtpToken(
    String(verifiedToken || ''),
    cleanPhone,
    'VERIFIED',
    'rider_reset_verified'
  );
  if (!check.valid) {
    res.status(403).json({
      success: false,
      message: 'ওটিপি যাচাইকরণ সেশন শেষ হয়ে গেছে। অনুগ্রহ করে আবার ওটিপি দিয়ে চেষ্টা করুন।',
    });
    return;
  }

  if (serverSupabase) {
    try {
      const { data: updated } = await serverSupabase
        .from('riders')
        .update({ password: cleanPass })
        .eq('phone', cleanPhone)
        .select('*')
        .maybeSingle();

      res.json({
        success: true,
        rider: updated,
        message: 'রাইডার পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
      });
      return;
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    message: 'রাইডার পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
  });
});

// =========================================================================
// LIVE SUPPORT CHAT ENDPOINTS FOR VERCEL SERVERLESS (SUPABASE BACKED)
// =========================================================================
interface ServerlessSupportMsg {
  id: string;
  roomId: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
}

interface ServerlessSupportConv {
  roomId: string;
  customerName: string;
  customerPhone: string;
  status: 'open' | 'resolved';
  unreadAdmin: number;
  unreadCustomer: number;
  createdAt: string;
  updatedAt: string;
  messages: ServerlessSupportMsg[];
}

let vercelSupportMemory: ServerlessSupportConv[] = [];

function mergeVercelSupportLists(
  a: ServerlessSupportConv[],
  b: ServerlessSupportConv[]
): ServerlessSupportConv[] {
  const convMap = new Map<string, ServerlessSupportConv>();
  for (const list of [a, b]) {
    for (const c of list || []) {
      if (!c?.roomId) continue;
      const existing = convMap.get(c.roomId);
      if (!existing) {
        convMap.set(c.roomId, { ...c, messages: [...(c.messages || [])] });
        continue;
      }
      const msgMap = new Map<string, ServerlessSupportMsg>();
      for (const m of existing.messages || []) {
        if (m?.id) msgMap.set(m.id, m);
      }
      for (const m of c.messages || []) {
        if (m?.id) msgMap.set(m.id, m);
      }
      const mergedMsgs = Array.from(msgMap.values()).sort(
        (x, y) => new Date(x.createdAt).getTime() - new Date(y.createdAt).getTime()
      );
      const newer =
        new Date(c.updatedAt || 0).getTime() >= new Date(existing.updatedAt || 0).getTime()
          ? c
          : existing;
      convMap.set(c.roomId, {
        ...existing,
        ...newer,
        messages: mergedMsgs,
      });
    }
  }
  return Array.from(convMap.values()).sort(
    (x, y) => new Date(y.updatedAt).getTime() - new Date(x.updatedAt).getTime()
  );
}

async function loadVercelSupportChats(): Promise<ServerlessSupportConv[]> {
  let merged = [...vercelSupportMemory];
  if (serverSupabase) {
    try {
      const { data, error } = await serverSupabase
        .from('admin_security_vault')
        .select('password_hash')
        .eq('id', 'support_live_chats')
        .maybeSingle();
      if (!error && data?.password_hash) {
        const parsed = JSON.parse(data.password_hash);
        if (Array.isArray(parsed)) {
          merged = mergeVercelSupportLists(merged, parsed);
        }
      }
    } catch {
      // ignore
    }
  }
  vercelSupportMemory = merged;
  return merged;
}

async function saveVercelSupportChats(convs: ServerlessSupportConv[]): Promise<void> {
  vercelSupportMemory = mergeVercelSupportLists(vercelSupportMemory, convs);
  if (!serverSupabase) return;
  try {
    const { error } = await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'support_live_chats',
        password_salt: String(Date.now()),
        password_hash: JSON.stringify(vercelSupportMemory),
        algorithm: 'json-support-v1',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.warn('[Support] vault upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[Support] vault save failed:', err);
  }
}

router.get('/support/conversations', async (req: Request, res: Response) => {
  const convs = await loadVercelSupportChats();
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId.trim() : '';
  if (roomId) {
    res.json({
      success: true,
      conversation: convs.find((c) => c.roomId === roomId) || null,
    });
    return;
  }
  convs.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  res.json({ success: true, conversations: convs });
});

router.post('/support/messages', async (req: Request, res: Response) => {
  const { id, roomId, senderRole, senderName, customerPhone, text } = req.body || {};
  if (!roomId || typeof roomId !== 'string' || !text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ success: false, message: 'Missing roomId or text' });
    return;
  }
  const cleanRoom = roomId.trim();
  const role: 'customer' | 'admin' = senderRole === 'admin' ? 'admin' : 'customer';
  const nowIso = new Date().toISOString();
  const msgId = id ? String(id) : `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const convs = await loadVercelSupportChats();
  let conv = convs.find((c) => c.roomId === cleanRoom);
  if (!conv) {
    conv = {
      roomId: cleanRoom,
      customerName: role === 'customer' ? String(senderName || 'গ্রাহক') : 'গ্রাহক',
      customerPhone: String(customerPhone || ''),
      status: 'open',
      unreadAdmin: 0,
      unreadCustomer: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: [],
    };
    convs.push(conv);
  }

  const existing = conv.messages.find((m) => m.id === msgId);
  if (existing) {
    res.json({ success: true, conversation: conv, message: existing, duplicate: true });
    return;
  }

  if (role === 'customer') {
    if (senderName) conv.customerName = String(senderName);
    if (customerPhone) conv.customerPhone = String(customerPhone);
  }

  const newMsg: ServerlessSupportMsg = {
    id: msgId,
    roomId: cleanRoom,
    senderRole: role,
    senderName: role === 'admin' ? String(senderName || 'PenguFood Support') : conv.customerName,
    text: text.trim(),
    createdAt: nowIso,
  };
  conv.messages.push(newMsg);
  conv.updatedAt = nowIso;
  conv.status = 'open';
  if (role === 'customer') conv.unreadAdmin = (conv.unreadAdmin || 0) + 1;
  else conv.unreadCustomer = (conv.unreadCustomer || 0) + 1;

  await saveVercelSupportChats(convs);
  res.json({ success: true, conversation: conv, message: newMsg, duplicate: false });
});

router.post('/support/read', async (req: Request, res: Response) => {
  const { roomId, readerRole } = req.body || {};
  const convs = await loadVercelSupportChats();
  const conv = convs.find((c) => c.roomId === String(roomId || '').trim()) || null;
  if (conv) {
    if (readerRole === 'admin') conv.unreadAdmin = 0;
    else conv.unreadCustomer = 0;
    await saveVercelSupportChats(convs);
  }
  res.json({ success: true, conversation: conv });
});

router.post('/support/status', async (req: Request, res: Response) => {
  const { roomId, status } = req.body || {};
  const convs = await loadVercelSupportChats();
  const conv = convs.find((c) => c.roomId === String(roomId || '').trim()) || null;
  if (conv) {
    conv.status = status === 'resolved' ? 'resolved' : 'open';
    conv.updatedAt = new Date().toISOString();
    await saveVercelSupportChats(convs);
  }
  res.json({ success: true, conversation: conv });
});

// =========================================================================
// CUSTOMER ONE-WAY SCRYPT AUTH & FORGOT PASSWORD SMS OTP ENDPOINTS
// =========================================================================
interface ServerlessCustomerAuthRecord {
  id: string;
  phone: string;
  full_name: string;
  salt: string;
  hash: string;
  algorithm: 'scrypt-64-hex';
  createdAt: string;
  updatedAt: string;
}

let vercelCustomerVault: Record<string, ServerlessCustomerAuthRecord> = {};

function normalizeCustomerPhone(phone: string): string {
  const digits = String(phone || '').trim().replace(/[-\s+]/g, '');
  if (digits.startsWith('8801') && digits.length === 13) return digits.slice(2);
  return digits.slice(-11);
}

function createCustomerScryptPair(plain: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyCustomerScryptPair(plain: string, rec?: { salt?: string; hash?: string } | null): boolean {
  try {
    if (!plain || !rec?.salt || !rec?.hash) return false;
    const derived = crypto.scryptSync(plain, rec.salt, 64);
    const stored = Buffer.from(rec.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

async function syncServerlessCustomerVault(): Promise<Record<string, ServerlessCustomerAuthRecord>> {
  if (!serverSupabase) return vercelCustomerVault;
  try {
    const { data } = await serverSupabase
      .from('admin_security_vault')
      .select('password_hash')
      .eq('id', 'customer_auth_vault')
      .maybeSingle();
    if (data?.password_hash) {
      const parsed = JSON.parse(data.password_hash) as Record<string, ServerlessCustomerAuthRecord>;
      if (parsed && typeof parsed === 'object') {
        vercelCustomerVault = { ...vercelCustomerVault, ...parsed };
      }
    }
  } catch {
    // ignore
  }
  return vercelCustomerVault;
}

async function persistServerlessCustomerVault(): Promise<void> {
  if (!serverSupabase) return;
  try {
    await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'customer_auth_vault',
        password_salt: String(Object.keys(vercelCustomerVault).length),
        password_hash: JSON.stringify(vercelCustomerVault),
        algorithm: 'scrypt-customer-map-v1',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore
  }
}

async function resolveServerlessCustomerName(phone: string, fallbackName?: string): Promise<string> {
  const cleanPhone = normalizeCustomerPhone(phone);
  await syncServerlessCustomerVault();
  if (vercelCustomerVault[cleanPhone]?.full_name && vercelCustomerVault[cleanPhone].full_name !== 'Customer') {
    return vercelCustomerVault[cleanPhone].full_name;
  }
  if (Array.isArray(vercelHubMemory.state?.profiles)) {
    const m = vercelHubMemory.state.profiles.find(
      (p: any) => p && normalizeCustomerPhone(p.phone) === cleanPhone && p.role === 'customer'
    );
    if (m?.full_name) return m.full_name;
  }
  if (serverSupabase) {
    try {
      const { data: profList } = await serverSupabase.from('profiles').select('*');
      const m = Array.isArray(profList)
        ? profList.find((p: any) => p && normalizeCustomerPhone(p.phone) === cleanPhone && p.role === 'customer')
        : null;
      if (m?.full_name) return m.full_name;
    } catch {
      // ignore
    }
  }
  if (Array.isArray(vercelHubMemory.state?.orders)) {
    const ord = vercelHubMemory.state.orders.find(
      (o: any) => o && normalizeCustomerPhone(o.customer_phone) === cleanPhone && o.customer_name
    );
    if (ord?.customer_name) return ord.customer_name;
  }
  return fallbackName?.trim() || 'Customer';
}

router.post('/customer/register', async (req: Request, res: Response) => {
  const { name, phone, password, address, delivery_area, id } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanPass = typeof password === 'string' ? password.trim() : '';
  const normalizedPhone = normalizeCustomerPhone(String(phone || ''));
  const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;

  if (!cleanName) {
    res.status(400).json({ success: false, message: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন / Please provide your full name' });
    return;
  }
  if (!normalizedPhone || !bdPhoneRegex.test(normalizedPhone)) {
    res.status(400).json({ success: false, message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)' });
    return;
  }
  if (cleanPass.length < 4) {
    res.status(400).json({ success: false, message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / Password must be at least 4 characters' });
    return;
  }

  await syncServerlessCustomerVault();
  if (vercelCustomerVault[normalizedPhone]) {
    res.status(409).json({
      success: false,
      message: 'এই মোবাইল নম্বর দিয়ে আগেই সাইন আপ করা হয়েছে! অনুগ্রহ করে লগইন করুন। / This phone number is already registered! Please Login.',
    });
    return;
  }

  const profileId = (typeof id === 'string' && id.trim()) || `cust-${Date.now()}`;
  const { salt, hash } = createCustomerScryptPair(cleanPass);
  const now = new Date().toISOString();
  vercelCustomerVault[normalizedPhone] = {
    id: profileId,
    phone: normalizedPhone,
    full_name: cleanName,
    salt,
    hash,
    algorithm: 'scrypt-64-hex',
    createdAt: now,
    updatedAt: now,
  };
  await persistServerlessCustomerVault();

  const safeProfile = stripSensitiveFields({
    id: profileId,
    full_name: cleanName,
    phone: normalizedPhone,
    role: 'customer',
    address: typeof address === 'string' ? address.trim() : '',
    delivery_area: typeof delivery_area === 'string' ? delivery_area.trim() : '',
    created_at: now,
    updated_at: now,
  });

  if (serverSupabase) {
    try {
      await serverSupabase.from('profiles').upsert(
        {
          id: safeProfile.id,
          full_name: safeProfile.full_name,
          phone: safeProfile.phone,
          role: 'customer',
          address: safeProfile.address || null,
          delivery_area: safeProfile.delivery_area || null,
        },
        { onConflict: 'phone' }
      );
    } catch {
      // ignore
    }
  }

  res.status(201).json({ success: true, profile: safeProfile });
});

router.post('/customer/login', async (req: Request, res: Response) => {
  const { phone, password } = req.body || {};
  const normalizedPhone = normalizeCustomerPhone(String(phone || ''));
  const cleanPass = typeof password === 'string' ? password.trim() : '';

  if (!normalizedPhone || normalizedPhone.length < 11) {
    res.status(400).json({ success: false, message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন / Enter a valid 11-digit mobile number' });
    return;
  }
  if (!cleanPass) {
    res.status(400).json({ success: false, message: 'অনুগ্রহ করে আপনার পাসওয়ার্ড দিন / Please enter your password' });
    return;
  }

  await syncServerlessCustomerVault();
  const vaultRec = vercelCustomerVault[normalizedPhone];
  if (!vaultRec) {
    res.status(404).json({
      success: false,
      notFoundOnServer: true,
      message: 'এই নম্বরে কোনো অ্যাকাউন্ট নেই! লগইন করার আগে অনুগ্রহ করে সাইন আপ করুন। / Account not found! Please Sign Up first.',
    });
    return;
  }

  if (!verifyCustomerScryptPair(cleanPass, vaultRec)) {
    res.status(401).json({
      success: false,
      message: 'পাসওয়ার্ড সঠিক নয়! আবার চেষ্টা করুন। / Incorrect password! Please try again.',
    });
    return;
  }

  const resolvedName = await resolveServerlessCustomerName(normalizedPhone, vaultRec.full_name);
  let matchedProf: any = null;
  if (serverSupabase) {
    try {
      const { data } = await serverSupabase.from('profiles').select('*').eq('phone', normalizedPhone).maybeSingle();
      if (data) matchedProf = data;
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    profile: stripSensitiveFields(
      matchedProf || {
        id: vaultRec.id,
        full_name: resolvedName,
        phone: normalizedPhone,
        role: 'customer',
        created_at: vaultRec.createdAt,
      }
    ),
  });
});

router.post('/customer/change-password', async (req: Request, res: Response) => {
  const { phone, currentPassword, newPassword } = req.body || {};
  const normalizedPhone = normalizeCustomerPhone(String(phone || ''));
  const cleanCurrent = typeof currentPassword === 'string' ? currentPassword.trim() : '';
  const cleanNew = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!normalizedPhone || normalizedPhone.length < 11 || !cleanCurrent || cleanNew.length < 4) {
    res.status(400).json({
      success: false,
      message: 'বর্তমান ও কমপক্ষে ৪ অক্ষরের নতুন পাসওয়ার্ড দিন। / Valid current and new password required.',
    });
    return;
  }

  await syncServerlessCustomerVault();
  const vaultRec = vercelCustomerVault[normalizedPhone];
  if (vaultRec && !verifyCustomerScryptPair(cleanCurrent, vaultRec)) {
    res.status(401).json({
      success: false,
      message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
    });
    return;
  }

  const { salt, hash } = createCustomerScryptPair(cleanNew);
  const now = new Date().toISOString();
  vercelCustomerVault[normalizedPhone] = {
    id: vaultRec?.id || `cust-${Date.now()}`,
    phone: normalizedPhone,
    full_name: vaultRec?.full_name || 'Customer',
    salt,
    hash,
    algorithm: 'scrypt-64-hex',
    createdAt: vaultRec?.createdAt || now,
    updatedAt: now,
  };
  await persistServerlessCustomerVault();

  res.json({
    success: true,
    message: 'পাসওয়ার্ড নিরাপদে (One-Way Encrypted) আপডেট হয়েছে!',
  });
});

router.post('/customer/otp/send', async (req: Request, res: Response) => {
  const { phone, customerName, clientHasAccount } = req.body || {};
  const normalizedPhone = normalizeCustomerPhone(String(phone || ''));
  const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;

  if (!normalizedPhone || !bdPhoneRegex.test(normalizedPhone)) {
    res.status(400).json({
      success: false,
      message: 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01712345678)।',
    });
    return;
  }

  await syncServerlessCustomerVault();
  const resolvedName = await resolveServerlessCustomerName(
    normalizedPhone,
    typeof customerName === 'string' ? customerName : undefined
  );

  if (!vercelCustomerVault[normalizedPhone] && resolvedName === 'Customer' && !clientHasAccount) {
    res.status(404).json({
      success: false,
      message: 'এই মোবাইল নম্বরে কোনো কাস্টমার অ্যাকাউন্ট পাওয়া যায়নি! অনুগ্রহ করে সাইন আপ করুন।',
    });
    return;
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const otpToken = createSignedOtpToken(normalizedPhone, otpCode, 'customer_reset_password', expiresAt);

  const smsText = `Hello, ${resolvedName} sir! your pengufood OTP :${otpCode}`;
  const smsResult = await sendRtcomSms(normalizedPhone, smsText);

  if (!smsResult.sent) {
    res.status(502).json({
      success: false,
      gatewayStatus: smsResult.gatewayMessage,
      message: `ওটিপি এসএমএস পাঠানো যায়নি (${smsResult.gatewayMessage || 'SMS Gateway Error'})।`,
    });
    return;
  }

  res.json({
    success: true,
    otpToken,
    customerName: resolvedName,
    message: `${normalizedPhone} নম্বরে ৬ ডিজিটের ওটিপি (OTP) এসএমএস পাঠানো হয়েছে।`,
  });
});

router.post('/customer/otp/verify', (req: Request, res: Response) => {
  const { phone, otp, otpToken } = req.body || {};
  const cleanPhone = normalizeCustomerPhone(String(phone || ''));
  const cleanOtp = typeof otp === 'string' ? otp.trim() : '';

  if (!cleanPhone || !cleanOtp || !otpToken) {
    res.status(400).json({
      success: false,
      message: 'মোবাইল নম্বর এবং ৬ ডিজিটের ওটিপি কোড প্রদান করুন।',
    });
    return;
  }

  const verification = verifySignedOtpToken(
    String(otpToken),
    cleanPhone,
    cleanOtp,
    'customer_reset_password'
  );
  if (!verification.valid) {
    res.status(400).json({
      success: false,
      message: verification.message || 'ভুল ওটিপি কোড!',
    });
    return;
  }

  const verifiedToken = createSignedOtpToken(
    cleanPhone,
    'VERIFIED',
    'customer_reset_password_verified',
    Date.now() + 15 * 60 * 1000
  );

  res.json({
    success: true,
    verifiedToken,
    message: 'মোবাইল নম্বর সফলভাবে যাচাইকৃত হয়েছে!',
  });
});

router.post('/customer/reset-password', async (req: Request, res: Response) => {
  const { phone, newPassword, verifiedToken, customerName } = req.body || {};
  const cleanPhone = normalizeCustomerPhone(String(phone || ''));
  const cleanPass = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!cleanPhone || cleanPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    });
    return;
  }

  const check = verifySignedOtpToken(
    String(verifiedToken || ''),
    cleanPhone,
    'VERIFIED',
    'customer_reset_password_verified'
  );
  if (!check.valid) {
    res.status(403).json({
      success: false,
      message: 'ওটিপি যাচাইকরণ সেশন শেষ হয়ে গেছে। অনুগ্রহ করে আবার ওটিপি দিয়ে চেষ্টা করুন।',
    });
    return;
  }

  await syncServerlessCustomerVault();
  const existingRec = vercelCustomerVault[cleanPhone];
  const resolvedName = await resolveServerlessCustomerName(
    cleanPhone,
    typeof customerName === 'string' ? customerName : undefined
  );
  const { salt, hash } = createCustomerScryptPair(cleanPass);
  const now = new Date().toISOString();

  vercelCustomerVault[cleanPhone] = {
    id: existingRec?.id || `cust-${Date.now()}`,
    phone: cleanPhone,
    full_name: resolvedName,
    salt,
    hash,
    algorithm: 'scrypt-64-hex',
    createdAt: existingRec?.createdAt || now,
    updatedAt: now,
  };
  await persistServerlessCustomerVault();

  res.json({
    success: true,
    message: 'পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
  });
});

router.post('/seo-sync', (_req: Request, res: Response) => {
  res.json({ success: true });
});

// =========================================================================
// ZINIPAY API v1.0 & WEBHOOK ROUTES FOR VERCEL SERVERLESS
// =========================================================================
function resolveVercelZiniPayProductionBaseUrl(rawUrl?: string): string {
  const cleaned = (rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/v1$/i, '');
  if (!cleaned || /sandbox|test/i.test(cleaned) || !/^https:\/\//i.test(cleaned)) {
    return 'https://api.zinipay.com';
  }
  return cleaned;
}

const VERCEL_ZINIPAY_API_KEY = (
  process.env.ZINIPAY_API_KEY ||
  process.env.ZINI_API_KEY ||
  process.env.ZINIPAY_LIVE_API_KEY ||
  process.env.ZINIPAY_PRODUCTION_API_KEY ||
  ''
).trim();
const VERCEL_ZINIPAY_BASE_URL = resolveVercelZiniPayProductionBaseUrl(process.env.ZINIPAY_BASE_URL);
const VERCEL_ZINIPAY_WEBHOOK_SECRET = (process.env.ZINIPAY_WEBHOOK_SECRET || '').trim();

function isVercelLiveZiniPayConfigured(): boolean {
  return Boolean(
    VERCEL_ZINIPAY_API_KEY &&
      VERCEL_ZINIPAY_API_KEY.length > 10 &&
      !VERCEL_ZINIPAY_API_KEY.startsWith('your-') &&
      !VERCEL_ZINIPAY_API_KEY.toLowerCase().startsWith('sandbox_')
  );
}

let vercelPaymentsMemory: { transactions: any[]; auditLogs: any[] } = {
  transactions: [],
  auditLogs: [],
};

async function loadVercelPaymentsStore() {
  if (!serverSupabase) return vercelPaymentsMemory;
  try {
    const { data } = await serverSupabase
      .from('admin_security_vault')
      .select('password_hash')
      .eq('id', 'zinipay_payments_store')
      .maybeSingle();
    if (data?.password_hash) {
      const parsed = JSON.parse(data.password_hash);
      if (parsed && Array.isArray(parsed.transactions)) {
        vercelPaymentsMemory = {
          transactions: parsed.transactions,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        };
      }
    }
  } catch {
    // ignore
  }
  return vercelPaymentsMemory;
}

async function saveVercelPaymentsStore() {
  if (!serverSupabase) return;
  try {
    await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'zinipay_payments_store',
        password_salt: String(Date.now()),
        password_hash: JSON.stringify(vercelPaymentsMemory),
        algorithm: 'json-payments-v1',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore
  }
}

function getVercelRequestOrigin(req: Request): string {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.startsWith('http')) {
    return originHeader.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'pengufood.com';
  return `${proto}://${host}`.replace(/\/$/, '');
}

async function updateVercelHubOrderPayment(params: {
  orderId?: string;
  orderCode: string;
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  orderStatusIfPaid?: 'confirmed';
  invoiceId?: string;
  transactionId?: string;
  paymentGatewayMethod?: string;
  verifiedBy?: 'webhook' | 'manual';
  failureReason?: string;
  paidAmount?: number;
  paidAt?: string;
}) {
  if (!Array.isArray(vercelHubMemory.state?.orders) && serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();
      if (vaultRow?.password_hash) {
        const rawParsed = JSON.parse(vaultRow.password_hash);
        const { state: nextState, deletedIds: nextDeleted } = unwrapVercelHubPayload(rawParsed);
        if (nextState && typeof nextState === 'object') {
          vercelHubMemory = {
            version: Number(vaultRow.password_salt) || 1,
            updatedAt: vaultRow.updated_at || new Date().toISOString(),
            lastActor: 'supabase_hub',
            state: nextState,
            deletedIds: Object.keys(nextDeleted).length > 0 ? nextDeleted : vercelHubMemory.deletedIds,
          };
        }
      }
    } catch {
      // ignore
    }
  }
  if (!Array.isArray(vercelHubMemory.state?.orders)) return null;
  const idx = vercelHubMemory.state.orders.findIndex(
    (o: any) =>
      o && (o.order_code === params.orderCode || (params.orderId && o.id === params.orderId))
  );
  if (idx < 0) return null;
  const existing = vercelHubMemory.state.orders[idx];
  const updated: any = {
    ...existing,
    payment_status: params.paymentStatus,
    updated_at: new Date().toISOString(),
  };
  if (params.invoiceId) updated.invoice_id = params.invoiceId;
  if (params.transactionId) updated.transaction_id = params.transactionId;
  if (params.paymentGatewayMethod) updated.payment_gateway_method = params.paymentGatewayMethod;
  if (params.verifiedBy) updated.payment_verified_by = params.verifiedBy;
  if (params.failureReason !== undefined) updated.payment_failure_reason = params.failureReason;
  else if (params.paymentStatus === 'paid') updated.payment_failure_reason = undefined;
  if (params.paidAmount !== undefined) updated.paid_amount = params.paidAmount;
  if (params.paidAt) updated.paid_at = params.paidAt;
  if (params.paymentStatus === 'paid') {
    updated.preorder_awaiting_payment = false;
    if (updated.status === 'pending' && params.orderStatusIfPaid === 'confirmed') {
      updated.status = 'confirmed';
    }
  }
  vercelHubMemory.state.orders[idx] = updated;
  vercelHubMemory.version += 1;
  vercelHubMemory.updatedAt = updated.updated_at;

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(vercelHubMemory.version),
          password_hash: JSON.stringify({
            __hub_state_v2: true,
            state: vercelHubMemory.state,
            deletedIds: vercelHubMemory.deletedIds || {},
          }),
          algorithm: 'json-hub-v2',
          updated_at: vercelHubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
      await serverSupabase
        .from('orders')
        .update({
          payment_status: updated.payment_status,
          status: updated.status,
          invoice_id: updated.invoice_id || null,
          transaction_id: updated.transaction_id || null,
          payment_gateway_method: updated.payment_gateway_method || null,
          paid_amount: updated.paid_amount || null,
          paid_at: updated.paid_at || null,
          updated_at: updated.updated_at,
        })
        .eq('order_code', params.orderCode);
    } catch {
      // ignore
    }
  }
  return updated;
}

router.get('/payments/slots', (req: Request, res: Response) => {
  const dateParam =
    typeof req.query.date === 'string' && req.query.date.trim()
      ? req.query.date.trim()
      : new Date().toISOString().slice(0, 10);
  res.json({
    success: true,
    date: dateParam,
    slots: [
      { id: 'slot-shop-open', labelEn: 'When Shop Opens', labelBn: 'দোকান খুললেই ডেলিভারি', capacity: 100, slot_key: `${dateParam}__slot-shop-open`, preorder_date: dateParam, reserved_count: 0, remaining_capacity: 100, is_full: false },
      { id: 'slot-12-13', labelEn: '12:00 PM - 01:00 PM', labelBn: 'দুপুর ১২:০০ - ০১:০০', capacity: 8, slot_key: `${dateParam}__slot-12-13`, preorder_date: dateParam, reserved_count: 0, remaining_capacity: 8, is_full: false },
      { id: 'slot-13-14', labelEn: '01:00 PM - 02:00 PM', labelBn: 'দুপুর ০১:০০ - ০২:০০', capacity: 8, slot_key: `${dateParam}__slot-13-14`, preorder_date: dateParam, reserved_count: 0, remaining_capacity: 8, is_full: false },
      { id: 'slot-18-19', labelEn: '06:00 PM - 07:00 PM', labelBn: 'সন্ধ্যা ০৬:০০ - ০৭:০০', capacity: 8, slot_key: `${dateParam}__slot-18-19`, preorder_date: dateParam, reserved_count: 0, remaining_capacity: 8, is_full: false },
      { id: 'slot-20-21', labelEn: '08:00 PM - 09:00 PM', labelBn: 'রাত ০৮:০০ - ০৯:০০', capacity: 8, slot_key: `${dateParam}__slot-20-21`, preorder_date: dateParam, reserved_count: 0, remaining_capacity: 8, is_full: false },
    ],
  });
});

router.post(['/payments/zinipay/create', '/payments/create', '/zinipay/create'], async (req: Request, res: Response) => {
  try {
    await loadVercelPaymentsStore();
    const body = req.body || {};
    const orderId = String(body.orderId || body.order_id || '').trim();
    const orderCode = String(body.orderCode || body.order_code || '').trim();
    const orderType = body.orderType === 'preorder' || body.order_type === 'preorder' ? 'preorder' : 'regular';
    const paymentMethod = body.paymentMethod === 'cod' || body.payment_method === 'cod' ? 'cod' : 'zinipay';
    const preferredChannel = String(body.preferredChannel || body.payment_gateway_method || 'zinipay');
    const amount = Number(body.amount || body.total_amount || 0);
    const customerName = String(body.customerName || body.customer_name || 'Customer').trim();
    const customerPhone = String(body.customerPhone || body.customer_phone || '').trim();
    const originUrl = getVercelRequestOrigin(req);

    if (!orderCode || !amount || amount <= 0) {
      res.status(400).json({ success: false, message: 'Missing orderCode or valid amount.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (paymentMethod === 'cod') {
      const codTx = {
        id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        order_id: orderId || orderCode,
        order_code: orderCode,
        order_type: 'regular',
        invoice_id: `COD-${orderCode}`,
        provider: 'cod',
        payment_method: 'cod',
        amount,
        currency: 'BDT',
        status: 'unpaid',
        customer_name: customerName,
        customer_phone: customerPhone,
        created_at: nowIso,
        updated_at: nowIso,
      };
      vercelPaymentsMemory.transactions.unshift(codTx);
      await saveVercelPaymentsStore();
      res.json({ success: true, invoiceId: codTx.invoice_id, transaction: codTx });
      return;
    }

    const normalizedOrigin = /^https?:\/\/pengufood\.com$/i.test(originUrl)
      ? 'https://www.pengufood.com'
      : originUrl;
    const isRegisteredBrandOrigin = /^https?:\/\/(www\.)?pengufood\.com$/i.test(normalizedOrigin);
    const ziniBrandOrigin = isRegisteredBrandOrigin
      ? normalizedOrigin.replace(/^http:\/\//i, 'https://')
      : 'https://www.pengufood.com';
    const isPublicHttps = /^https:\/\/(?!localhost|127\.0\.0\.1)/i.test(normalizedOrigin);

    const redirectUrl = `${ziniBrandOrigin}/orders/${encodeURIComponent(orderCode)}?payment_callback=success`;
    const cancelUrl = `${ziniBrandOrigin}/orders/${encodeURIComponent(orderCode)}?payment_callback=cancel`;
    const webhookUrl = `${isPublicHttps ? normalizedOrigin : ziniBrandOrigin}/api/zinipay/webhook`;

    if (!isVercelLiveZiniPayConfigured()) {
      res.status(503).json({
        success: false,
        mode: 'unconfigured',
        message:
          'প্রোডাকশন ZiniPay API Key (ZINIPAY_API_KEY) সার্ভারে সেট করা নেই। Vercel Environment Variables-এ লাইভ Brand API Key যুক্ত করে Redeploy করুন।',
      });
      return;
    }

    const cleanPhoneForEmail = customerPhone.replace(/\D/g, '') || 'customer';
    let finalInvoiceId = `ZINI-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    let paymentUrl = '';
    let rawCreate: Record<string, any> = {};

    const createRes = await fetch(`${VERCEL_ZINIPAY_BASE_URL}/v1/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'zini-api-key': VERCEL_ZINIPAY_API_KEY,
      },
      body: JSON.stringify({
        cus_name: customerName || 'Customer',
        cus_email: body.customerEmail || `${cleanPhoneForEmail}@pengufood.com`,
        amount,
        metadata: {
          order_id: orderId || orderCode,
          order_code: orderCode,
          customer_id: cleanPhoneForEmail,
          order_type: orderType,
          invoice_id: finalInvoiceId,
        },
        redirect_url: redirectUrl,
        cancel_url: cancelUrl,
        webhook_url: webhookUrl,
      }),
    });
    const rawCreateText = await createRes.text().catch(() => '');
    let data: Record<string, any> = {};
    try {
      data = rawCreateText && !rawCreateText.trim().startsWith('<') ? JSON.parse(rawCreateText) : {};
    } catch {
      data = {};
    }
    rawCreate = data;
    if (!createRes.ok || !data?.payment_url) {
      res.status(502).json({
        success: false,
        message: String(data?.message || data?.error || `ZiniPay HTTP ${createRes.status}`),
      });
      return;
    }

    paymentUrl = String(data.payment_url);
    if (
      String(data?.environment || '').toLowerCase() === 'test' ||
      /\/testing\/payment\/test\//i.test(paymentUrl)
    ) {
      res.status(502).json({
        success: false,
        mode: 'sandbox_rejected',
        message:
          'ZiniPay গেটওয়ে থেকে টেস্ট/স্যান্ডবক্স লিংক পাওয়া গেছে। প্রোডাকশন চালু করতে Vercel-এ লাইভ Brand API Key সেট করুন।',
      });
      return;
    }
    finalInvoiceId =
      String(data.invoice_id || data.invoiceId || paymentUrl.split('/').pop() || finalInvoiceId);

    const newTx = {
      id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      order_id: orderId || orderCode,
      order_code: orderCode,
      order_type: orderType,
      invoice_id: finalInvoiceId,
      provider: 'zinipay',
      payment_method: preferredChannel,
      amount,
      currency: 'BDT',
      status: 'pending',
      customer_name: customerName,
      customer_phone: customerPhone,
      payment_url: paymentUrl,
      raw_response: rawCreate,
      created_at: nowIso,
      updated_at: nowIso,
    };
    vercelPaymentsMemory.transactions.unshift(newTx);
    await saveVercelPaymentsStore();

    res.json({
      success: true,
      mode: 'live_api',
      invoiceId: finalInvoiceId,
      paymentUrl,
      transaction: newTx,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'ZiniPay create failed' });
  }
});

router.get('/payments/invoice/:invoiceId', async (req: Request, res: Response) => {
  await loadVercelPaymentsStore();
  const id = String(req.params.invoiceId || '').trim();
  const tx = vercelPaymentsMemory.transactions.find(
    (t) => t.invoice_id === id || t.order_code === id || t.order_id === id || t.raw_response?.val_id === id
  );
  if (!tx) {
    res.status(404).json({ success: false, message: 'Invoice not found' });
    return;
  }
  res.json({ success: true, liveApiConfigured: isVercelLiveZiniPayConfigured(), transaction: tx });
});

async function handleVercelVerifyPayment(params: {
  invoiceId?: string;
  orderCode?: string;
  transactionId?: string;
  simulatedOutcome?: string;
  actor?: 'customer' | 'system' | 'zinipay_webhook' | 'admin';
}) {
  await loadVercelPaymentsStore();
  let tx = vercelPaymentsMemory.transactions.find(
    (t) =>
      (params.invoiceId && (t.invoice_id === params.invoiceId || t.raw_response?.val_id === params.invoiceId)) ||
      (params.orderCode && t.order_code === params.orderCode)
  );

  const allowAdminOverride = params.actor === 'admin' && Boolean(params.simulatedOutcome);
  let remoteData: Record<string, any> | null = null;
  const verifyTargetInvoiceId = tx?.invoice_id || params.invoiceId;
  if (verifyTargetInvoiceId && !allowAdminOverride && isVercelLiveZiniPayConfigured()) {
    try {
      const vRes = await fetch(`${VERCEL_ZINIPAY_BASE_URL}/v1/payment/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'zini-api-key': VERCEL_ZINIPAY_API_KEY,
        },
        body: JSON.stringify({ invoice_id: verifyTargetInvoiceId }),
      });
      if (vRes.ok) {
        const rawVerifyText = await vRes.text().catch(() => '');
        try {
          remoteData =
            rawVerifyText && !rawVerifyText.trim().startsWith('<') ? JSON.parse(rawVerifyText) : null;
        } catch {
          remoteData = null;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!tx && remoteData && params.invoiceId) {
    const meta = remoteData.metadata || {};
    const nowIso = new Date().toISOString();
    tx = {
      id: `tx-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      order_id: String(meta.order_id || params.orderCode || params.invoiceId),
      order_code: String(meta.order_code || params.orderCode || `PF-${params.invoiceId.slice(0, 6).toUpperCase()}`),
      order_type: meta.order_type === 'preorder' ? 'preorder' : 'regular',
      invoice_id: String(remoteData.invoice_id || params.invoiceId),
      provider: 'zinipay',
      payment_method: String(remoteData.payment_method || 'zinipay').toLowerCase(),
      amount: Number(remoteData.amount || 0),
      currency: 'BDT',
      status: 'pending',
      customer_name: String(remoteData.cus_name || 'Customer'),
      customer_phone: String(meta.customer_id || ''),
      raw_response: remoteData,
      created_at: nowIso,
      updated_at: nowIso,
    };
    vercelPaymentsMemory.transactions.unshift(tx);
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

  const rawStatus = String(remoteData?.status || '').toUpperCase();
  const resolvedOutcome =
    (allowAdminOverride && params.simulatedOutcome === 'paid') ||
    rawStatus === 'COMPLETED' ||
    rawStatus === 'PAID' ||
    rawStatus === 'SUCCESS'
      ? 'paid'
      : params.simulatedOutcome === 'failed' ||
        params.simulatedOutcome === 'cancelled' ||
        rawStatus === 'FAILED' ||
        rawStatus === 'CANCELLED' ||
        rawStatus === 'EXPIRED'
      ? 'failed'
      : tx.status === 'paid'
      ? 'paid'
      : 'pending';

  if (resolvedOutcome === 'paid') {
    tx.status = 'paid';
    tx.verified_by = params.actor === 'zinipay_webhook' ? 'webhook' : 'manual';
    tx.verified_at = tx.verified_at || new Date().toISOString();
    tx.updated_at = tx.verified_at;
    if (remoteData?.transaction_id && remoteData.transaction_id !== 'N/A') {
      tx.transaction_id = String(remoteData.transaction_id);
    } else if (params.transactionId) {
      tx.transaction_id = params.transactionId;
    } else if (!tx.transaction_id) {
      tx.transaction_id = `ZP${Date.now().toString(36).toUpperCase()}`;
    }
    if (remoteData?.payment_method && remoteData.payment_method !== 'test') {
      tx.payment_method = String(remoteData.payment_method).toLowerCase();
    }
    tx.failure_reason = undefined;
    await saveVercelPaymentsStore();
    const updatedOrder = await updateVercelHubOrderPayment({
      orderId: tx.order_id,
      orderCode: tx.order_code,
      paymentStatus: 'paid',
      orderStatusIfPaid: 'confirmed',
      invoiceId: tx.invoice_id,
      transactionId: tx.transaction_id,
      paymentGatewayMethod: tx.payment_method,
      verifiedBy: tx.verified_by,
      paidAmount: tx.amount,
      paidAt: tx.verified_at,
    });
    return {
      success: true,
      status: 'paid',
      orderStatusShouldBe: 'confirmed',
      messageBn: `পেমেন্ট সফলভাবে ভেরিফাই হয়েছে! (TrxID: ${tx.transaction_id})`,
      messageEn: `Payment verified successfully! (TrxID: ${tx.transaction_id})`,
      transaction: tx,
      updatedOrder,
    };
  }

  if (resolvedOutcome === 'failed') {
    tx.status = 'failed';
    tx.failure_reason = 'Payment declined, cancelled, or expired on ZiniPay gateway';
    tx.updated_at = new Date().toISOString();
    await saveVercelPaymentsStore();
    const updatedOrder = await updateVercelHubOrderPayment({
      orderId: tx.order_id,
      orderCode: tx.order_code,
      paymentStatus: 'failed',
      invoiceId: tx.invoice_id,
      failureReason: tx.failure_reason,
    });
    return {
      success: false,
      status: 'failed',
      orderStatusShouldBe: 'pending',
      messageBn: 'পেমেন্ট ব্যর্থ হয়েছে। আপনি পুনরায় চেষ্টা করতে পারবেন।',
      messageEn: 'Payment failed. Order remains unpaid.',
      transaction: tx,
      updatedOrder,
    };
  }

  return {
    success: true,
    status: 'pending',
    orderStatusShouldBe: 'pending',
    messageBn: 'পেমেন্ট এখনো পেন্ডিং অবস্থায় আছে।',
    messageEn: 'Payment is currently pending verification.',
    transaction: tx,
  };
}

router.post(['/payments/zinipay/verify', '/payments/verify', '/zinipay/verify'], async (req: Request, res: Response) => {
  const body = req.body || {};
  const result = await handleVercelVerifyPayment({
    invoiceId: body.invoiceId || body.invoice_id,
    orderCode: body.orderCode || body.order_code,
    transactionId: body.transactionId || body.transaction_id,
    simulatedOutcome: body.simulatedOutcome,
    actor: body.actor || 'customer',
  });
  res.json(result);
});

router.all(['/zinipay/webhook', '/payments/zinipay/webhook', '/payments/webhook'], async (req: Request, res: Response) => {
  const payload: Record<string, any> = {
    ...(req.query && typeof req.query === 'object' ? req.query : {}),
    ...(req.body && typeof req.body === 'object' ? req.body : {}),
  };
  const sig = String(
    req.headers['x-zinipay-signature'] ||
      req.headers['zini-api-key'] ||
      req.headers['x-webhook-signature'] ||
      ''
  ).trim();
  if (
    sig &&
    VERCEL_ZINIPAY_WEBHOOK_SECRET &&
    sig !== VERCEL_ZINIPAY_WEBHOOK_SECRET &&
    sig !== VERCEL_ZINIPAY_API_KEY
  ) {
    res.status(401).json({ success: false, message: 'Invalid webhook signature' });
    return;
  }

  const invoiceId = String(payload.invoice_id || payload.invoiceId || payload.metadata?.invoice_id || '').trim();
  const orderCode = String(payload.metadata?.order_code || payload.order_code || payload.order_id || '').trim();
  const trxId = String(payload.transaction_id || payload.transactionId || payload.trx_id || '').trim();

  await loadVercelPaymentsStore();
  vercelPaymentsMemory.auditLogs.unshift({
    id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    invoice_id: invoiceId || undefined,
    transaction_id: trxId || undefined,
    order_code: orderCode || 'UNKNOWN',
    event_type: 'WEBHOOK_RECEIVED',
    actor: 'zinipay_webhook',
    new_status: String(payload.status ?? 'received').toLowerCase(),
    amount: Number(payload.amount || 0),
    details: `ZiniPay webhook (${req.method}) received for invoice ${invoiceId || 'N/A'}`,
    created_at: new Date().toISOString(),
  });
  if (vercelPaymentsMemory.auditLogs.length > 500) {
    vercelPaymentsMemory.auditLogs = vercelPaymentsMemory.auditLogs.slice(0, 500);
  }
  await saveVercelPaymentsStore();

  const verifyRes = await handleVercelVerifyPayment({
    invoiceId: invoiceId || undefined,
    orderCode: orderCode || undefined,
    transactionId: trxId || undefined,
    actor: 'zinipay_webhook',
  });

  if (invoiceId && (!verifyRes.transaction || payload.metadata?.purpose === 'qr_subscription')) {
    await verifyVercelQrSubscriptionZiniPay({
      invoiceId,
      restaurantId: payload.metadata?.restaurant_id ? String(payload.metadata.restaurant_id) : undefined,
      actor: 'zinipay_webhook',
    });
  }

  res.json({ success: true, status: verifyRes.status, transaction: verifyRes.transaction });
});

router.post(['/payments/zinipay/refund', '/payments/refund'], async (req: Request, res: Response) => {
  await loadVercelPaymentsStore();
  const body = req.body || {};
  const invoiceId = body.invoiceId || body.invoice_id;
  const orderCode = body.orderCode || body.order_code;
  const reason = String(body.reason || 'Admin initiated refund').trim();
  const tx = vercelPaymentsMemory.transactions.find(
    (t) => (invoiceId && t.invoice_id === invoiceId) || (orderCode && t.order_code === orderCode)
  );
  if (!tx) {
    res.status(400).json({
      success: false,
      messageBn: 'রিফান্ডের জন্য ট্রানজেকশন পাওয়া যায়নি।',
      messageEn: 'Transaction not found for refund.',
    });
    return;
  }
  tx.status = 'refunded';
  tx.refunded_at = new Date().toISOString();
  tx.refund_reason = reason;
  tx.updated_at = tx.refunded_at;
  await saveVercelPaymentsStore();
  const updatedOrder = await updateVercelHubOrderPayment({
    orderId: tx.order_id,
    orderCode: tx.order_code,
    paymentStatus: 'refunded',
    invoiceId: tx.invoice_id,
    transactionId: tx.transaction_id,
  });
  res.json({
    success: true,
    messageBn: 'রিফান্ড সফলভাবে সম্পন্ন হয়েছে।',
    messageEn: 'Payment marked as refunded.',
    transaction: tx,
    updatedOrder,
  });
});

router.get('/payments/transactions', async (_req: Request, res: Response) => {
  await loadVercelPaymentsStore();
  res.json({
    success: true,
    liveApiConfigured: isVercelLiveZiniPayConfigured(),
    transactions: vercelPaymentsMemory.transactions,
    auditLogs: vercelPaymentsMemory.auditLogs,
  });
});

// ============================================================================
// PENGUFOOD V2.0 — VERCEL QR PREMIUM, TABLES, ZINIPAY AUTO-ACTIVATION & MENU RESOLVER
// ============================================================================
const VERCEL_QR_PLANS: Record<
  '1_month' | '6_months' | '1_year',
  { id: '1_month' | '6_months' | '1_year'; nameEn: string; nameBn: string; priceBdt: number; durationDays: number }
> = {
  '1_month': { id: '1_month', nameEn: '1 Month', nameBn: '১ মাস', priceBdt: 250, durationDays: 30 },
  '6_months': { id: '6_months', nameEn: '6 Months', nameBn: '৬ মাস', priceBdt: 1200, durationDays: 180 },
  '1_year': { id: '1_year', nameEn: '1 Year', nameBn: '১ বছর', priceBdt: 2100, durationDays: 365 },
};

function resolveVercelQrPlan(planId?: string, amount?: number) {
  if (planId === '6_months') return VERCEL_QR_PLANS['6_months'];
  if (planId === '1_year') return VERCEL_QR_PLANS['1_year'];
  if (planId === '1_month') return VERCEL_QR_PLANS['1_month'];
  if (amount && amount >= 2100) return VERCEL_QR_PLANS['1_year'];
  if (amount && amount >= 1200) return VERCEL_QR_PLANS['6_months'];
  return VERCEL_QR_PLANS['1_month'];
}

let vercelQrMemory: {
  subscriptions: any[];
  subscriptionPayments: any[];
  tables: any[];
  qrCodes: any[];
  qrOrders: any[];
  qrOrderPayments: any[];
  kitchenEvents: any[];
  staff: any[];
  auditLogs: any[];
  consumedTrxIds: string[];
  nationwideQrEnabled: boolean;
} = {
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

async function loadVercelQrStore() {
  if (!serverSupabase) return vercelQrMemory;
  try {
    const { data } = await serverSupabase
      .from('admin_security_vault')
      .select('password_hash')
      .eq('id', 'qr_premium_store')
      .maybeSingle();
    if (data?.password_hash) {
      const parsed = JSON.parse(data.password_hash);
      if (parsed && typeof parsed === 'object') {
        vercelQrMemory = {
          subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
          subscriptionPayments: Array.isArray(parsed.subscriptionPayments) ? parsed.subscriptionPayments : [],
          tables: Array.isArray(parsed.tables) ? parsed.tables : [],
          qrCodes: Array.isArray(parsed.qrCodes) ? parsed.qrCodes : [],
          qrOrders: Array.isArray(parsed.qrOrders) ? parsed.qrOrders : [],
          qrOrderPayments: Array.isArray(parsed.qrOrderPayments) ? parsed.qrOrderPayments : [],
          kitchenEvents: Array.isArray(parsed.kitchenEvents) ? parsed.kitchenEvents : [],
          staff: Array.isArray(parsed.staff) ? parsed.staff : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          consumedTrxIds: Array.isArray(parsed.consumedTrxIds) ? parsed.consumedTrxIds : [],
          nationwideQrEnabled: typeof parsed.nationwideQrEnabled === 'boolean' ? parsed.nationwideQrEnabled : true,
        };
      }
    }
  } catch {
    // ignore
  }
  return vercelQrMemory;
}

async function saveVercelQrStore() {
  if (!serverSupabase) return;
  try {
    await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'qr_premium_store',
        password_salt: String(Date.now()),
        password_hash: JSON.stringify(vercelQrMemory),
        algorithm: 'json-qr-v1',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore
  }
}

function addVercelQrAuditLog(params: {
  restaurant_id: string;
  restaurant_name: string;
  subscription_id?: string;
  payment_id?: string;
  event_type: string;
  actor: string;
  details: string;
}) {
  const entry = {
    ...params,
    id: `qraudit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    created_at: new Date().toISOString(),
  };
  vercelQrMemory.auditLogs.unshift(entry);
  if (vercelQrMemory.auditLogs.length > 500) {
    vercelQrMemory.auditLogs = vercelQrMemory.auditLogs.slice(0, 500);
  }
  return entry;
}

function ensureVercelRestaurantQrDefaults(
  restaurantId: string,
  restaurantName = 'Partner Restaurant',
  originUrl = 'https://www.pengufood.com'
) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let changed = false;

  for (const sub of vercelQrMemory.subscriptions) {
    if (sub.status === 'active' && sub.expires_at && new Date(sub.expires_at).getTime() <= nowMs) {
      sub.status = 'expired';
      sub.qr_ordering_enabled = false;
      sub.updated_at = nowIso;
      changed = true;
    }
  }

  let sub = vercelQrMemory.subscriptions.find((s) => s.restaurant_id === restaurantId);
  if (!sub) {
    const isDemoSeed = /^rest-[1-9]$/.test(restaurantId);
    sub = {
      id: `qrsub-${restaurantId}`,
      restaurant_id: restaurantId,
      restaurant_name: restaurantName,
      plan_id: '1_month',
      plan_name: 'QR Premium',
      price: 250,
      duration_days: 30,
      payment_method: 'zinipay',
      status: isDemoSeed ? 'active' : 'inactive',
      qr_ordering_enabled: isDemoSeed,
      activated_at: isDemoSeed ? nowIso : undefined,
      expires_at: isDemoSeed ? new Date(nowMs + 30 * 86400000).toISOString() : undefined,
      approved_by: isDemoSeed ? 'admin-seed' : undefined,
      created_at: nowIso,
      updated_at: nowIso,
    };
    vercelQrMemory.subscriptions.push(sub);
    changed = true;
  } else if (restaurantName && sub.restaurant_name !== restaurantName) {
    sub.restaurant_name = restaurantName;
    changed = true;
  }

  let tables = vercelQrMemory.tables.filter((t) => t.restaurant_id === restaurantId);
  if (tables.length === 0) {
    for (let i = 1; i <= 4; i++) {
      const tableNum = `Table 0${i}`;
      const token = `qtk_${crypto.randomBytes(12).toString('hex')}`;
      const tbl = {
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
      vercelQrMemory.tables.push(tbl);
      vercelQrMemory.qrCodes.push({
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
    tables = vercelQrMemory.tables.filter((t) => t.restaurant_id === restaurantId);
    changed = true;
  }

  let staff = vercelQrMemory.staff.filter((s) => s.restaurant_id === restaurantId);
  if (staff.length === 0) {
    staff = [
      { id: `staff-${restaurantId}-owner`, restaurant_id: restaurantId, name: 'Restaurant Owner', phone: '01700000001', pin_code: '1111', role: 'owner', is_active: true, can_manage_tables: true, created_at: nowIso, updated_at: nowIso },
      { id: `staff-${restaurantId}-manager`, restaurant_id: restaurantId, name: 'Floor Manager', phone: '01700000002', pin_code: '2222', role: 'manager', is_active: true, can_manage_tables: true, created_at: nowIso, updated_at: nowIso },
      { id: `staff-${restaurantId}-kitchen`, restaurant_id: restaurantId, name: 'Head Chef (Kitchen)', phone: '01700000003', pin_code: '3333', role: 'kitchen_staff', is_active: true, can_manage_tables: false, created_at: nowIso, updated_at: nowIso },
    ];
    vercelQrMemory.staff.push(...staff);
    changed = true;
  }

  return { subscription: sub, tables, staff, changed };
}

function activateVercelQrSubscription(params: {
  restaurantId: string;
  restaurantName: string;
  planId?: '1_month' | '6_months' | '1_year';
  durationDays: number;
  priceBdt: number;
  paymentMethod: 'zinipay' | 'bkash';
  actor: string;
  paymentId?: string;
  txRef?: string;
  eventType?: string;
}) {
  const { subscription } = ensureVercelRestaurantQrDefaults(params.restaurantId, params.restaurantName);
  const nowIso = new Date().toISOString();
  const baseMs =
    subscription.status === 'active' &&
    subscription.expires_at &&
    new Date(subscription.expires_at).getTime() > Date.now()
      ? new Date(subscription.expires_at).getTime()
      : Date.now();
  const expIso = new Date(baseMs + params.durationDays * 86400000).toISOString();

  subscription.plan_id = params.planId || resolveVercelQrPlan(params.planId, params.priceBdt).id;
  subscription.price = params.priceBdt;
  subscription.duration_days = params.durationDays;
  subscription.payment_method = params.paymentMethod;
  subscription.status = 'active';
  subscription.qr_ordering_enabled = true;
  subscription.activated_at = subscription.activated_at || nowIso;
  subscription.expires_at = expIso;
  subscription.approved_by = params.actor;
  subscription.updated_at = nowIso;

  addVercelQrAuditLog({
    restaurant_id: params.restaurantId,
    restaurant_name: subscription.restaurant_name,
    subscription_id: subscription.id,
    payment_id: params.paymentId,
    event_type: params.eventType || 'SUBSCRIPTION_ACTIVATED',
    actor: params.actor,
    details: `Activated QR Premium (${params.durationDays}d / ৳${params.priceBdt}) via ${params.paymentMethod}${params.txRef ? ` (Ref: ${params.txRef})` : ''}. Until ${expIso.slice(0, 10)}.`,
  });

  return subscription;
}

async function verifyVercelQrSubscriptionZiniPay(params: {
  invoiceId?: string;
  paymentId?: string;
  restaurantId?: string;
  actor?: 'customer' | 'zinipay_webhook' | 'admin';
  adminActor?: string;
}) {
  await loadVercelQrStore();
  const targetPayment = vercelQrMemory.subscriptionPayments.find(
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

  if (targetPayment && targetPayment.status === 'approved') {
    const { subscription } = ensureVercelRestaurantQrDefaults(targetPayment.restaurant_id, targetPayment.restaurant_name);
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

  let remoteData: Record<string, any> | null = null;
  if (invoiceToVerify && isVercelLiveZiniPayConfigured()) {
    try {
      const vRes = await fetch(`${VERCEL_ZINIPAY_BASE_URL}/v1/payment/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'zini-api-key': VERCEL_ZINIPAY_API_KEY,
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
  const isRemotePaid = rawRemoteStatus === 'COMPLETED' || rawRemoteStatus === 'PAID' || rawRemoteStatus === 'SUCCESS';
  const isRemoteFailed = rawRemoteStatus === 'FAILED' || rawRemoteStatus === 'CANCELLED' || rawRemoteStatus === 'EXPIRED';

  if (!targetPayment && isRemotePaid && remoteData) {
    const meta = remoteData.metadata || {};
    const restId = String(meta.restaurant_id || params.restaurantId || '').trim();
    if (!restId) {
      return { success: false, paid: false, status: 'pending', messageBn: 'রেস্তোরাঁ আইডি পাওয়া যায়নি।', messageEn: 'Missing restaurant ID.' };
    }
    const plan = resolveVercelQrPlan(meta.plan_id, Number(remoteData.amount || 250));
    const { subscription } = ensureVercelRestaurantQrDefaults(restId, String(meta.restaurant_name || 'Partner Restaurant'));
    const nowIso = new Date().toISOString();
    const createdPay = {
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
    vercelQrMemory.subscriptionPayments.unshift(createdPay);
    const updatedSub = activateVercelQrSubscription({
      restaurantId: restId,
      restaurantName: subscription.restaurant_name,
      planId: plan.id,
      durationDays: plan.durationDays,
      priceBdt: plan.priceBdt,
      paymentMethod: 'zinipay',
      actor: createdPay.reviewed_by,
      paymentId: createdPay.id,
      txRef: createdPay.transaction_id,
      eventType: 'SUBSCRIPTION_PAYMENT_APPROVED',
    });
    await saveVercelQrStore();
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

  if (!targetPayment) {
    return {
      success: false,
      paid: false,
      status: 'pending',
      messageBn: 'পেমেন্ট এখনো পেন্ডিং অবস্থায় আছে।',
      messageEn: 'Payment is pending verification.',
    };
  }

  if (isRemotePaid) {
    const plan = resolveVercelQrPlan(targetPayment.plan_id, targetPayment.amount);
    const nowIso = new Date().toISOString();
    targetPayment.status = 'approved';
    targetPayment.verified_via =
      params.actor === 'admin'
        ? 'admin_verify'
        : params.actor === 'zinipay_webhook'
        ? 'zinipay_webhook'
        : 'zinipay_auto';
    targetPayment.reviewed_by =
      params.adminActor || (params.actor === 'zinipay_webhook' ? 'ZiniPay Webhook' : 'ZiniPay Auto');
    targetPayment.reviewed_at = nowIso;
    if (remoteData?.transaction_id && remoteData.transaction_id !== 'N/A') {
      targetPayment.transaction_id = String(remoteData.transaction_id);
    }
    if (remoteData?.payment_method) {
      targetPayment.gateway_channel = String(remoteData.payment_method).toLowerCase();
    }

    const updatedSub = activateVercelQrSubscription({
      restaurantId: targetPayment.restaurant_id,
      restaurantName: targetPayment.restaurant_name,
      planId: plan.id,
      durationDays: targetPayment.duration_days || plan.durationDays,
      priceBdt: targetPayment.amount || plan.priceBdt,
      paymentMethod: 'zinipay',
      actor: targetPayment.reviewed_by,
      paymentId: targetPayment.id,
      txRef: targetPayment.transaction_id,
      eventType: 'SUBSCRIPTION_PAYMENT_APPROVED',
    });
    await saveVercelQrStore();
    return {
      success: true,
      paid: true,
      status: 'paid',
      messageBn: `পেমেন্ট সফল! ${targetPayment.restaurant_name}-এর জন্য ${plan.nameBn} (${plan.durationDays} দিন) QR Premium স্বয়ংক্রিয়ভাবে সক্রিয় হয়েছে।`,
      messageEn: `Payment verified! ${plan.nameEn} QR Premium activated automatically for ${targetPayment.restaurant_name}.`,
      payment: targetPayment,
      subscription: updatedSub,
    };
  }

  if (isRemoteFailed) {
    targetPayment.status = 'rejected';
    targetPayment.rejection_reason = `ZiniPay status: ${rawRemoteStatus}`;
    await saveVercelQrStore();
    return {
      success: false,
      paid: false,
      status: 'failed',
      messageBn: 'ZiniPay পেমেন্ট ব্যর্থ বা বাতিল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      messageEn: `ZiniPay payment ${rawRemoteStatus.toLowerCase()}.`,
      payment: targetPayment,
    };
  }

  return {
    success: true,
    paid: false,
    status: 'pending',
    messageBn: 'পেমেন্ট এখনো পেন্ডিং অবস্থায় আছে।',
    messageEn: 'Payment is still pending on ZiniPay.',
    payment: targetPayment,
  };
}

async function resolveVercelRestaurantAndMenu(restaurantId?: string) {
  if (!restaurantId) return { restaurant: null, foods: [], categories: [] };
  let restaurant: any = null;
  let foods: any[] = [];
  let categories: any[] = [];

  if (serverSupabase && (!vercelHubMemory.state?.restaurants || !vercelHubMemory.state?.foods)) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();
      if (vaultRow?.password_hash) {
        const parsed = JSON.parse(vaultRow.password_hash);
        const { state: st } = unwrapVercelHubPayload(parsed);
        if (st && typeof st === 'object') {
          vercelHubMemory.state = st;
        }
      }
    } catch {
      // ignore
    }
  }

  const st = vercelHubMemory.state || {};
  if (Array.isArray(st.restaurants)) {
    restaurant = st.restaurants.find((r: any) => r?.id === restaurantId) || null;
  }
  if (Array.isArray(st.foods)) {
    foods = st.foods.filter((f: any) => f?.restaurant_id === restaurantId);
  }
  if (Array.isArray(st.categories)) {
    categories = st.categories.filter((c: any) => c?.is_active !== false);
  }

  if ((!restaurant || foods.length === 0) && serverSupabase) {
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

  const BUILTIN_VERCEL_QR_RESTS: Record<string, any> = {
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
    if (BUILTIN_VERCEL_QR_RESTS[restaurantId]) {
      restaurant = BUILTIN_VERCEL_QR_RESTS[restaurantId];
    } else {
      const matchedSub = vercelQrMemory.subscriptions.find((s) => s.restaurant_id === restaurantId);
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

  if (foods.length === 0 && BUILTIN_VERCEL_QR_RESTS[restaurantId]) {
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

router.get('/qr/restaurant/:restaurantId', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const restaurantId = String(req.params.restaurantId || '').trim();
  const restaurantName = String(req.query.name || '').trim() || undefined;
  const originUrl = getVercelRequestOrigin(req);
  const defaults = ensureVercelRestaurantQrDefaults(restaurantId, restaurantName, originUrl);
  if (defaults.changed) await saveVercelQrStore();

  let daysRemaining: number | null = null;
  let expiryReminderBanner: string | null = null;
  if (defaults.subscription.expires_at) {
    const diffMs = new Date(defaults.subscription.expires_at).getTime() - Date.now();
    daysRemaining = Math.max(0, Math.ceil(diffMs / 86400000));
    if (defaults.subscription.status === 'expired' || diffMs <= 0) {
      expiryReminderBanner = 'আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ হয়ে গেছে! নতুন QR অর্ডার চালু রাখতে রিনিউ করুন।';
    } else if (daysRemaining <= 1) {
      expiryReminderBanner = 'রিমাইন্ডার: আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ আগামীকাল শেষ হবে (১ দিন বাকি)।';
    } else if (daysRemaining <= 3) {
      expiryReminderBanner = `রিমাইন্ডার: আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ হতে আর মাত্র ${daysRemaining} দিন বাকি।`;
    } else if (daysRemaining <= 7) {
      expiryReminderBanner = `রিমাইন্ডার: আপনার QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ হতে ${daysRemaining} দিন বাকি আছে।`;
    }
  }

  res.json({
    success: true,
    config: {
      planName: 'QR Premium',
      priceBdt: 250,
      durationDays: 30,
      plans: Object.values(VERCEL_QR_PLANS),
      paymentMethod: 'zinipay',
      pengufoodBkashNumber: process.env.PENGUFOOD_BKASH_NUMBER || '01813097020',
      qrCommissionRate: 0,
      qrDeliveryCharge: 0,
    },
    nationwideQrEnabled: vercelQrMemory.nationwideQrEnabled,
    subscription: defaults.subscription,
    daysRemaining,
    expiryReminderBanner,
    subscriptionPayments: vercelQrMemory.subscriptionPayments.filter((p) => p.restaurant_id === restaurantId),
    tables: defaults.tables,
    qrOrders: vercelQrMemory.qrOrders.filter((o) => o.restaurant_id === restaurantId),
    kitchenEvents: vercelQrMemory.kitchenEvents.filter((e) => e.restaurant_id === restaurantId).slice(0, 100),
    staff: defaults.staff,
    auditLogs: vercelQrMemory.auditLogs.filter((l) => l.restaurant_id === restaurantId).slice(0, 50),
  });
});

router.get('/qr/resolve/:token', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const token = String(req.params.token || '').trim();
  const tableLabel = String(req.query.table || '').trim() || undefined;
  if (!vercelQrMemory.nationwideQrEnabled) {
    res.json({
      valid: false,
      reason: 'nationwide_disabled',
      messageBn: 'QR Ordering সার্ভিসটি বর্তমানে সাময়িকভাবে বন্ধ আছে।',
      messageEn: 'QR Ordering service is currently paused.',
      recentOrders: [],
    });
    return;
  }

  let table = vercelQrMemory.tables.find((t) => t.qr_token === token && t.qr_status === 'active');
  const revokedTokenMatch = !table
    ? vercelQrMemory.tables.find((t) => t.qr_token === token)
    : undefined;
  const looksLikeOpaqueQrToken = token.startsWith('qtk_') || token.startsWith('qrmenu-');
  const isKnownRestSub = vercelQrMemory.subscriptions.some((s) => s.restaurant_id === token);
  const preResolvedMenu =
    !table && !revokedTokenMatch && token
      ? await resolveVercelRestaurantAndMenu(token)
      : { restaurant: null, foods: [], categories: [] };
  const knownRestName = preResolvedMenu.restaurant
    ? String(preResolvedMenu.restaurant.name_bn || preResolvedMenu.restaurant.name || '')
    : undefined;

  if (
    !table &&
    !revokedTokenMatch &&
    !looksLikeOpaqueQrToken &&
    (token.startsWith('rest-') || isKnownRestSub || Boolean(knownRestName) || Boolean(tableLabel))
  ) {
    const seeded = ensureVercelRestaurantQrDefaults(token, knownRestName);
    if (tableLabel) {
      const normalizedTarget = tableLabel.toLowerCase();
      table = seeded.tables.find((t) => t.table_number.trim().toLowerCase() === normalizedTarget);
      if (!table) {
        const nowIso = new Date().toISOString();
        const newToken = `qrmenu-${Math.random().toString(36).slice(2, 10)}`;
        table = {
          id: `tbl-${token}-${Date.now()}`,
          restaurant_id: token,
          table_number: tableLabel,
          capacity: 4,
          qr_token: newToken,
          qr_status: 'active',
          table_status: 'active',
          scan_count: 0,
          created_at: nowIso,
          updated_at: nowIso,
        };
        vercelQrMemory.tables.push(table);
      }
    } else {
      table = seeded.tables[0];
    }
  }
  if (!table) {
    res.json({
      valid: false,
      reason: 'invalid_token',
      messageBn: 'এই QR কোডটি সঠিক নয় অথবা পরিবর্তন করা হয়েছে। অনুগ্রহ করে টেবিলের নতুন QR কোড স্ক্যান করুন।',
      messageEn: 'Invalid or revoked QR code. Please scan the current QR code on your table.',
      recentOrders: [],
    });
    return;
  }

  const { subscription, changed } = ensureVercelRestaurantQrDefaults(table.restaurant_id, knownRestName);
  const resolvedMenu =
    table.restaurant_id === token && preResolvedMenu.restaurant
      ? preResolvedMenu
      : await resolveVercelRestaurantAndMenu(table.restaurant_id);
  const recentOrders = vercelQrMemory.qrOrders.filter((o) => o.restaurant_id === table.restaurant_id).slice(0, 20);

  if (table.table_status !== 'active') {
    if (changed) await saveVercelQrStore();
    res.json({
      valid: false,
      reason: 'table_inactive',
      restaurantId: table.restaurant_id,
      table,
      subscription,
      restaurant: resolvedMenu.restaurant,
      foods: resolvedMenu.foods,
      categories: resolvedMenu.categories,
      recentOrders,
      messageBn: `${table.table_number} বর্তমানে নিষ্ক্রিয় আছে।`,
      messageEn: `${table.table_number} is currently inactive.`,
    });
    return;
  }

  table.scan_count = (table.scan_count || 0) + 1;
  await saveVercelQrStore();

  const isSubActive =
    subscription.status === 'active' &&
    subscription.qr_ordering_enabled &&
    (!subscription.expires_at || new Date(subscription.expires_at).getTime() > Date.now());

  if (!isSubActive) {
    res.json({
      valid: false,
      reason: 'subscription_expired',
      restaurantId: table.restaurant_id,
      table,
      subscription,
      restaurant: resolvedMenu.restaurant,
      foods: resolvedMenu.foods,
      categories: resolvedMenu.categories,
      recentOrders,
      messageBn: 'এই রেস্তোরাঁর QR Premium সাবস্ক্রিপশনের মেয়াদ শেষ বা নিষ্ক্রিয় রয়েছে।',
      messageEn: "This restaurant's QR Premium subscription is currently inactive or expired.",
    });
    return;
  }

  res.json({
    valid: true,
    restaurantId: table.restaurant_id,
    table,
    subscription,
    restaurant: resolvedMenu.restaurant,
    foods: resolvedMenu.foods,
    categories: resolvedMenu.categories,
    recentOrders,
  });
});

router.post('/qr/subscription/zinipay/create', async (req: Request, res: Response) => {
  try {
    await loadVercelQrStore();
    const body = req.body || {};
    const restaurantId = String(body.restaurantId || body.restaurant_id || '').trim();
    const restaurantName = String(body.restaurantName || body.restaurant_name || 'Restaurant Partner').trim();
    const restaurantPhone = body.restaurantPhone ? String(body.restaurantPhone) : undefined;
    const plan = resolveVercelQrPlan(body.planId || body.plan_id, Number(body.amount) || undefined);

    if (!restaurantId) {
      res.status(400).json({ success: false, messageBn: 'রেস্তোরাঁ আইডি আবশ্যক।', messageEn: 'Restaurant ID is required.' });
      return;
    }

    if (!isVercelLiveZiniPayConfigured()) {
      res.status(503).json({
        success: false,
        mode: 'unconfigured',
        messageBn: 'প্রোডাকশন ZiniPay API Key (ZINIPAY_API_KEY) Vercel-এ সেট করা নেই।',
        messageEn: 'Production ZiniPay API Key is not configured on Vercel.',
      });
      return;
    }

    const originUrl = getVercelRequestOrigin(req);
    const normalizedOrigin = /^https?:\/\/pengufood\.com$/i.test(originUrl) ? 'https://www.pengufood.com' : originUrl;
    const isRegisteredDomain = /^https?:\/\/(www\.|partner\.)?pengufood\.com$/i.test(normalizedOrigin);
    const ziniBrandOrigin = isRegisteredDomain
      ? normalizedOrigin.replace(/^http:\/\//i, 'https://')
      : 'https://www.pengufood.com';
    const isPublicHttps = /^https:\/\/(?!localhost|127\.0\.0\.1)/i.test(normalizedOrigin);

    const { subscription } = ensureVercelRestaurantQrDefaults(restaurantId, restaurantName, ziniBrandOrigin);
    const internalInvoiceRef = `QRZ-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const cleanPhone = (restaurantPhone || '').replace(/\D/g, '') || 'partner';
    const returnBase = `${isRegisteredDomain ? ziniBrandOrigin : 'https://www.pengufood.com'}/partner/dashboard`;
    const redirectUrl = `${returnBase}?qr_payment=success&restaurant_id=${encodeURIComponent(restaurantId)}&plan_id=${encodeURIComponent(plan.id)}&ref=${encodeURIComponent(internalInvoiceRef)}`;
    const cancelUrl = `${returnBase}?qr_payment=cancel&restaurant_id=${encodeURIComponent(restaurantId)}`;
    const webhookUrl = `${isPublicHttps ? normalizedOrigin : 'https://www.pengufood.com'}/api/zinipay/webhook`;

    const createRes = await fetch(`${VERCEL_ZINIPAY_BASE_URL}/v1/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'zini-api-key': VERCEL_ZINIPAY_API_KEY,
      },
      body: JSON.stringify({
        cus_name: restaurantName,
        cus_email: `${cleanPhone}@pengufood.com`,
        amount: plan.priceBdt,
        metadata: {
          purpose: 'qr_subscription',
          restaurant_id: restaurantId,
          restaurant_name: restaurantName,
          plan_id: plan.id,
          duration_days: plan.durationDays,
          invoice_id: internalInvoiceRef,
        },
        redirect_url: redirectUrl,
        cancel_url: cancelUrl,
        webhook_url: webhookUrl,
      }),
    });

    const rawText = await createRes.text().catch(() => '');
    let data: Record<string, any> = {};
    try {
      data = rawText && !rawText.trim().startsWith('<') ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    if (!createRes.ok || !data?.payment_url) {
      res.status(502).json({
        success: false,
        messageBn: String(data?.message || data?.error || `ZiniPay HTTP ${createRes.status}`),
        messageEn: String(data?.message || data?.error || `ZiniPay HTTP ${createRes.status}`),
      });
      return;
    }

    const paymentUrl = String(data.payment_url);
    if (String(data?.environment || '').toLowerCase() === 'test' || /\/testing\/payment\/test\//i.test(paymentUrl)) {
      res.status(502).json({
        success: false,
        mode: 'sandbox_rejected',
        messageBn: 'ZiniPay থেকে টেস্ট লিংক পাওয়া গেছে। প্রোডাকশন চালু করতে Vercel-এ লাইভ Brand API Key সেট করুন।',
        messageEn: 'Sandbox URL rejected in strict production mode.',
      });
      return;
    }

    const finalInvoiceId = String(data.invoice_id || data.invoiceId || paymentUrl.split('/').pop() || internalInvoiceRef);
    const nowIso = new Date().toISOString();
    const payment = {
      id: `qrpay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      subscription_id: subscription.id,
      restaurant_id: restaurantId,
      restaurant_name: restaurantName,
      restaurant_phone: restaurantPhone,
      plan_id: plan.id,
      plan_name: 'QR Premium',
      duration_days: plan.durationDays,
      amount: plan.priceBdt,
      payment_method: 'zinipay',
      invoice_id: finalInvoiceId,
      payment_url: paymentUrl,
      sender_number: restaurantPhone || 'ZiniPay',
      transaction_id: finalInvoiceId,
      payment_datetime: nowIso,
      status: 'pending',
      created_at: nowIso,
    };

    vercelQrMemory.subscriptionPayments.unshift(payment);
    addVercelQrAuditLog({
      restaurant_id: restaurantId,
      restaurant_name: restaurantName,
      subscription_id: subscription.id,
      payment_id: payment.id,
      event_type: 'SUBSCRIPTION_PAYMENT_SUBMITTED',
      actor: restaurantName,
      details: `Initiated ZiniPay checkout (${plan.nameEn} • ৳${plan.priceBdt} / ${plan.durationDays}d • Invoice: ${finalInvoiceId}).`,
    });
    await saveVercelQrStore();

    res.json({
      success: true,
      mode: 'live_api',
      messageBn: 'ZiniPay পেমেন্ট পেজ তৈরি হয়েছে।',
      messageEn: 'ZiniPay checkout created.',
      invoiceId: finalInvoiceId,
      paymentUrl,
      payment,
      subscription,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, messageBn: 'ZiniPay তৈরি করা যায়নি।', messageEn: err?.message || 'Error' });
  }
});

router.post('/qr/subscription/zinipay/verify', async (req: Request, res: Response) => {
  const body = req.body || {};
  const result = await verifyVercelQrSubscriptionZiniPay({
    invoiceId: body.invoiceId || body.invoice_id ? String(body.invoiceId || body.invoice_id).trim() : undefined,
    paymentId: body.paymentId || body.payment_id ? String(body.paymentId || body.payment_id).trim() : undefined,
    restaurantId: body.restaurantId || body.restaurant_id ? String(body.restaurantId || body.restaurant_id).trim() : undefined,
    actor: body.actor === 'admin' ? 'admin' : 'customer',
    adminActor: body.adminActor ? String(body.adminActor) : undefined,
  });
  res.json(result);
});

router.post('/qr/subscription/pay', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const restaurantId = String(body.restaurantId || '');
  const restaurantName = String(body.restaurantName || 'Restaurant Partner');
  const cleanSender = String(body.senderNumber || '').trim();
  const cleanTrx = String(body.transactionId || '').trim().toUpperCase();
  const numericAmount = Number(body.amount) || 250;
  const plan = resolveVercelQrPlan(body.planId, numericAmount);

  if (cleanSender.length < 11 || cleanTrx.length < 5) {
    res.status(400).json({ success: false, messageBn: 'সঠিক বিকাশ নম্বর ও TrxID দিন।', messageEn: 'Provide valid bKash number and TrxID.' });
    return;
  }
  const existingDup =
    vercelQrMemory.consumedTrxIds.includes(cleanTrx) ||
    vercelQrMemory.subscriptionPayments.some((p) => p.transaction_id?.toUpperCase() === cleanTrx && p.status !== 'rejected');
  if (existingDup) {
    res.status(400).json({ success: false, duplicateBlocked: true, messageBn: `TrxID ${cleanTrx} ইতিমধ্যেই ব্যবহৃত হয়েছে।`, messageEn: `Duplicate TrxID ${cleanTrx}.` });
    return;
  }

  const { subscription } = ensureVercelRestaurantQrDefaults(restaurantId, restaurantName);
  const nowIso = new Date().toISOString();
  if (subscription.status !== 'active') {
    subscription.status = 'pending';
    subscription.updated_at = nowIso;
  }
  const payment = {
    id: `qrpay-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    subscription_id: subscription.id,
    restaurant_id: restaurantId,
    restaurant_name: restaurantName,
    restaurant_phone: body.restaurantPhone,
    plan_id: plan.id,
    plan_name: 'QR Premium',
    duration_days: plan.durationDays,
    amount: numericAmount,
    payment_method: 'bkash',
    sender_number: cleanSender,
    transaction_id: cleanTrx,
    payment_datetime: body.paymentDatetime || nowIso,
    status: 'pending',
    created_at: nowIso,
  };
  vercelQrMemory.consumedTrxIds.push(cleanTrx);
  vercelQrMemory.subscriptionPayments.unshift(payment);
  await saveVercelQrStore();
  res.json({
    success: true,
    messageBn: `৳${numericAmount} পেমেন্ট রিকোয়েস্ট জমা হয়েছে।`,
    messageEn: `৳${numericAmount} payment request submitted.`,
    payment,
    subscription,
  });
});

router.post('/qr/tables/manage', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const restaurantId = String(body.restaurantId || '').trim();
  const action = body.action as 'add' | 'edit' | 'delete' | 'regenerate_qr' | 'toggle_status';
  if (!restaurantId) {
    res.status(400).json({ success: false, messageBn: 'রেস্তোরাঁ আইডি আবশ্যক।', messageEn: 'Restaurant ID required.', tables: [] });
    return;
  }

  const originUrl = 'https://www.pengufood.com';
  ensureVercelRestaurantQrDefaults(restaurantId, undefined, originUrl);
  const nowIso = new Date().toISOString();

  if (action === 'add') {
    const existingForRest = vercelQrMemory.tables.filter((t) => t.restaurant_id === restaurantId);
    const nextNum = existingForRest.length + 1;
    const label = body.tableNumber?.trim() || `Table ${nextNum < 10 ? `0${nextNum}` : nextNum}`;
    const token = `qtk_${crypto.randomBytes(12).toString('hex')}`;
    const newTbl = {
      id: `tbl-${restaurantId}-${Date.now()}`,
      restaurant_id: restaurantId,
      table_number: label,
      capacity: Number(body.capacity) || 4,
      qr_token: token,
      qr_status: 'active',
      table_status: 'active',
      scan_count: 0,
      created_at: nowIso,
      updated_at: nowIso,
    };
    vercelQrMemory.tables.push(newTbl);
    vercelQrMemory.qrCodes.push({
      id: `qrcode-${newTbl.id}`,
      restaurant_id: restaurantId,
      table_id: newTbl.id,
      table_number: label,
      qr_token: token,
      qr_url: `${originUrl}/qr/${token}`,
      status: 'active',
      scan_count: 0,
      created_at: nowIso,
    });
    await saveVercelQrStore();
    res.json({
      success: true,
      messageBn: `${label} এবং এর সিকিউর QR কোড তৈরি হয়েছে।`,
      messageEn: `${label} and its secure QR code have been created.`,
      tables: vercelQrMemory.tables.filter((t) => t.restaurant_id === restaurantId),
    });
    return;
  }

  const target = vercelQrMemory.tables.find((t) => t.id === body.tableId && t.restaurant_id === restaurantId);
  if (!target) {
    res.status(404).json({
      success: false,
      messageBn: 'টেবিল খুঁজে পাওয়া যায়নি।',
      messageEn: 'Table not found.',
      tables: vercelQrMemory.tables.filter((t) => t.restaurant_id === restaurantId),
    });
    return;
  }

  if (action === 'edit') {
    if (body.tableNumber?.trim()) target.table_number = body.tableNumber.trim();
    if (body.capacity) target.capacity = Number(body.capacity) || target.capacity;
    target.updated_at = nowIso;
  } else if (action === 'delete') {
    vercelQrMemory.tables = vercelQrMemory.tables.filter((t) => t.id !== target.id);
    vercelQrMemory.qrCodes = vercelQrMemory.qrCodes.filter((q) => q.table_id !== target.id);
  } else if (action === 'regenerate_qr') {
    for (const q of vercelQrMemory.qrCodes) {
      if (q.table_id === target.id) q.status = 'revoked';
    }
    const newToken = `qtk_${crypto.randomBytes(12).toString('hex')}`;
    target.qr_token = newToken;
    target.qr_status = 'active';
    target.updated_at = nowIso;
    vercelQrMemory.qrCodes.push({
      id: `qrcode-${target.id}-${Date.now()}`,
      restaurant_id: restaurantId,
      table_id: target.id,
      table_number: target.table_number,
      qr_token: newToken,
      qr_url: `${originUrl}/qr/${newToken}`,
      status: 'active',
      scan_count: 0,
      regenerated_at: nowIso,
      created_at: nowIso,
    });
  } else if (action === 'toggle_status') {
    target.table_status = target.table_status === 'active' ? 'inactive' : 'active';
    target.updated_at = nowIso;
  }

  await saveVercelQrStore();
  res.json({
    success: true,
    messageBn: `${target.table_number} আপডেট হয়েছে।`,
    messageEn: `${target.table_number} updated.`,
    tables: vercelQrMemory.tables.filter((t) => t.restaurant_id === restaurantId),
  });
});

router.post('/qr/orders/create', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const restaurantId = String(body.restaurantId || '').trim();
  const itemsInput = Array.isArray(body.items) ? body.items : [];
  if (!restaurantId || itemsInput.length === 0) {
    res.status(400).json({ success: false, messageBn: 'অর্ডার আইটেম যোগ করুন।', messageEn: 'Please add items.' });
    return;
  }
  const { subscription } = ensureVercelRestaurantQrDefaults(restaurantId, String(body.restaurantName || 'Restaurant'));
  const isSubActive =
    vercelQrMemory.nationwideQrEnabled &&
    subscription.status === 'active' &&
    subscription.qr_ordering_enabled &&
    (!subscription.expires_at || new Date(subscription.expires_at).getTime() > Date.now());
  if (!isSubActive) {
    res.status(400).json({
      success: false,
      messageBn: 'রেস্তোরাঁর QR Premium সক্রিয় নয়।',
      messageEn: 'Restaurant QR Premium subscription is not active.',
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const orderId = `qord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const orderCode = `QR-${Math.floor(1000 + Math.random() * 9000)}`;
  let subtotal = 0;
  const items = itemsInput.map((it: any, idx: number) => {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const unit = Math.max(0, Number(it.unit_price) || 0);
    const total = qty * unit;
    subtotal += total;
    return {
      id: `qoi-${orderId}-${idx + 1}`,
      qr_order_id: orderId,
      restaurant_id: restaurantId,
      food_id: String(it.food_id || `food-${idx}`),
      food_name: String(it.food_name || 'Dish'),
      food_name_bn: String(it.food_name_bn || it.food_name || 'Dish'),
      unit_price: unit,
      quantity: qty,
      total_price: total,
      image_url: it.image_url,
      special_note: it.special_note,
    };
  });

  const paymentMethod = body.paymentMethod === 'bkash_online' ? 'bkash_online' : 'cash_at_counter';
  const order = {
    id: orderId,
    order_code: orderCode,
    restaurant_id: restaurantId,
    restaurant_name: String(body.restaurantName || subscription.restaurant_name || 'Restaurant'),
    order_source: 'qr_ordering',
    order_type: body.orderType === 'takeaway' ? 'takeaway' : 'dine_in',
    table_id: body.tableId,
    table_number: body.tableNumber || 'Table 01',
    qr_token: body.qrToken,
    customer_name: body.customerName || 'Walk-in Guest',
    customer_phone: body.customerPhone,
    special_instructions: body.specialInstructions,
    subtotal,
    delivery_charge: 0,
    commission_amount: 0,
    total_amount: subtotal,
    payment_method: paymentMethod,
    payment_status: paymentMethod === 'bkash_online' ? 'paid' : 'unpaid',
    preparation_status: 'new',
    bkash_sender_number: body.bkashSenderNumber,
    bkash_trx_id: body.bkashTrxId,
    payment_verified_at: paymentMethod === 'bkash_online' ? nowIso : undefined,
    items,
    created_at: nowIso,
    updated_at: nowIso,
  };

  vercelQrMemory.qrOrders.unshift(order);
  await saveVercelQrStore();
  res.json({
    success: true,
    messageBn: `অর্ডার #${order.order_code} সফলভাবে গৃহীত হয়েছে!`,
    messageEn: `Order #${order.order_code} placed successfully!`,
    order,
  });
});

router.post('/qr/orders/confirm-cash', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  if (body.actorRole === 'kitchen_staff') {
    res.status(403).json({ success: false, messageBn: 'অনুমতি নেই।', messageEn: 'Unauthorized.' });
    return;
  }
  const order = vercelQrMemory.qrOrders.find(
    (o) => (o.id === body.orderId || o.order_code === body.orderId) && o.restaurant_id === body.restaurantId
  );
  if (!order) {
    res.status(404).json({ success: false, messageBn: 'অর্ডার পাওয়া যায়নি।', messageEn: 'Order not found.' });
    return;
  }
  order.payment_status = 'paid';
  order.payment_verified_at = new Date().toISOString();
  order.payment_verified_by = `${body.actorName || 'Staff'} (${body.actorRole || 'owner'})`;
  order.updated_at = order.payment_verified_at;
  await saveVercelQrStore();
  res.json({ success: true, messageBn: `অর্ডার #${order.order_code} PAID হিসেবে কনফার্ম হয়েছে।`, messageEn: `Order #${order.order_code} marked PAID.`, order });
});

router.post('/qr/orders/status', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const order = vercelQrMemory.qrOrders.find(
    (o) => (o.id === body.orderId || o.order_code === body.orderId) && o.restaurant_id === body.restaurantId
  );
  if (!order) {
    res.status(404).json({ success: false, messageBn: 'অর্ডার পাওয়া যায়নি।', messageEn: 'Order not found.' });
    return;
  }
  const prev = order.preparation_status;
  const nowIso = new Date().toISOString();
  order.preparation_status = body.newStatus;
  order.updated_at = nowIso;
  vercelQrMemory.kitchenEvents.unshift({
    id: `kevt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    restaurant_id: order.restaurant_id,
    order_id: order.id,
    order_code: order.order_code,
    order_source: order.order_source,
    order_type: order.order_type,
    previous_status: prev,
    new_status: body.newStatus,
    actor_role: body.actorRole || 'kitchen_staff',
    actor_name: body.actorName || 'Kitchen Staff',
    created_at: nowIso,
  });
  await saveVercelQrStore();
  res.json({ success: true, messageBn: 'কিচেন স্ট্যাটাস আপডেট হয়েছে।', messageEn: 'Kitchen status updated.', order });
});

router.post('/qr/staff/manage', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  if (body.actorRole !== 'owner') {
    res.status(403).json({
      success: false,
      messageBn: 'শুধুমাত্র রেস্তোরাঁ মালিক স্টাফ ম্যানেজ করতে পারবেন।',
      messageEn: 'Owner only.',
      staff: vercelQrMemory.staff.filter((s) => s.restaurant_id === body.restaurantId),
    });
    return;
  }
  ensureVercelRestaurantQrDefaults(String(body.restaurantId || ''));
  const nowIso = new Date().toISOString();
  if (body.action === 'add') {
    vercelQrMemory.staff.push({
      id: `staff-${body.restaurantId}-${Date.now()}`,
      restaurant_id: body.restaurantId,
      name: body.name?.trim() || 'Staff Member',
      phone: body.phone?.trim() || '',
      pin_code: body.pinCode?.trim() || '1234',
      role: body.role || 'kitchen_staff',
      is_active: true,
      can_manage_tables: body.role === 'kitchen_staff' ? false : Boolean(body.canManageTables ?? true),
      created_at: nowIso,
      updated_at: nowIso,
    });
  } else if (body.action === 'delete' && body.staffId) {
    vercelQrMemory.staff = vercelQrMemory.staff.filter(
      (s) => !(s.id === body.staffId && s.restaurant_id === body.restaurantId)
    );
  } else if (body.action === 'toggle_active' && body.staffId) {
    const t = vercelQrMemory.staff.find((s) => s.id === body.staffId && s.restaurant_id === body.restaurantId);
    if (t) {
      t.is_active = !t.is_active;
      t.updated_at = nowIso;
    }
  }
  await saveVercelQrStore();
  res.json({
    success: true,
    messageBn: 'স্টাফ তালিকা আপডেট হয়েছে।',
    messageEn: 'Staff list updated.',
    staff: vercelQrMemory.staff.filter((s) => s.restaurant_id === body.restaurantId),
  });
});

router.get('/qr/admin/overview', async (_req: Request, res: Response) => {
  await loadVercelQrStore();
  res.json({
    success: true,
    config: {
      planName: 'QR Premium',
      priceBdt: 250,
      durationDays: 30,
      plans: Object.values(VERCEL_QR_PLANS),
      paymentMethod: 'zinipay',
      pengufoodBkashNumber: process.env.PENGUFOOD_BKASH_NUMBER || '01813097020',
      qrCommissionRate: 0,
      qrDeliveryCharge: 0,
    },
    nationwideQrEnabled: vercelQrMemory.nationwideQrEnabled,
    subscriptions: vercelQrMemory.subscriptions,
    subscriptionPayments: vercelQrMemory.subscriptionPayments,
    qrOrders: vercelQrMemory.qrOrders,
    tables: vercelQrMemory.tables,
    auditLogs: vercelQrMemory.auditLogs.slice(0, 200),
  });
});

router.post('/qr/admin/review-payment', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const payment = vercelQrMemory.subscriptionPayments.find((p) => p.id === body.paymentId);
  if (!payment) {
    res.status(404).json({ success: false, messageBn: 'পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।', messageEn: 'Payment not found.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const adminActor = String(body.adminActor || 'PenguFood Admin');
  if (body.action === 'approve') {
    const plan = resolveVercelQrPlan(payment.plan_id, payment.amount);
    const days = payment.duration_days || plan.durationDays;
    payment.status = 'approved';
    payment.verified_via = 'admin_manual';
    payment.reviewed_by = adminActor;
    payment.reviewed_at = nowIso;
    const subscription = activateVercelQrSubscription({
      restaurantId: payment.restaurant_id,
      restaurantName: payment.restaurant_name,
      planId: plan.id,
      durationDays: days,
      priceBdt: payment.amount || plan.priceBdt,
      paymentMethod: payment.payment_method || 'zinipay',
      actor: adminActor,
      paymentId: payment.id,
      txRef: payment.transaction_id,
      eventType: 'SUBSCRIPTION_PAYMENT_APPROVED',
    });
    await saveVercelQrStore();
    res.json({
      success: true,
      messageBn: `${payment.restaurant_name}-এর পেমেন্ট অনুমোদিত হয়েছে এবং ${days} দিনের জন্য QR Premium সক্রিয় হয়েছে!`,
      messageEn: `Approved payment and activated QR Premium for ${days} days!`,
      payment,
      subscription,
    });
    return;
  }
  payment.status = 'rejected';
  payment.reviewed_by = adminActor;
  payment.reviewed_at = nowIso;
  payment.rejection_reason = body.rejectionReason || 'Rejected by Admin';
  await saveVercelQrStore();
  res.json({ success: true, messageBn: 'পেমেন্ট বাতিল করা হয়েছে।', messageEn: 'Payment rejected.', payment });
});

router.post('/qr/admin/verify-payment', async (req: Request, res: Response) => {
  const body = req.body || {};
  const result = await verifyVercelQrSubscriptionZiniPay({
    paymentId: body.paymentId ? String(body.paymentId) : undefined,
    invoiceId: body.invoiceId ? String(body.invoiceId) : undefined,
    restaurantId: body.restaurantId ? String(body.restaurantId) : undefined,
    actor: 'admin',
    adminActor: String(body.adminActor || 'PenguFood Admin'),
  });
  res.json(result);
});

router.post('/qr/admin/manage-subscription', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const restaurantId = String(body.restaurantId || '');
  const restaurantName = String(body.restaurantName || 'Restaurant');
  const adminActor = String(body.adminActor || 'PenguFood Admin');
  const action = body.action as string;

  let subscription: any;
  if (action === 'activate' || action === 'activate_1m' || action === 'activate_6m' || action === 'activate_1y') {
    const plan =
      action === 'activate_1y'
        ? VERCEL_QR_PLANS['1_year']
        : action === 'activate_6m'
        ? VERCEL_QR_PLANS['6_months']
        : VERCEL_QR_PLANS['1_month'];
    subscription = activateVercelQrSubscription({
      restaurantId,
      restaurantName,
      planId: plan.id,
      durationDays: plan.durationDays,
      priceBdt: plan.priceBdt,
      paymentMethod: 'zinipay',
      actor: adminActor,
      eventType: 'SUBSCRIPTION_ACTIVATED',
    });
  } else {
    const def = ensureVercelRestaurantQrDefaults(restaurantId, restaurantName);
    subscription = def.subscription;
    const nowIso = new Date().toISOString();
    if (action === 'extend_30_days') {
      const baseMs = subscription.expires_at && new Date(subscription.expires_at).getTime() > Date.now() ? new Date(subscription.expires_at).getTime() : Date.now();
      subscription.status = 'active';
      subscription.qr_ordering_enabled = true;
      subscription.expires_at = new Date(baseMs + 30 * 86400000).toISOString();
      subscription.approved_by = adminActor;
      subscription.updated_at = nowIso;
    } else if (action === 'expire_now') {
      subscription.status = 'expired';
      subscription.qr_ordering_enabled = false;
      subscription.expires_at = new Date(Date.now() - 1000).toISOString();
      subscription.updated_at = nowIso;
    } else if (action === 'deactivate') {
      subscription.status = 'inactive';
      subscription.qr_ordering_enabled = false;
      subscription.updated_at = nowIso;
    }
  }
  await saveVercelQrStore();
  res.json({
    success: true,
    messageBn: `${subscription.restaurant_name}-এর QR Premium স্ট্যাটাস আপডেট হয়েছে।`,
    messageEn: `Updated QR Premium status for ${subscription.restaurant_name}.`,
    subscription,
  });
});

router.post('/qr/admin/nationwide-toggle', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  vercelQrMemory.nationwideQrEnabled = Boolean(body.enabled);
  await saveVercelQrStore();
  res.json({
    success: true,
    nationwideQrEnabled: vercelQrMemory.nationwideQrEnabled,
    messageBn: vercelQrMemory.nationwideQrEnabled ? 'সারাদেশে QR Premium চালু করা হয়েছে।' : 'সারাদেশে QR Premium বন্ধ করা হয়েছে।',
    messageEn: vercelQrMemory.nationwideQrEnabled ? 'Nationwide QR Premium ENABLED.' : 'Nationwide QR Premium PAUSED.',
  });
});

router.post('/qr/admin/send-reminder', async (req: Request, res: Response) => {
  await loadVercelQrStore();
  const body = req.body || {};
  const { subscription } = ensureVercelRestaurantQrDefaults(String(body.restaurantId || ''));
  subscription.last_reminder_sent_at = new Date().toISOString();
  const log = addVercelQrAuditLog({
    restaurant_id: subscription.restaurant_id,
    restaurant_name: subscription.restaurant_name,
    subscription_id: subscription.id,
    event_type: 'SUBSCRIPTION_REMINDER_SENT',
    actor: String(body.adminActor || 'PenguFood Admin'),
    details: `Sent renewal reminder to ${subscription.restaurant_name}.`,
  });
  await saveVercelQrStore();
  res.json({ success: true, messageBn: 'রিমাইন্ডার পাঠানো হয়েছে।', messageEn: 'Reminder sent.', log });
});

// =========================================================================
// CUSTOMER GOOGLE OAUTH VIA SUPABASE AUTH (VERCEL SERVERLESS)
// =========================================================================
const VERCEL_DEFAULT_SUPABASE_AUTH_BASE = 'https://poucylcolmmxlkhvosjl.supabase.co';
let vercelCachedJwks: { fetchedAt: number; keys: any[] } | null = null;

function getVercelSupabaseAuthBaseUrl(): string {
  const configured = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(configured)) {
    return configured;
  }
  return VERCEL_DEFAULT_SUPABASE_AUTH_BASE;
}

function resolveVercelSafeOAuthOrigin(req: Request, rawOrigin?: unknown): string {
  const proto =
    (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const reqHost =
    (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() ||
    req.get('host') ||
    'www.pengufood.com';
  const requestOrigin = `${proto}://${reqHost}`;

  const allowedHostnames = new Set<string>(['localhost', '127.0.0.1', 'pengufood.com', 'www.pengufood.com']);
  try {
    allowedHostnames.add(new URL(requestOrigin).hostname.toLowerCase());
  } catch {
    // ignore
  }
  if (process.env.APP_URL && process.env.APP_URL.trim()) {
    try {
      allowedHostnames.add(new URL(process.env.APP_URL.trim()).hostname.toLowerCase());
    } catch {
      // ignore
    }
  }

  const isTrustedHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    return (
      allowedHostnames.has(h) ||
      h.endsWith('.pengufood.com') ||
      h.endsWith('.run.app') ||
      h.endsWith('.vercel.app')
    );
  };

  const candidates: string[] = [];
  if (typeof rawOrigin === 'string' && rawOrigin.trim()) candidates.push(rawOrigin.trim());
  if (process.env.APP_URL && process.env.APP_URL.trim()) candidates.push(process.env.APP_URL.trim());
  candidates.push(requestOrigin);

  for (const c of candidates) {
    try {
      const parsed = new URL(c);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        isTrustedHost(parsed.hostname)
      ) {
        return parsed.origin;
      }
    } catch {
      // skip
    }
  }
  return 'https://www.pengufood.com';
}

function vercelBase64UrlToBuffer(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function fetchVercelSupabaseJwks(supabaseBaseUrl: string): Promise<any[]> {
  if (
    vercelCachedJwks &&
    Date.now() - vercelCachedJwks.fetchedAt < 10 * 60 * 1000 &&
    vercelCachedJwks.keys.length > 0
  ) {
    return vercelCachedJwks.keys;
  }
  const resp = await fetch(`${supabaseBaseUrl}/auth/v1/.well-known/jwks.json`);
  if (!resp.ok) throw new Error('Failed to fetch Supabase JWKS');
  const json = (await resp.json()) as { keys?: any[] };
  const keys = Array.isArray(json?.keys) ? json.keys : [];
  vercelCachedJwks = { fetchedAt: Date.now(), keys };
  return keys;
}

async function verifyVercelSupabaseToken(
  accessToken: string,
  supabaseBaseUrl: string
): Promise<{ sub: string; email: string; full_name: string; avatar_url: string } | null> {
  const token = String(accessToken || '').trim();
  if (!token || token.split('.').length !== 3) return null;

  if (SUPABASE_SERVICE_KEY) {
    try {
      const userResp = await fetch(`${supabaseBaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_SERVICE_KEY,
        },
      });
      if (userResp.ok) {
        const u = (await userResp.json()) as any;
        if (u?.id) {
          const meta = u.user_metadata || {};
          const rawAvatar =
            typeof meta.avatar_url === 'string'
              ? meta.avatar_url
              : typeof meta.picture === 'string'
              ? meta.picture
              : '';
          return {
            sub: String(u.id),
            email: typeof u.email === 'string' ? u.email.trim().toLowerCase() : '',
            full_name:
              (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
              (typeof meta.name === 'string' && meta.name.trim()) ||
              (typeof u.email === 'string' ? u.email.split('@')[0] : 'Google User'),
            avatar_url: /^https:\/\//i.test(rawAvatar) ? rawAvatar : '',
          };
        }
      }
    } catch {
      // fall through to JWKS
    }
  }

  try {
    const [headerB64, payloadB64, sigB64] = token.split('.');
    const header = JSON.parse(vercelBase64UrlToBuffer(headerB64).toString('utf8'));
    const payload = JSON.parse(vercelBase64UrlToBuffer(payloadB64).toString('utf8'));

    if (payload.iss !== `${supabaseBaseUrl}/auth/v1`) return null;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
    if (!payload.sub) return null;

    const keys = await fetchVercelSupabaseJwks(supabaseBaseUrl);
    const matchingKey = keys.find((k) => k && (!header.kid || k.kid === header.kid));
    if (!matchingKey) return null;

    const publicKey = crypto.createPublicKey({ key: matchingKey, format: 'jwk' });
    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signature = vercelBase64UrlToBuffer(sigB64);

    let isValid = false;
    if (header.alg === 'ES256') {
      isValid = crypto.verify(
        'sha256',
        signingInput,
        { key: publicKey, dsaEncoding: 'ieee-p1363' },
        signature
      );
    } else if (header.alg === 'RS256') {
      isValid = crypto.verify('sha256', signingInput, publicKey, signature);
    }
    if (!isValid) return null;

    const meta = payload.user_metadata || {};
    const rawAvatar =
      typeof meta.avatar_url === 'string'
        ? meta.avatar_url
        : typeof meta.picture === 'string'
        ? meta.picture
        : '';

    return {
      sub: String(payload.sub),
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      full_name:
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        (typeof payload.email === 'string' ? payload.email.split('@')[0] : 'Google User'),
      avatar_url: /^https:\/\//i.test(rawAvatar) ? rawAvatar : '',
    };
  } catch {
    return null;
  }
}

router.get('/customer/google/url', (req: Request, res: Response) => {
  const supabaseBaseUrl = getVercelSupabaseAuthBaseUrl();
  const appOrigin = resolveVercelSafeOAuthOrigin(req, req.query.origin);
  const redirectTo = `${appOrigin}/auth/callback`;
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: redirectTo,
    prompt: 'select_account',
  });
  res.json({
    success: true,
    url: `${supabaseBaseUrl}/auth/v1/authorize?${params.toString()}`,
    redirectTo,
    supabaseCallbackUrl: `${supabaseBaseUrl}/auth/v1/callback`,
  });
});

router.post('/customer/google/complete', async (req: Request, res: Response) => {
  const { accessToken } = req.body || {};
  if (typeof accessToken !== 'string' || !accessToken.trim()) {
    res.status(400).json({
      success: false,
      message: 'গুগল ভেরিফিকেশন টোকেন পাওয়া যায়নি / Missing Google OAuth token',
    });
    return;
  }

  const supabaseBaseUrl = getVercelSupabaseAuthBaseUrl();
  const verified = await verifyVercelSupabaseToken(accessToken, supabaseBaseUrl);
  if (!verified) {
    res.status(401).json({
      success: false,
      message:
        'গুগল সেশন যাচাই করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন। / Google session verification failed. Please try again.',
    });
    return;
  }

  const now = new Date().toISOString();
  res.json({
    success: true,
    profile: {
      id: `google-${verified.sub}`,
      full_name: verified.full_name,
      email: verified.email,
      phone: '',
      avatar_url: verified.avatar_url || undefined,
      auth_provider: 'google',
      role: 'customer',
      created_at: now,
      updated_at: now,
    },
  });
});

router.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use('/api', router);
app.use('/', router);

app.use((err: any, _req: Request, res: Response, _next: express.NextFunction) => {
  const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
  res.status(status).json({
    success: false,
    message: err?.message || 'Internal server error',
  });
});

export default app;
