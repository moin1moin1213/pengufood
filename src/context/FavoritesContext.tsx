import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Store, subscribeToStore } from '../services/store';
import { Food } from '../types';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';

interface ToastState {
  id: number;
  message: string;
  type: 'add' | 'remove';
  foodName: string;
}

interface FavoritesContextType {
  favoriteIds: string[];
  favoriteFoods: Food[];
  favoriteCount: number;
  isFavorite: (foodId: string) => boolean;
  toggleFavorite: (foodId: string) => boolean;
  removeFavorite: (foodId: string) => void;
  clearFavorites: () => void;
  toast: ToastState | null;
  dismissToast: () => void;
}

const GUEST_SESSION_FAVORITES_KEY = 'pengufood_guest_session_favorites_v1';
const USER_FAVORITES_PREFIX = 'pengufood_user_favorites_';

function getUserFavoritesStorageKey(phoneOrId: string): string {
  return `${USER_FAVORITES_PREFIX}${phoneOrId.replace(/\D/g, '') || phoneOrId}`;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, updateCurrentUser } = useAuth();
  const { lang, t } = useLanguage();

  // Load initial favorites: if logged in, load from user's permanent storage; if guest, load from sessionStorage only
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        if (currentUser && currentUser.role === 'customer') {
          const userKey = getUserFavoritesStorageKey(currentUser.phone || currentUser.id);
          const storedUser = localStorage.getItem(userKey);
          if (storedUser) {
            const parsed = JSON.parse(storedUser);
            if (Array.isArray(parsed)) return parsed;
          }
          if (Array.isArray(currentUser.favorite_food_ids)) {
            return currentUser.favorite_food_ids;
          }
        }
        const sessionStored = sessionStorage.getItem(GUEST_SESSION_FAVORITES_KEY);
        if (sessionStored) {
          const parsed = JSON.parse(sessionStored);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore parse error
      }
    }
    return [];
  });

  const [toast, setToast] = useState<ToastState | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Keep foods updated if store items are edited
  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setRefreshTrigger((prev) => prev + 1);
    });
    return unsub;
  }, []);

  // Sync favorites when currentUser logs in or logs out
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (currentUser && currentUser.role === 'customer') {
      try {
        const userKey = getUserFavoritesStorageKey(currentUser.phone || currentUser.id);
        const storedUserRaw = localStorage.getItem(userKey);
        const storedUserIds: string[] = storedUserRaw ? JSON.parse(storedUserRaw) : [];
        const profileIds: string[] = Array.isArray(currentUser.favorite_food_ids)
          ? currentUser.favorite_food_ids
          : [];
        const sessionRaw = sessionStorage.getItem(GUEST_SESSION_FAVORITES_KEY);
        const sessionIds: string[] = sessionRaw ? JSON.parse(sessionRaw) : [];

        // Merge any session favorites picked before logging in into the user's permanent account favorites
        const combined = Array.from(
          new Set([
            ...(Array.isArray(sessionIds) ? sessionIds : []),
            ...(Array.isArray(storedUserIds) ? storedUserIds : []),
            ...profileIds,
          ])
        );

        setFavoriteIds(combined);
        localStorage.setItem(userKey, JSON.stringify(combined));
        if (combined.length !== profileIds.length) {
          updateCurrentUser({ favorite_food_ids: combined });
        }
      } catch {
        // ignore
      }
    } else {
      // Logged out / Guest: only show current session favorites (clears when app closes)
      try {
        const sessionRaw = sessionStorage.getItem(GUEST_SESSION_FAVORITES_KEY);
        const sessionIds: string[] = sessionRaw ? JSON.parse(sessionRaw) : [];
        setFavoriteIds(Array.isArray(sessionIds) ? sessionIds : []);
      } catch {
        setFavoriteIds([]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Persist favorites whenever they change
  const persistFavorites = (newIds: string[]) => {
    setFavoriteIds(newIds);
    if (typeof window !== 'undefined') {
      try {
        if (currentUser && currentUser.role === 'customer') {
          const userKey = getUserFavoritesStorageKey(currentUser.phone || currentUser.id);
          localStorage.setItem(userKey, JSON.stringify(newIds));
        } else {
          sessionStorage.setItem(GUEST_SESSION_FAVORITES_KEY, JSON.stringify(newIds));
        }
      } catch {
        // ignore storage error
      }
    }
    if (currentUser && currentUser.role === 'customer') {
      updateCurrentUser({ favorite_food_ids: newIds });
    }
  };

  const isFavorite = (foodId: string): boolean => {
    return favoriteIds.includes(foodId);
  };

  const showToast = (message: string, foodName: string, type: 'add' | 'remove') => {
    const newToast: ToastState = {
      id: Date.now(),
      message,
      type,
      foodName,
    };
    setToast(newToast);

    setTimeout(() => {
      setToast((curr) => (curr?.id === newToast.id ? null : curr));
    }, 2800);
  };

  const toggleFavorite = (foodId: string): boolean => {
    const allFoods = Store.getFoods();
    const food = allFoods.find((f) => f.id === foodId);
    const foodName = food ? (lang === 'bn' ? food.name_bn : food.name) : '';

    if (favoriteIds.includes(foodId)) {
      const updated = favoriteIds.filter((id) => id !== foodId);
      persistFavorites(updated);
      showToast(t('favorites.removed_toast'), foodName, 'remove');
      return false;
    } else {
      const updated = [foodId, ...favoriteIds];
      persistFavorites(updated);
      showToast(t('favorites.added_toast'), foodName, 'add');
      return true;
    }
  };

  const removeFavorite = (foodId: string) => {
    const allFoods = Store.getFoods();
    const food = allFoods.find((f) => f.id === foodId);
    const foodName = food ? (lang === 'bn' ? food.name_bn : food.name) : '';

    const updated = favoriteIds.filter((id) => id !== foodId);
    persistFavorites(updated);
    showToast(t('favorites.removed_toast'), foodName, 'remove');
  };

  const clearFavorites = () => {
    persistFavorites([]);
  };

  const dismissToast = () => {
    setToast(null);
  };

  // Derive full food objects for all favorited IDs
  const favoriteFoods = useMemo(() => {
    const allFoods = Store.getFoods();
    // Maintain the order in favoriteIds
    return favoriteIds
      .map((id) => allFoods.find((f) => f.id === id))
      .filter((f): f is Food => f !== undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favoriteIds, refreshTrigger]);

  return (
    <FavoritesContext.Provider
      value={{
        favoriteIds,
        favoriteFoods,
        favoriteCount: favoriteFoods.length,
        isFavorite,
        toggleFavorite,
        removeFavorite,
        clearFavorites,
        toast,
        dismissToast,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
};

export function useFavorites(): FavoritesContextType {
  const context = useContext(FavoritesContext);
  if (!context) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
}
