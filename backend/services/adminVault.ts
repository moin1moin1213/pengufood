import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ENV } from '../config/env.ts';
import { serverSupabase } from '../config/supabaseServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');

const ADMIN_HASH_FILE = path.resolve(WORKSPACE_ROOT, 'src/db/.admin-auth-vault.json');
const DEFAULT_INITIAL_SALT = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

const SESSION_SECRET =
  ENV.ADMIN_SESSION_SECRET ||
  crypto.createHash('sha256').update('pengufood-unified-admin-hmac-v4').digest('hex');

const LEGACY_SECRETS = [
  SESSION_SECRET,
  crypto.createHash('sha256').update(`pengufood-secret-${WORKSPACE_ROOT}`).digest('hex'),
  crypto.createHash('sha256').update(`pengufood-vercel-secret-${ENV.SUPABASE_URL}`).digest('hex'),
];

export interface AdminVaultData {
  salt: string;
  hash: string;
  updatedAt: string;
  syncedWithSupabaseSql?: boolean;
}

export function createScryptHash(plainPassword: string, saltHex?: string): AdminVaultData {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return {
    salt,
    hash: derivedKey,
    updatedAt: new Date().toISOString(),
  };
}

export function verifyScryptPassword(plainPassword: string, vault: AdminVaultData): boolean {
  try {
    const derivedBuf = crypto.scryptSync(plainPassword, vault.salt, 64);
    const storedBuf = Buffer.from(vault.hash, 'hex');
    if (derivedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, storedBuf);
  } catch {
    return false;
  }
}

function saveVaultToServerDisk(vault: AdminVaultData): void {
  try {
    fs.writeFileSync(ADMIN_HASH_FILE, JSON.stringify(vault, null, 2), { mode: 0o600 });
  } catch {
    // Ignore write error on read-only fs
  }
}

function loadOrInitializeAdminVault(): AdminVaultData {
  try {
    if (fs.existsSync(ADMIN_HASH_FILE)) {
      const raw = JSON.parse(fs.readFileSync(ADMIN_HASH_FILE, 'utf-8'));
      if (raw && typeof raw.salt === 'string' && typeof raw.hash === 'string') {
        return raw;
      }
    }
  } catch {
    // Fallback to initial seed
  }

  // Deterministic initial salt so Server Vault & Supabase SQL migration seed match out of the box
  const created = createScryptHash(ENV.ADMIN_MASTER_PASSWORD, DEFAULT_INITIAL_SALT);
  saveVaultToServerDisk(created);
  return created;
}

let activeAdminVault: AdminVaultData = loadOrInitializeAdminVault();

export function getActiveAdminVault(): AdminVaultData {
  return activeAdminVault;
}

/**
 * Persists the encrypted Scrypt hash into Supabase SQL:
 * 1) Dedicated server-only table `public.admin_security_vault` (id = 'master_admin')
 * 2) Fallback column `public.site_settings.admin_password_hash`
 */
async function persistVaultToSupabaseSql(vault: AdminVaultData): Promise<boolean> {
  if (!serverSupabase) return false;
  let savedToSql = false;

  // 1. Primary Supabase SQL Vault Table: public.admin_security_vault
  try {
    const { error } = await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'master_admin',
        password_salt: vault.salt,
        password_hash: vault.hash,
        algorithm: 'scrypt-64-hex',
        updated_at: vault.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (!error) {
      savedToSql = true;
    }
  } catch {
    // Table may not be created yet
  }

  // 2. Secondary Mirror in public.site_settings.admin_password_hash (stripped before any client response)
  try {
    const combinedHash = `${vault.salt}:${vault.hash}`;
    const { data: existingSettings } = await serverSupabase
      .from('site_settings')
      .select('id')
      .limit(1)
      .maybeSingle();

    if (existingSettings?.id) {
      const { error } = await serverSupabase
        .from('site_settings')
        .update({ admin_password_hash: combinedHash })
        .eq('id', existingSettings.id);
      if (!error) savedToSql = true;
    } else {
      const { error } = await serverSupabase.from('site_settings').upsert({
        id: 'default_settings',
        admin_password_hash: combinedHash,
      });
      if (!error) savedToSql = true;
    }
  } catch {
    // Column may not be migrated yet
  }

  if (savedToSql) {
    activeAdminVault.syncedWithSupabaseSql = true;
    saveVaultToServerDisk(activeAdminVault);
  }

  return savedToSql;
}

/**
 * Updates Admin Password on both the Node.js Server Vault AND Supabase SQL Database
 */
export async function updateAdminVaultPassword(newPassword: string): Promise<AdminVaultData> {
  const nextVault = createScryptHash(newPassword);
  activeAdminVault = nextVault;
  saveVaultToServerDisk(nextVault);

  await persistVaultToSupabaseSql(nextVault);
  return activeAdminVault;
}

/**
 * Synchronizes the Admin Password Hash between Supabase SQL (`admin_security_vault` / `site_settings`)
 * and the Backend Server Vault. If Supabase SQL does not have the hash yet, seeds it automatically.
 */
export async function syncVaultWithDatabase(): Promise<void> {
  if (!serverSupabase) return;

  // 1. Check dedicated `public.admin_security_vault` table in Supabase SQL first
  try {
    const { data: vaultRow, error: vaultErr } = await serverSupabase
      .from('admin_security_vault')
      .select('password_salt, password_hash, updated_at')
      .eq('id', 'master_admin')
      .maybeSingle();

    if (
      !vaultErr &&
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
      saveVaultToServerDisk(activeAdminVault);
      return;
    }
  } catch {
    // Table might not exist yet
  }

  // 2. Fallback: Check `public.site_settings.admin_password_hash` in Supabase SQL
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
        saveVaultToServerDisk(activeAdminVault);
        // Also mirror into admin_security_vault if table exists
        await persistVaultToSupabaseSql(activeAdminVault);
        return;
      }
    }
  } catch {
    // Column may not exist yet
  }

  // 3. If Supabase SQL is connected but has no stored admin hash yet, push the server's hash to Supabase SQL
  await persistVaultToSupabaseSql(activeAdminVault);
}

/**
 * Verifies password against the Server Vault, and if it fails while Supabase SQL is connected,
 * pulls the latest hash from Supabase SQL (`admin_security_vault`) and re-verifies.
 */
export async function verifyAdminPasswordWithSqlSync(plainPassword: string): Promise<boolean> {
  if (verifyScryptPassword(plainPassword, activeAdminVault)) {
    return true;
  }
  if (serverSupabase) {
    await syncVaultWithDatabase();
    return verifyScryptPassword(plainPassword, activeAdminVault);
  }
  return false;
}

// HMAC-SHA256 Signed Session Token Generator & Verifier
export function createAdminSessionToken(): string {
  const payload = JSON.stringify({
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 365, // 365 days
    nonce: crypto.randomBytes(8).toString('hex'),
  });
  const base64Payload = Buffer.from(payload).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${signature}`;
}

export function verifyAdminSessionToken(token?: string): boolean {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  try {
    const [base64Payload, signature] = token.split('.');
    if (!base64Payload || !signature) return false;

    const sigBuf = Buffer.from(signature);
    const matchedSecret = LEGACY_SECRETS.some((sec) => {
      const expectedSig = crypto
        .createHmac('sha256', sec)
        .update(base64Payload)
        .digest('base64url');
      const expBuf = Buffer.from(expectedSig);
      return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
    });

    if (!matchedSecret) return false;

    const decoded = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf-8'));
    if (!decoded || decoded.role !== 'admin') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
