import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { serverSupabase } from '../config/supabaseServer.ts';
import {
  getCustomerAuthRecord,
  sanitizeCustomerProfileForClient,
  upsertCustomerAuthPassword,
  verifyCustomerScryptPassword,
} from '../services/customerAuthVault.ts';
import {
  createSignedOtpToken,
  isValidBdMobile,
  normalizeBdMobile,
  sendRtcomSms,
  verifySignedOtpToken,
} from '../services/rtcomSms.ts';

export const customerAuthRouter = Router();

async function resolveCustomerProfileAndName(
  normalizedPhone: string,
  fallbackName?: string
): Promise<{ profile: Record<string, any> | null; name: string }> {
  let profile: Record<string, any> | null = null;
  let name = '';

  // 1. Check customer auth vault metadata
  const vaultRec = await getCustomerAuthRecord(normalizedPhone);
  if (vaultRec?.full_name && vaultRec.full_name !== 'Customer') {
    name = vaultRec.full_name;
  }

  if (serverSupabase) {
    // 2. Check Supabase profiles table
    try {
      const { data: profList } = await serverSupabase.from('profiles').select('*');
      if (Array.isArray(profList)) {
        const matched = profList.find(
          (p: any) => p && normalizeBdMobile(p.phone) === normalizedPhone && p.role === 'customer'
        );
        if (matched) {
          profile = sanitizeCustomerProfileForClient(matched);
          if (matched.full_name) name = matched.full_name;
        }
      }
    } catch {
      // ignore
    }

    // 3. Check central hub_live_state profiles & orders
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_hash')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow?.password_hash) {
        const hubState = JSON.parse(vaultRow.password_hash);
        if (Array.isArray(hubState?.profiles)) {
          const hubMatch = hubState.profiles.find(
            (p: any) => p && normalizeBdMobile(p.phone) === normalizedPhone && p.role === 'customer'
          );
          if (hubMatch) {
            profile = sanitizeCustomerProfileForClient({ ...(hubMatch || {}), ...(profile || {}) });
            if (!name && hubMatch.full_name) name = hubMatch.full_name;
          }
        }
        if (!name && Array.isArray(hubState?.orders)) {
          const orderMatch = hubState.orders.find(
            (o: any) => o && normalizeBdMobile(o.customer_phone) === normalizedPhone && o.customer_name
          );
          if (orderMatch?.customer_name) name = orderMatch.customer_name;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!name && fallbackName && fallbackName.trim()) {
    name = fallbackName.trim();
  }

  return { profile, name };
}

// 1. POST /api/customer/register — One-way Scrypt registration (never stores or returns plaintext password)
customerAuthRouter.post('/register', async (req: Request, res: Response) => {
  const { name, phone, password, address, delivery_area, id } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanPass = typeof password === 'string' ? password.trim() : '';
  const normalizedPhone = normalizeBdMobile(String(phone || ''));

  if (!cleanName) {
    res.status(400).json({
      success: false,
      message: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন / Please provide your full name',
    });
    return;
  }
  if (!isValidBdMobile(normalizedPhone)) {
    res.status(400).json({
      success: false,
      message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)',
    });
    return;
  }
  if (cleanPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / Password must be at least 4 characters',
    });
    return;
  }

  const existingVault = await getCustomerAuthRecord(normalizedPhone);
  if (existingVault) {
    res.status(409).json({
      success: false,
      message:
        'এই মোবাইল নম্বর দিয়ে আগেই সাইন আপ করা হয়েছে! অনুগ্রহ করে লগইন করুন। / This phone number is already registered! Please Login.',
    });
    return;
  }

  const profileId = (typeof id === 'string' && id.trim()) || `cust-${Date.now()}`;
  await upsertCustomerAuthPassword(normalizedPhone, cleanPass, {
    id: profileId,
    full_name: cleanName,
  });

  const now = new Date().toISOString();
  const safeProfile = sanitizeCustomerProfileForClient({
    id: profileId,
    full_name: cleanName,
    phone: normalizedPhone,
    role: 'customer' as const,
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
      // ignore if schema differs
    }
  }

  res.status(201).json({
    success: true,
    profile: safeProfile,
  });
});

// 2. POST /api/customer/login — Verifies password against one-way Scrypt vault
customerAuthRouter.post('/login', async (req: Request, res: Response) => {
  const { phone, password } = req.body || {};
  const normalizedPhone = normalizeBdMobile(String(phone || ''));
  const cleanPass = typeof password === 'string' ? password.trim() : '';

  if (!normalizedPhone || normalizedPhone.length < 11) {
    res.status(400).json({
      success: false,
      message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন / Enter a valid 11-digit mobile number',
    });
    return;
  }
  if (!cleanPass) {
    res.status(400).json({
      success: false,
      message: 'অনুগ্রহ করে আপনার পাসওয়ার্ড দিন / Please enter your password',
    });
    return;
  }

  const vaultRecord = await getCustomerAuthRecord(normalizedPhone);
  if (!vaultRecord) {
    res.status(404).json({
      success: false,
      notFoundOnServer: true,
      message:
        'এই নম্বরে কোনো অ্যাকাউন্ট নেই! লগইন করার আগে অনুগ্রহ করে সাইন আপ করুন। / Account not found! Please Sign Up first.',
    });
    return;
  }

  if (!verifyCustomerScryptPassword(cleanPass, vaultRecord)) {
    res.status(401).json({
      success: false,
      message: 'পাসওয়ার্ড সঠিক নয়! আবার চেষ্টা করুন। / Incorrect password! Please try again.',
    });
    return;
  }

  const { profile, name } = await resolveCustomerProfileAndName(normalizedPhone, vaultRecord.full_name);
  const safeProfile = sanitizeCustomerProfileForClient(
    profile || {
      id: vaultRecord.id,
      full_name: name || vaultRecord.full_name,
      phone: normalizedPhone,
      role: 'customer',
      created_at: vaultRecord.createdAt,
    }
  );

  res.json({
    success: true,
    profile: safeProfile,
  });
});

