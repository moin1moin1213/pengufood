import React, { createContext, useContext, useEffect, useState } from 'react';
import { Store } from '../services/store';
import { Profile } from '../types';
import {
  hashPasswordOneWay,
  sanitizeCustomerProfile,
  verifyPasswordOneWay,
} from '../utils/passwordHash';
import { safeResponseJson } from '../utils/safeFetch';

interface AuthContextType {
  currentUser: Profile | null;
  isAdmin: boolean;
  isLoggedIn: boolean;
  loginAsAdmin: (password?: string) => Promise<{ success: boolean; message?: string }>;
  changeAdminPassword: (
    oldPass: string,
    newPass: string
  ) => Promise<{ success: boolean; message?: string }>;
  loginCustomer: (
    phone: string,
    password?: string
  ) => Promise<{ success: boolean; message?: string }>;
  registerCustomer: (
    name: string,
    phone: string,
    password?: string,
    address?: string,
    area?: string,
    referralCode?: string
  ) => Promise<{ success: boolean; message?: string }>;
  completeGoogleLogin: (
    verifiedProfile: {
      id: string;
      full_name: string;
      email?: string;
      avatar_url?: string;
    },
    referralCode?: string
  ) => { success: boolean; profile: Profile };
  changeCustomerPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; message?: string }>;
  syncResetCustomerPasswordLocal: (phone: string, newPassword: string) => Promise<void>;
  logout: () => void;
  updateCurrentUser: (updates: Partial<Profile>) => void;
}

