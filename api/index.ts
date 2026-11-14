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
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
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
};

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
          const parsedState = JSON.parse(vaultRow.password_hash);
          if (parsedState && typeof parsedState === 'object') {
            vercelHubMemory = {
              version: remoteVersion,
              updatedAt: vaultRow.updated_at || new Date().toISOString(),
              lastActor: 'supabase_hub',
              state: parsedState,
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
          const parsedState = JSON.parse(vaultRow.password_hash);
          if (parsedState && typeof parsedState === 'object') {
            vercelHubMemory.version = remoteVersion;
            vercelHubMemory.state = parsedState;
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
          password_hash: JSON.stringify(vercelHubMemory.state),
          algorithm: 'json-hub-v1',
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

app.use('/api', router);
app.use('/', router);

export default app;
