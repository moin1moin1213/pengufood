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

const FAVORITES_STORAGE_KEY = 'pengufood_favorites_ids_v1';

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, updateCurrentUser } = useAuth();
  const { lang, t } = useLanguage();

  // Load initial favorites from localStorage
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(FAVORITES_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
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

  // Sync favorites when currentUser logs in or changes
  useEffect(() => {
    if (currentUser && currentUser.favorite_food_ids) {
      setFavoriteIds((prev) => {
        const combined = Array.from(new Set([...prev, ...(currentUser.favorite_food_ids || [])]));
        if (typeof window !== 'undefined') {
          localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(combined));
        }
        return combined;
      });
    }
  }, [currentUser?.id]);

  // Persist favorites whenever they change
  const persistFavorites = (newIds: string[]) => {
    setFavoriteIds(newIds);
    if (typeof window !== 'undefined') {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(newIds));
    }
    if (currentUser) {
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
