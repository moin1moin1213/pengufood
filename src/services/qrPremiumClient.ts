import {
  KitchenOrderEvent,
  KitchenPreparationStatus,
  QrOrder,
  QrSubscription,
  QrSubscriptionAuditLog,
  QrSubscriptionPayment,
  RestaurantStaffMember,
  RestaurantStaffRole,
  RestaurantTable,
} from '../types';

export interface RestaurantQrBundleResponse {
  success: boolean;
  config: {
    planName: 'QR Premium';
    priceBdt: number;
    durationDays: number;
    paymentMethod: 'bkash';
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
  recentOrders: QrOrder[];
}

export interface AdminQrPremiumOverviewResponse {
  success: boolean;
  config: {
    planName: 'QR Premium';
    priceBdt: number;
    durationDays: number;
    paymentMethod: 'bkash';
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
      const res = await fetch(
        `/api/qr/restaurant/${encodeURIComponent(restaurantId)}${qs}`
      );
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  async resolveToken(token: string): Promise<ResolveQrScanResponse> {
    try {
      const res = await fetch(`/api/qr/resolve/${encodeURIComponent(token)}`);
      return await res.json();
    } catch {
      return {
        valid: false,
        reason: 'invalid_token',
        messageBn: 'সার্ভারের সাথে সংযোগ করা যায়নি।',
        messageEn: 'Failed to connect to server.',
        recentOrders: [],
      };
    }
  },

  async submitSubscriptionPayment(params: {
    restaurantId: string;
    restaurantName: string;
    restaurantPhone?: string;
    district?: string;
    upazila?: string;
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
    const res = await fetch('/api/qr/subscription/pay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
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
    const res = await fetch('/api/qr/tables/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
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
    const res = await fetch('/api/qr/orders/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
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
    const res = await fetch('/api/qr/orders/confirm-cash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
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
    const res = await fetch('/api/qr/orders/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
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
    const res = await fetch('/api/qr/staff/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
  },

  async fetchAdminOverview(): Promise<AdminQrPremiumOverviewResponse | null> {
    try {
      const res = await fetch('/api/qr/admin/overview');
      if (!res.ok) return null;
      return await res.json();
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
    const res = await fetch('/api/qr/admin/review-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
  },

  async adminManageSubscription(params: {
    restaurantId: string;
    restaurantName: string;
    action: 'activate' | 'deactivate' | 'expire_now' | 'extend_30_days';
    adminActor?: string;
  }) {
    const res = await fetch('/api/qr/admin/manage-subscription', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
  },

  async adminToggleNationwide(enabled: boolean, adminActor = 'PenguFood Admin') {
    const res = await fetch('/api/qr/admin/nationwide-toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled, adminActor }),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
  },

  async adminSendExpiryReminder(restaurantId: string, adminActor = 'PenguFood Admin') {
    const res = await fetch('/api/qr/admin/send-reminder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restaurantId, adminActor }),
    });
    const data = await res.json();
    dispatchQrSyncEvent();
    return data;
  },
};
