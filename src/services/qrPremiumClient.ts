import {
  Category,
  Food,
  KitchenOrderEvent,
  KitchenPreparationStatus,
  QrOrder,
  QrPremiumPlanId,
  QrPremiumPlanSpec,
  QrSubscription,
  QrSubscriptionAuditLog,
  QrSubscriptionPayment,
  Restaurant,
  RestaurantStaffMember,
  RestaurantStaffRole,
  RestaurantTable,
} from '../types';
import { safeResponseJson } from '../utils/safeFetch';
import { resilientFetch } from './apiBase';

export function getPublicQrCustomerOrigin(): string {
  if (typeof window === 'undefined') return 'https://www.pengufood.com';
  const host = window.location.hostname.toLowerCase();
  if (host === 'pengufood.com' || host.endsWith('.pengufood.com')) {
    return 'https://www.pengufood.com';
  }
  return window.location.origin;
}

export function buildTableQrUrl(token: string): string {
  return `${getPublicQrCustomerOrigin()}/qr/${encodeURIComponent(token)}`;
}

export function buildRestaurantMenuQrUrl(
  restaurantId: string,
  tableLabel?: string
): string {
  const base = `${getPublicQrCustomerOrigin()}/qr/${encodeURIComponent(restaurantId.trim())}`;
  const cleanTable = tableLabel?.trim();
  if (!cleanTable) return base;
  return `${base}?table=${encodeURIComponent(cleanTable)}`;
}

export interface RestaurantQrBundleResponse {
  success: boolean;
  config: {
    planName: 'QR Premium';
    priceBdt: number;
    durationDays: number;
    plans?: QrPremiumPlanSpec[];
    paymentMethod: 'zinipay' | 'bkash';
    pengufoodBkashNumber: string;
    qrCommissionRate: number;
    qrDeliveryCharge: number;
  };
  nationwideQrEnabled: boolean;
  subscription: QrSubscription;
  daysRemaining: number | null;
  expiryReminderBanner: string | null;
  subscriptionPayments: QrSubscriptionPayment[];
  tables: RestaurantTable[];
  qrOrders: QrOrder[];
  kitchenEvents: KitchenOrderEvent[];
  staff: RestaurantStaffMember[];
  auditLogs: QrSubscriptionAuditLog[];
}

export interface ResolveQrScanResponse {
  valid: boolean;
  reason?:
    | 'invalid_token'
    | 'table_inactive'
    | 'subscription_expired'
    | 'nationwide_disabled';
  messageBn?: string;
  messageEn?: string;
  restaurantId?: string;
  table?: RestaurantTable;
  subscription?: QrSubscription;
  restaurant?: Restaurant | null;
  foods?: Food[];
  categories?: Category[];
  recentOrders: QrOrder[];
}

export interface AdminQrPremiumOverviewResponse {
  success: boolean;
  config: {
    planName: 'QR Premium';
    priceBdt: number;
    durationDays: number;
    plans?: QrPremiumPlanSpec[];
    paymentMethod: 'zinipay' | 'bkash';
    pengufoodBkashNumber: string;
    qrCommissionRate: number;
    qrDeliveryCharge: number;
  };
  nationwideQrEnabled: boolean;
  subscriptions: QrSubscription[];
  subscriptionPayments: QrSubscriptionPayment[];
  qrOrders: QrOrder[];
  tables: RestaurantTable[];
  auditLogs: QrSubscriptionAuditLog[];
}

function dispatchQrSyncEvent(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pengufood:qr-updated'));
  }
}

