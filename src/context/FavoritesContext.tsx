import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Store, subscribeToStore } from '../services/store';
import { Food, Restaurant } from '../types';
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
  favoriteRestaurantIds: string[];
  favoriteRestaurants: Restaurant[];
  favoriteCount: number;
  isFavorite: (foodId: string) => boolean;
  toggleFavorite: (foodId: string) => boolean;
  removeFavorite: (foodId: string) => void;
  clearFavorites: () => void;
  isRestaurantFavorite: (restaurantId: string) => boolean;
  toggleRestaurantFavorite: (restaurantId: string) => boolean;
  removeRestaurantFavorite: (restaurantId: string) => void;
  toast: ToastState | null;
  dismissToast: () => void;
}

const GUEST_SESSION_FAVORITES_KEY = 'pengufood_guest_session_favorites_v1';
const USER_FAVORITES_PREFIX = 'pengufood_user_favorites_';

const GUEST_SESSION_REST_FAV_KEY = 'pengufood_guest_session_rest_favorites_v1';
const USER_REST_FAV_PREFIX = 'pengufood_user_rest_favorites_';

function getUserFavoritesStorageKey(phoneOrId: string): string {
  return `${USER_FAVORITES_PREFIX}${phoneOrId.replace(/\D/g, '') || phoneOrId}`;
}

