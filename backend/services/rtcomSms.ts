import crypto from 'crypto';
import { ENV } from '../config/env.ts';

export const RTCOM_API_URL = 'https://api.rtcom.xyz/onetomany';
export const DEFAULT_RTCOM_ACODE = '30000562';

export interface RtcomSmsRequestOptions {
  /** One or more Bangladeshi mobile numbers (e.g. '017XXXXXXXX' or ['017XXXXXXXX', '018XXXXXXXX']) */
  contacts: string | string[];
  /** SMS message body */
  msg: string;
  /** 'T' for Transactional (default for OTP), 'P' for Promotional */
  transactionType?: 'T' | 'P';
  /** 'text' or 'unicode' (auto-detected if omitted) */
  type?: 'text' | 'unicode';
  /** Content/Template ID (empty string for Transactional) */
  contentID?: string;
}

export interface RtcomApiRawResponse {
  response?: {
    code?: number;
    timestamp?: string;
    message?: string;
  };
  info?: {
    request?: string;
    requestID?: string;
    smsCharge?: string;
    balance?: string;
  };
}

export interface RtcomSmsResult {
  sent: boolean;
  code: number;
  gatewayMessage: string;
  requestId?: string;
  smsCharge?: string;
  balance?: string;
}

const OTP_SIGN_SECRET =
  ENV.ADMIN_SESSION_SECRET ||
  crypto.createHash('sha256').update(`pengufood-otp-secret-${ENV.SUPABASE_URL}`).digest('hex');

/**
 * Normalizes a Bangladeshi mobile number to 11 digits (01XXXXXXXXX).
 */
export function normalizeBdMobile(phone: string): string {
  const digits = String(phone || '')
    .trim()
    .replace(/[-\s+]/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits.slice(2);
  }
  return digits.slice(-11);
}

/**
 * Validates whether a phone string is a valid 11-digit Bangladeshi mobile number.
 */
export function isValidBdMobile(phone: string): boolean {
  const clean = String(phone || '')
    .trim()
    .replace(/[-\s]/g, '');
  return /^(?:\+?88)?01[3-9]\d{8}$/.test(clean);
}

/**
 * Formats one or more phone numbers into RTCOM's required `+8801XXXXXXXXX+8801XXXXXXXXX` contact string.
 */
export function formatRtcomContacts(contacts: string | string[]): string {
  const list = Array.isArray(contacts) ? contacts : [contacts];
  return list
    .map((raw) => normalizeBdMobile(raw))
    .filter((num) => /^01[3-9]\d{8}$/.test(num))
    .map((num) => `+88${num}`)
    .join('');
}

/**
 * Auto-detects whether the SMS text contains non-ASCII (e.g., Bengali) characters requiring 'unicode'.
 */
export function detectRtcomSmsType(msg: string): 'text' | 'unicode' {
  // eslint-disable-next-line no-control-regex
  return /[^\x00-\x7F]/.test(msg) ? 'unicode' : 'text';
}

/**
 * Utility function to interact with the RTCOM SMS API (`https://api.rtcom.xyz/onetomany`).
 */
export async function sendRtcomSms(
  contactsOrPhone: string | string[],
  messageText: string,
  options?: Partial<Omit<RtcomSmsRequestOptions, 'contacts' | 'msg'>>
): Promise<RtcomSmsResult> {
  const acode = ENV.RTCOM_ACODE || DEFAULT_RTCOM_ACODE;
  const apiKey = ENV.RTCOM_API_KEY;
  const senderId = ENV.RTCOM_SENDER_ID;

  if (!apiKey || !senderId) {
    return {
      sent: false,
      code: 0,
      gatewayMessage: 'RTCOM_API_KEY or RTCOM_SENDER_ID not configured in server environment',
    };
  }

  const formattedContacts = formatRtcomContacts(contactsOrPhone);
  if (!formattedContacts) {
    return {
      sent: false,
      code: 400,
      gatewayMessage: 'Invalid Bangladeshi mobile number format for RTCOM contacts',
    };
  }

  const smsType = options?.type || detectRtcomSmsType(messageText);
  const transactionType = options?.transactionType || 'T';
  const contentID = transactionType === 'T' ? '' : options?.contentID || '';

  const payload = {
    acode,
    api_key: apiKey,
    senderid: senderId,
    type: smsType,
    msg: messageText,
    contacts: formattedContacts,
    transactionType,
    contentID,
  };

  try {
    const response = await fetch(RTCOM_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => null)) as RtcomApiRawResponse | null;
    const respCode = Number(data?.response?.code ?? 0);

    if (respCode === 200) {
      return {
        sent: true,
        code: 200,
        gatewayMessage: data?.response?.message || 'Success',
        requestId: data?.info?.requestID,
        smsCharge: data?.info?.smsCharge,
        balance: data?.info?.balance,
      };
    }

    return {
      sent: false,
      code: respCode || response.status,
      gatewayMessage:
        data?.response?.message ||
        (respCode === 301 ? 'Failed for low balance' : 'SMS Gateway returned non-200 status'),
      requestId: data?.info?.requestID,
    };
  } catch (err: unknown) {
    return {
      sent: false,
      code: 500,
      gatewayMessage: err instanceof Error ? err.message : 'RTCOM network error',
    };
  }
}

/**
 * Creates an HMAC-SHA256 signed stateless OTP token.
 */
export function createSignedOtpToken(
  phone: string,
  otp: string,
  purpose: string,
  expiresAt: number
): string {
  const payload = `${phone}|${otp}|${purpose}|${expiresAt}`;
  const sig = crypto.createHmac('sha256', OTP_SIGN_SECRET).update(payload).digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed stateless OTP token or verified session token.
 */
export function verifySignedOtpToken(
  token: string,
  phone: string,
  otp: string,
  purpose: string
): { valid: boolean; message?: string } {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, message: 'অবৈধ ওটিপি টোকেন। অনুগ্রহ করে আবার ওটিপি পাঠান।' };
  }
  try {
    const [b64, sig] = token.split('.');
    const payload = Buffer.from(b64, 'base64url').toString('utf-8');
    const expectedSig = crypto.createHmac('sha256', OTP_SIGN_SECRET).update(payload).digest('hex');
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
