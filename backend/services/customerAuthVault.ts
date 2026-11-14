import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { serverSupabase } from '../config/supabaseServer.ts';
import { normalizeBdMobile } from './rtcomSms.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const CUSTOMER_VAULT_FILE = path.join(DATA_DIR, '.customer-auth-vault.json');

export interface CustomerAuthRecord {
  id: string;
  phone: string;
  full_name: string;
  salt: string;
  hash: string;
  algorithm: 'scrypt-64-hex';
  createdAt: string;
  updatedAt: string;
}

let vaultMemory: Record<string, CustomerAuthRecord> = {};
let vaultLoadedFromDisk = false;

function loadVaultFromDisk(): void {
  if (vaultLoadedFromDisk) return;
  vaultLoadedFromDisk = true;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(CUSTOMER_VAULT_FILE)) {
      const raw = fs.readFileSync(CUSTOMER_VAULT_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        vaultMemory = parsed;
      }
    }
  } catch {
    // ignore read error
  }
}

function saveVaultToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(CUSTOMER_VAULT_FILE, JSON.stringify(vaultMemory), {
      encoding: 'utf-8',
      mode: 0o600,
    });
  } catch {
    // ignore write error on read-only fs
  }
}

loadVaultFromDisk();

export function createCustomerScryptHash(
  plainPassword: string,
  saltHex?: string
): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return { salt, hash: derivedKey };
}

export function verifyCustomerScryptPassword(
  plainPassword: string,
  record: Pick<CustomerAuthRecord, 'salt' | 'hash'>
): boolean {
  try {
    if (!plainPassword || !record?.salt || !record?.hash) return false;
    const derivedBuf = crypto.scryptSync(plainPassword, record.salt, 64);
    const storedBuf = Buffer.from(record.hash, 'hex');
    if (derivedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, storedBuf);
  } catch {
    return false;
  }
}

async function syncCustomerVaultFromSupabase(): Promise<Record<string, CustomerAuthRecord>> {
  loadVaultFromDisk();
  if (!serverSupabase) return vaultMemory;
  try {
    const { data, error } = await serverSupabase
      .from('admin_security_vault')
      .select('password_hash, updated_at')
      .eq('id', 'customer_auth_vault')
      .maybeSingle();

    if (!error && data?.password_hash && typeof data.password_hash === 'string') {
      const remoteMap = JSON.parse(data.password_hash) as Record<string, CustomerAuthRecord>;
      if (remoteMap && typeof remoteMap === 'object') {
        const merged: Record<string, CustomerAuthRecord> = { ...vaultMemory };
        for (const [phoneKey, rec] of Object.entries(remoteMap)) {
          if (!rec || !rec.hash || !rec.salt) continue;
          const prev = merged[phoneKey];
          const prevTs = prev?.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
          const remoteTs = rec.updatedAt ? new Date(rec.updatedAt).getTime() : 0;
          if (!prev || remoteTs >= prevTs) {
            merged[phoneKey] = rec;
          }
        }
        vaultMemory = merged;
        saveVaultToDisk();
      }
    }
  } catch {
    // fallback to memory/disk
  }
  return vaultMemory;
}

async function persistCustomerVaultToSupabase(): Promise<void> {
  saveVaultToDisk();
  if (!serverSupabase) return;
  try {
    await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'customer_auth_vault',
        password_salt: String(Object.keys(vaultMemory).length),
        password_hash: JSON.stringify(vaultMemory),
        algorithm: 'scrypt-customer-map-v1',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore
  }
}

export async function getCustomerAuthRecord(phone: string): Promise<CustomerAuthRecord | null> {
  const key = normalizeBdMobile(phone);
  if (!key) return null;
  await syncCustomerVaultFromSupabase();
  return vaultMemory[key] || null;
}

export async function upsertCustomerAuthPassword(
  phone: string,
  plainPassword: string,
  meta?: { id?: string; full_name?: string }
): Promise<CustomerAuthRecord> {
  const key = normalizeBdMobile(phone);
  await syncCustomerVaultFromSupabase();
  const existing = vaultMemory[key];
  const { salt, hash } = createCustomerScryptHash(plainPassword);
  const now = new Date().toISOString();

  const record: CustomerAuthRecord = {
    id: meta?.id || existing?.id || `cust-${Date.now()}`,
    phone: key,
    full_name: (meta?.full_name && meta.full_name.trim()) || existing?.full_name || 'Customer',
    salt,
    hash,
    algorithm: 'scrypt-64-hex',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  vaultMemory[key] = record;
  await persistCustomerVaultToSupabase();
  return record;
}

export function sanitizeCustomerProfileForClient<T extends Record<string, any> | null | undefined>(
  profile: T
): T {
  if (!profile || typeof profile !== 'object') return profile;
  const copy = { ...profile } as Record<string, any>;
  delete copy.password;
  delete copy.password_hash;
  delete copy.password_verifier;
  delete copy.admin_password_hash;
  return copy as T;
}