const CUSTOMER_AUTH_STORAGE_KEY = 'pengufood_customer_session_v3';
const LEGACY_AUTH_STORAGE_KEY = 'pengufood_auth_session_v2_prod';
const ADMIN_TOKEN_SESSION_KEY = 'pengufood_admin_hmac_token_v4';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function normalizeCustomerPhone(phone: string): string {
  const digits = String(phone || '').trim().replace(/[-\s+]/g, '');
  if (digits.startsWith('8801') && digits.length === 13) return digits.slice(2);
  return digits.slice(-11);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('pengufood_admin_master_key');
        localStorage.removeItem('pengufood_admin_authenticated_v3');
        localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);

        const saved = localStorage.getItem(CUSTOMER_AUTH_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Profile;
          if (
            parsed &&
            parsed.role === 'customer' &&
            parsed.id !== 'admin-master' &&
            parsed.full_name !== 'PenguFood Administrator'
          ) {
            return sanitizeCustomerProfile(parsed);
          }
        }
      } catch {
        // fallback
      }
    }
    return null;
  });

  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return Boolean(
        sessionStorage.getItem(ADMIN_TOKEN_SESSION_KEY) ||
          localStorage.getItem(ADMIN_TOKEN_SESSION_KEY) ||
          localStorage.getItem('pengufood_admin_authenticated_v3') === 'true'
      );
    }
    return false;
  });

  // Automatically upgrade any legacy plaintext customer passwords in local storage to one-way PBKDF2 hashes
  useEffect(() => {
    let cancelled = false;
    const migrateLegacyLocalPasswords = async () => {
      try {
        const profiles = Store.getProfiles();
        for (const prof of profiles) {
          if (cancelled) return;
          if (prof && prof.role === 'customer' && prof.password) {
            const legacyPlain = prof.password;
            const verifier = prof.password_verifier || (await hashPasswordOneWay(legacyPlain));
            const upgraded: Profile = { ...prof, password_verifier: verifier };
            delete upgraded.password;
            Store.saveProfile(upgraded);
          }
        }
      } catch {
        // ignore migration error
      }
    };
    void migrateLegacyLocalPasswords();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (currentUser && currentUser.role === 'customer') {
        localStorage.setItem(
          CUSTOMER_AUTH_STORAGE_KEY,
          JSON.stringify(sanitizeCustomerProfile(currentUser))
        );
      } else {
        localStorage.removeItem(CUSTOMER_AUTH_STORAGE_KEY);
      }
    }
  }, [currentUser]);

  // Server-side Scrypt-verified Admin Login (Never exposes password to client)
  const loginAsAdmin = async (
    password = ''
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const { data } = await safeResponseJson(response);
      if (response.ok && data?.success && data?.token) {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
          localStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
        }
        setIsAdmin(true);
        return { success: true };
      }

      return {
        success: false,
        message:
          data?.message || 'ভুল অ্যাডমিন পাসওয়ার্ড / Incorrect administrator password',
      };
    } catch {
      return {
        success: false,
        message: 'সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।',
      };
    }
  };

  // Server-side Scrypt Password Update (Requires currentPassword + newPassword)
  const changeAdminPassword = async (
    oldPass: string,
    newPass: string
  ): Promise<{ success: boolean; message?: string }> => {
    const token =
      typeof window !== 'undefined'
        ? sessionStorage.getItem(ADMIN_TOKEN_SESSION_KEY) ||
          localStorage.getItem(ADMIN_TOKEN_SESSION_KEY) ||
          ''
        : '';

    try {
      const response = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: oldPass,
          newPassword: newPass,
        }),
      });

      const { data } = await safeResponseJson(response);
      if (response.ok && data?.success) {
        if (typeof window !== 'undefined' && data?.token) {
          sessionStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
          localStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
        }
        return {
          success: true,
          message: data.message || 'অ্যাডমিন পাসওয়ার্ড সফলভাবে আপডেট হয়েছে!',
        };
      }

      return {
        success: false,
        message: data?.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।',
      };
    } catch {
      return {
        success: false,
        message: 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।',
      };
    }
  };

  // One-Way Cryptographic Customer Login (Server Scrypt + Local PBKDF2 Offline Fallback)
  const loginCustomer = async (
    phone: string,
    password = ''
  ): Promise<{ success: boolean; message?: string }> => {
    const cleanPhone = normalizeCustomerPhone(phone);
    const cleanPass = password.trim();

    if (!cleanPhone || cleanPhone.length < 11) {
      return {
        success: false,
        message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন / Enter a valid 11-digit mobile number',
      };
    }

    if (!cleanPass) {
      return {
        success: false,
        message: 'অনুগ্রহ করে আপনার পাসওয়ার্ড দিন / Please enter your password',
      };
    }

    const profiles = Store.getProfiles();
    const localExisting = profiles.find(
      (p) =>
        normalizeCustomerPhone(p.phone) === cleanPhone &&
        p.role === 'customer' &&
        p.id !== 'admin-master'
    );

    // 1. Verify against server-side Scrypt vault first
    try {
      const response = await fetch('/api/customer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, password: cleanPass }),
      });
      const data = await response.json().catch(() => null);

      if (response.ok && data?.success && data?.profile) {
        const oneWayVerifier = await hashPasswordOneWay(cleanPass);
        const mergedProfile: Profile = {
          ...(localExisting || {}),
          ...sanitizeCustomerProfile(data.profile),
          password_verifier: oneWayVerifier,
        };
        delete mergedProfile.password;
        Store.saveProfile(mergedProfile);
        setCurrentUser(sanitizeCustomerProfile(mergedProfile));
        return { success: true };
      }

      if (response.status === 401) {
        return {
          success: false,
          message:
            data?.message ||
            'পাসওয়ার্ড সঠিক নয়! আবার চেষ্টা করুন। / Incorrect password! Please try again.',
        };
      }

      // If not yet in server vault, fall through to check local one-way verifier (or legacy profile)
      if (!data?.notFoundOnServer && response.status !== 404) {
        if (data?.message && !localExisting) {
          return { success: false, message: data.message };
        }
      }
    } catch {
      // Offline / network fallback handled below
    }

    // 2. Fallback check against local one-way PBKDF2 verifier (for offline / legacy local accounts)
    if (!localExisting) {
      return {
        success: false,
        message:
          'এই নম্বরে কোনো অ্যাকাউন্ট নেই! লগইন করার আগে অনুগ্রহ করে সাইন আপ করুন। / Account not found! Please Sign Up first.',
      };
    }

    let localVerified = false;
    if (localExisting.password_verifier) {
      localVerified = await verifyPasswordOneWay(cleanPass, localExisting.password_verifier);
    } else if (localExisting.password) {
      localVerified = localExisting.password === cleanPass;
    }

    if (!localVerified) {
      return {
        success: false,
        message: 'পাসওয়ার্ড সঠিক নয়! আবার চেষ্টা করুন। / Incorrect password! Please try again.',
      };
    }

    // Upgrade & sync local account cleanly into server Scrypt vault + remove any plaintext password
    const oneWayVerifier =
      localExisting.password_verifier || (await hashPasswordOneWay(cleanPass));
    const upgraded: Profile = {
      ...localExisting,
      password_verifier: oneWayVerifier,
    };
    delete upgraded.password;
    Store.saveProfile(upgraded);

    fetch('/api/customer/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: upgraded.id,
        name: upgraded.full_name,
        phone: cleanPhone,
        password: cleanPass,
        address: upgraded.address,
        delivery_area: upgraded.delivery_area,
      }),
    }).catch(() => {});

    setCurrentUser(sanitizeCustomerProfile(upgraded));
    return { success: true };
  };

  // Customer Sign Up with One-Way Scrypt & PBKDF2 Hashing (never stores plaintext password)
  const registerCustomer = async (
    name: string,
    phone: string,
    password = '',
    address?: string,
    area?: string,
    referralCode?: string
  ): Promise<{ success: boolean; message?: string }> => {
    const cleanPhone = normalizeCustomerPhone(phone);
    const cleanName = name.trim();
    const cleanPassword = password.trim();

    if (!cleanName) {
      return {
        success: false,
        message: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন / Please provide your full name',
      };
    }
    if (!cleanPhone || cleanPhone.length < 11) {
      return {
        success: false,
        message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)',
      };
    }
    if (!cleanPassword || cleanPassword.length < 4) {
      return {
        success: false,
        message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / Password must be at least 4 characters',
      };
    }

    const profiles = Store.getProfiles();
    const alreadyExists = profiles.find(
      (p) =>
        normalizeCustomerPhone(p.phone) === cleanPhone &&
        p.role === 'customer' &&
        p.id !== 'admin-master'
    );
    if (alreadyExists && (alreadyExists.password_verifier || alreadyExists.password)) {
      return {
        success: false,
        message:
          'এই মোবাইল নম্বর দিয়ে আগেই সাইন আপ করা হয়েছে! অনুগ্রহ করে লগইন করুন। / This phone number is already registered! Please Login.',
      };
    }

    const profileId = alreadyExists?.id || `cust-${Date.now()}`;
    const oneWayVerifier = await hashPasswordOneWay(cleanPassword);

    try {
      const response = await fetch('/api/customer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: profileId,
          name: cleanName,
          phone: cleanPhone,
          password: cleanPassword,
          address: address?.trim() || alreadyExists?.address || '',
          delivery_area: area || alreadyExists?.delivery_area || '',
        }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 409) {
        return {
          success: false,
          message:
            data?.message ||
            'এই মোবাইল নম্বর দিয়ে আগেই সাইন আপ করা হয়েছে! অনুগ্রহ করে লগইন করুন। / This phone number is already registered! Please Login.',
        };
      }
      if (!response.ok && data?.message && response.status >= 400 && response.status < 500) {
        return { success: false, message: data.message };
      }
    } catch {
      // Offline fallback proceeds with PBKDF2 one-way hash
    }

    const normalizedRefInput = (referralCode || '').trim().toUpperCase();
    const matchedReferrer = normalizedRefInput
      ? profiles.find(
          (p) =>
            p.id !== profileId &&
            p.role === 'customer' &&
            (Store.getReferralCode(p).toUpperCase() === normalizedRefInput ||
              normalizeCustomerPhone(p.phone) === normalizeCustomerPhone(normalizedRefInput))
        )
      : undefined;
    const generatedReferralCode =
      alreadyExists?.referral_code ||
      Store.getReferralCode({ id: profileId, phone: cleanPhone });

    const newProfile: Profile = {
      id: profileId,
      full_name: cleanName,
      phone: cleanPhone,
      password_verifier: oneWayVerifier,
      role: 'customer',
      address: address?.trim() || alreadyExists?.address || '',
      delivery_area: area || alreadyExists?.delivery_area || '',
      referral_code: generatedReferralCode,
      referred_by: alreadyExists?.referred_by || matchedReferrer?.id || undefined,
      points: alreadyExists?.points ?? 0,
      created_at: alreadyExists?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    Store.saveProfile(newProfile);
    setCurrentUser(sanitizeCustomerProfile(newProfile));
    return { success: true };
  };

  // Sign in / create customer profile from server-verified Google OAuth identity
  const completeGoogleLogin = (
    verifiedProfile: {
      id: string;
      full_name: string;
      email?: string;
      avatar_url?: string;
    },
    referralCode?: string
  ): { success: boolean; profile: Profile } => {
    const profiles = Store.getProfiles();
    const cleanEmail = (verifiedProfile.email || '').trim().toLowerCase();
    const existing = profiles.find(
      (p) =>
        p.role === 'customer' &&
        (p.id === verifiedProfile.id ||
          (cleanEmail && p.email && p.email.trim().toLowerCase() === cleanEmail))
    );

    const normalizedRefInput = String(referralCode || '').trim().toUpperCase();
    const matchedReferrer = normalizedRefInput
      ? profiles.find(
          (p) =>
            p.id !== (existing?.id || verifiedProfile.id) &&
            (Store.getReferralCode(p).toUpperCase() === normalizedRefInput ||
              p.id.toUpperCase() === normalizedRefInput ||
              (p.phone &&
                normalizeCustomerPhone(p.phone) === normalizeCustomerPhone(normalizedRefInput)))
        )
      : undefined;

    const finalId = existing?.id || verifiedProfile.id;
    const generatedReferralCode =
      existing?.referral_code ||
      Store.getReferralCode({ id: finalId, phone: existing?.phone || '' });

    const now = new Date().toISOString();
    const nextProfile: Profile = {
      ...(existing || {}),
      id: finalId,
      full_name: existing?.full_name || verifiedProfile.full_name || 'Google User',
      email: cleanEmail || existing?.email,
      phone: existing?.phone || '',
      avatar_url: existing?.avatar_url || verifiedProfile.avatar_url || undefined,
      auth_provider: 'google',
      role: 'customer',
      address: existing?.address || '',
      delivery_area: existing?.delivery_area || '',
      referral_code: generatedReferralCode,
      referred_by: existing?.referred_by || matchedReferrer?.id || undefined,
      points: existing?.points ?? 0,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    Store.saveProfile(nextProfile);
    const safeUser = sanitizeCustomerProfile(nextProfile);
    setCurrentUser(safeUser);
    return { success: true, profile: safeUser };
  };

  // Change Password (Requires verification of currentPassword — existing password is never readable)
  const changeCustomerPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string }> => {
    if (!currentUser) {
      return { success: false, message: 'অনুগ্রহ করে প্রথমে লগইন করুন।' };
    }
    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();

    if (!cleanCurrent) {
      return {
        success: false,
        message: 'বর্তমান পাসওয়ার্ড দিন / Please enter your current password',
      };
    }
    if (cleanNew.length < 4) {
      return {
        success: false,
        message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে / New password must be at least 4 characters',
      };
    }

    const cleanPhone = normalizeCustomerPhone(currentUser.phone);
    const localRec = Store.getProfiles().find(
      (p) => p.id === currentUser.id || normalizeCustomerPhone(p.phone) === cleanPhone
    );

    if (localRec?.password_verifier) {
      const localOk = await verifyPasswordOneWay(cleanCurrent, localRec.password_verifier);
      if (!localOk) {
        // Double check server vault in case password was reset on another device via OTP
        try {
          const checkRes = await fetch('/api/customer/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: cleanPhone,
              currentPassword: cleanCurrent,
              newPassword: cleanNew,
            }),
          });
          const checkData = await checkRes.json().catch(() => null);
          if (!checkRes.ok || !checkData?.success) {
            return {
              success: false,
              message:
                checkData?.message ||
                'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
            };
          }
          const nextVerifier = await hashPasswordOneWay(cleanNew);
          Store.saveProfile({ ...localRec, password_verifier: nextVerifier, updated_at: new Date().toISOString() });
          return { success: true, message: checkData.message };
        } catch {
          return {
            success: false,
            message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
          };
        }
      }
    }

    try {
      const response = await fetch('/api/customer/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          currentPassword: cleanCurrent,
          newPassword: cleanNew,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok && response.status === 401) {
        return {
          success: false,
          message:
            data?.message ||
            'বর্তমান পাসওয়ার্ডটি সঠিক নয়! / Current password is incorrect!',
        };
      }
    } catch {
      // Offline fallback continues with local PBKDF2 update
    }

    const nextVerifier = await hashPasswordOneWay(cleanNew);
    if (localRec) {
      const updated = { ...localRec, password_verifier: nextVerifier, updated_at: new Date().toISOString() };
      delete updated.password;
      Store.saveProfile(updated);
    }

    return {
      success: true,
      message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে!',
    };
  };

  // Sync one-way password verifier locally after SMS OTP reset succeeds on backend
  const syncResetCustomerPasswordLocal = async (
    phone: string,
    newPassword: string
  ): Promise<void> => {
    const cleanPhone = normalizeCustomerPhone(phone);
    const cleanNew = newPassword.trim();
    if (!cleanPhone || cleanNew.length < 4) return;
    const verifier = await hashPasswordOneWay(cleanNew);
    const existing = Store.getProfiles().find(
      (p) => normalizeCustomerPhone(p.phone) === cleanPhone && p.role === 'customer'
    );
    if (existing) {
      const updated: Profile = {
        ...existing,
        password_verifier: verifier,
        updated_at: new Date().toISOString(),
      };
      delete updated.password;
      Store.saveProfile(updated);
    }
  };

  const logout = () => {
    setCurrentUser(null);
    setIsAdmin(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(CUSTOMER_AUTH_STORAGE_KEY);
      localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
      localStorage.removeItem('pengufood_admin_master_key');
      localStorage.removeItem('pengufood_admin_authenticated_v3');
      sessionStorage.removeItem(ADMIN_TOKEN_SESSION_KEY);
    }
  };

  const updateCurrentUser = (updates: Partial<Profile>) => {
    if (!currentUser) return;
    const sanitizedUpdates = sanitizeCustomerProfile(updates);
    const merged = sanitizeCustomerProfile({
      ...currentUser,
      ...sanitizedUpdates,
      updated_at: new Date().toISOString(),
    });
    setCurrentUser(merged);

    // Preserve local one-way verifier without exposing it on currentUser state
    const stored = Store.getProfiles().find(
      (p) => p.id === merged.id || normalizeCustomerPhone(p.phone) === normalizeCustomerPhone(merged.phone)
    );
    Store.saveProfile({
      ...(stored?.password_verifier ? { password_verifier: stored.password_verifier } : {}),
      ...merged,
    });
  };

  const isLoggedIn = currentUser !== null && currentUser.role === 'customer';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAdmin,
        isLoggedIn,
        loginAsAdmin,
        changeAdminPassword,
        loginCustomer,
        registerCustomer,
        completeGoogleLogin,
        changeCustomerPassword,
        syncResetCustomerPasswordLocal,
        logout,
        updateCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
