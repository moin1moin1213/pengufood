/**
 * RTCOM SMS API Client Utility (`https://api.rtcom.xyz/onetomany`)
 *
 * Interacts with the server-side RTCOM SMS proxy endpoints (`/api/restaurant/otp/*`)
 * so that `RTCOM_API_KEY`, `RTCOM_ACODE` (30000562), and `RTCOM_SENDER_ID` remain
 * strictly on the backend and are never exposed in the browser.
 */

export type RtcomOtpPurpose = 'register' | 'reset_password';

export interface RtcomSendOtpResponse {
  success: boolean;
  smsSentViaGateway?: boolean;
  gatewayStatus?: string;
  otpToken?: string;
  message?: string;
}

export interface RtcomVerifyOtpResponse {
  success: boolean;
  verifiedToken?: string;
  message?: string;
}

export interface RtcomResetPasswordResponse {
  success: boolean;
  message?: string;
}

const BD_PHONE_REGEX = /^(?:\+?88)?01[3-9]\d{8}$/;

/**
 * Validates whether a phone number is a valid 11-digit Bangladeshi mobile number.
 */
export function isValidBdPhone(phone: string): boolean {
  const clean = String(phone || '')
    .trim()
    .replace(/[-\s]/g, '');
  return BD_PHONE_REGEX.test(clean);
}

/**
 * Normalizes a Bangladeshi phone number to 11 digits (e.g., `017XXXXXXXX`).
 */
export function normalizeBdPhone(phone: string): string {
  const clean = String(phone || '')
    .trim()
    .replace(/[-\s+]/g, '');
  if (clean.startsWith('8801') && clean.length === 13) {
    return clean.slice(2);
  }
  return clean.slice(-11);
}

/**
 * Formats one or more Bangladeshi mobile numbers into the RTCOM `+8801XXXXXXXXX` contact format.
 */
export function formatRtcomContactString(phones: string | string[]): string {
  const list = Array.isArray(phones) ? phones : [phones];
  return list
    .map((p) => normalizeBdPhone(p))
    .filter((p) => /^01[3-9]\d{8}$/.test(p))
    .map((p) => `+88${p}`)
    .join('');
}

/**
 * Sends a 6-digit OTP via the RTCOM SMS API (`/api/restaurant/otp/send`) for
 * restaurant registration phone verification or password reset.
 */
export async function sendRtcomOtpSms(
  phone: string,
  purpose: RtcomOtpPurpose = 'register'
): Promise<RtcomSendOtpResponse> {
  if (!isValidBdPhone(phone)) {
    return {
      success: false,
      message: 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01813097020)।',
    };
  }

  const normalizedPhone = normalizeBdPhone(phone);

  try {
    const response = await fetch('/api/restaurant/otp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: normalizedPhone,
        purpose,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as RtcomSendOtpResponse;
    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'ওটিপি পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      };
    }

    return data;
  } catch {
    return {
      success: false,
      message: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।',
    };
  }
}

/**
 * Verifies a 6-digit OTP code against the signed RTCOM OTP token (`/api/restaurant/otp/verify`)
 * and returns a cryptographic `verifiedToken` required before restaurant account creation or password reset.
 */
export async function verifyRtcomOtpCode(params: {
  phone: string;
  otp: string;
  otpToken: string;
  purpose?: RtcomOtpPurpose;
}): Promise<RtcomVerifyOtpResponse> {
  const normalizedPhone = normalizeBdPhone(params.phone);
  const cleanOtp = String(params.otp || '').trim();

  if (!normalizedPhone || cleanOtp.length !== 6) {
    return {
      success: false,
      message: 'সঠিক ৬ ডিজিটের ওটিপি (OTP) কোডটি লিখুন।',
    };
  }

  try {
    const response = await fetch('/api/restaurant/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: normalizedPhone,
        otp: cleanOtp,
        otpToken: params.otpToken,
        purpose: params.purpose || 'register',
      }),
    });

    const data = (await response.json().catch(() => ({}))) as RtcomVerifyOtpResponse;
    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'ভুল ওটিপি কোড! আবার চেষ্টা করুন।',
      };
    }

    return data;
  } catch {
    return {
      success: false,
      message: 'ওটিপি যাচাই করা সম্ভব হয়নি। আবার চেষ্টা করুন।',
    };
  }
}

/**
 * Resets a restaurant partner's password after verifying their phone number via RTCOM SMS OTP.
 */
export async function resetPasswordWithRtcomOtp(params: {
  phone: string;
  newPassword: string;
  verifiedToken: string;
}): Promise<RtcomResetPasswordResponse> {
  const normalizedPhone = normalizeBdPhone(params.phone);
  const cleanPassword = String(params.newPassword || '').trim();

  if (cleanPassword.length < 4) {
    return {
      success: false,
      message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
    };
  }

  try {
    const response = await fetch('/api/restaurant/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: normalizedPhone,
        newPassword: cleanPassword,
        verifiedToken: params.verifiedToken,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as RtcomResetPasswordResponse;
    if (!response.ok || !data.success) {
      return {
        success: false,
        message: data.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।',
      };
    }

    return data;
  } catch {
    return {
      success: false,
      message: 'পাসওয়ার্ড রিসেট করা সম্ভব হয়নি।',
    };
  }
}
