import React, { createContext, useContext, useEffect, useState } from 'react';
import { Store } from '../services/store';
import { Profile } from '../types';

interface AuthContextType {
  currentUser: Profile | null;
  isAdmin: boolean;
  isLoggedIn: boolean;
  loginAsAdmin: (password?: string) => { success: boolean; message?: string };
  changeAdminPassword: (oldPass: string, newPass: string) => { success: boolean; message?: string };
  loginCustomer: (phone: string) => { success: boolean; message?: string };
  registerCustomer: (
    name: string,
    phone: string,
    address?: string,
    area?: string
  ) => { success: boolean; message?: string };
  logout: () => void;
  updateCurrentUser: (updates: Partial<Profile>) => void;
}

const CUSTOMER_AUTH_STORAGE_KEY = 'pengufood_customer_session_v3';
const LEGACY_AUTH_STORAGE_KEY = 'pengufood_auth_session_v2_prod';
const ADMIN_SESSION_KEY = 'pengufood_admin_authenticated_v3';
const ADMIN_PASSWORD_KEY = 'pengufood_admin_master_key';

const getStoredAdminPassword = (): string => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(ADMIN_PASSWORD_KEY) || 'admin123';
  }
  return 'admin123';
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Separate Customer Profile state (Never polluted by Admin login)
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        // Clean up any legacy admin session stored in the old shared key
        const legacy = localStorage.getItem(LEGACY_AUTH_STORAGE_KEY);
        if (legacy) {
          const parsedLegacy = JSON.parse(legacy);
          if (
            parsedLegacy?.role === 'admin' ||
            parsedLegacy?.id === 'admin-master' ||
            parsedLegacy?.full_name === 'PenguFood Administrator'
          ) {
            localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
            localStorage.setItem(ADMIN_SESSION_KEY, 'true');
          }
        }

        const saved = localStorage.getItem(CUSTOMER_AUTH_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Profile;
          // Ensure admin dummy profile never leaks into customer state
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

  // Separate Admin Authentication state
  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(ADMIN_SESSION_KEY) === 'true';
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

  const loginAsAdmin = (password = ''): { success: boolean; message?: string } => {
    const requiredPassword = getStoredAdminPassword();
    if (password === requiredPassword) {
      setIsAdmin(true);
      if (typeof window !== 'undefined') {
        localStorage.setItem(ADMIN_SESSION_KEY, 'true');
      }
      return { success: true };
    }
    return {
      success: false,
      message: 'ভুল অ্যাডমিন পাসওয়ার্ড / Incorrect administrator password',
    };
  };

  const changeAdminPassword = (
    oldPass: string,
    newPass: string
  ): { success: boolean; message?: string } => {
    const current = getStoredAdminPassword();
    if (oldPass !== current) {
      return {
        success: false,
        message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয় / Current password is incorrect',
      };
    }
    if (!newPass || newPass.trim().length < 6) {
      return {
        success: false,
        message:
          'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে / New password must be at least 6 characters',
      };
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem(ADMIN_PASSWORD_KEY, newPass.trim());
    }
    return {
      success: true,
      message:
        'অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে! / Admin password updated successfully!',
    };
  };

  const loginCustomer = (phone: string): { success: boolean; message?: string } => {
    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.length < 11) {
      return {
        success: false,
        message: 'Please enter a valid 11-digit Bangladeshi mobile number',
      };
    }

    const profiles = Store.getProfiles();
    const existing = profiles.find(
      (p) => p.phone === cleanPhone && p.role === 'customer' && p.id !== 'admin-master'
    );

    if (existing) {
      setCurrentUser(existing);
      return { success: true };
    }

    const newProfile: Profile = {
      id: `cust-${Date.now()}`,
      full_name: '',
      phone: cleanPhone,
      role: 'customer',
      created_at: new Date().toISOString(),
    };
    Store.saveProfile(newProfile);
    setCurrentUser(newProfile);
    return { success: true };
  };

  const registerCustomer = (
    name: string,
    phone: string,
    address?: string,
    area?: string
  ): { success: boolean; message?: string } => {
    const cleanPhone = phone.trim();
    const cleanName = name.trim();

    if (!cleanName) return { success: false, message: 'Please provide your full name' };
    if (!cleanPhone || cleanPhone.length < 11) {
      return {
        success: false,
        message: 'Please enter a valid 11-digit mobile number (e.g. 01712345678)',
      };
    }

    const newProfile: Profile = {
      id: `cust-${Date.now()}`,
      full_name: cleanName,
      phone: cleanPhone,
      role: 'customer',
      address,
      delivery_area: area,
      created_at: new Date().toISOString(),
    };

    Store.saveProfile(newProfile);
    setCurrentUser(newProfile);
    return { success: true };
  };

  const logout = () => {
    setCurrentUser(null);
    setIsAdmin(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(CUSTOMER_AUTH_STORAGE_KEY);
      localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
      localStorage.removeItem(ADMIN_SESSION_KEY);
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
        isLoggedIn,
        loginAsAdmin,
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
