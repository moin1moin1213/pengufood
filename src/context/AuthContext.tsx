import React, { createContext, useContext, useEffect, useState } from 'react';
import { Store } from '../services/store';
import { Profile } from '../types';

interface AuthContextType {
  currentUser: Profile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isLoggedIn: boolean;
  loginAsAdmin: (password?: string) => Promise<{ success: boolean; message?: string }>;
  unlockSuperAdmin: (password: string) => Promise<{ success: boolean; message?: string }>;
  lockSuperAdmin: () => void;
  changeAdminPassword: (
    oldPass: string,
    newPass: string
  ) => Promise<{ success: boolean; message?: string }>;
  loginCustomer: (phone: string, password?: string) => { success: boolean; message?: string };
  registerCustomer: (
    name: string,
    phone: string,
    password?: string,
    address?: string,
    area?: string
  ) => { success: boolean; message?: string };
  logout: () => void;
  updateCurrentUser: (updates: Partial<Profile>) => void;
}

const CUSTOMER_AUTH_STORAGE_KEY = 'pengufood_customer_session_v3';
const LEGACY_AUTH_STORAGE_KEY = 'pengufood_auth_session_v2_prod';
const ADMIN_TOKEN_SESSION_KEY = 'pengufood_admin_hmac_token_v4';
const SUPER_ADMIN_SESSION_KEY = 'pengufood_super_admin_unlocked_v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        // Purge any legacy client-side admin keys immediately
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
            return parsed;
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

  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem(SUPER_ADMIN_SESSION_KEY) === 'true';
    }
    return false;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (currentUser && currentUser.role === 'customer') {
        localStorage.setItem(CUSTOMER_AUTH_STORAGE_KEY, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(CUSTOMER_AUTH_STORAGE_KEY);
      }
    }
  }, [currentUser]);

  // Unlock Super Admin ONLY after verifying password on the server
  const unlockSuperAdmin = async (
    password: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const data = await response.json();
      if (response.ok && data?.success) {
        setIsSuperAdmin(true);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(SUPER_ADMIN_SESSION_KEY, 'true');
          if (data.token) {
            sessionStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
            localStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
          }
        }
        return { success: true };
      }

      return {
        success: false,
        message:
          data?.message || 'ভুল সুপার অ্যাডমিন পাসওয়ার্ড! আবার চেষ্টা করুন।',
      };
    } catch {
      return {
        success: false,
        message: 'সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।',
      };
    }
  };

  const lockSuperAdmin = () => {
    setIsSuperAdmin(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(SUPER_ADMIN_SESSION_KEY);
    }
  };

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

      const data = await response.json();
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

      const data = await response.json();
      if (response.ok && data?.success) {
        if (typeof window !== 'undefined' && data?.token) {
          sessionStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
          localStorage.setItem(ADMIN_TOKEN_SESSION_KEY, data.token);
        }
        return {
          success: true,
          message:
            data.message ||
            'অ্যাডমিন পাসওয়ার্ড সার্ভারে এনক্রিপ্টেড (Scrypt Hash) অবস্থায় আপডেট হয়েছে!',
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

  // Strict Customer Login
  const loginCustomer = (phone: string, password = ''): { success: boolean; message?: string } => {
    const cleanPhone = phone.trim().replace(/[-\s]/g, '');
    if (!cleanPhone || cleanPhone.length < 11) {
      return {
        success: false,
        message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন / Enter a valid 11-digit mobile number',
      };
    }

    if (!password.trim()) {
      return {
        success: false,
        message: 'অনুগ্রহ করে আপনার পাসওয়ার্ড দিন / Please enter your password',
      };
    }

    const profiles = Store.getProfiles();
    const existing = profiles.find(
      (p) => p.phone === cleanPhone && p.role === 'customer' && p.id !== 'admin-master'
    );

    if (!existing) {
      return {
        success: false,
        message:
          'এই নম্বরে কোনো অ্যাকাউন্ট নেই! লগইন করার আগে অনুগ্রহ করে সাইন আপ করুন। / Account not found! Please Sign Up first.',
      };
    }

    if (!existing.password || existing.password !== password.trim()) {
      return {
        success: false,
        message: 'পাসওয়ার্ড সঠিক নয়! আবার চেষ্টা করুন। / Incorrect password! Please try again.',
      };
    }

    setCurrentUser(existing);
    return { success: true };
  };

  // Customer Sign Up
  const registerCustomer = (
    name: string,
    phone: string,
    password = '',
    address?: string,
    area?: string
  ): { success: boolean; message?: string } => {
    const cleanPhone = phone.trim().replace(/[-\s]/g, '');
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
      (p) => p.phone === cleanPhone && p.role === 'customer' && p.id !== 'admin-master'
    );
    if (alreadyExists && alreadyExists.password) {
      return {
        success: false,
        message:
          'এই মোবাইল নম্বর দিয়ে আগেই সাইন আপ করা হয়েছে! অনুগ্রহ করে লগইন করুন। / This phone number is already registered! Please Login.',
      };
    }

    const newProfile: Profile = {
      id: alreadyExists?.id || `cust-${Date.now()}`,
      full_name: cleanName,
      phone: cleanPhone,
      password: cleanPassword,
      role: 'customer',
      address: address?.trim() || alreadyExists?.address || '',
      delivery_area: area || alreadyExists?.delivery_area || '',
      created_at: alreadyExists?.created_at || new Date().toISOString(),
    };

    Store.saveProfile(newProfile);
    setCurrentUser(newProfile);
    return { success: true };
  };

  const logout = () => {
    setCurrentUser(null);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(CUSTOMER_AUTH_STORAGE_KEY);
      localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
      localStorage.removeItem('pengufood_admin_master_key');
      localStorage.removeItem('pengufood_admin_authenticated_v3');
      sessionStorage.removeItem(ADMIN_TOKEN_SESSION_KEY);
      sessionStorage.removeItem(SUPER_ADMIN_SESSION_KEY);
    }
  };

  const updateCurrentUser = (updates: Partial<Profile>) => {
    if (!currentUser) return;
    const updated = { ...currentUser, ...updates };
    setCurrentUser(updated);
    Store.saveProfile(updated);
  };

  const isLoggedIn = currentUser !== null && currentUser.role === 'customer';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAdmin,
        isSuperAdmin,
        isLoggedIn,
        loginAsAdmin,
        unlockSuperAdmin,
        lockSuperAdmin,
        changeAdminPassword,
        loginCustomer,
        registerCustomer,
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
