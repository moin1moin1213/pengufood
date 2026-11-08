import { Router, type Request, type Response } from 'express';
import { serverSupabase } from '../config/supabaseServer.ts';
import {
  getClientIp,
  isRequestAdminAuthorized,
  LOCKOUT_MS,
  loginAttempts,
  MAX_FAILED_ATTEMPTS,
} from '../middleware/security.ts';
import {
  createAdminSessionToken,
  getActiveAdminVault,
  updateAdminVaultPassword,
  verifyAdminPasswordWithSqlSync,
} from '../services/adminVault.ts';

export const adminAuthRouter = Router();

// 1. Admin Login (Verifies password against Server Vault + Supabase SQL; NEVER exposes password or hash)
adminAuthRouter.post('/login', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (record && record.lockUntil > now) {
    const remainingSec = Math.ceil((record.lockUntil - now) / 1000);
    res.status(429).json({
      success: false,
      locked: true,
      message: `নিরাপত্তা লক! অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। অনুগ্রহ করে ${remainingSec} সেকেন্ড পর চেষ্টা করুন।`,
    });
    return;
  }

  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (!password) {
    res.status(400).json({
      success: false,
      message: 'পাসওয়ার্ড দিন / Please enter the administrator password',
    });
    return;
  }

  const isValid = await verifyAdminPasswordWithSqlSync(password);

  if (!isValid) {
    const prevCount = record && record.lockUntil <= now ? 0 : record?.count || 0;
    const nextCount = prevCount + 1;
    const lockUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;
    loginAttempts.set(ip, { count: nextCount, lockUntil });

    if (lockUntil > now) {
      res.status(429).json({
        success: false,
        locked: true,
        message: '৫ বার ভুল পাসওয়ার্ড দেওয়ায় আপনার আইপি ২ মিনিটের জন্য লক করা হয়েছে।',
      });
      return;
    }

    const attemptsLeft = MAX_FAILED_ATTEMPTS - nextCount;
    res.status(401).json({
      success: false,
      message: `ভুল অ্যাডমিন পাসওয়ার্ড! (${attemptsLeft} বার সুযোগ বাকি আছে)`,
    });
    return;
  }

  // Successful login: clear failed attempts and issue signed HMAC token
  loginAttempts.delete(ip);
  const token = createAdminSessionToken();

  res.json({
    success: true,
    token,
    storedIn: 'SERVER_VAULT_AND_SUPABASE_SQL',
  });
});

// 2. Verify Admin Session Token & Vault Storage Status
adminAuthRouter.get('/verify', (req: Request, res: Response) => {
  const valid = isRequestAdminAuthorized(req);
  const vault = getActiveAdminVault();
  res.json({
    authenticated: valid,
    passwordReadableByAnyone: false,
    encryption: 'SCRYPT_64_TIMING_SAFE + HMAC_SHA256',
    storedIn: 'SERVER_VAULT_AND_SUPABASE_SQL',
    sqlVaultTable: 'public.admin_security_vault',
    supabaseSqlConnected: Boolean(serverSupabase),
    syncedWithSupabaseSql: Boolean(vault.syncedWithSupabaseSql),
    updatedAt: vault.updatedAt,
  });
});

// 3. Super Admin Change Password (Verifies currentPassword via Scrypt; saves new hash to Server + Supabase SQL)
adminAuthRouter.post('/change-password', async (req: Request, res: Response) => {
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
  const newPassword =
    typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

  if (!currentPassword) {
    res.status(400).json({
      success: false,
      message: 'বর্তমান পাসওয়ার্ড দিতে হবে! / Current password is required!',
    });
    return;
  }

  const isCurrentValid = await verifyAdminPasswordWithSqlSync(currentPassword);
  if (!isCurrentValid) {
    res.status(403).json({
      success: false,
      message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
    });
    return;
  }

  if (!newPassword || newPassword.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / New password must be at least 4 characters',
    });
    return;
  }

  const updatedVault = await updateAdminVaultPassword(newPassword);

  loginAttempts.clear();
  const freshToken = createAdminSessionToken();

  res.json({
    success: true,
    token: freshToken,
    syncedWithSupabaseSql: Boolean(updatedVault.syncedWithSupabaseSql),
    message:
      'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়ে Node.js Server এবং Supabase SQL (`admin_security_vault`) ডাটাবেজে এনক্রিপ্টেড (Scrypt Hash) হিসেবে সেভ হয়েছে!',
  });
});