function getUserRestFavoritesStorageKey(phoneOrId: string): string {
  return `${USER_REST_FAV_PREFIX}${phoneOrId.replace(/\D/g, '') || phoneOrId}`;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, updateCurrentUser } = useAuth();
  const { lang, t } = useLanguage();

  const isCustomerLoggedIn = Boolean(currentUser && currentUser.role === 'customer');

  const [toast, setToast] = useState<ToastState | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Load initial favorite food IDs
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

  // Load initial favorite restaurant IDs
  const [favoriteRestaurantIds, setFavoriteRestaurantIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        if (currentUser && currentUser.role === 'customer') {
          const userRestKey = getUserRestFavoritesStorageKey(currentUser.phone || currentUser.id);
          const storedRestUser = localStorage.getItem(userRestKey);
          if (storedRestUser) {
            const parsed = JSON.parse(storedRestUser);
            if (Array.isArray(parsed)) return parsed;
          }
        }
        const stored = localStorage.getItem('pengufood_favorite_restaurants_v1') || sessionStorage.getItem(GUEST_SESSION_REST_FAV_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  // Keep foods & restaurants updated if store items are edited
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

        const combinedFoods = Array.from(
          new Set([
            ...(Array.isArray(sessionIds) ? sessionIds : []),
            ...(Array.isArray(storedUserIds) ? storedUserIds : []),
            ...profileIds,
          ])
        );

        setFavoriteIds(combinedFoods);
        localStorage.setItem(userKey, JSON.stringify(combinedFoods));
        if (combinedFoods.length !== profileIds.length) {
          updateCurrentUser({ favorite_food_ids: combinedFoods });
        }

        // Sync restaurant favorites for user
        const userRestKey = getUserRestFavoritesStorageKey(currentUser.phone || currentUser.id);
        const storedRestUserRaw = localStorage.getItem(userRestKey);
        const storedRestUserIds: string[] = storedRestUserRaw ? JSON.parse(storedRestUserRaw) : [];
        const globalRestRaw = localStorage.getItem('pengufood_favorite_restaurants_v1');
        const globalRestIds: string[] = globalRestRaw ? JSON.parse(globalRestRaw) : [];

        const combinedRests = Array.from(
          new Set([...storedRestUserIds, ...globalRestIds])
        );
        setFavoriteRestaurantIds(combinedRests);
        localStorage.setItem(userRestKey, JSON.stringify(combinedRests));
      } catch {
        // ignore
      }
    } else {
      try {
        const sessionRaw = sessionStorage.getItem(GUEST_SESSION_FAVORITES_KEY);
        const sessionIds: string[] = sessionRaw ? JSON.parse(sessionRaw) : [];
        setFavoriteIds(Array.isArray(sessionIds) ? sessionIds : []);

        const sessionRestRaw = sessionStorage.getItem(GUEST_SESSION_REST_FAV_KEY);
        const sessionRestIds: string[] = sessionRestRaw ? JSON.parse(sessionRestRaw) : [];
        setFavoriteRestaurantIds(Array.isArray(sessionRestIds) ? sessionRestIds : []);
      } catch {
        setFavoriteIds([]);
        setFavoriteRestaurantIds([]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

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

  const persistFoods = (newIds: string[]) => {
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
        // ignore
      }
    }
    if (currentUser && currentUser.role === 'customer') {
      updateCurrentUser({ favorite_food_ids: newIds });
    }
  };

  const persistRestaurants = (newRestIds: string[]) => {
    setFavoriteRestaurantIds(newRestIds);
    if (typeof window !== 'undefined') {
      try {
        if (currentUser && currentUser.role === 'customer') {
          const userRestKey = getUserRestFavoritesStorageKey(currentUser.phone || currentUser.id);
          localStorage.setItem(userRestKey, JSON.stringify(newRestIds));
        } else {
          sessionStorage.setItem(GUEST_SESSION_REST_FAV_KEY, JSON.stringify(newRestIds));
        }
        localStorage.setItem('pengufood_favorite_restaurants_v1', JSON.stringify(newRestIds));
      } catch {
        // ignore
      }
    }
  };

  const toggleFavorite = (foodId: string): boolean => {
    if (!isCustomerLoggedIn) {
      showToast(
        lang === 'bn'
          ? 'পছন্দের তালিকায় রাখতে প্রথমে অ্যাকাউন্ট তৈরি করুন!'
          : 'Please create an account to save favorites!',
        '',
        'remove'
      );
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return false;
    }

    const allFoods = Store.getFoods();
    const food = allFoods.find((f) => f.id === foodId);
    const foodName = food ? (lang === 'bn' ? food.name_bn : food.name) : '';

    if (favoriteIds.includes(foodId)) {
      const updated = favoriteIds.filter((id) => id !== foodId);
      persistFoods(updated);
      showToast(t('favorites.removed_toast'), foodName, 'remove');
      return false;
    } else {
      const updated = [foodId, ...favoriteIds];
      persistFoods(updated);
      showToast(t('favorites.added_toast'), foodName, 'add');
      return true;
    }
  };

  const removeFavorite = (foodId: string) => {
    const allFoods = Store.getFoods();
    const food = allFoods.find((f) => f.id === foodId);
    const foodName = food ? (lang === 'bn' ? food.name_bn : food.name) : '';

    const updated = favoriteIds.filter((id) => id !== foodId);
    persistFoods(updated);
    showToast(t('favorites.removed_toast'), foodName, 'remove');
  };

  const clearFavorites = () => {
    persistFoods([]);
    persistRestaurants([]);
  };

  const isFavorite = (foodId: string): boolean => {
    return favoriteIds.includes(foodId);
  };

  const toggleRestaurantFavorite = (restaurantId: string): boolean => {
    if (!isCustomerLoggedIn) {
      showToast(
        lang === 'bn'
          ? 'রেস্তোরাঁ ফেভারিট করতে প্রথমে অ্যাকাউন্ট তৈরি করুন!'
          : 'Please create an account to favorite restaurants!',
        '',
        'remove'
      );
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return false;
    }

    const allRests = Store.getRestaurants();
    const rest = allRests.find((r) => r.id === restaurantId);
    const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';

    let next: string[];
    if (favoriteRestaurantIds.includes(restaurantId)) {
      next = favoriteRestaurantIds.filter((id) => id !== restaurantId);
      persistRestaurants(next);
      showToast(lang === 'bn' ? 'রেস্তোরাঁ ফেভারিট থেকে সরানো হয়েছে' : 'Restaurant removed from favorites', restName, 'remove');
      return false;
    } else {
      next = [restaurantId, ...favoriteRestaurantIds];
      persistRestaurants(next);
      showToast(lang === 'bn' ? 'রেস্তোরাঁ ফেভারিট করা হয়েছে!' : 'Restaurant added to favorites!', restName, 'add');
      return true;
    }
  };

  const removeRestaurantFavorite = (restaurantId: string) => {
    const next = favoriteRestaurantIds.filter((id) => id !== restaurantId);
    persistRestaurants(next);
  };

  const isRestaurantFavorite = (restaurantId: string): boolean => {
    return favoriteRestaurantIds.includes(restaurantId);
  };

  const dismissToast = () => {
    setToast(null);
  };

  // Derive full food objects for all favorited IDs
  const favoriteFoods = useMemo(() => {
    const allFoods = Store.getFoods();
    return favoriteIds
      .map((id) => allFoods.find((f) => f.id === id))
      .filter((f): f is Food => f !== undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favoriteIds, refreshTrigger]);

  // Derive full restaurant objects for all favorited IDs
  const favoriteRestaurants = useMemo(() => {
    const allRests = Store.getRestaurants();
    return favoriteRestaurantIds
      .map((id) => allRests.find((r) => r.id === id))
      .filter((r): r is Restaurant => r !== undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favoriteRestaurantIds, refreshTrigger]);

  const favoriteCount = favoriteFoods.length + favoriteRestaurants.length;

  return (
    <FavoritesContext.Provider
      value={{
        favoriteIds,
        favoriteFoods,
        favoriteRestaurantIds,
        favoriteRestaurants,
        favoriteCount,
        isFavorite,
        toggleFavorite,
        removeFavorite,
        clearFavorites,
        isRestaurantFavorite,
        toggleRestaurantFavorite,
        removeRestaurantFavorite,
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
