import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_SERVICE_CITIES,
  DeliveryArea,
  MATHBARIA_DELIVERY_AREAS,
  Store,
  subscribeToStore,
} from '../services/store';
import { CartItem, Food, PromoCode, ServiceCity } from '../types';

interface CartContextType {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  appliedTokens: number;
  tokenDiscount: number;
  grandTotal: number;
  selectedCity: ServiceCity;
  setSelectedCity: (city: ServiceCity) => void;
  activeCities: ServiceCity[];
  availableAreas: DeliveryArea[];
  selectedArea: DeliveryArea;
  setSelectedArea: (area: DeliveryArea) => void;
  vehiclePreference: 'bike' | 'cycle';
  setVehiclePreference: (v: 'bike' | 'cycle') => void;
  appliedPromo: PromoCode | null;
  promoMessage: string;
  applyPromoCode: (code: string) => boolean;
  removePromoCode: () => void;
  applyTokens: (tokens: number) => void;
  addToCart: (
    food: Food,
    quantity?: number,
    portionSize?: string,
    specialNote?: string
  ) => void;
  removeFromCart: (foodId: string) => void;
  updateQuantity: (foodId: string, quantity: number) => void;
  clearCart: () => void;
  getItemQuantity: (foodId: string) => number;
}

const CART_STORAGE_KEY = 'pengufood_cart_v1';
const SELECTED_CITY_STORAGE_KEY = 'pengufood_selected_city_v1';
const SELECTED_AREA_STORAGE_KEY = 'pengufood_selected_area_v1';

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const [items, setItems] = useState<CartItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // fallback
      }
    }
    return [];
  });

  const activeCities = Store.getActiveCities();

  const [selectedCity, setSelectedCityState] = useState<ServiceCity>(() => {
    const cities = Store.getActiveCities();
    if (typeof window !== 'undefined') {
      const savedId = localStorage.getItem(SELECTED_CITY_STORAGE_KEY);
      if (savedId) {
        const found = cities.find((c) => c.id === savedId);
        if (found) return found;
      }
    }
    return cities[0] || DEFAULT_SERVICE_CITIES[0];
  });

  const availableAreas = Store.getDeliveryAreas(selectedCity.id);

  const [selectedArea, setSelectedAreaState] = useState<DeliveryArea>(() => {
    const areas = Store.getDeliveryAreas(selectedCity.id);
    if (typeof window !== 'undefined') {
      const savedAreaId = localStorage.getItem(SELECTED_AREA_STORAGE_KEY);
      if (savedAreaId) {
        const found = areas.find((a) => a.id === savedAreaId);
        if (found) return found;
      }
    }
    return areas[0] || MATHBARIA_DELIVERY_AREAS[0];
  });

  const setSelectedCity = (city: ServiceCity) => {
    setSelectedCityState(city);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SELECTED_CITY_STORAGE_KEY, city.id);
      } catch {
        // ignore
      }
    }
    const nextAreas = Store.getDeliveryAreas(city.id);
    if (nextAreas.length > 0) {
      setSelectedAreaState(nextAreas[0]);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SELECTED_AREA_STORAGE_KEY, nextAreas[0].id);
        } catch {
          // ignore
        }
      }
    }
  };

  const setSelectedArea = (area: DeliveryArea) => {
    setSelectedAreaState(area);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SELECTED_AREA_STORAGE_KEY, area.id);
      } catch {
        // ignore
      }
    }
  };

  const [vehiclePreference, setVehiclePreference] = useState<'bike' | 'cycle'>('bike');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoMessage, setPromoMessage] = useState('');
  const [appliedTokens, setAppliedTokens] = useState<number>(0);
  const tokenDiscount = Store.calculateTokenDiscount(appliedTokens); // 10 tokens = 2 BDT, 100 tokens = 20 BDT

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
      } catch (e) {
        console.error('Failed to save cart', e);
      }
    }
  }, [items]);

  const addToCart = (
    food: Food,
    quantity = 1,
    portionSize?: string,
    specialNote?: string
  ) => {
    if (!food.is_available) return;
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.food.id === food.id);
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + quantity,
          portion_size: portionSize || next[existingIdx].portion_size,
          special_note: specialNote || next[existingIdx].special_note,
        };
        return next;
      }
      return [
        ...prev,
        {
          food,
          quantity,
          portion_size: portionSize,
          special_note: specialNote,
        },
      ];
    });
  };

  const removeFromCart = (foodId: string) => {
    setItems((prev) => prev.filter((i) => i.food.id !== foodId));
  };

  const updateQuantity = (foodId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(foodId);
      return;
    }
    setItems((prev) => prev.map((i) => (i.food.id === foodId ? { ...i, quantity } : i)));
  };

  const clearCart = () => {
    setItems([]);
    setAppliedPromo(null);
    setPromoMessage('');
    setAppliedTokens(0);
  };

  const getItemQuantity = (foodId: string): number => {
    const item = items.find((i) => i.food.id === foodId);
    return item ? item.quantity : 0;
  };

  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = items.reduce((acc, item) => {
    const rest = Store.getRestaurantById(item.food.restaurant_id);
    const effDisc =
      item.food.discount_percent && item.food.discount_percent > 0
        ? item.food.discount_percent
        : rest?.discount_percent && rest.discount_percent > 0
        ? rest.discount_percent
        : 0;
    const bp =
      item.food.original_price && item.food.original_price > item.food.price
        ? item.food.original_price
        : effDisc > 0 && !item.food.original_price
        ? Math.round(item.food.price / (1 - effDisc / 100))
        : item.food.price;
    const dp =
      effDisc > 0 && bp > item.food.price
        ? item.food.price
        : effDisc > 0
        ? Math.max(1, Math.round((bp * (100 - effDisc)) / 100))
        : item.food.price;
    return acc + dp * item.quantity;
  }, 0);

  const deliveryTiers = Store.getDeliverySettings();
  const activeTier = deliveryTiers.find((t) => t.id === selectedArea.tierId && t.is_active);
  const baseDeliveryFee = activeTier
    ? vehiclePreference === 'cycle'
      ? activeTier.cycle_fee ?? Math.max(20, activeTier.delivery_fee - 10)
      : activeTier.bike_fee ?? activeTier.delivery_fee
    : 40;
  const deliveryFee = items.length === 0 ? 0 : baseDeliveryFee;

  let discountAmount = 0;
  if (appliedPromo && subtotal >= appliedPromo.min_order) {
    if (appliedPromo.discount_type === 'percentage') {
      discountAmount = Math.round((subtotal * appliedPromo.discount_value) / 100);
    } else if (appliedPromo.discount_type === 'fixed') {
      discountAmount = Math.min(subtotal, appliedPromo.discount_value);
    } else if (appliedPromo.discount_type === 'free_delivery') {
      discountAmount = deliveryFee;
    }
  }

  const grandTotal = Math.max(0, subtotal + deliveryFee - discountAmount - tokenDiscount);

  const applyPromoCode = (code: string): boolean => {
    const res = Store.validatePromoCode(code, subtotal, deliveryFee);
    setPromoMessage(res.messageBn);
    if (res.valid && res.promo) {
      setAppliedPromo(res.promo);
      return true;
    }
    setAppliedPromo(null);
    return false;
  };

  const removePromoCode = () => {
    setAppliedPromo(null);
    setPromoMessage('');
  };

  const applyTokens = (tokens: number) => {
    setAppliedTokens(Math.max(0, tokens));
  };

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        deliveryFee,
        discountAmount,
        appliedTokens,
        tokenDiscount,
        grandTotal,
        selectedCity,
        setSelectedCity,
        activeCities,
        availableAreas,
        selectedArea,
        setSelectedArea,
        vehiclePreference,
        setVehiclePreference,
        appliedPromo,
        promoMessage,
        applyPromoCode,
        removePromoCode,
        applyTokens,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        getItemQuantity,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextType {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
