import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DeliveryArea,
  MATHBARIA_DELIVERY_AREAS,
  Store,
  subscribeToStore,
} from '../services/store';
import { CartItem, Food, PromoCode } from '../types';

interface CartContextType {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  grandTotal: number;
  selectedArea: DeliveryArea;
  setSelectedArea: (area: DeliveryArea) => void;
  vehiclePreference: 'bike' | 'cycle';
  setVehiclePreference: (v: 'bike' | 'cycle') => void;
  appliedPromo: PromoCode | null;
  promoMessage: string;
  applyPromoCode: (code: string) => boolean;
  removePromoCode: () => void;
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

  const [selectedArea, setSelectedArea] = useState<DeliveryArea>(MATHBARIA_DELIVERY_AREAS[0]);
  const [vehiclePreference, setVehiclePreference] = useState<'bike' | 'cycle'>('bike');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoMessage, setPromoMessage] = useState('');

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
  };

  const getItemQuantity = (foodId: string): number => {
    const item = items.find((i) => i.food.id === foodId);
    return item ? item.quantity : 0;
  };

  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = items.reduce((acc, item) => acc + item.food.price * item.quantity, 0);

  // Dynamic delivery charge calculated strictly from active admin delivery settings & vehicle choice
  const deliveryTiers = Store.getDeliverySettings();
  const activeTier = deliveryTiers.find((t) => t.id === selectedArea.tierId && t.is_active);
  const baseDeliveryFee = activeTier
    ? vehiclePreference === 'cycle'
      ? activeTier.cycle_fee ?? Math.max(20, activeTier.delivery_fee - 10)
      : activeTier.bike_fee ?? activeTier.delivery_fee
    : 40;
  const deliveryFee = items.length === 0 ? 0 : baseDeliveryFee;

  // Calculate active promo discount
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

  const grandTotal = Math.max(0, subtotal + deliveryFee - discountAmount);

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

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        deliveryFee,
        discountAmount,
        grandTotal,
        selectedArea,
        setSelectedArea,
        vehiclePreference,
        setVehiclePreference,
        appliedPromo,
        promoMessage,
        applyPromoCode,
        removePromoCode,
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