export const QrPremiumClient = {
  async fetchRestaurantBundle(
    restaurantId: string,
    restaurantName?: string
  ): Promise<RestaurantQrBundleResponse | null> {
    try {
      const qs = restaurantName ? `?name=${encodeURIComponent(restaurantName)}` : '';
      const res = await resilientFetch(
        `/api/qr/restaurant/${encodeURIComponent(restaurantId)}${qs}`
      );
      if (!res.ok) return null;
      return (await safeResponseJson<RestaurantQrBundleResponse>(res)).data;
    } catch {
      return null;
    }
  },

  async resolveToken(token: string, tableLabel?: string): Promise<ResolveQrScanResponse> {
    try {
      const qs = tableLabel?.trim()
        ? `?table=${encodeURIComponent(tableLabel.trim())}`
        : '';
      const res = await resilientFetch(`/api/qr/resolve/${encodeURIComponent(token)}${qs}`);
      const { data } = await safeResponseJson<ResolveQrScanResponse>(res);
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      valid: false,
      reason: 'invalid_token',
      messageBn: 'সার্ভারের সাথে সংযোগ করা যায়নি।',
      messageEn: 'Failed to connect to server.',
      recentOrders: [],
    };
  },

  async createSubscriptionZiniPaySession(params: {
    restaurantId: string;
    restaurantName: string;
    restaurantPhone?: string;
    district?: string;
    upazila?: string;
    planId: QrPremiumPlanId;
  }): Promise<{
    success: boolean;
    mode?: string;
    messageBn: string;
    messageEn: string;
    invoiceId?: string;
    paymentUrl?: string;
    payment?: QrSubscriptionPayment;
    subscription?: QrSubscription;
  }> {
    try {
      const res = await resilientFetch('/api/qr/subscription/zinipay/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।',
      messageEn: 'Failed to connect to ZiniPay server.',
    };
  },

  async verifySubscriptionZiniPayPayment(params: {
    invoiceId?: string;
    paymentId?: string;
    restaurantId?: string;
  }): Promise<{
    success: boolean;
    paid: boolean;
    status: 'paid' | 'pending' | 'failed';
    messageBn: string;
    messageEn: string;
    payment?: QrSubscriptionPayment;
    subscription?: QrSubscription;
  }> {
    try {
      const res = await resilientFetch('/api/qr/subscription/zinipay/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      paid: false,
      status: 'pending',
      messageBn: 'ভেরিফিকেশন সম্পন্ন করা যায়নি।',
      messageEn: 'Could not verify payment right now.',
    };
  },

  async submitSubscriptionPayment(params: {
    restaurantId: string;
    restaurantName: string;
    restaurantPhone?: string;
    district?: string;
    upazila?: string;
    planId?: QrPremiumPlanId;
    senderNumber: string;
    transactionId: string;
    amount: number;
    paymentDatetime?: string;
  }): Promise<{
    success: boolean;
    duplicateBlocked?: boolean;
    messageBn: string;
    messageEn: string;
    payment?: QrSubscriptionPayment;
    subscription?: QrSubscription;
  }> {
    try {
      const res = await resilientFetch('/api/qr/subscription/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'সার্ভারের সাথে সংযোগ করা যায়নি।',
      messageEn: 'Failed to connect to server.',
    };
  },

  async manageTable(params: {
    restaurantId: string;
    action: 'add' | 'edit' | 'delete' | 'regenerate_qr' | 'toggle_status';
    tableId?: string;
    tableNumber?: string;
    capacity?: number;
  }): Promise<{
    success: boolean;
    messageBn: string;
    messageEn: string;
    tables: RestaurantTable[];
  }> {
    try {
      const res = await resilientFetch('/api/qr/tables/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'টেবিল আপডেট করা যায়নি। সার্ভার সংযোগ পরীক্ষা করুন।',
      messageEn: 'Failed to update table. Please check server connection.',
      tables: [],
    };
  },

  async createCustomerOrder(params: {
    restaurantId: string;
    restaurantName: string;
    qrToken?: string;
    tableId?: string;
    tableNumber?: string;
    orderType: 'dine_in' | 'takeaway';
    customerName?: string;
    customerPhone?: string;
    specialInstructions?: string;
    paymentMethod: 'cash_at_counter' | 'bkash_online';
    bkashSenderNumber?: string;
    bkashTrxId?: string;
    items: Array<{
      food_id: string;
      food_name: string;
      food_name_bn: string;
      unit_price: number;
      quantity: number;
      image_url?: string;
      special_note?: string;
    }>;
  }): Promise<{
    success: boolean;
    messageBn: string;
    messageEn: string;
    order?: QrOrder;
  }> {
    try {
      const res = await resilientFetch('/api/qr/orders/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'অর্ডার জমা দেওয়া যায়নি।',
      messageEn: 'Failed to submit order.',
    };
  },

  async confirmCashAtCounter(params: {
    orderId: string;
    restaurantId: string;
    actorRole: RestaurantStaffRole;
    actorName: string;
  }): Promise<{
    success: boolean;
    messageBn: string;
    messageEn: string;
    order?: QrOrder;
  }> {
    try {
      const res = await resilientFetch('/api/qr/orders/confirm-cash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'ক্যাশ নিশ্চিত করা যায়নি।',
      messageEn: 'Failed to confirm cash payment.',
    };
  },

  async updatePreparationStatus(params: {
    orderId: string;
    restaurantId: string;
    newStatus: KitchenPreparationStatus;
    actorRole: RestaurantStaffRole;
    actorName: string;
  }): Promise<{
    success: boolean;
    messageBn: string;
    messageEn: string;
    order?: QrOrder;
  }> {
    try {
      const res = await resilientFetch('/api/qr/orders/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'স্ট্যাটাস আপডেট করা যায়নি।',
      messageEn: 'Failed to update status.',
    };
  },

  async manageStaff(params: {
    restaurantId: string;
    actorRole: RestaurantStaffRole;
    action: 'add' | 'delete' | 'toggle_active';
    staffId?: string;
    name?: string;
    phone?: string;
    pinCode?: string;
    role?: RestaurantStaffRole;
    canManageTables?: boolean;
  }): Promise<{
    success: boolean;
    messageBn: string;
    messageEn: string;
    staff: RestaurantStaffMember[];
  }> {
    try {
      const res = await resilientFetch('/api/qr/staff/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'স্টাফ তথ্য আপডেট করা যায়নি।',
      messageEn: 'Failed to update staff.',
      staff: [],
    };
  },

  async fetchAdminOverview(): Promise<AdminQrPremiumOverviewResponse | null> {
    try {
      const res = await resilientFetch('/api/qr/admin/overview');
      if (!res.ok) return null;
      return (await safeResponseJson<AdminQrPremiumOverviewResponse>(res)).data;
    } catch {
      return null;
    }
  },

  async adminReviewPayment(params: {
    paymentId: string;
    action: 'approve' | 'reject';
    adminActor?: string;
    rejectionReason?: string;
  }) {
    try {
      const res = await resilientFetch('/api/qr/admin/review-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      return data || { success: false, messageBn: 'সার্ভার ত্রুটি', messageEn: 'Server error' };
    } catch {
      return { success: false, messageBn: 'সার্ভার ত্রুটি', messageEn: 'Server error' };
    }
  },

  async adminVerifySubscriptionPayment(params: {
    paymentId?: string;
    invoiceId?: string;
    restaurantId?: string;
    adminActor?: string;
  }): Promise<{
    success: boolean;
    paid?: boolean;
    status?: string;
    messageBn: string;
    messageEn: string;
    payment?: QrSubscriptionPayment;
    subscription?: QrSubscription;
  }> {
    try {
      const res = await resilientFetch('/api/qr/admin/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      if (data) return data;
    } catch {
      // fall through
    }
    return {
      success: false,
      messageBn: 'ZiniPay ভেরিফিকেশন সম্পন্ন করা যায়নি।',
      messageEn: 'Could not verify ZiniPay payment.',
    };
  },

  async adminManageSubscription(params: {
    restaurantId: string;
    restaurantName: string;
    action:
      | 'activate'
      | 'activate_1m'
      | 'activate_6m'
      | 'activate_1y'
      | 'deactivate'
      | 'expire_now'
      | 'extend_30_days';
    adminActor?: string;
  }) {
    try {
      const res = await resilientFetch('/api/qr/admin/manage-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      return data || { success: false, messageBn: 'সার্ভার ত্রুটি', messageEn: 'Server error' };
    } catch {
      return { success: false, messageBn: 'সার্ভার ত্রুটি', messageEn: 'Server error' };
    }
  },

  async adminToggleNationwide(enabled: boolean, adminActor = 'PenguFood Admin') {
    try {
      const res = await resilientFetch('/api/qr/admin/nationwide-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, adminActor }),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      return data || { success: false };
    } catch {
      return { success: false };
    }
  },

  async adminSendExpiryReminder(restaurantId: string, adminActor = 'PenguFood Admin') {
    try {
      const res = await resilientFetch('/api/qr/admin/send-reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantId, adminActor }),
      });
      const { data } = await safeResponseJson<any>(res);
      dispatchQrSyncEvent();
      return data || { success: false };
    } catch {
      return { success: false };
    }
  },
};