// 3. POST /api/customer/change-password — Requires currentPassword verification (never exposes stored password)
customerAuthRouter.post('/change-password', async (req: Request, res: Response) => {
  const { phone, currentPassword, newPassword } = req.body || {};
  const normalizedPhone = normalizeBdMobile(String(phone || ''));
  const cleanCurrent = typeof currentPassword === 'string' ? currentPassword.trim() : '';
  const cleanNew = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!normalizedPhone || normalizedPhone.length < 11) {
    res.status(400).json({
      success: false,
      message: 'সঠিক মোবাইল নম্বর পাওয়া যায়নি।',
    });
    return;
  }
  if (!cleanCurrent) {
    res.status(400).json({
      success: false,
      message: 'বর্তমান পাসওয়ার্ড দিন / Current password is required',
    });
    return;
  }
  if (cleanNew.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / New password must be at least 4 characters',
    });
    return;
  }

  const vaultRecord = await getCustomerAuthRecord(normalizedPhone);
  if (vaultRecord) {
    if (!verifyCustomerScryptPassword(cleanCurrent, vaultRecord)) {
      res.status(401).json({
        success: false,
        message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
      });
      return;
    }
  }

  await upsertCustomerAuthPassword(normalizedPhone, cleanNew, {
    full_name: vaultRecord?.full_name,
  });

  res.json({
    success: true,
    message:
      'পাসওয়ার্ড নিরাপদে (One-Way Encrypted) আপডেট হয়েছে! / Password updated securely!',
  });
});

// 4. POST /api/customer/otp/send — Sends Forgot Password OTP via RTCOM SMS
customerAuthRouter.post('/otp/send', async (req: Request, res: Response) => {
  const { phone, customerName, clientHasAccount } = req.body || {};
  if (!isValidBdMobile(String(phone || ''))) {
    res.status(400).json({
      success: false,
      message: 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01712345678)।',
    });
    return;
  }

  const normalizedPhone = normalizeBdMobile(String(phone));
  const vaultRecord = await getCustomerAuthRecord(normalizedPhone);
  const { profile, name } = await resolveCustomerProfileAndName(
    normalizedPhone,
    typeof customerName === 'string' ? customerName : undefined
  );

  if (!vaultRecord && !profile && !clientHasAccount) {
    res.status(404).json({
      success: false,
      message:
        'এই মোবাইল নম্বরে কোনো কাস্টমার অ্যাকাউন্ট পাওয়া যায়নি! অনুগ্রহ করে সাইন আপ করুন। / Account not found for this phone number.',
    });
    return;
  }

  const resolvedName = name || (typeof customerName === 'string' && customerName.trim()) || 'Customer';
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const otpToken = createSignedOtpToken(
    normalizedPhone,
    otpCode,
    'customer_reset_password',
    expiresAt
  );

  const smsText = `Hello, ${resolvedName} sir! your pengufood OTP :${otpCode}`;
  const smsResult = await sendRtcomSms(normalizedPhone, smsText);

  if (!smsResult.sent) {
    res.status(502).json({
      success: false,
      gatewayStatus: smsResult.gatewayMessage,
      message:
        smsResult.code === 301
          ? 'এসএমএস গেটওয়ে ব্যালেন্স কম থাকায় ওটিপি পাঠানো সম্ভব হয়নি। অনুগ্রহ করে সাপোর্টে যোগাযোগ করুন।'
          : `ওটিপি এসএমএস পাঠানো যায়নি (${smsResult.gatewayMessage || 'SMS Gateway Error'})।`,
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

// 5. POST /api/customer/otp/verify — Verifies 6-digit SMS OTP
customerAuthRouter.post('/otp/verify', (req: Request, res: Response) => {
  const { phone, otp, otpToken } = req.body || {};
  const cleanPhone = normalizeBdMobile(String(phone || ''));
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

// 6. POST /api/customer/reset-password — Resets one-way Scrypt password after OTP verification
customerAuthRouter.post('/reset-password', async (req: Request, res: Response) => {
  const { phone, newPassword, verifiedToken, customerName } = req.body || {};
  const cleanPhone = normalizeBdMobile(String(phone || ''));
  const cleanPass = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (!cleanPhone || cleanPass.length < 4) {
    res.status(400).json({
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / Password must be at least 4 characters',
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
      message: 'ওটিপি সেশন শেষ হয়ে গেছে। অনুগ্রহ করে আবার ওটিপি দিয়ে চেষ্টা করুন।',
    });
    return;
  }

  const { profile, name } = await resolveCustomerProfileAndName(
    cleanPhone,
    typeof customerName === 'string' ? customerName : undefined
  );
  await upsertCustomerAuthPassword(cleanPhone, cleanPass, {
    id: profile?.id,
    full_name: name || (typeof customerName === 'string' ? customerName : 'Customer'),
  });

  res.json({
    success: true,
    message: 'পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
  });
});
