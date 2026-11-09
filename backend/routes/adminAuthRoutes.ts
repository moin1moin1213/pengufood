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
import {
  createSignedOtpToken,
  sendRtcomSms,
  verifySignedOtpToken,
} from '../services/rtcomSms.ts';

export const adminAuthRouter = Router();

async function getAdminRecoveryPhone(): Promise<string> {
  if (serverSupabase) {
    try {
      const { data } = await serverSupabase
        .from('admin_security_vault')
        .select('admin_phone')
        .eq('id', 'master_admin')
        .maybeSingle();
      if (data?.admin_phone && typeof data.admin_phone === 'string') {
        return data.admin_phone;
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
      if (data?.contact_number && typeof data.contact_number === 'string') return data.contact_number;
      if (data?.hotline_number && typeof data.hotline_number === 'string') return data.hotline_number;
    } catch {
      // ignore
    }
  }
  return '01813097020';
}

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

// 4. Admin Forgot Password: Send OTP to Supabase-backed Admin Phone
adminAuthRouter.post('/otp/send', async (_req: Request, res: Response) => {
  const adminPhone = await getAdminRecoveryPhone();
  const otpCode = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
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

// 5. Admin Forgot Password: Verify OTP Code
adminAuthRouter.post('/otp/verify', async (req: Request, res: Response) => {
  const { otp, otpToken } = req.body || {};
  const adminPhone = await getAdminRecoveryPhone();

  if (!otp || !otpToken) {
    res.status(400).json({
      success: false,
      message: 'ওটিপি কোড প্রদান করুন।',
    });
    return;
  }

  const verification = verifySignedOtpToken(otpToken, adminPhone, String(otp).trim(), 'admin_reset_password');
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

// 6. Admin Forgot Password: Reset Password after OTP verification
adminAuthRouter.post('/reset-password', async (req: Request, res: Response) => {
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

  const updatedVault = await updateAdminVaultPassword(cleanPass);
  loginAttempts.clear();
  const token = createAdminSessionToken();

  res.json({
    success: true,
    token,
    syncedWithSupabaseSql: Boolean(updatedVault.syncedWithSupabaseSql),
    message: 'অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে! নতুন পাসওয়ার্ড দিয়ে ড্যাশবোর্ডে প্রবেশ করুন।',
  });
});
