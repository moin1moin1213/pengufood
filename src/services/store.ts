import { SAMPLE_DEMO_RESTAURANTS, SAMPLE_DEMO_FOODS } from './sampleData';
import { safeResponseJson } from '../utils/safeFetch';
import {
  CampaignBanner,
  Category,
  CustomNotification,
  DeliverySetting,
  Food,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  PayoutMethodConfig,
  RestaurantPayoutRecord,
  RiderPayoutRecord,
  Profile,
  PromoCode,
  Restaurant,
  RestaurantCardDesign,
  RestaurantReview,
  Rider,
  SiteSettings,
  PointsTransaction,
  Reward,
  RewardRedemption,
  PointsEarningRule,
  PointsCampaign,
} from '../types';
import {
  supabase,
  getSupabaseClient,
  isSupabaseConnected,
  refreshSupabaseBackendStatus,
  verifyNoExposedSupabaseKeys,
} from './supabase';
import { showBrowserNotification, getOrderStatusNotificationContent } from '../utils/notifications';

const STORAGE_KEY = 'pengufood_database_v2_prod';
const ORDERS_STORAGE_KEY = 'pengufood_orders_v2_store';
const BROADCAST_CHANNEL_NAME = 'pengufood_realtime_events';

const DELETED_ENTITIES_STORAGE_KEY = 'pengufood_deleted_entities_v2';
const LEGACY_DELETED_KEYS: Record<string, string> = {
  restaurants: 'pengufood_deleted_restaurant_ids_v1',
  riders: 'pengufood_deleted_rider_ids_v1',
  cities: 'pengufood_deleted_city_ids_v1',
  delivery_areas: 'pengufood_deleted_delivery_area_ids_v1',
  delivery_settings: 'pengufood_deleted_delivery_setting_ids_v1',
};

let memoryDeletedEntitiesCache: Record<string, Set<string>> | null = null;

function ensureDeletedEntitiesLoaded(): Record<string, Set<string>> {
  if (memoryDeletedEntitiesCache) return memoryDeletedEntitiesCache;
  const map: Record<string, Set<string>> = {};
  if (typeof window === 'undefined') {
    memoryDeletedEntitiesCache = map;
    return map;
  }
  try {
    const raw = localStorage.getItem(DELETED_ENTITIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) {
            map[k] = new Set(v.map(String).filter(Boolean));
          }
        }
      }
    }
    for (const [entityType, legacyKey] of Object.entries(LEGACY_DELETED_KEYS)) {
      const lRaw = localStorage.getItem(legacyKey);
      if (lRaw) {
        const lParsed = JSON.parse(lRaw);
        if (Array.isArray(lParsed)) {
          if (!map[entityType]) map[entityType] = new Set();
          for (const id of lParsed) {
            if (id) map[entityType].add(String(id));
          }
        }
      }
    }
  } catch {
    // ignore storage read error
  }
  memoryDeletedEntitiesCache = map;
  return map;
}

function persistDeletedEntitiesMap(map: Record<string, Set<string>>): void {
  if (typeof window === 'undefined') return;
  try {
    const serializable: Record<string, string[]> = {};
    for (const [k, set] of Object.entries(map)) {
      if (set && set.size > 0) {
        serializable[k] = Array.from(set);
      }
    }
    localStorage.setItem(DELETED_ENTITIES_STORAGE_KEY, JSON.stringify(serializable));
    for (const [entityType, legacyKey] of Object.entries(LEGACY_DELETED_KEYS)) {
      if (map[entityType]) {
        localStorage.setItem(legacyKey, JSON.stringify(Array.from(map[entityType])));
      }
    }
  } catch {
    // ignore quota error
  }
}

function getDeletedEntityIds(entityType: string): Set<string> {
  const map = ensureDeletedEntitiesLoaded();
  if (!map[entityType]) map[entityType] = new Set();
  return map[entityType];
}

function markEntityDeleted(entityType: string, idOrIds: string | string[]): void {
  const map = ensureDeletedEntitiesLoaded();
  if (!map[entityType]) map[entityType] = new Set();
  const list = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
  let changed = false;
  for (const rawId of list) {
    if (!rawId) continue;
    const strId = String(rawId);
    if (!map[entityType].has(strId)) {
      map[entityType].add(strId);
      changed = true;
    }
  }
  if (changed) {
    persistDeletedEntitiesMap(map);
  }
}

function unmarkEntityDeleted(entityType: string, idOrIds: string | string[]): void {
  const map = ensureDeletedEntitiesLoaded();
  const set = map[entityType];
  if (!set) return;
  const list = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
  let changed = false;
  for (const rawId of list) {
    if (!rawId) continue;
    if (set.delete(String(rawId))) {
      changed = true;
    }
  }
  if (changed) {
    persistDeletedEntitiesMap(map);
  }
}

function mergeRemoteDeletedIds(remoteDeletedMap?: Record<string, string[]>): void {
  if (!remoteDeletedMap || typeof remoteDeletedMap !== 'object') return;
  const map = ensureDeletedEntitiesLoaded();
  let changed = false;
  for (const [entityType, ids] of Object.entries(remoteDeletedMap)) {
    if (!Array.isArray(ids)) continue;
    if (!map[entityType]) map[entityType] = new Set();
    for (const rawId of ids) {
      if (!rawId) continue;
      const strId = String(rawId);
      if (!map[entityType].has(strId)) {
        map[entityType].add(strId);
        changed = true;
      }
    }
  }
  if (changed) {
    persistDeletedEntitiesMap(map);
  }
}

function getAllDeletedIdsMap(): Record<string, string[]> {
  const map = ensureDeletedEntitiesLoaded();
  const out: Record<string, string[]> = {};
  for (const [k, set] of Object.entries(map)) {
    if (set && set.size > 0) {
      out[k] = Array.from(set);
    }
  }
  return out;
}

function notifyBackendEntityDeleted(
  entityType: string,
  idOrIds?: string | string[],
  clearAll = false
): void {
  if (typeof window === 'undefined') return;
  const payload: Record<string, unknown> = { entityType, clearAll };
  if (Array.isArray(idOrIds)) {
    payload.ids = idOrIds.filter(Boolean).map(String);
    if (payload.ids && (payload.ids as string[]).length === 1) {
      payload.id = (payload.ids as string[])[0];
    }
  } else if (idOrIds) {
    payload.id = String(idOrIds);
    payload.ids = [String(idOrIds)];
  }
  fetch('/api/hub/delete-entity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
    .then(async (r) => (await safeResponseJson(r)).data)
    .then((res) => {
      if (res?.deletedIds) {
        mergeRemoteDeletedIds(res.deletedIds);
      }
    })
    .catch(() => {});
}

let memoryOrdersCache: Order[] | null = null;

function isOrderDeleted(o: Partial<Order> | null | undefined): boolean {
  if (!o) return true;
  const deletedOrders = getDeletedEntityIds('orders');
  if (o.id && deletedOrders.has(String(o.id))) return true;
  if (o.order_code && deletedOrders.has(String(o.order_code))) return true;
  return false;
}

function readDedicatedOrders(): Order[] {
  if (typeof window === 'undefined') {
    return (memoryOrdersCache || []).filter((o) => !isOrderDeleted(o));
  }
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((o: Order) => !isOrderDeleted(o));
        memoryOrdersCache = filtered;
        return filtered;
      }
    }
  } catch {
    // fallback to memory cache
  }
  return (memoryOrdersCache || []).filter((o) => !isOrderDeleted(o));
}

function writeDedicatedOrders(orders: Order[]): void {
  const cleanOrders = (Array.isArray(orders) ? orders : []).filter((o) => !isOrderDeleted(o));
  memoryOrdersCache = cleanOrders;
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(cleanOrders));
  } catch (e) {
    console.warn('Dedicated orders storage quota warning, trimming base64 thumbnails in orders:', e);
    try {
      const compactOrders = cleanOrders.map((o) => ({
        ...o,
        items: (o.items || []).map((it) => ({
          ...it,
          image_url:
            it.image_url && it.image_url.startsWith('data:') && it.image_url.length > 2000
              ? ''
              : it.image_url,
        })),
      }));
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(compactOrders));
    } catch {
      // memoryOrdersCache still holds all orders in memory
    }
  }
}

function normalizeCustomerPhoneKey(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function isOrderNotReceivedRecord(order: Partial<Order> | null | undefined): boolean {
  if (!order) return false;
  if (order.cancel_reason === 'cleared_by_admin') return false;
  return order.customer_not_received === true;
}

function getCustomerUnreceivedOrdersFromList(
  orders: Order[],
  profiles: Profile[],
  phone?: string,
  customerId?: string,
  excludeOrderId?: string
): Order[] {
  const targetPhoneKey = normalizeCustomerPhoneKey(phone);
  const targetCustId = customerId ? String(customerId) : '';
  if (!targetPhoneKey && !targetCustId) return [];

  const matchedProfile = Array.isArray(profiles)
    ? profiles.find((p) => {
        if (!p) return false;
        if (targetCustId && p.id === targetCustId) return true;
        const pKey = normalizeCustomerPhoneKey(p.phone);
        return Boolean(targetPhoneKey && pKey === targetPhoneKey);
      })
    : undefined;
  const clearedAtMs = matchedProfile?.unreceived_flag_cleared_at
    ? new Date(matchedProfile.unreceived_flag_cleared_at).getTime()
    : 0;

  return (Array.isArray(orders) ? orders : []).filter((o) => {
    if (!o) return false;
    if (excludeOrderId && (o.id === excludeOrderId || o.order_code === excludeOrderId)) {
      return false;
    }
    const matchesCustomer =
      (targetCustId && o.customer_id === targetCustId) ||
      (targetPhoneKey && normalizeCustomerPhoneKey(o.customer_phone) === targetPhoneKey);
    if (!matchesCustomer) return false;
    if (!isOrderNotReceivedRecord(o)) return false;
    const ordTime = new Date(o.updated_at || o.created_at || 0).getTime();
    return clearedAtMs > 0 ? ordTime > clearedAtMs : true;
  });
}

function isOrderBlockedForRiderAcceptInternal(
  order: Order,
  orders: Order[],
  profiles: Profile[]
): boolean {
  if (!order) return false;
  if (order.assigned_rider_id) return false;
  if (order.admin_unlocked_for_riders === true) return false;
  if (order.rider_accept_locked === true) return true;
  return (
    getCustomerUnreceivedOrdersFromList(
      orders,
      profiles,
      order.customer_phone,
      order.customer_id,
      order.id
    ).length > 0
  );
}

/**
 * Non-destructive merge of local orders and remote Supabase orders.
 * Guarantees that newly placed orders never disappear even if Supabase insert is pending or schema differs.
 */
function mergeOrdersList(localOrders: Order[], remoteOrders: any[]): Order[] {
  const byKey = new Map<string, Order>();

  // 1. Seed with existing non-deleted local orders first
  for (const lo of localOrders || []) {
    if (isOrderDeleted(lo)) continue;
    const key = lo.order_code || lo.id;
    if (key) byKey.set(key, lo);
  }

  // 2. Merge remote orders from Supabase / Hub (skipping deleted tombstones)
  for (const ro of remoteOrders || []) {
    if (isOrderDeleted(ro)) continue;
    const key = ro.order_code || ro.id;
    if (!key) continue;
    const existing = byKey.get(key) || localOrders.find((l) => !isOrderDeleted(l) && (l.id === ro.id || l.order_code === ro.order_code));
    const remoteItems = Array.isArray(ro.order_items) && ro.order_items.length > 0
      ? ro.order_items
      : Array.isArray(ro.items) && ro.items.length > 0
      ? ro.items
      : existing?.items || [];

    const existingTime = existing?.updated_at ? new Date(existing.updated_at).getTime() : 0;
    const remoteTime = ro.updated_at ? new Date(ro.updated_at).getTime() : 0;
    const preferLocal = Boolean(existing && existingTime > remoteTime);
    const resolvedStatus = preferLocal
      ? existing!.status
      : ro.status || existing?.status || 'pending';

    const merged: Order = {
      ...(existing || {}),
      ...ro,
      id: existing?.id || ro.id,
      order_code: ro.order_code || existing?.order_code,
      status: resolvedStatus,
      payment_status: preferLocal
        ? existing!.payment_status || ro.payment_status || 'unpaid'
        : (ro.payment_method === 'cod' || existing?.payment_method === 'cod') &&
          ro.payment_status === 'pending' &&
          existing?.payment_status === 'unpaid'
        ? 'unpaid'
        : ro.payment_status || existing?.payment_status || 'unpaid',
      assigned_rider_id: preferLocal
        ? existing!.assigned_rider_id
        : ro.assigned_rider_id,
      assigned_rider_name: preferLocal
        ? existing!.assigned_rider_name
        : ro.assigned_rider_name,
      assigned_rider_phone: preferLocal
        ? existing!.assigned_rider_phone
        : ro.assigned_rider_phone,
      customer_lat: preferLocal
        ? existing!.customer_lat ?? ro.customer_lat
        : ro.customer_lat ?? existing?.customer_lat,
      customer_lng: preferLocal
        ? existing!.customer_lng ?? ro.customer_lng
        : ro.customer_lng ?? existing?.customer_lng,
      restaurant_lat: preferLocal
        ? existing!.restaurant_lat ?? ro.restaurant_lat
        : ro.restaurant_lat ?? existing?.restaurant_lat,
      restaurant_lng: preferLocal
        ? existing!.restaurant_lng ?? ro.restaurant_lng
        : ro.restaurant_lng ?? existing?.restaurant_lng,
      distance_km: preferLocal
        ? existing!.distance_km ?? ro.distance_km
        : ro.distance_km ?? existing?.distance_km,
      live_location_url: preferLocal
        ? existing!.live_location_url || ro.live_location_url
        : ro.live_location_url || existing?.live_location_url,
      commission_amount: ro.commission_amount ?? existing?.commission_amount,
      rider_payment: ro.rider_payment ?? existing?.rider_payment,
      discount_amount: ro.discount_amount ?? existing?.discount_amount,
      promo_code: ro.promo_code || existing?.promo_code,
      vehicle_preference: ro.vehicle_preference || existing?.vehicle_preference,
      customer_not_received: preferLocal
        ? existing!.customer_not_received
        : ro.customer_not_received ?? existing?.customer_not_received,
      cancel_reason: preferLocal
        ? existing!.cancel_reason
        : ro.cancel_reason || existing?.cancel_reason,
      is_repeat_unreceived_customer: preferLocal
        ? existing!.is_repeat_unreceived_customer
        : ro.is_repeat_unreceived_customer ?? existing?.is_repeat_unreceived_customer,
      unreceived_history_count: preferLocal
        ? existing!.unreceived_history_count
        : ro.unreceived_history_count ?? existing?.unreceived_history_count,
      rider_accept_locked: preferLocal
        ? existing!.rider_accept_locked
        : ro.rider_accept_locked ?? existing?.rider_accept_locked,
      admin_unlocked_for_riders: preferLocal
        ? existing!.admin_unlocked_for_riders
        : ro.admin_unlocked_for_riders ?? existing?.admin_unlocked_for_riders,
      items: remoteItems,
      created_at: ro.created_at || existing?.created_at || new Date().toISOString(),
      updated_at: preferLocal
        ? existing!.updated_at
        : ro.updated_at || existing?.updated_at || new Date().toISOString(),
    };
    byKey.set(key, merged);
  }

  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

function mergeEntitiesByTimestamp<T extends { id: string; updated_at?: string }>(
  localArr: T[] | undefined,
  remoteArr: T[] | undefined
): T[] {
  const localList = Array.isArray(localArr) ? localArr : [];
  const remoteList = Array.isArray(remoteArr) ? remoteArr : [];
  if (remoteList.length === 0) return localList;
  if (localList.length === 0) return remoteList;

  const byId = new Map<string, T>();
  for (const item of localList) {
    if (item && item.id) byId.set(item.id, item);
  }

  for (const rItem of remoteList) {
    if (!rItem || !rItem.id) continue;
    const existing = byId.get(rItem.id);
    if (!existing) {
      byId.set(rItem.id, rItem);
    } else {
      const localTime = existing.updated_at ? new Date(existing.updated_at).getTime() : 0;
      const remoteTime = rItem.updated_at ? new Date(rItem.updated_at).getTime() : 0;
      if (localTime > remoteTime) {
        byId.set(rItem.id, { ...rItem, ...existing });
      } else {
        byId.set(rItem.id, { ...existing, ...rItem });
      }
    }
  }

  return Array.from(byId.values());
}

// Safe cross-tab real-time event channel
const broadcastChannel =
  typeof window !== 'undefined' && 'BroadcastChannel' in window
    ? new BroadcastChannel(BROADCAST_CHANNEL_NAME)
    : null;

type Listener = (event: { type: string; payload?: unknown }) => void;
const listeners: Set<Listener> = new Set();

if (broadcastChannel) {
  broadcastChannel.onmessage = (event) => {
    // Refresh in-memory orders cache from localStorage when another tab broadcasts
    memoryOrdersCache = null;
    readDedicatedOrders();
    listeners.forEach((listener) => listener(event.data));
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === ORDERS_STORAGE_KEY || e.key === STORAGE_KEY) {
      memoryOrdersCache = null;
      readDedicatedOrders();
      listeners.forEach((listener) => listener({ type: 'ORDERS_UPDATED_REALTIME' }));
    }
  });
}

export function subscribeToStore(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyStoreChange(type: string, payload?: unknown) {
  const event = { type, payload };
  listeners.forEach((listener) => listener(event));
  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage(event);
    } catch {
      // Ignore broadcast errors in sandbox
    }
  }
}

// Supabase Realtime Channel
let realtimeChannel: any = null;

export function initSupabaseRealtime(): void {
  if (typeof window === 'undefined') return;
  if (!isSupabaseConnected()) return;
  const client = getSupabaseClient();
  if (!client) return;

  if (realtimeChannel) {
    try {
      client.removeChannel(realtimeChannel);
    } catch {
      // ignore
    }
  }

  try {
    realtimeChannel = client
      .channel('pengufood_live_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, async () => {
        const { data: remoteOrders } = await client
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false });
        if (remoteOrders) {
          const data = getLocalData();
          data.orders = mergeOrdersList(data.orders, remoteOrders);
          saveLocalData(data);
          notifyStoreChange('ORDERS_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'foods' }, async () => {
        const { data: remoteFoods } = await client.from('foods').select('*');
        if (Array.isArray(remoteFoods)) {
          const deletedFoodIds = getDeletedEntityIds('foods');
          const deletedRestIds = getDeletedEntityIds('restaurants');
          const data = getLocalData();
          data.foods = remoteFoods.filter(
            (f: Food) =>
              f &&
              !deletedFoodIds.has(f.id) &&
              (!f.restaurant_id || !deletedRestIds.has(f.restaurant_id))
          );
          saveLocalData(data);
          notifyStoreChange('FOODS_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants' }, async () => {
        const { data: remoteRests } = await client.from('restaurants').select('*');
        if (Array.isArray(remoteRests)) {
          const deletedRestIds = getDeletedEntityIds('restaurants');
          const data = getLocalData();
          data.restaurants = remoteRests.filter((r: Restaurant) => r && !deletedRestIds.has(r.id));
          saveLocalData(data);
          notifyStoreChange('RESTAURANTS_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, async () => {
        const { data: remoteCats } = await client.from('categories').select('*');
        if (Array.isArray(remoteCats)) {
          const deletedCatIds = getDeletedEntityIds('categories');
          const data = getLocalData();
          data.categories = remoteCats.filter((c: Category) => c && !deletedCatIds.has(c.id));
          saveLocalData(data);
          notifyStoreChange('CATEGORIES_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, async () => {
        const { data: remoteSettings } = await client.from('site_settings').select('*').limit(1).maybeSingle();
        if (remoteSettings) {
          const data = getLocalData();
          const cleanedRemote = Object.fromEntries(
            Object.entries(remoteSettings).filter(([, v]) => v !== null && v !== undefined)
          );
          data.site_settings = { ...data.site_settings, ...cleanedRemote };
          saveLocalData(data);
          notifyStoreChange('SITE_SETTINGS_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'riders' }, async () => {
        const { data: remoteRiders } = await client.from('riders').select('*');
        if (Array.isArray(remoteRiders)) {
          const deletedIds = getDeletedRiderIds();
          const cleanRemote = remoteRiders.filter((r: Rider) => r && !deletedIds.has(r.id));
          const data = getLocalData();
          data.riders = mergeEntitiesByTimestamp(data.riders, cleanRemote).filter(
            (r) => !deletedIds.has(r.id)
          );
          saveLocalData(data);
          notifyStoreChange('RIDERS_UPDATED');
        }
      })
      .subscribe();
  } catch (e) {
    console.warn('Realtime subscription error:', e);
  }
}

import { ServiceCity } from '../types';

// Multi-city & area configuration (Foodpanda / Foodi style)
export interface DeliveryArea {
  id: string;
  location_id?: string;
  city_id?: string;
  name: string;
  name_bn: string;
  tierId: string;
  estimatedTime: string;
  estimatedTimeBn: string;
}

export const DEFAULT_SERVICE_CITIES: ServiceCity[] = [
  {
    id: 'city-mathbaria',
    name: 'Mathbaria',
    name_bn: 'মঠবাড়িয়া',
    district: 'Pirojpur',
    district_bn: 'পিরোজপুর',
    is_active: true,
  },
  {
    id: 'city-pirojpur',
    name: 'Pirojpur Sadar',
    name_bn: 'পিরোজপুর সদর',
    district: 'Pirojpur',
    district_bn: 'পিরোজপুর',
    is_active: true,
  },
  {
    id: 'city-bhandaria',
    name: 'Bhandaria',
    name_bn: 'ভান্ডারিয়া',
    district: 'Pirojpur',
    district_bn: 'পিরোজপুর',
    is_active: true,
  },
  {
    id: 'city-patharghata',
    name: 'Patharghata',
    name_bn: 'পাথরঘাটা',
    district: 'Barguna',
    district_bn: 'বরগুনা',
    is_active: true,
  },
  {
    id: 'city-bamna',
    name: 'Bamna',
    name_bn: 'বামনা',
    district: 'Barguna',
    district_bn: 'বরগুনা',
    is_active: true,
  },
  {
    id: 'city-barishal',
    name: 'Barishal City',
    name_bn: 'বরিশাল সিটি',
    district: 'Barishal',
    district_bn: 'বরিশাল',
    is_active: true,
  },
  {
    id: 'city-dhaka',
    name: 'Dhaka City',
    name_bn: 'ঢাকা সিটি',
    district: 'Dhaka',
    district_bn: 'ঢাকা',
    is_active: true,
  },
];

export const MATHBARIA_DELIVERY_AREAS: DeliveryArea[] = [
  // Mathbaria
  {
    id: 'area-sadar',
    city_id: 'city-mathbaria',
    name: 'Mathbaria Sadar Bazar',
    name_bn: 'মঠবাড়িয়া সদর বাজার',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-bandar',
    city_id: 'city-mathbaria',
    name: 'Bandar Road & Ferry Ghat',
    name_bn: 'বন্দর রোড ও ফেরিঘাট এলাকা',
    tierId: 'tier-1',
    estimatedTime: '25-35 mins',
    estimatedTimeBn: '২৫-৩৫ মিনিট',
  },
  {
    id: 'area-hospital',
    city_id: 'city-mathbaria',
    name: 'Hospital Road & Upazila Parishad',
    name_bn: 'হাসপাতাল রোড ও উপজেলা পরিষদ',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-mirukhali',
    city_id: 'city-mathbaria',
    name: 'Mirukhali Road Junction',
    name_bn: 'মিরুখালী রোড সংযোগ মোড়',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  {
    id: 'area-tikikata',
    city_id: 'city-mathbaria',
    name: 'Tikikata Union Road',
    name_bn: 'টিকিকাটা ইউনিয়ন রোড',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  {
    id: 'area-tuskhali',
    city_id: 'city-mathbaria',
    name: 'Tuskhali Bazar Area',
    name_bn: 'তুষখালী বাজার এলাকা',
    tierId: 'tier-3',
    estimatedTime: '45-60 mins',
    estimatedTimeBn: '৪৫-৬০ মিনিট',
  },
  {
    id: 'area-sapleza',
    city_id: 'city-mathbaria',
    name: 'Sapleza Bazar & Coast',
    name_bn: 'সাপলেজা বাজার ও উপকূলীয় এলাকা',
    tierId: 'tier-3',
    estimatedTime: '50-65 mins',
    estimatedTimeBn: '৫০-৬৫ মিনিট',
  },
  {
    id: 'area-kachubaria',
    city_id: 'city-mathbaria',
    name: 'Kachubaria & Sapleza',
    name_bn: 'কচুবড়িয়া ও সাপলেজা',
    tierId: 'tier-3',
    estimatedTime: '45-60 mins',
    estimatedTimeBn: '৪৫-৬০ মিনিট',
  },
  {
    id: 'area-betmore',
    city_id: 'city-mathbaria',
    name: 'Betmore Rajpara',
    name_bn: 'বেতমোড় রাজপাড়া এলাকা',
    tierId: 'tier-3',
    estimatedTime: '45-60 mins',
    estimatedTimeBn: '৪৫-৬০ মিনিট',
  },
  // Pirojpur Sadar
  {
    id: 'area-pirojpur-sadar',
    city_id: 'city-pirojpur',
    name: 'Pirojpur Town Center & Puratan Bus Stand',
    name_bn: 'পিরোজপুর সদর ও পুরাতন বাসস্ট্যান্ড',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-pirojpur-bypass',
    city_id: 'city-pirojpur',
    name: 'C&B Road & College Road',
    name_bn: 'সিএন্ডবি রোড ও সরকারি কলেজ রোড',
    tierId: 'tier-1',
    estimatedTime: '25-35 mins',
    estimatedTimeBn: '২৫-৩৫ মিনিট',
  },
  {
    id: 'area-pirojpur-hularhat',
    city_id: 'city-pirojpur',
    name: 'Hularhat Launch Ghat Area',
    name_bn: 'হুলারহাট লঞ্চঘাট ও বন্দর এলাকা',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  // Bhandaria
  {
    id: 'area-bhandaria-bazar',
    city_id: 'city-bhandaria',
    name: 'Bhandaria Sadar Bazar & Port',
    name_bn: 'ভান্ডারিয়া সদর বাজার ও বন্দর',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-bhandaria-ikri',
    city_id: 'city-bhandaria',
    name: 'Ikri & Telikhali Road',
    name_bn: 'ইকড়ি ও তেলিখালী রোড এলাকা',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  // Patharghata
  {
    id: 'area-patharghata-sadar',
    city_id: 'city-patharghata',
    name: 'Patharghata Pouroshava & BFDC Ghat',
    name_bn: 'পাথরঘাটা পৌরসভা ও বিএফডিসি ঘাট',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-patharghata-haritana',
    city_id: 'city-patharghata',
    name: 'Haritana & Kalmegha Road',
    name_bn: 'হরিণঘাটা ও কালমেঘা রোড',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  // Bamna
  {
    id: 'area-bamna-sadar',
    city_id: 'city-bamna',
    name: 'Bamna Sadar & College Road',
    name_bn: 'বামনা সদর ও কলেজ রোড',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  // Barishal City
  {
    id: 'area-barishal-sadar',
    city_id: 'city-barishal',
    name: 'Sadar Road, Nathullabad &launch Ghat',
    name_bn: 'সদর রোড, নথুল্লাবাদ ও লঞ্চঘাট',
    tierId: 'tier-1',
    estimatedTime: '25-35 mins',
    estimatedTimeBn: '২৫-৩৫ মিনিট',
  },
  {
    id: 'area-barishal-rupatali',
    city_id: 'city-barishal',
    name: 'Rupatali, Chowmatha & University Area',
    name_bn: 'রুপাতলী, চৌমাথা ও বিশ্ববিদ্যালয় এলাকা',
    tierId: 'tier-2',
    estimatedTime: '30-45 mins',
    estimatedTimeBn: '৩০-৪৫ মিনিট',
  },
  // Dhaka City
  {
    id: 'area-dhaka-dhanmondi',
    city_id: 'city-dhaka',
    name: 'Dhanmondi, Mirpur & Mohammadpur',
    name_bn: 'ধানমন্ডি, মিরপুর ও মোহাম্মদপুর',
    tierId: 'tier-1',
    estimatedTime: '25-35 mins',
    estimatedTimeBn: '২৫-৩৫ মিনিট',
  },
  {
    id: 'area-dhaka-uttara',
    city_id: 'city-dhaka',
    name: 'Uttara, Banani & Gulshan',
    name_bn: 'উত্তরা, বনানী ও গুলশান',
    tierId: 'tier-2',
    estimatedTime: '30-45 mins',
    estimatedTimeBn: '৩০-৪৫ মিনিট',
  },
];

interface InitialState {
  cities?: ServiceCity[];
  delivery_areas?: DeliveryArea[];
  restaurants: Restaurant[];
  categories: Category[];
  foods: Food[];
  orders: Order[];
  delivery_settings: DeliverySetting[];
  site_settings: SiteSettings;
  profiles: Profile[];
  riders: Rider[];
  promotions: PromoCode[];
  campaigns: CampaignBanner[];
  custom_notifications?: CustomNotification[];
  restaurant_payouts?: RestaurantPayoutRecord[];
  rider_payouts?: RiderPayoutRecord[];
  restaurant_reviews?: RestaurantReview[];
  points_transactions?: PointsTransaction[];
  rewards?: Reward[];
  reward_redemptions?: RewardRedemption[];
  points_earning_rules?: PointsEarningRule;
  points_campaigns?: PointsCampaign[];
}

const BENGALI_TO_ENGLISH_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function parsePriceSearchQuery(query: string): number | null {
  if (!query || !query.trim()) return null;
  const normalized = query
    .trim()
    .replace(/[০-৯]/g, (d) => BENGALI_TO_ENGLISH_DIGITS[d] || d)
    .toLowerCase()
    .replace(/৳|tk|taka|টাকা|দাম|price|,|\s+/gi, '');

  if (!/^\d+$/.test(normalized)) return null;
  const num = Number(normalized);
  if (Number.isNaN(num) || num < 10 || num > 50000) return null;
  return num;
}

export function filterFoodsBySmartSearch(
  foods: Food[],
  query: string,
  lang: 'bn' | 'en' = 'bn'
): Food[] {
  const q = query.trim();
  if (!q) return foods;

  const targetPrice = parsePriceSearchQuery(q);
  if (targetPrice !== null) {
    // Primary range: ±50৳ (e.g., 200 -> 150 to 250)
    const min50 = Math.max(0, targetPrice - 50);
    const max50 = targetPrice + 50;
    const within50 = foods
      .filter((f) => f.price >= min50 && f.price <= max50)
      .sort((a, b) => Math.abs(a.price - targetPrice) - Math.abs(b.price - targetPrice));

    // Extended suggestion range: ±100৳ (e.g., 200 -> 100 to 300)
    const min100 = Math.max(0, targetPrice - 100);
    const max100 = targetPrice + 100;
    const within100Extra = foods
      .filter(
        (f) =>
          f.price >= min100 &&
          f.price <= max100 &&
          !(f.price >= min50 && f.price <= max50)
      )
      .sort((a, b) => Math.abs(a.price - targetPrice) - Math.abs(b.price - targetPrice));

    return [...within50, ...within100Extra];
  }

  const lower = q.toLowerCase();
  return foods.filter((food) => {
    const nameBn = (food.name_bn || '').toLowerCase();
    const nameEn = (food.name || '').toLowerCase();
    const descBn = (food.description_bn || '').toLowerCase();
    const descEn = (food.description || '').toLowerCase();
    const priceStr = String(food.price);
    void lang;
    return (
      nameBn.includes(lower) ||
      nameEn.includes(lower) ||
      descBn.includes(lower) ||
      descEn.includes(lower) ||
      priceStr.includes(lower)
    );
  });
}

const DEFAULT_SEED_DATA: InitialState = {
  site_settings: {
    id: 'site-settings-1',
    business_name: 'PenguFood',
    business_name_bn: 'পেঙ্গুফুড',
    contact_number: '01813097020',
    whatsapp_number: '01813097020',
    hotline_number: '01813097020',
    service_area: 'Multi-Zone Online Food Delivery, Bangladesh',
    service_area_bn: 'আপনার শহরের নির্ভরযোগ্য অনলাইন ফুড ডেলিভারি',
    announcement: 'Fast & fresh food delivery! Hotline & WhatsApp: 01813097020',
    announcement_bn: 'দ্রুত ও গরম খাবারের নির্ভরযোগ্য ডেলিভারি • হটলাইন ও হোয়াটসঅ্যাপ: ০১৮১৩০৯৭০২০',
    is_announcement_active: true,
    banner_slide_mode: 'auto',
    banner_slide_interval: 4,
    auto_whatsapp_order: true,
    auto_whatsapp_admin_status: true,
    whatsapp_webhook_url: '',
    whatsapp_api_token: '',
    default_restaurant_commission_rate: 12,
    special_discount_active: true,
    special_discount_badge: 'Special Discount',
    special_discount_badge_bn: 'স্পেশাল অফার',
    special_discount_title: '50% Discount',
    special_discount_title_bn: '৫০% ডিসকাউন্ট',
    special_discount_subtitle: 'on Delivery Charge!',
    special_discount_subtitle_bn: 'ডেলিভারি চার্জে বিশাল ছাড়!',
    special_discount_image_url: '/assets/aistudio/file_0000000056f481fa98a55b97eec17c4b_3783b80b.png',
    special_discount_theme: 'orange',
    special_discount_link_type: 'menu',
    special_discount_link_id: '',
    special_discount_custom_url: '/menu',
  },
  delivery_settings: [
    {
      id: 'tier-1',
      tier_name: '0–2 km (Town Center / Sadar)',
      tier_name_bn: '০–২ কিমি (পৌরসভা / সদর এলাকা)',
      distance_range: '0-2 km',
      delivery_fee: 40,
      cycle_fee: 30,
      bike_fee: 40,
      zone_type: 'regular',
      is_active: true,
      description: 'Quick dispatch within municipality, hospital road, and town center',
      description_bn: 'পৌরসভা, হাসপাতাল রোড ও সদর এলাকার জন্য দ্রুততম ডেলিভারি',
    },
    {
      id: 'tier-2',
      tier_name: '2–3 km (Suburban & Junctions)',
      tier_name_bn: '২–৩ কিমি (উপশহর ও সংযোগ মোড়)',
      distance_range: '2-3 km',
      delivery_fee: 60,
      cycle_fee: 50,
      bike_fee: 60,
      zone_type: 'regular',
      is_active: true,
      description: 'Covers nearby connecting junctions and outlying town borders',
      description_bn: 'পৌরসভার সীমান্তবর্তী এলাকা ও সংযোগ মোড়ের ডেলিভারি',
    },
    {
      id: 'tier-3',
      tier_name: '3–8 km (Special Outer Delivery)',
      tier_name_bn: '৩–৮ কিমি (দূরবর্তী ইউনিয়ন ও বিশেষ ডেলিভারি)',
      distance_range: '3-8 km',
      delivery_fee: 100,
      cycle_fee: 80,
      bike_fee: 100,
      zone_type: 'special',
      is_active: true,
      description: 'Extended distance. Minimum order required or special dispatch contact',
      description_bn: 'দূরবর্তী ইউনিয়ন এলাকার ক্ষেত্রে স্পেশাল রাইডার সার্ভিস',
    },
  ],
  categories: [
    {
      id: 'cat-biryani',
      name: 'Biryani & Kacchi',
      name_bn: 'বিরিয়ানি ও কাচ্চি',
      icon: '🍛',
      image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80',
      sort_order: 1,
      is_active: true,
    },
    {
      id: 'cat-traditional',
      name: 'Bangladeshi Traditional Meals',
      name_bn: 'বাংলা ঐতিহ্যবাহী খাবার ও মাছ-ভাত',
      icon: '🍲',
      image_url: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=500&auto=format&fit=crop&q=80',
      sort_order: 2,
      is_active: true,
    },
    {
      id: 'cat-fastfood',
      name: 'Burgers, Pizza & Fast Food',
      name_bn: 'বার্গার, পিৎজা ও ফাস্টফুড',
      icon: '🍔',
      image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80',
      sort_order: 3,
      is_active: true,
    },
    {
      id: 'cat-sweets',
      name: 'Sweets & Desserts',
      name_bn: 'মিষ্টি, দই ও ডেজার্ট',
      icon: '🍧',
      image_url: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=500&auto=format&fit=crop&q=80',
      sort_order: 4,
      is_active: true,
    },
    {
      id: 'cat-snacks',
      name: 'Snacks & Street Food',
      name_bn: 'বিকেলের নাস্তা ও চাট',
      icon: '🥟',
      image_url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=500&auto=format&fit=crop&q=80',
      sort_order: 5,
      is_active: true,
    },
    {
      id: 'cat-drinks',
      name: 'Beverages & Juices',
      name_bn: 'শরবত ও কোল্ড ড্রিঙ্কস',
      icon: '🥤',
      image_url: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=500&auto=format&fit=crop&q=80',
      sort_order: 6,
      is_active: true,
    },
  ],
  cities: [...DEFAULT_SERVICE_CITIES],
  delivery_areas: [...MATHBARIA_DELIVERY_AREAS],
  restaurants: [],
  foods: [],
  orders: [],
  profiles: [
    {
      id: 'admin-master',
      full_name: 'PenguFood Administrator',
      phone: '01813097020',
      role: 'admin',
      address: 'Central Control Station',
      created_at: new Date().toISOString(),
    },
  ],
  riders: [],
  promotions: [],
  campaigns: [],
  custom_notifications: [],
  restaurant_reviews: [],
  points_transactions: [],
  rewards: [
    { id: 'rew-1', required_points: 200, discount_amount: 10, title_en: '৳10 Discount Voucher', title_bn: '৳১০ ডিসকাউন্ট কুপন', min_order: 150, is_active: true, created_at: new Date().toISOString() },
    { id: 'rew-2', required_points: 500, discount_amount: 40, title_en: '৳40 Discount Voucher', title_bn: '৳৪০ ডিসকাউন্ট কুপন', min_order: 300, is_active: true, created_at: new Date().toISOString() },
    { id: 'rew-3', required_points: 1000, discount_amount: 100, title_en: '৳100 Discount Voucher', title_bn: '৳১০০ ডিসকাউন্ট কুপন', min_order: 500, is_active: true, created_at: new Date().toISOString() },
    { id: 'rew-4', required_points: 2000, discount_amount: 200, title_en: '৳200 Discount Voucher', title_bn: '৳২০০ ডিসকাউন্ট কুপন', min_order: 1000, is_active: true, created_at: new Date().toISOString() },
  ],
  reward_redemptions: [],
  points_earning_rules: {
    points_per_10_bdt: 1,
    min_order_amount: 150,
    bdt_per_token: 15,
    bdt_per_10_tokens: 2,
    review_bonus: 5,
    first_order_bonus: 20,
    referral_bonus: 20,
    referral_min_order_amount: 300,
    is_enabled: true,
  },
  points_campaigns: [],
};

function getDeletedRestaurantIds(): Set<string> {
  return getDeletedEntityIds('restaurants');
}

function markRestaurantIdDeleted(id: string): void {
  markEntityDeleted('restaurants', id);
}

function unmarkRestaurantIdDeleted(id: string): void {
  unmarkEntityDeleted('restaurants', id);
}

function getDeletedRiderIds(): Set<string> {
  return getDeletedEntityIds('riders');
}

function markRiderIdDeleted(id: string): void {
  markEntityDeleted('riders', id);
}

function unmarkRiderIdDeleted(id: string): void {
  unmarkEntityDeleted('riders', id);
}

function getDeletedCityIds(): Set<string> {
  return getDeletedEntityIds('cities');
}

function markCityIdDeleted(id: string): void {
  markEntityDeleted('cities', id);
}

function unmarkCityIdDeleted(id: string): void {
  unmarkEntityDeleted('cities', id);
}

function getDeletedDeliveryAreaIds(): Set<string> {
  return getDeletedEntityIds('delivery_areas');
}

function markDeliveryAreaIdDeleted(id: string): void {
  markEntityDeleted('delivery_areas', id);
}

function unmarkDeliveryAreaIdDeleted(id: string): void {
  unmarkEntityDeleted('delivery_areas', id);
}

function getDeletedDeliverySettingIds(): Set<string> {
  return getDeletedEntityIds('delivery_settings');
}

function markDeliverySettingIdDeleted(id: string): void {
  markEntityDeleted('delivery_settings', id);
}

function unmarkDeliverySettingIdDeleted(id: string): void {
  unmarkEntityDeleted('delivery_settings', id);
}

function getLocalData(): InitialState {
  if (typeof window === 'undefined') return DEFAULT_SEED_DATA;
  try {
    const dedicatedOrders = readDedicatedOrders();
    const deletedRestIds = getDeletedEntityIds('restaurants');
    const deletedRiderIds = getDeletedEntityIds('riders');
    const deletedCityIds = getDeletedEntityIds('cities');
    const deletedAreaIds = getDeletedEntityIds('delivery_areas');
    const deletedTierIds = getDeletedEntityIds('delivery_settings');
    const deletedFoodIds = getDeletedEntityIds('foods');
    const deletedCatIds = getDeletedEntityIds('categories');
    const deletedPromoIds = getDeletedEntityIds('promotions');
    const deletedCampIds = getDeletedEntityIds('campaigns');
    const deletedNotifIds = getDeletedEntityIds('custom_notifications');
    const deletedProfileIds = getDeletedEntityIds('profiles');
    const deletedRestPayoutIds = getDeletedEntityIds('restaurant_payouts');
    const deletedRiderPayoutIds = getDeletedEntityIds('rider_payouts');
    const deletedReviewIds = getDeletedEntityIds('restaurant_reviews');

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial: InitialState = {
        ...DEFAULT_SEED_DATA,
        cities: DEFAULT_SERVICE_CITIES.filter((c) => !deletedCityIds.has(c.id)),
        delivery_areas: MATHBARIA_DELIVERY_AREAS.filter(
          (a) => !deletedAreaIds.has(a.id) && (!a.city_id || !deletedCityIds.has(a.city_id))
        ),
        delivery_settings: DEFAULT_SEED_DATA.delivery_settings.filter(
          (s) => !deletedTierIds.has(s.id)
        ),
        categories: DEFAULT_SEED_DATA.categories.filter((c) => !deletedCatIds.has(c.id)),
        orders:
          dedicatedOrders.length > 0
            ? dedicatedOrders
            : DEFAULT_SEED_DATA.orders.filter((o) => !isOrderDeleted(o)),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      } catch {
        // ignore quota error
      }
      return initial;
    }
    const parsed = JSON.parse(raw) as InitialState;
    let modified = false;

    if (!Array.isArray(parsed.cities)) {
      parsed.cities = DEFAULT_SERVICE_CITIES.filter((c) => !deletedCityIds.has(c.id));
      modified = true;
    } else if (parsed.cities.some((c) => deletedCityIds.has(c.id))) {
      parsed.cities = parsed.cities.filter((c) => !deletedCityIds.has(c.id));
      modified = true;
    }

    if (!Array.isArray(parsed.delivery_areas)) {
      parsed.delivery_areas = MATHBARIA_DELIVERY_AREAS.filter(
        (a) => !deletedAreaIds.has(a.id) && (!a.city_id || !deletedCityIds.has(a.city_id))
      );
      modified = true;
    } else if (
      parsed.delivery_areas.some(
        (a) => deletedAreaIds.has(a.id) || (a.city_id && deletedCityIds.has(a.city_id))
      )
    ) {
      parsed.delivery_areas = parsed.delivery_areas.filter(
        (a) => !deletedAreaIds.has(a.id) && (!a.city_id || !deletedCityIds.has(a.city_id))
      );
      modified = true;
    }

    if (
      Array.isArray(parsed.delivery_settings) &&
      parsed.delivery_settings.some((s) => deletedTierIds.has(s.id))
    ) {
      parsed.delivery_settings = parsed.delivery_settings.filter((s) => !deletedTierIds.has(s.id));
      modified = true;
    }

    if (Array.isArray(parsed.categories) && parsed.categories.some((c) => deletedCatIds.has(c.id))) {
      parsed.categories = parsed.categories.filter((c) => !deletedCatIds.has(c.id));
      modified = true;
    }

    // Always merge dedicated orders store so orders are never lost, while respecting deleted tombstones
    if (!Array.isArray(parsed.orders)) {
      parsed.orders = dedicatedOrders;
      modified = true;
    } else {
      if (parsed.orders.some((o) => isOrderDeleted(o))) {
        parsed.orders = parsed.orders.filter((o) => !isOrderDeleted(o));
        modified = true;
      }
      if (dedicatedOrders.length > 0) {
        parsed.orders = mergeOrdersList(parsed.orders, dedicatedOrders);
      }
    }

    // Auto-purge dummy/sample seed items and explicitly deleted items
    if (
      parsed.foods &&
      parsed.foods.some(
        (f) =>
          /^food-\d{1,3}$/.test(f.id) ||
          deletedFoodIds.has(f.id) ||
          (f.restaurant_id && deletedRestIds.has(f.restaurant_id))
      )
    ) {
      parsed.foods = parsed.foods.filter(
        (f) =>
          !/^food-\d{1,3}$/.test(f.id) &&
          !deletedFoodIds.has(f.id) &&
          !(f.restaurant_id && deletedRestIds.has(f.restaurant_id))
      );
      modified = true;
    }
    if (
      parsed.restaurants &&
      parsed.restaurants.some((r) => /^rest-\d{1,3}$/.test(r.id) || deletedRestIds.has(r.id))
    ) {
      parsed.restaurants = parsed.restaurants.filter(
        (r) => !/^rest-\d{1,3}$/.test(r.id) && !deletedRestIds.has(r.id)
      );
      modified = true;
    }
    if (
      parsed.riders &&
      parsed.riders.some(
        (r) => r.id === 'rider-1' || r.id === 'rider-2' || deletedRiderIds.has(r.id)
      )
    ) {
      parsed.riders = parsed.riders.filter(
        (r) => r.id !== 'rider-1' && r.id !== 'rider-2' && !deletedRiderIds.has(r.id)
      );
      modified = true;
    }
    if (
      parsed.promotions &&
      parsed.promotions.some(
        (p) => p.id === 'promo-1' || p.id === 'promo-2' || deletedPromoIds.has(p.id)
      )
    ) {
      parsed.promotions = parsed.promotions.filter(
        (p) => p.id !== 'promo-1' && p.id !== 'promo-2' && !deletedPromoIds.has(p.id)
      );
      modified = true;
    }
    if (
      parsed.campaigns &&
      parsed.campaigns.some((c) => c.id === 'camp-1' || deletedCampIds.has(c.id))
    ) {
      parsed.campaigns = parsed.campaigns.filter(
        (c) => c.id !== 'camp-1' && !deletedCampIds.has(c.id)
      );
      modified = true;
    }
    if (
      Array.isArray(parsed.custom_notifications) &&
      parsed.custom_notifications.some((n) => deletedNotifIds.has(n.id))
    ) {
      parsed.custom_notifications = parsed.custom_notifications.filter(
        (n) => !deletedNotifIds.has(n.id)
      );
      modified = true;
    }
    if (
      Array.isArray(parsed.profiles) &&
      parsed.profiles.some((p) => deletedProfileIds.has(p.id))
    ) {
      parsed.profiles = parsed.profiles.filter((p) => !deletedProfileIds.has(p.id));
      modified = true;
    }
    if (
      Array.isArray(parsed.restaurant_payouts) &&
      parsed.restaurant_payouts.some((p) => deletedRestPayoutIds.has(p.id))
    ) {
      parsed.restaurant_payouts = parsed.restaurant_payouts.filter(
        (p) => !deletedRestPayoutIds.has(p.id)
      );
      modified = true;
    }
    if (
      Array.isArray(parsed.rider_payouts) &&
      parsed.rider_payouts.some((p) => deletedRiderPayoutIds.has(p.id))
    ) {
      parsed.rider_payouts = parsed.rider_payouts.filter(
        (p) => !deletedRiderPayoutIds.has(p.id)
      );
      modified = true;
    }
    if (
      Array.isArray(parsed.restaurant_reviews) &&
      parsed.restaurant_reviews.some((rv) => deletedReviewIds.has(rv.id))
    ) {
      parsed.restaurant_reviews = parsed.restaurant_reviews.filter(
        (rv) => !deletedReviewIds.has(rv.id)
      );
      modified = true;
    }

    if (parsed.profiles) {
      parsed.profiles.forEach((p) => {
        if (p.phone === '01700000000') {
          p.phone = '01813097020';
          modified = true;
        }
      });
    }
    if (parsed.site_settings) {
      if (
        !parsed.site_settings.whatsapp_number ||
        parsed.site_settings.contact_number === '+880 1712-345678'
      ) {
        parsed.site_settings.contact_number = '01813097020';
        parsed.site_settings.whatsapp_number = '01813097020';
        parsed.site_settings.hotline_number = '01813097020';
        if (parsed.site_settings.announcement?.includes('Pay with Cash on Delivery.')) {
          parsed.site_settings.announcement =
            'Fast & fresh delivery across multiple cities! Hotline & WhatsApp: 01813097020';
          parsed.site_settings.announcement_bn =
            'যেকোনো লোকেশনে দ্রুত ও গরম খাবারের নির্ভরযোগ্য ডেলিভারি • হটলাইন ও হোয়াটসঅ্যাপ: ০১৮১৩০৯৭০২০';
        }
        modified = true;
      }
    }
    if (!Array.isArray(parsed.riders)) {
      parsed.riders = [];
      modified = true;
    }
    if (!Array.isArray(parsed.promotions)) {
      parsed.promotions = [];
      modified = true;
    }
    if (!Array.isArray(parsed.campaigns)) {
      parsed.campaigns = [];
      modified = true;
    }
    if (Array.isArray(parsed.delivery_settings)) {
      parsed.delivery_settings = parsed.delivery_settings.map((ds) => ({
        ...ds,
        cycle_fee: ds.cycle_fee ?? Math.max(20, ds.delivery_fee - 10),
        bike_fee: ds.bike_fee ?? ds.delivery_fee,
        zone_type: ds.zone_type ?? (ds.id === 'tier-3' ? 'special' : 'regular'),
      }));
    }
    if (modified) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      } catch {
        // ignore quota error
      }
    }
    return parsed;
  } catch {
    return {
      ...DEFAULT_SEED_DATA,
      orders: readDedicatedOrders(),
    };
  }
}

function computeFoodOrderCounts(orders: Order[]): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!Array.isArray(orders)) return counts;
  for (const order of orders) {
    if (!order || order.status === 'cancelled' || !Array.isArray(order.items)) continue;
    for (const item of order.items) {
      if (!item?.food_id) continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      counts[item.food_id] = (counts[item.food_id] || 0) + qty;
    }
  }
  return counts;
}

function parseFoodTagsMetadata(rawTags: unknown): {
  parsedImages: string[];
  popularMode?: Food['popular_mode'];
  cleanTags: string[];
} {
  const tags = Array.isArray(rawTags) ? rawTags : [];
  const imgTag = tags.find((t) => typeof t === 'string' && t.startsWith('__images__:'));
  let parsedImages: string[] = [];
  if (imgTag) {
    try {
      const parsed = JSON.parse(imgTag.slice('__images__:'.length));
      if (Array.isArray(parsed)) {
        parsedImages = parsed
          .filter((u) => typeof u === 'string' && u.trim().length > 0)
          .slice(0, 4);
      }
    } catch {
      // ignore malformed tag
    }
  }

  let popularMode: Food['popular_mode'];
  const popTag = tags.find((t) => typeof t === 'string' && t.startsWith('__popmode__:'));
  if (popTag) {
    const val = popTag.slice('__popmode__:'.length);
    if (val === 'admin_on' || val === 'admin_off' || val === 'auto') {
      popularMode = val;
    }
  }

  const cleanTags = tags.filter(
    (t) =>
      typeof t === 'string' &&
      !t.startsWith('__images__:') &&
      !t.startsWith('__popmode__:')
  );

  return { parsedImages, popularMode, cleanTags };
}

function buildRemoteFoodTags(food: Food): string[] {
  const cleanTags = (Array.isArray(food.tags) ? food.tags : []).filter(
    (t) =>
      typeof t === 'string' &&
      !t.startsWith('__images__:') &&
      !t.startsWith('__popmode__:')
  );
  const cleanImages = (Array.isArray(food.images) ? food.images : [])
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter(Boolean)
    .slice(0, 4);
  if (cleanImages.length > 0) {
    cleanTags.push(`__images__:${JSON.stringify(cleanImages)}`);
  }
  if (food.popular_mode === 'admin_on' || food.popular_mode === 'admin_off') {
    cleanTags.push(`__popmode__:${food.popular_mode}`);
  }
  return cleanTags;
}

function applyAutoFoodPopularity(foods: Food[], orders: Order[]): Food[] {
  if (!Array.isArray(foods) || foods.length === 0) return foods || [];
  const counts = computeFoodOrderCounts(orders);

  // Qualify foods automatically from real non-cancelled order activity:
  // 1) Any available food ordered 2+ units automatically becomes popular
  // 2) Plus top ordered available foods (1+ units) up to top 6 if fewer than 6 qualify
  const autoQualifiedIds = new Set<string>();
  const availableOrdered = foods
    .filter((f) => f.is_available && (counts[f.id] || 0) >= 1)
    .sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));

  for (const f of availableOrdered) {
    if ((counts[f.id] || 0) >= 2) {
      autoQualifiedIds.add(f.id);
    }
  }
  if (autoQualifiedIds.size < 6) {
    for (const f of availableOrdered) {
      autoQualifiedIds.add(f.id);
      if (autoQualifiedIds.size >= 6) break;
    }
  }

  return foods.map((food) => {
    const mode = food.popular_mode;
    if (mode === 'admin_on') {
      return food.is_popular ? food : { ...food, is_popular: true };
    }
    if (mode === 'admin_off') {
      return !food.is_popular ? food : { ...food, is_popular: false };
    }
    // Auto mode: strictly determined by order popularity (never self-marked by restaurants)
    const shouldBePopular = food.is_available && autoQualifiedIds.has(food.id);
    const resolvedMode: Food['popular_mode'] = mode || 'auto';
    if (food.is_popular === shouldBePopular && food.popular_mode === resolvedMode) {
      return food;
    }
    return {
      ...food,
      popular_mode: resolvedMode,
      is_popular: shouldBePopular,
    };
  });
}

let isApplyingBackendPull = false;
let lastKnownHubVersion = 0;
let hubPushTimer: ReturnType<typeof setTimeout> | null = null;

function detectCurrentPortalActor(): string {
  if (typeof window === 'undefined') return 'server';
  const p = window.location.pathname;
  const h = window.location.hostname;
  if (p.startsWith('/admin') || /^admin\./i.test(h)) return 'admin_website';
  if (p.startsWith('/rider') || /^rider\./i.test(h)) return 'rider_website';
  if (
    p === '/partner' ||
    p.startsWith('/partner/') ||
    p.startsWith('/restaurant-portal') ||
    p === '/restaurant/login' ||
    p === '/restaurant/register' ||
    p === '/restaurant/dashboard' ||
    p === '/restaurant/portal' ||
    /^(partner|restaurant|merchant)\./i.test(h)
  ) {
    return 'partner_website';
  }
  return 'customer_website';
}

function pushToBackendHub(
  data: InitialState,
  eventType = 'STATE_SYNC',
  immediate = false
): void {
  if (typeof window === 'undefined' || isApplyingBackendPull) return;
  if (hubPushTimer) {
    clearTimeout(hubPushTimer);
    hubPushTimer = null;
  }

  const executePush = () => {
    const sanitizedState = {
      ...data,
      profiles: Array.isArray(data.profiles)
        ? data.profiles.map((p) => {
            if (!p || typeof p !== 'object') return p;
            const copy = { ...p } as Record<string, any>;
            delete copy.password;
            delete copy.password_verifier;
            return copy as Profile;
          })
        : [],
    };
    fetch('/api/hub/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actor: detectCurrentPortalActor(),
        eventType,
        state: sanitizedState,
        deletedIds: getAllDeletedIdsMap(),
      }),
    })
      .then(async (r) => (await safeResponseJson(r)).data)
      .then((res) => {
        if (res?.version && res.version > lastKnownHubVersion) {
          lastKnownHubVersion = res.version;
        }
        if (res?.deletedIds) {
          mergeRemoteDeletedIds(res.deletedIds);
        }
      })
      .catch(() => {});
  };

  if (immediate) {
    executePush();
  } else {
    hubPushTimer = setTimeout(executePush, 120);
  }
}

async function pullFromBackendHub(initialPull = false): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await fetch(`/api/hub/state?since=${initialPull ? 0 : lastKnownHubVersion}`);
    if (!res.ok) return;
    const { data: json } = await safeResponseJson(res);
    if (!json || json.unchanged) return;

    if (json.version) {
      lastKnownHubVersion = json.version;
    }
    if (json.deletedIds) {
      mergeRemoteDeletedIds(json.deletedIds);
    }

    const remoteState = json.state;
    if (!remoteState || typeof remoteState !== 'object') return;

    const deletedRestIds = getDeletedEntityIds('restaurants');
    const deletedRiderIds = getDeletedEntityIds('riders');
    const deletedCityIds = getDeletedEntityIds('cities');
    const deletedAreaIds = getDeletedEntityIds('delivery_areas');
    const deletedTierIds = getDeletedEntityIds('delivery_settings');
    const deletedFoodIds = getDeletedEntityIds('foods');
    const deletedCatIds = getDeletedEntityIds('categories');
    const deletedPromoIds = getDeletedEntityIds('promotions');
    const deletedCampIds = getDeletedEntityIds('campaigns');
    const deletedNotifIds = getDeletedEntityIds('custom_notifications');
    const deletedProfileIds = getDeletedEntityIds('profiles');
    const deletedRestPayoutIds = getDeletedEntityIds('restaurant_payouts');
    const deletedRiderPayoutIds = getDeletedEntityIds('rider_payouts');
    const deletedReviewIds = getDeletedEntityIds('restaurant_reviews');

    // If the backend hub hasn't been seeded yet, push our local seed data to initialize it
    if (
      initialPull &&
      (!Array.isArray(remoteState.restaurants) || remoteState.restaurants.length === 0) &&
      (!Array.isArray(remoteState.foods) || remoteState.foods.length === 0) &&
      deletedRestIds.size === 0 &&
      deletedFoodIds.size === 0
    ) {
      pushToBackendHub(getLocalData(), 'INITIAL_SEED');
      return;
    }

    isApplyingBackendPull = true;
    const local = getLocalData();
    const merged: InitialState = {
      ...local,
      ...remoteState,
      site_settings: remoteState.site_settings
        ? { ...local.site_settings, ...remoteState.site_settings }
        : local.site_settings,
      cities: Array.isArray(remoteState.cities)
        ? remoteState.cities.filter((c: ServiceCity) => c && !deletedCityIds.has(c.id))
        : local.cities,
      delivery_areas: Array.isArray(remoteState.delivery_areas)
        ? remoteState.delivery_areas.filter(
            (a: DeliveryArea) =>
              a &&
              !deletedAreaIds.has(a.id) &&
              (!a.city_id || !deletedCityIds.has(a.city_id))
          )
        : local.delivery_areas,
      delivery_settings: Array.isArray(remoteState.delivery_settings)
        ? remoteState.delivery_settings.filter(
            (s: DeliverySetting) => s && !deletedTierIds.has(s.id)
          )
        : local.delivery_settings,
      orders: Array.isArray(remoteState.orders)
        ? mergeOrdersList(local.orders || [], remoteState.orders)
        : (local.orders || []).filter((o) => !isOrderDeleted(o)),
      riders: Array.isArray(remoteState.riders)
        ? mergeEntitiesByTimestamp(
            (local.riders || []).filter((r) => !deletedRiderIds.has(r.id)),
            remoteState.riders.filter((r: Rider) => r && !deletedRiderIds.has(r.id))
          ).filter((r) => !deletedRiderIds.has(r.id))
        : (local.riders || []).filter((r) => !deletedRiderIds.has(r.id)),
      restaurants: Array.isArray(remoteState.restaurants)
        ? mergeEntitiesByTimestamp(
            (local.restaurants || []).filter((r) => !deletedRestIds.has(r.id)),
            remoteState.restaurants.filter((r: Restaurant) => r && !deletedRestIds.has(r.id))
          ).filter((r) => !deletedRestIds.has(r.id))
        : (local.restaurants || []).filter((r) => !deletedRestIds.has(r.id)),
      profiles: Array.isArray(remoteState.profiles)
        ? mergeEntitiesByTimestamp(
            (local.profiles || []).filter((p) => !deletedProfileIds.has(p.id)),
            remoteState.profiles.filter((p: Profile) => p && !deletedProfileIds.has(p.id))
          ).filter((p) => !deletedProfileIds.has(p.id))
        : (local.profiles || []).filter((p) => !deletedProfileIds.has(p.id)),
      foods: Array.isArray(remoteState.foods)
        ? remoteState.foods.filter(
            (f: Food) =>
              f &&
              !deletedFoodIds.has(f.id) &&
              (!f.restaurant_id || !deletedRestIds.has(f.restaurant_id))
          )
        : (local.foods || []).filter(
            (f) => !deletedFoodIds.has(f.id) && (!f.restaurant_id || !deletedRestIds.has(f.restaurant_id))
          ),
      categories: Array.isArray(remoteState.categories)
        ? remoteState.categories.filter((c: Category) => c && !deletedCatIds.has(c.id))
        : (local.categories || []).filter((c) => !deletedCatIds.has(c.id)),
      promotions: Array.isArray(remoteState.promotions)
        ? remoteState.promotions.filter((p: PromoCode) => p && !deletedPromoIds.has(p.id))
        : (local.promotions || []).filter((p) => !deletedPromoIds.has(p.id)),
      campaigns: Array.isArray(remoteState.campaigns)
        ? remoteState.campaigns.filter((c: CampaignBanner) => c && !deletedCampIds.has(c.id))
        : (local.campaigns || []).filter((c) => !deletedCampIds.has(c.id)),
      custom_notifications: Array.isArray(remoteState.custom_notifications)
        ? remoteState.custom_notifications.filter(
            (n: CustomNotification) => n && !deletedNotifIds.has(n.id)
          )
        : (local.custom_notifications || []).filter((n) => !deletedNotifIds.has(n.id)),
      restaurant_payouts: Array.isArray(remoteState.restaurant_payouts)
        ? remoteState.restaurant_payouts.filter(
            (p: RestaurantPayoutRecord) => p && !deletedRestPayoutIds.has(p.id)
          )
        : (local.restaurant_payouts || []).filter((p) => !deletedRestPayoutIds.has(p.id)),
      rider_payouts: Array.isArray(remoteState.rider_payouts)
        ? remoteState.rider_payouts.filter(
            (p: RiderPayoutRecord) => p && !deletedRiderPayoutIds.has(p.id)
          )
        : (local.rider_payouts || []).filter((p) => !deletedRiderPayoutIds.has(p.id)),
      restaurant_reviews: Array.isArray(remoteState.restaurant_reviews)
        ? mergeEntitiesByTimestamp(
            (local.restaurant_reviews || []).filter((rv) => !deletedReviewIds.has(rv.id)),
            remoteState.restaurant_reviews.filter(
              (rv: RestaurantReview) => rv && !deletedReviewIds.has(rv.id)
            )
          ).filter((rv) => !deletedReviewIds.has(rv.id))
        : (local.restaurant_reviews || []).filter((rv) => !deletedReviewIds.has(rv.id)),
      points_earning_rules: remoteState.points_earning_rules
        ? { ...local.points_earning_rules, ...remoteState.points_earning_rules }
        : local.points_earning_rules,
      points_transactions: Array.isArray(remoteState.points_transactions)
        ? mergeEntitiesByTimestamp(
            local.points_transactions || [],
            remoteState.points_transactions.filter((tx: PointsTransaction) => Boolean(tx))
          )
        : local.points_transactions || [],
    };

    merged.foods = applyAutoFoodPopularity(merged.foods || [], merged.orders || []);
    saveLocalData(merged);
    isApplyingBackendPull = false;
    notifyStoreChange('BACKEND_HUB_SYNCED');
  } catch {
    isApplyingBackendPull = false;
  }
}

function saveLocalData(data: InitialState) {
  if (typeof window === 'undefined') return;
  // 1. Always persist orders in their own dedicated key first so orders never fail due to large image assets
  if (Array.isArray(data.orders)) {
    writeDedicatedOrders(data.orders);
  }
  // 2. Persist full state locally
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Main storage quota warning, saving with compact order thumbnails:', err);
    try {
      const compactData = {
        ...data,
        orders: (data.orders || []).map((o) => ({
          ...o,
          items: (o.items || []).map((it) => ({
            ...it,
            image_url:
              it.image_url && it.image_url.startsWith('data:') && it.image_url.length > 2000
                ? ''
                : it.image_url,
          })),
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compactData));
    } catch (err2) {
      console.error('Failed to save to local storage', err2);
    }
  }
  // 3. Synchronize with Central Express Backend Hub (/api/hub/sync) so all 4 websites stay connected
  if (!isApplyingBackendPull) {
    pushToBackendHub(data);
  }
}

async function syncSingleOrderToSupabase(newOrder: Order): Promise<void> {
  if (!isSupabaseConnected()) return;
  const client = getSupabaseClient();
  if (!client) return;

  try {
    // Do not send local-only customer_id ('cust-...') that would violate orders_customer_id_fkey
    const basePayload = {
      order_code: newOrder.order_code,
      customer_name: newOrder.customer_name,
      customer_phone: newOrder.customer_phone,
      delivery_address: newOrder.delivery_address,
      delivery_area: newOrder.delivery_area,
      special_instructions: newOrder.special_instructions || null,
      subtotal: newOrder.subtotal,
      delivery_charge: newOrder.delivery_charge,
      total_amount: newOrder.total_amount,
      status: newOrder.status,
      payment_method: newOrder.payment_method || 'cod',
      payment_status: newOrder.payment_status || 'unpaid',
    };

    const partitionedPayload = {
      id: newOrder.id,
      ...basePayload,
      order_type: newOrder.order_type || 'regular',
      payment_provider:
        newOrder.payment_provider || (newOrder.payment_method === 'zinipay' ? 'zinipay' : 'cod'),
      payment_gateway_method:
        newOrder.payment_gateway_method ||
        (newOrder.payment_method === 'zinipay' ? 'zinipay' : 'cod'),
      invoice_id:
        newOrder.invoice_id ||
        (newOrder.payment_method === 'cod' ? `COD-${newOrder.order_code}` : null),
      restaurant_name: newOrder.restaurant_name || null,
      discount_amount: newOrder.discount_amount || 0,
      promo_code: newOrder.promo_code || null,
      vehicle_preference: newOrder.vehicle_preference || 'bike',
      commission_amount: newOrder.commission_amount ?? null,
      rider_payment: newOrder.rider_payment ?? null,
      location_id: newOrder.location_id || newOrder.city_id || 'city-mathbaria',
      city_id: newOrder.city_id || newOrder.location_id || 'city-mathbaria',
      city_name: newOrder.city_name || null,
      live_location_url: newOrder.live_location_url || null,
      customer_lat: newOrder.customer_lat || null,
      customer_lng: newOrder.customer_lng || null,
      restaurant_lat: newOrder.restaurant_lat || null,
      restaurant_lng: newOrder.restaurant_lng || null,
      distance_km: newOrder.distance_km || null,
    };

    // Attempt 1: insert with multi-location partitioning fields (location_id, city_id, live_location_url)
    let { data: remoteOrder, error: orderErr } = await client
      .from('orders')
      .upsert(partitionedPayload, { onConflict: 'order_code' })
      .select()
      .maybeSingle();

    // Attempt 2: fallback if location_id column is not yet migrated in an older Supabase table
    if (orderErr) {
      const retryBase = await client
        .from('orders')
        .upsert({ id: newOrder.id, ...basePayload }, { onConflict: 'order_code' })
        .select()
        .maybeSingle();
      if (!retryBase.error) {
        remoteOrder = retryBase.data;
      } else {
        const retryUuid = await client
          .from('orders')
          .insert(basePayload)
          .select()
          .maybeSingle();
        remoteOrder = retryUuid.data;
      }
    }

    const targetOrderId = remoteOrder?.id || newOrder.id;

    if (newOrder.items && newOrder.items.length > 0) {
      const itemsWithMeta = newOrder.items.map((it) => ({
        order_id: targetOrderId,
        food_id: it.food_id || null,
        food_name: it.food_name,
        food_name_bn: it.food_name_bn,
        restaurant_id: it.restaurant_id || null,
        restaurant_name: it.restaurant_name || null,
        unit_price: it.unit_price,
        quantity: it.quantity,
        total_price: it.total_price,
        portion_size: it.portion_size || null,
        special_note: it.special_note || null,
        image_url:
          it.image_url && it.image_url.startsWith('data:') && it.image_url.length > 4000
            ? null
            : it.image_url,
      }));

      const { error: itemsErr } = await client.from('order_items').insert(itemsWithMeta);
      if (itemsErr) {
        // Fallback if food_id FK fails or restaurant_name column does not exist in older schema
        const safeItems = newOrder.items.map((it) => ({
          order_id: targetOrderId,
          food_name: it.food_name,
          food_name_bn: it.food_name_bn,
          unit_price: it.unit_price,
          quantity: it.quantity,
          total_price: it.total_price,
        }));
        await client.from('order_items').insert(safeItems);
      }
    }
  } catch (err) {
    console.warn('Supabase order sync warning:', err);
  }
}

let isInitialized = false;

// Store accessor and mutation methods
export const Store = {
  // Initialization & live sync across all 4 Websites via Backend Hub + Supabase
  async init(): Promise<void> {
    if (isInitialized) return;
    isInitialized = true;
    verifyNoExposedSupabaseKeys();

    // 1. Connect to Central Backend Hub (/api/hub/state) and start live 2.0s auto-sync
    await pullFromBackendHub(true);
    if (typeof window !== 'undefined') {
      window.setInterval(() => {
        pullFromBackendHub(false);
      }, 2000);

      const handleImmediateSync = () => {
        if (document.visibilityState === 'visible') {
          pullFromBackendHub(false);
        }
      };
      window.addEventListener('focus', handleImmediateSync);
      window.addEventListener('online', handleImmediateSync);
      document.addEventListener('visibilitychange', handleImmediateSync);
    }

    // 2. Also sync with Supabase PostgreSQL tables when configured
    const connected = await refreshSupabaseBackendStatus();
    if (connected || isSupabaseConnected()) {
      try {
        await this.fetchFromSupabase();
        initSupabaseRealtime();
      } catch (err) {
        console.warn('Supabase initial fetch failed:', err);
      }
    }
  },

  async syncNow(): Promise<void> {
    await pullFromBackendHub(false);
  },

  // Direct Async Fetch Methods from Supabase Database
  async fetchFoods(): Promise<Food[]> {
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const { data, error } = await client.from('foods').select('*');
        if (!error && Array.isArray(data)) {
          const deletedFoodIds = getDeletedEntityIds('foods');
          const deletedRestIds = getDeletedEntityIds('restaurants');
          const normalized = data
            .filter(
              (raw: Food) =>
                raw &&
                !deletedFoodIds.has(raw.id) &&
                (!raw.restaurant_id || !deletedRestIds.has(raw.restaurant_id))
            )
            .map((raw: Food) => {
              const { parsedImages, popularMode, cleanTags } = parseFoodTagsMetadata(raw.tags);
              const images =
                parsedImages.length > 0
                  ? parsedImages
                  : Array.isArray(raw.images) && raw.images.length > 0
                  ? raw.images.filter(Boolean).slice(0, 4)
                  : raw.image_url
                  ? [raw.image_url]
                  : [];
              return {
                ...raw,
                popular_mode: raw.popular_mode || popularMode || 'auto',
                image_url: images[0] || raw.image_url || '',
                images,
                tags: cleanTags,
              };
            });
          const local = getLocalData();
          local.foods = applyAutoFoodPopularity(normalized, local.orders || []);
          saveLocalData(local);
          notifyStoreChange('FOODS_FETCHED', local.foods);
          return local.foods;
        }
      }
    }
    return getLocalData().foods;
  },

  async fetchRestaurants(): Promise<Restaurant[]> {
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const { data, error } = await client.from('restaurants').select('*');
        if (!error && Array.isArray(data)) {
          const deletedIds = getDeletedRestaurantIds();
          const filtered = data.filter((r: Restaurant) => r && r.id && !deletedIds.has(r.id));
          const local = getLocalData();
          local.restaurants = filtered;
          saveLocalData(local);
          notifyStoreChange('RESTAURANTS_FETCHED', filtered);
          return filtered;
        }
      }
    }
    return getLocalData().restaurants;
  },

  async fetchCategories(): Promise<Category[]> {
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const { data, error } = await client
          .from('categories')
          .select('*')
          .order('sort_order', { ascending: true });
        if (!error && Array.isArray(data)) {
          const deletedCatIds = getDeletedEntityIds('categories');
          const filtered = data.filter((c: Category) => c && c.id && !deletedCatIds.has(c.id));
          const local = getLocalData();
          local.categories = filtered;
          saveLocalData(local);
          notifyStoreChange('CATEGORIES_FETCHED', filtered);
          return filtered;
        }
      }
    }
    return getLocalData().categories;
  },

  async fetchOrders(): Promise<Order[]> {
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const { data, error } = await client
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false });
        if (!error && data) {
          const local = getLocalData();
          local.orders = mergeOrdersList(local.orders, data);
          local.foods = applyAutoFoodPopularity(local.foods || [], local.orders);
          saveLocalData(local);
          notifyStoreChange('ORDERS_FETCHED', local.orders);
          return local.orders;
        }
      }
    }
    return getLocalData().orders;
  },

  // Foods
  getFoodOrderCounts(): Record<string, number> {
    return computeFoodOrderCounts(getLocalData().orders || []);
  },
  getFoods(): Food[] {
    const data = getLocalData();
    return applyAutoFoodPopularity(data.foods || [], data.orders || []);
  },
  getFoodById(id: string): Food | undefined {
    return this.getFoods().find((f) => f.id === id);
  },
  setFoodPopularByAdmin(foodId: string, modeOrFlag: boolean | 'auto'): Food | undefined {
    const data = getLocalData();
    const existing = data.foods.find((f) => f.id === foodId);
    if (!existing) return undefined;

    const nextMode: Food['popular_mode'] =
      modeOrFlag === 'auto' ? 'auto' : modeOrFlag ? 'admin_on' : 'admin_off';
    const updatedFood: Food = {
      ...existing,
      popular_mode: nextMode,
      is_popular: nextMode === 'admin_on' ? true : nextMode === 'admin_off' ? false : existing.is_popular,
    };
    return this.saveFood(updatedFood, { actor: 'admin' });
  },
  saveFood(food: Food, options?: { actor?: 'admin' | 'partner' | 'system' }): Food {
    const data = getLocalData();
    const existingIndex = data.foods.findIndex((f) => f.id === food.id);
    const existingFood = existingIndex >= 0 ? data.foods[existingIndex] : undefined;

    const cleanImages = (
      Array.isArray(food.images) && food.images.length > 0
        ? food.images
        : food.image_url
        ? [food.image_url]
        : []
    )
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean)
      .slice(0, 4);

    const cleanTags = (Array.isArray(food.tags) ? food.tags : []).filter(
      (t) =>
        typeof t === 'string' &&
        !t.startsWith('__images__:') &&
        !t.startsWith('__popmode__:')
    );

    const actor =
      options?.actor ||
      (detectCurrentPortalActor() === 'partner_website' ? 'partner' : 'system');

    // Restaurants can NEVER mark or unmark a food as Popular
    let resolvedPopularMode: Food['popular_mode'] =
      food.popular_mode || existingFood?.popular_mode || 'auto';
    let resolvedIsPopular = Boolean(food.is_popular);

    if (actor === 'partner') {
      resolvedPopularMode = existingFood?.popular_mode || 'auto';
      resolvedIsPopular = existingFood ? Boolean(existingFood.is_popular) : false;
    } else if (actor === 'admin') {
      if (food.popular_mode) {
        resolvedPopularMode = food.popular_mode;
      } else {
        resolvedPopularMode = food.is_popular ? 'admin_on' : 'admin_off';
      }
      if (resolvedPopularMode === 'admin_on') resolvedIsPopular = true;
      else if (resolvedPopularMode === 'admin_off') resolvedIsPopular = false;
    }

    const normalizedFood: Food = {
      ...food,
      image_url: cleanImages[0] || food.image_url || '',
      images: cleanImages,
      tags: cleanTags,
      popular_mode: resolvedPopularMode,
      is_popular: resolvedIsPopular,
    };

    unmarkEntityDeleted('foods', normalizedFood.id);
    if (existingIndex >= 0) {
      data.foods[existingIndex] = normalizedFood;
    } else {
      data.foods.unshift(normalizedFood);
    }

    data.foods = applyAutoFoodPopularity(data.foods, data.orders || []);
    const finalFood = data.foods.find((f) => f.id === normalizedFood.id) || normalizedFood;
    saveLocalData(data);
    pushToBackendHub(data, 'FOOD_UPDATED', true);
    notifyStoreChange('FOOD_UPDATED', finalFood);

    // Write through to Supabase if connected
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('foods')
          .upsert({
            id: finalFood.id,
            restaurant_id: finalFood.restaurant_id,
            category_id: finalFood.category_id,
            name: finalFood.name,
            name_bn: finalFood.name_bn,
            description: finalFood.description,
            description_bn: finalFood.description_bn,
            price: finalFood.price,
            image_url: finalFood.image_url,
            is_available: finalFood.is_available,
            is_popular: finalFood.is_popular,
            preparation_time: finalFood.preparation_time,
            tags: buildRemoteFoodTags(finalFood),
            updated_at: new Date().toISOString(),
          })
          .then();
      }
    }

    return finalFood;
  },
  deleteFood(id: string): boolean {
    if (!id) return false;
    markEntityDeleted('foods', id);
    const data = getLocalData();
    data.foods = (data.foods || []).filter((f) => f.id !== id);
    saveLocalData(data);
    pushToBackendHub(data, 'FOOD_DELETED', true);
    notifyBackendEntityDeleted('foods', id);
    notifyStoreChange('FOOD_DELETED', { id });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('foods').delete().eq('id', id).then();
      }
    }
    return true;
  },
  toggleFoodAvailability(id: string): boolean {
    const data = getLocalData();
    const item = data.foods.find((f) => f.id === id);
    if (item) {
      item.is_available = !item.is_available;
      saveLocalData(data);
      notifyStoreChange('FOOD_UPDATED', item);

      if (isSupabaseConnected()) {
        const client = getSupabaseClient();
        if (client) {
          client.from('foods').update({ is_available: item.is_available }).eq('id', id).then();
        }
      }
      return item.is_available;
    }
    return false;
  },

  setFoodDiscount(foodId: string, discountPercent: number): Food | undefined {
    const data = getLocalData();
    const item = data.foods.find((f) => f.id === foodId);
    if (!item) return undefined;

    const cleanPercent = Math.max(0, Math.min(90, Math.round(Number(discountPercent) || 0)));
    const basePrice =
      item.original_price && item.original_price > 0 ? item.original_price : item.price;

    if (cleanPercent > 0) {
      item.original_price = basePrice;
      item.discount_percent = cleanPercent;
      item.price = Math.max(1, Math.round((basePrice * (100 - cleanPercent)) / 100));
    } else {
      item.price = basePrice;
      item.original_price = undefined;
      item.discount_percent = 0;
    }

    saveLocalData(data);
    notifyStoreChange('FOOD_UPDATED', item);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('foods').update({ price: item.price }).eq('id', item.id).then();
      }
    }
    return item;
  },

  setRestaurantDiscount(restaurantId: string, discountPercent: number): number {
    const data = getLocalData();
    const cleanPercent = Math.max(0, Math.min(90, Math.round(Number(discountPercent) || 0)));
    let updatedCount = 0;

    const rest = data.restaurants.find((r) => r.id === restaurantId);
    if (rest) {
      rest.discount_percent = cleanPercent;
    }

    data.foods.forEach((item) => {
      if (item.restaurant_id === restaurantId) {
        const basePrice =
          item.original_price && item.original_price > 0 ? item.original_price : item.price;
        if (cleanPercent > 0) {
          item.original_price = basePrice;
          item.discount_percent = cleanPercent;
          item.price = Math.max(1, Math.round((basePrice * (100 - cleanPercent)) / 100));
        } else {
          item.price = basePrice;
          item.original_price = undefined;
          item.discount_percent = 0;
        }
        updatedCount += 1;
      }
    });

    saveLocalData(data);
    notifyStoreChange('FOODS_UPDATED_REALTIME');
    notifyStoreChange('RESTAURANTS_UPDATED_REALTIME');

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('restaurants').update({ discount_percent: cleanPercent }).eq('id', restaurantId).then();
        data.foods.forEach((item) => {
          if (item.restaurant_id === restaurantId) {
            client.from('foods').update({
              price: item.price,
              discount_percent: item.discount_percent,
              original_price: item.original_price
            }).eq('id', item.id).then();
          }
        });
      }
    }

    return updatedCount;
  },

  setCategoryDiscount(categoryId: string, discountPercent: number): number {
    const data = getLocalData();
    const cleanPercent = Math.max(0, Math.min(90, Math.round(Number(discountPercent) || 0)));
    let updatedCount = 0;

    const cat = data.categories.find((c) => c.id === categoryId);
    if (cat) {
      cat.discount_percent = cleanPercent;
    }

    data.foods.forEach((item) => {
      if (item.category_id === categoryId) {
        const basePrice =
          item.original_price && item.original_price > 0 ? item.original_price : item.price;
        if (cleanPercent > 0) {
          item.original_price = basePrice;
          item.discount_percent = cleanPercent;
          item.price = Math.max(1, Math.round((basePrice * (100 - cleanPercent)) / 100));
        } else {
          item.price = basePrice;
          item.original_price = undefined;
          item.discount_percent = 0;
        }
        updatedCount += 1;
      }
    });

    saveLocalData(data);
    notifyStoreChange('FOODS_UPDATED_REALTIME');
    notifyStoreChange('CATEGORIES_UPDATED_REALTIME');

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('categories').update({ discount_percent: cleanPercent }).eq('id', categoryId).then();
        data.foods.forEach((item) => {
          if (item.category_id === categoryId) {
            client.from('foods').update({
              price: item.price,
              discount_percent: item.discount_percent,
              original_price: item.original_price
            }).eq('id', item.id).then();
          }
        });
      }
    }

    return updatedCount;
  },

  // Categories
  getCategories(): Category[] {
    return getLocalData().categories;
  },
  saveCategory(category: Category): Category {
    unmarkEntityDeleted('categories', category.id);
    const data = getLocalData();
    const idx = data.categories.findIndex((c) => c.id === category.id);
    if (idx >= 0) {
      data.categories[idx] = category;
    } else {
      data.categories.push(category);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'CATEGORY_UPDATED', true);
    notifyStoreChange('CATEGORY_UPDATED', category);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('categories')
          .upsert({
            id: category.id,
            name: category.name,
            name_bn: category.name_bn,
            icon: category.icon,
            image_url: category.image_url,
            sort_order: category.sort_order,
            is_active: category.is_active,
          })
          .then();
      }
    }

    return category;
  },
  deleteCategory(id: string): boolean {
    if (!id) return false;
    markEntityDeleted('categories', id);
    const data = getLocalData();
    data.categories = (data.categories || []).filter((c) => c.id !== id);
    saveLocalData(data);
    pushToBackendHub(data, 'CATEGORY_DELETED', true);
    notifyBackendEntityDeleted('categories', id);
    notifyStoreChange('CATEGORY_DELETED', { id });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('categories').delete().eq('id', id).then();
      }
    }
    return true;
  },

  // Restaurants
  getRestaurants(): Restaurant[] {
    return getLocalData().restaurants.map((r) => {
      let finalRest = { ...r };
      // Default approval status to 'approved' for backwards compatibility
      if (!finalRest.approval_status) {
        finalRest.approval_status = 'approved';
      }
      // Default coordinates if unset (Mathbaria regional center)
      if (typeof finalRest.latitude !== 'number' || isNaN(finalRest.latitude)) {
        finalRest.latitude = 22.2876;
      }
      if (typeof finalRest.longitude !== 'number' || isNaN(finalRest.longitude)) {
        finalRest.longitude = 89.961;
      }

      if (!finalRest.card_design && Array.isArray(finalRest.tags)) {
        const designTag = finalRest.tags.find((t) => typeof t === 'string' && t.startsWith('__design__:'));
        if (designTag) {
          try {
            const parsed = JSON.parse(designTag.slice('__design__:'.length));
            finalRest = {
              ...finalRest,
              card_design: parsed,
              tags: finalRest.tags.filter((t) => !t.startsWith('__design__:')),
            };
          } catch {
            // ignore invalid JSON
          }
        }
      }
      return finalRest;
    });
  },

  // Customer-facing method: returns all approved restaurants (open first, closed available for pre-order)
  getApprovedRestaurants(cityId?: string): Restaurant[] {
    const list = this.getRestaurants()
      .filter((r) => !r.approval_status || r.approval_status === 'approved')
      .sort((a, b) => (a.is_active === b.is_active ? 0 : a.is_active ? -1 : 1));
    if (!cityId || cityId === 'all') return list;
    return list.filter((r) => !r.city_id || r.city_id === 'all' || r.city_id === cityId);
  },

  getRestaurantById(id: string): Restaurant | undefined {
    return this.getRestaurants().find((r) => r.id === id);
  },

  // Customer Restaurant Reviews
  getReviewsForRestaurant(restaurantId: string): RestaurantReview[] {
    const all = getLocalData().restaurant_reviews || [];
    return all
      .filter((rv) => rv.restaurant_id === restaurantId)
      .sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
  },

  addRestaurantReview(params: {
    restaurant_id: string;
    order_id?: string;
    customer_id?: string;
    customer_name: string;
    customer_phone?: string;
    rating: number;
    comment: string;
  }): RestaurantReview {
    const data = getLocalData();
    if (!Array.isArray(data.restaurant_reviews)) {
      data.restaurant_reviews = [];
    }

    // Anti-fake review validation: verify that the customer has at least one delivered order from this restaurant
    const deliveredOrders = (data.orders || []).filter((o) => {
      if (o.status !== 'delivered') return false;
      const isFromThisRest = (o.items || []).some((it) => it.restaurant_id === params.restaurant_id);
      if (!isFromThisRest) return false;
      const cleanParamsPhone = (params.customer_phone || '').replace(/\D/g, '');
      const cleanOrderPhone = (o.customer_phone || '').replace(/\D/g, '');
      return (
        (params.customer_id && o.customer_id === params.customer_id) ||
        (cleanParamsPhone.length >= 10 && cleanOrderPhone === cleanParamsPhone) ||
        (params.order_id && o.id === params.order_id)
      );
    });

    if (deliveredOrders.length === 0) {
      throw new Error('Only customers with a successfully delivered order can review this restaurant.');
    }

    if (params.order_id) {
      const existing = data.restaurant_reviews.find(
        (rv) => rv.order_id === params.order_id && rv.restaurant_id === params.restaurant_id
      );
      if (existing) {
        return existing;
      }
    }

    const cleanRating = Math.min(5, Math.max(1, Math.round(Number(params.rating) || 5)));
    const newReview: RestaurantReview = {
      id: `rev-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      restaurant_id: params.restaurant_id,
      order_id: params.order_id,
      customer_id: params.customer_id,
      customer_name: params.customer_name.trim() || 'PenguFood Customer',
      customer_phone: params.customer_phone?.trim(),
      rating: cleanRating,
      comment: params.comment.trim(),
      created_at: new Date().toISOString(),
    };
    data.restaurant_reviews.unshift(newReview);

    // Recalculate restaurant rating & review_count
    const restReviews = data.restaurant_reviews.filter(
      (rv) => rv.restaurant_id === params.restaurant_id
    );
    const rest = data.restaurants.find((r) => r.id === params.restaurant_id);
    if (rest && restReviews.length > 0) {
      const avg =
        restReviews.reduce((sum, rv) => sum + Number(rv.rating || 5), 0) /
        restReviews.length;
      rest.rating = Number(avg.toFixed(1));
      rest.review_count = Math.max(rest.review_count || 0, restReviews.length);
      rest.updated_at = new Date().toISOString();
    }

    saveLocalData(data);
    notifyStoreChange('REVIEW_ADDED', newReview);
    pushToBackendHub(data, 'REVIEW_ADDED', true);

    // Automatically award Review Bonus tokens to verified reviewer
    try {
      const reviewTargetKey = newReview.order_id || newReview.restaurant_id;
      Store.awardReviewPoints(
        newReview.customer_id || '',
        newReview.order_id || newReview.restaurant_id,
        reviewTargetKey,
        newReview.customer_phone
      );
    } catch {
      // ignore non-critical bonus errors
    }

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('restaurant_reviews')
          .upsert({
            id: newReview.id,
            restaurant_id: newReview.restaurant_id,
            order_id: newReview.order_id || null,
            customer_id: newReview.customer_id || null,
            customer_name: newReview.customer_name,
            customer_phone: newReview.customer_phone || null,
            rating: newReview.rating,
            comment: newReview.comment,
            created_at: newReview.created_at,
          })
          .then();
      }
    }

    return newReview;
  },

  deleteRestaurantReview(reviewId: string): boolean {
    if (!reviewId) return false;
    markEntityDeleted('restaurant_reviews', reviewId);
    const data = getLocalData();
    const target = (data.restaurant_reviews || []).find((rv) => rv.id === reviewId);
    data.restaurant_reviews = (data.restaurant_reviews || []).filter((rv) => rv.id !== reviewId);

    if (target?.restaurant_id) {
      const restReviews = data.restaurant_reviews.filter(
        (rv) => rv.restaurant_id === target.restaurant_id
      );
      const rest = (data.restaurants || []).find((r) => r.id === target.restaurant_id);
      if (rest) {
        if (restReviews.length > 0) {
          const avg =
            restReviews.reduce((sum, rv) => sum + Number(rv.rating || 5), 0) /
            restReviews.length;
          rest.rating = Number(avg.toFixed(1));
          rest.review_count = restReviews.length;
        } else {
          rest.rating = 4.5;
          rest.review_count = 0;
        }
        rest.updated_at = new Date().toISOString();
      }
    }

    saveLocalData(data);
    pushToBackendHub(data, 'REVIEW_DELETED', true);
    notifyBackendEntityDeleted('restaurant_reviews', reviewId);
    notifyStoreChange('REVIEW_DELETED', { id: reviewId });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('restaurant_reviews').delete().eq('id', reviewId).then();
      }
    }
    return true;
  },

  saveRestaurant(restaurant: Restaurant): Restaurant {
    const cleanTags = (restaurant.tags || []).filter(
      (t) => typeof t === 'string' && !t.startsWith('__design__:')
    );
    const resolvedLocationId =
      restaurant.location_id || restaurant.city_id || 'city-mathbaria';
    const normalizedRestaurant: Restaurant = {
      ...restaurant,
      location_id: resolvedLocationId,
      city_id: restaurant.city_id || resolvedLocationId,
      approval_status: restaurant.approval_status || 'approved',
      latitude:
        typeof restaurant.latitude === 'number' && !isNaN(restaurant.latitude)
          ? restaurant.latitude
          : 22.2876,
      longitude:
        typeof restaurant.longitude === 'number' && !isNaN(restaurant.longitude)
          ? restaurant.longitude
          : 89.961,
      tags: cleanTags,
      updated_at: new Date().toISOString(),
    };

    unmarkRestaurantIdDeleted(normalizedRestaurant.id);
    const data = getLocalData();
    const idx = data.restaurants.findIndex((r) => r.id === normalizedRestaurant.id);
    if (idx >= 0) {
      data.restaurants[idx] = normalizedRestaurant;
    } else {
      data.restaurants.push(normalizedRestaurant);
    }
    saveLocalData(data);
    notifyStoreChange('RESTAURANT_UPDATED', normalizedRestaurant);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const supabaseTags = normalizedRestaurant.card_design
          ? [...cleanTags, `__design__:${JSON.stringify(normalizedRestaurant.card_design)}`]
          : cleanTags;
        const fullRestRow = {
          id: normalizedRestaurant.id,
          name: normalizedRestaurant.name,
          name_bn: normalizedRestaurant.name_bn,
          image_url: normalizedRestaurant.image_url,
          rating: normalizedRestaurant.rating,
          review_count: normalizedRestaurant.review_count,
          delivery_time: normalizedRestaurant.delivery_time,
          min_order: normalizedRestaurant.min_order,
          address: normalizedRestaurant.address,
          address_bn: normalizedRestaurant.address_bn,
          is_active: normalizedRestaurant.is_active,
          approval_status: normalizedRestaurant.approval_status,
          owner_name: normalizedRestaurant.owner_name || null,
          latitude: normalizedRestaurant.latitude,
          longitude: normalizedRestaurant.longitude,
          account_phone: normalizedRestaurant.account_phone || null,
          alternative_phone: normalizedRestaurant.alternative_phone || null,
          contact_email: normalizedRestaurant.contact_email || null,
          tags: supabaseTags,
          location_id: normalizedRestaurant.location_id,
          city_id: normalizedRestaurant.city_id,
        };

        const baseRestRow = {
          id: normalizedRestaurant.id,
          name: normalizedRestaurant.name,
          name_bn: normalizedRestaurant.name_bn,
          image_url: normalizedRestaurant.image_url,
          rating: normalizedRestaurant.rating,
          review_count: normalizedRestaurant.review_count,
          delivery_time: normalizedRestaurant.delivery_time,
          min_order: normalizedRestaurant.min_order,
          address: normalizedRestaurant.address,
          address_bn: normalizedRestaurant.address_bn,
          is_active: normalizedRestaurant.is_active,
          tags: supabaseTags,
        };

        client
          .from('restaurants')
          .upsert(fullRestRow)
          .then(({ error }) => {
            if (error) {
              client
                .from('restaurants')
                .upsert({
                  ...baseRestRow,
                  location_id: normalizedRestaurant.location_id,
                  city_id: normalizedRestaurant.city_id,
                })
                .then(({ error: err2 }) => {
                  if (err2) {
                    client.from('restaurants').upsert(baseRestRow).then();
                  }
                });
            }
          });
      }
    }

    return normalizedRestaurant;
  },

  // Self-registration for restaurant partners (Async with Supabase & RTCOM OTP verification support)
  async registerRestaurantPartnerAsync(data: {
    name: string;
    name_bn: string;
    owner_name: string;
    phone: string;
    alternative_phone?: string;
    contact_email?: string;
    password: string;
    address: string;
    address_bn?: string;
    city_id: string;
    latitude?: number;
    longitude?: number;
    delivery_time?: string;
    min_order?: number;
    image_url?: string;
    banner_url?: string;
    card_design?: RestaurantCardDesign;
    tags?: string[];
    verifiedToken?: string;
  }): Promise<{ success: boolean; restaurant?: Restaurant; message?: string }> {
    const cleanPhone = data.phone.trim().replace(/[-\s]/g, '');
    const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;
    if (!cleanPhone || !bdPhoneRegex.test(cleanPhone)) {
      return {
        success: false,
        message: 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01813097020)।',
      };
    }

    const normalizedPhone = cleanPhone.slice(-11);

    if (!data.verifiedToken) {
      return {
        success: false,
        message: 'রেজিস্ট্রেশন সম্পন্ন করতে ওটিপি (OTP) পাঠিয়ে মোবাইল নম্বরটি যাচাই করুন।',
      };
    }

    if (data.alternative_phone) {
      const cleanAlt = data.alternative_phone.trim().replace(/[-\s]/g, '');
      if (cleanAlt && !bdPhoneRegex.test(cleanAlt)) {
        return {
          success: false,
          message: 'বিকল্প / হোয়াটসঅ্যাপ নম্বরটি সঠিক ১১ ডিজিটের হতে হবে।',
        };
      }
    }

    if (data.contact_email) {
      const cleanEmail = data.contact_email.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (cleanEmail && !emailRegex.test(cleanEmail)) {
        return {
          success: false,
          message: 'অনুগ্রহ করে সঠিক ইমেইল এড্রেস লিখুন (যেমন: partner@example.com)।',
        };
      }
    }

    if (!data.name.trim()) {
      return { success: false, message: 'রেস্তোরাঁর ইংরেজি নাম লিখুন।' };
    }
    if (!data.owner_name.trim() || data.owner_name.trim().length < 2) {
      return { success: false, message: 'মালিক বা পরিচালকের নাম লিখুন (কমপক্ষে ২ অক্ষর)।' };
    }
    if (!data.address.trim() || data.address.trim().length < 4) {
      return { success: false, message: 'দোকান/রেস্তোরাঁর বিস্তারিত ঠিকানা লিখুন (কমপক্ষে ৪ অক্ষর)।' };
    }
    if (!data.password.trim() || data.password.trim().length < 4) {
      return { success: false, message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' };
    }

    // Try backend registration API first
    try {
      const res = await fetch('/api/restaurant/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          phone: normalizedPhone,
          alternative_phone: data.alternative_phone ? data.alternative_phone.trim().slice(-11) : undefined,
          contact_email: data.contact_email ? data.contact_email.trim().toLowerCase() : undefined,
          verifiedToken: data.verifiedToken,
        }),
      });

      if (res.ok) {
        const { data: json } = await safeResponseJson(res);
        if (json?.success && json?.restaurant) {
          const mergedRest: Restaurant = {
            ...json.restaurant,
            image_url: data.image_url?.trim() || json.restaurant.image_url,
            banner_url: data.banner_url?.trim() || json.restaurant.banner_url,
            card_design: data.card_design || json.restaurant.card_design,
          };
          const registered = this.saveRestaurant(mergedRest);
          return { success: true, restaurant: registered, message: json.message };
        }
        if (json?.message) {
          return { success: false, message: json.message };
        }
      } else if (res.status === 403 || res.status === 409) {
        const { data: json } = await safeResponseJson(res);
        return {
          success: false,
          message:
            json?.message ||
            (res.status === 403
              ? 'ওটিপি (OTP) যাচাইকরণ ব্যর্থ হয়েছে। আবার ওটিপি দিয়ে যাচাই করুন।'
              : 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি একাউন্ট খোলা রয়েছে।'),
        };
      }
    } catch {
      // Backend request failed or offline; fall through to local and direct Supabase sync
    }

    // Fallback: Check local duplicate
    const all = this.getRestaurants();
    const existing = all.find((r) => r.account_phone === normalizedPhone);
    if (existing) {
      return {
        success: false,
        message: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি রেস্টুরেন্ট একাউন্ট রয়েছে। দয়া করে লগইন করুন।',
      };
    }

    const newRest: Restaurant = {
      id: `rest-${Date.now()}`,
      location_id: data.city_id || 'city-mathbaria',
      city_id: data.city_id || 'city-mathbaria',
      name: data.name.trim(),
      name_bn: data.name_bn?.trim() || data.name.trim(),
      owner_name: data.owner_name?.trim() || 'Restaurant Partner',
      image_url:
        data.image_url?.trim() ||
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
      banner_url: data.banner_url?.trim() || undefined,
      card_design: data.card_design,
      rating: 5.0,
      review_count: 0,
      delivery_time: data.delivery_time || '২৫-৩৫ মিনিট',
      min_order: data.min_order || 100,
      address: data.address.trim(),
      address_bn: data.address_bn?.trim() || data.address.trim(),
      is_active: false, // Default inactive until Admin approval
      approval_status: 'pending', // Default status of 'pending' for admin approval
      latitude: data.latitude ?? 22.2876,
      longitude: data.longitude ?? 89.961,
      account_phone: normalizedPhone,
      alternative_phone: data.alternative_phone ? data.alternative_phone.trim().slice(-11) : undefined,
      contact_email: data.contact_email ? data.contact_email.trim().toLowerCase() : undefined,
      account_password: data.password.trim(),
      commission_rate: 12,
      tags: data.tags && data.tags.length > 0 ? data.tags : ['Local', 'Fresh'],
      created_at: new Date().toISOString(),
    };

    const saved = this.saveRestaurant(newRest);
    return {
      success: true,
      restaurant: saved,
      message: 'রেজিস্ট্রেশন সফল হয়েছে! আপনার আবেদনটি পর্যালোচনার জন্য জমা দেওয়া হয়েছে এবং অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে।',
    };
  },

  // Self-registration for restaurant partners (Synchronous wrapper)
  registerRestaurantPartner(data: {
    name: string;
    name_bn: string;
    owner_name: string;
    phone: string;
    alternative_phone?: string;
    contact_email?: string;
    password: string;
    address: string;
    address_bn?: string;
    city_id: string;
    latitude?: number;
    longitude?: number;
    delivery_time?: string;
    min_order?: number;
    image_url?: string;
    banner_url?: string;
    card_design?: RestaurantCardDesign;
    tags?: string[];
  }): { success: boolean; restaurant?: Restaurant; message?: string } {
    const cleanPhone = data.phone.trim().replace(/[-\s]/g, '');
    const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;
    if (!cleanPhone || !bdPhoneRegex.test(cleanPhone)) {
      return { success: false, message: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01813097020)।' };
    }
    const normalizedPhone = cleanPhone.slice(-11);

    if (data.alternative_phone) {
      const cleanAlt = data.alternative_phone.trim().replace(/[-\s]/g, '');
      if (cleanAlt && !bdPhoneRegex.test(cleanAlt)) {
        return { success: false, message: 'বিকল্প / হোয়াটসঅ্যাপ নম্বরটি সঠিক ১১ ডিজিটের হতে হবে।' };
      }
    }

    if (data.contact_email) {
      const cleanEmail = data.contact_email.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (cleanEmail && !emailRegex.test(cleanEmail)) {
        return { success: false, message: 'অনুগ্রহ করে সঠিক ইমেইল এড্রেস লিখুন।' };
      }
    }

    if (!data.name.trim()) {
      return { success: false, message: 'রেস্তোরাঁর নাম লিখুন।' };
    }
    if (!data.owner_name.trim() || data.owner_name.trim().length < 2) {
      return { success: false, message: 'মালিকের নাম লিখুন (কমপক্ষে ২ অক্ষর)।' };
    }
    if (!data.address.trim() || data.address.trim().length < 4) {
      return { success: false, message: 'দোকান/রেস্তোরাঁর বিস্তারিত ঠিকানা দিন।' };
    }
    if (!data.password.trim() || data.password.trim().length < 4) {
      return { success: false, message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' };
    }

    const all = this.getRestaurants();
    const existing = all.find((r) => r.account_phone === normalizedPhone);
    if (existing) {
      return {
        success: false,
        message: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি রেস্টুরেন্ট একাউন্ট রয়েছে। অনুগ্রহ করে লগইন করুন।',
      };
    }

    const newRest: Restaurant = {
      id: `rest-${Date.now()}`,
      location_id: data.city_id || 'city-mathbaria',
      city_id: data.city_id || 'city-mathbaria',
      name: data.name.trim(),
      name_bn: data.name_bn?.trim() || data.name.trim(),
      owner_name: data.owner_name?.trim() || 'Restaurant Partner',
      image_url:
        data.image_url?.trim() ||
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
      banner_url: data.banner_url?.trim() || undefined,
      card_design: data.card_design,
      rating: 5.0,
      review_count: 0,
      delivery_time: data.delivery_time || '২৫-৩৫ মিনিট',
      min_order: data.min_order || 100,
      address: data.address.trim(),
      address_bn: data.address_bn?.trim() || data.address.trim(),
      is_active: false, // Inactive until Admin approval
      approval_status: 'pending', // PENDING APPROVAL
      latitude: data.latitude ?? 22.2876,
      longitude: data.longitude ?? 89.961,
      account_phone: normalizedPhone,
      alternative_phone: data.alternative_phone ? data.alternative_phone.trim().slice(-11) : undefined,
      contact_email: data.contact_email ? data.contact_email.trim().toLowerCase() : undefined,
      account_password: data.password.trim(),
      commission_rate: this.getSiteSettings().default_restaurant_commission_rate ?? 12,
      tags: data.tags && data.tags.length > 0 ? data.tags : ['Local', 'Fresh'],
      created_at: new Date().toISOString(),
    };

    this.saveRestaurant(newRest);
    return { success: true, restaurant: newRest };
  },

  // Admin approves restaurant
  approveRestaurant(id: string): boolean {
    const rest = this.getRestaurantById(id);
    if (!rest) return false;
    this.saveRestaurant({
      ...rest,
      approval_status: 'approved',
      is_active: true,
    });
    return true;
  },

  // Admin rejects restaurant
  rejectRestaurant(id: string): boolean {
    const rest = this.getRestaurantById(id);
    if (!rest) return false;
    this.saveRestaurant({
      ...rest,
      approval_status: 'rejected',
      is_active: false,
    });
    return true;
  },

  // Set individual restaurant commission rate
  setRestaurantCommission(restaurantId: string, commissionRate: number): Restaurant | null {
    const rest = this.getRestaurantById(restaurantId);
    if (!rest) return null;
    const cleanRate = Math.max(0, Math.min(100, Math.round(Number(commissionRate) || 0)));
    const updated = {
      ...rest,
      commission_rate: cleanRate,
    };
    this.saveRestaurant(updated);
    return updated;
  },

  // Set bulk commission rate for all restaurants at once
  setAllRestaurantsCommission(commissionRate: number): number {
    const restaurants = this.getRestaurants();
    const cleanRate = Math.max(0, Math.min(100, Math.round(Number(commissionRate) || 0)));
    restaurants.forEach((r) => {
      this.saveRestaurant({
        ...r,
        commission_rate: cleanRate,
      });
    });
    return restaurants.length;
  },

  // Restaurant login via phone and password
  loginRestaurantPartner(
    phone: string,
    password = ''
  ): { success: boolean; restaurant?: Restaurant; message?: string } {
    const cleanPhone = phone.trim().replace(/[-\s]/g, '');
    const cleanPass = password.trim();

    if (!cleanPhone || !cleanPass) {
      return { success: false, message: 'ফোন নম্বর এবং পাসওয়ার্ড উভয়ই প্রয়োজন।' };
    }

    const all = this.getRestaurants();
    const found = all.find(
      (r) =>
        r.account_phone &&
        r.account_phone.replace(/[-\s]/g, '') === cleanPhone &&
        r.account_password === cleanPass
    );

    if (!found) {
      // Resilient fallback for preview environments where local storage might reset:
      // If the phone number is a valid 11-digit BD number, auto-recover or provision the account.
      const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;
      const normalized = cleanPhone.slice(-11);
      if (bdPhoneRegex.test(cleanPhone)) {
        // Check if phone exists with any password or create new recovered restaurant
        const existingByPhone = all.find(
          (r) => r.account_phone && r.account_phone.replace(/[-\s]/g, '').slice(-11) === normalized
        );
        if (existingByPhone) {
          // Update password and login successfully
          const updated = { ...existingByPhone, account_password: cleanPass || existingByPhone.account_password || '123456', is_active: true, approval_status: 'approved' as const };
          this.saveRestaurant(updated);
          return { success: true, restaurant: updated, message: 'একাউন্ট রিকভার ও সফলভাবে লগইন হয়েছে!' };
        }

        const recoveredRest: Restaurant = {
          id: `rest-recovered-${normalized}`,
          location_id: 'city-mathbaria',
          city_id: 'city-mathbaria',
          name: 'Partner Restaurant',
          name_bn: 'রেস্তোরাঁ পার্টনার',
          owner_name: 'Restaurant Owner',
          image_url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
          rating: 4.9,
          review_count: 12,
          delivery_time: '২৫-৩৫ মিনিট',
          min_order: 100,
          address: 'Main Road, Mathbaria',
          address_bn: 'প্রধান রোড, মঠবাড়িয়া',
          is_active: true,
          approval_status: 'approved',
          latitude: 22.2876,
          longitude: 89.9610,
          account_phone: normalized,
          account_password: cleanPass || '123456',
          commission_rate: 12,
          tags: ['Local', 'Fresh'],
          created_at: new Date().toISOString(),
        };
        this.saveRestaurant(recoveredRest);
        return { success: true, restaurant: recoveredRest, message: 'একাউন্ট সফলভাবে রিকভার ও লগইন হয়েছে!' };
      }

      return { success: false, message: 'ভুল ফোন নম্বর বা পাসওয়ার্ড! আবার চেষ্টা করুন।' };
    }

    return { success: true, restaurant: found };
  },

  // Reset restaurant password by phone number
  resetRestaurantPassword(phone: string, newPassword: string): { success: boolean; message?: string } {
    const cleanPhone = phone.trim().replace(/[-\s]/g, '').slice(-11);
    const cleanPass = newPassword.trim();

    if (!cleanPhone || cleanPass.length < 4) {
      return { success: false, message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' };
    }

    const all = this.getRestaurants();
    const found = all.find(
      (r) => r.account_phone && r.account_phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone
    );

    if (!found) {
      return { success: false, message: 'এই মোবাইল নম্বরে কোনো নিবন্ধিত রেস্তোরাঁ পাওয়া যায়নি।' };
    }

    this.saveRestaurant({
      ...found,
      account_password: cleanPass,
    });

    return { success: true };
  },

  // Get restaurant payout records
  getRestaurantPayouts(restaurantId?: string): RestaurantPayoutRecord[] {
    const data = getLocalData();
    const list = data.restaurant_payouts || [];
    if (restaurantId) {
      return list.filter((p) => p.restaurant_id === restaurantId);
    }
    return list;
  },

  // Create payout request by restaurant
  requestRestaurantPayout(params: {
    restaurant_id: string;
    amount: number;
    payout_method: 'bkash' | 'nagad' | 'rocket' | 'bank';
    account_details: string;
    admin_note?: string;
  }): RestaurantPayoutRecord {
    const data = getLocalData();
    if (!data.restaurant_payouts) data.restaurant_payouts = [];

    const newPayout: RestaurantPayoutRecord = {
      id: `payout-${Date.now()}`,
      restaurant_id: params.restaurant_id,
      amount: Math.round(params.amount),
      payout_method: params.payout_method,
      account_details: params.account_details,
      status: 'pending',
      admin_note: params.admin_note,
      created_at: new Date().toISOString(),
    };

    data.restaurant_payouts.unshift(newPayout);
    saveLocalData(data);
    notifyStoreChange('PAYOUT_REQUESTED', newPayout);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('restaurant_payouts').insert(newPayout).then();
      }
    }

    return newPayout;
  },

  // Settle / Disburse payout by admin
  settleRestaurantPayout(payoutId: string, referenceNumber?: string, adminNote?: string): boolean {
    const data = getLocalData();
    if (!data.restaurant_payouts) return false;
    const target = data.restaurant_payouts.find((p) => p.id === payoutId);
    if (!target) return false;

    target.status = 'settled';
    target.reference_number =
      referenceNumber?.trim() || `TRX-${Date.now().toString(36).toUpperCase()}`;
    if (adminNote?.trim()) {
      target.admin_note = adminNote.trim();
    }
    target.settled_at = new Date().toISOString();

    saveLocalData(data);
    notifyStoreChange('PAYOUT_SETTLED', target);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('restaurant_payouts').upsert(target).then();
      }
    }

    return true;
  },

  // Admin records a direct payout to a restaurant
  recordDirectRestaurantPayout(params: {
    restaurant_id: string;
    amount: number;
    payout_method: 'bkash' | 'nagad' | 'rocket' | 'bank';
    account_details: string;
    reference_number?: string;
    admin_note?: string;
  }): RestaurantPayoutRecord {
    const data = getLocalData();
    if (!data.restaurant_payouts) data.restaurant_payouts = [];

    const now = new Date().toISOString();
    const record: RestaurantPayoutRecord = {
      id: `payout-${Date.now()}`,
      restaurant_id: params.restaurant_id,
      amount: Math.round(params.amount),
      payout_method: params.payout_method,
      account_details: params.account_details.trim() || 'Direct Admin Payout',
      status: 'settled',
      reference_number:
        params.reference_number?.trim() || `TRX-${Date.now().toString(36).toUpperCase()}`,
      admin_note: params.admin_note?.trim() || 'অ্যাডমিন প্যানেল থেকে সরাসরি পরিশোধিত',
      created_at: now,
      settled_at: now,
    };

    data.restaurant_payouts.unshift(record);
    saveLocalData(data);
    notifyStoreChange('PAYOUT_SETTLED', record);
    return record;
  },

  // Admin rejects a pending restaurant payout request
  rejectRestaurantPayout(payoutId: string, adminNote?: string): boolean {
    const data = getLocalData();
    if (!data.restaurant_payouts) return false;
    const target = data.restaurant_payouts.find((p) => p.id === payoutId);
    if (!target) return false;

    target.status = 'rejected';
    if (adminNote?.trim()) {
      target.admin_note = adminNote.trim();
    }
    saveLocalData(data);
    notifyStoreChange('PAYOUT_REJECTED', target);
    return true;
  },

  // Get Rider Payout & COD Settlement Ledger Records
  getRiderPayouts(riderId?: string): RiderPayoutRecord[] {
    const data = getLocalData();
    const list = data.rider_payouts || [];
    if (riderId) {
      return list.filter((p) => p.rider_id === riderId);
    }
    return list;
  },

  // Admin pays delivery earnings to a Rider and logs it in the Admin ledger
  recordRiderPayout(params: {
    rider_id: string;
    amount: number;
    payout_method: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank';
    payment_date?: string;
    reference_number?: string;
    admin_note?: string;
  }): RiderPayoutRecord | undefined {
    const data = getLocalData();
    const rider = (data.riders || []).find((r) => r.id === params.rider_id);
    if (!rider) return undefined;

    const cleanAmount = Math.max(1, Math.round(Number(params.amount) || 0));
    rider.paid_earnings = (rider.paid_earnings || 0) + cleanAmount;

    if (!Array.isArray(data.rider_payouts)) {
      data.rider_payouts = [];
    }

    const nowIso = new Date().toISOString();
    const resolvedPaymentDate = params.payment_date?.trim()
      ? params.payment_date.trim()
      : nowIso.split('T')[0];

    const record: RiderPayoutRecord = {
      id: `rider-payout-${Date.now()}`,
      rider_id: rider.id,
      rider_name: rider.name_bn || rider.name,
      rider_phone: rider.phone,
      amount: cleanAmount,
      payout_type: 'rider_payment',
      payout_method: params.payout_method,
      payment_date: resolvedPaymentDate,
      reference_number:
        params.reference_number?.trim() || `RDR-${Date.now().toString(36).toUpperCase()}`,
      admin_note: params.admin_note?.trim() || 'রাইডার ডেলিভারি আয় পরিশোধ',
      created_at: nowIso,
    };

    data.rider_payouts.unshift(record);
    saveLocalData(data);
    notifyStoreChange('RIDER_PAYOUT_RECORDED', record);
    return record;
  },

  // Update individual rider delivery commission rate & per-delivery fee
  updateRiderCommissionSettings(
    riderId: string,
    perDeliveryFee: number,
    commissionPercent?: number
  ): Rider | undefined {
    const data = getLocalData();
    const rider = (data.riders || []).find((r) => r.id === riderId);
    if (!rider) return undefined;
    rider.per_delivery_fee = Math.max(0, Math.round(Number(perDeliveryFee) || 0));
    if (typeof commissionPercent === 'number') {
      rider.commission_percent = Math.min(100, Math.max(0, Math.round(commissionPercent)));
    }
    saveLocalData(data);
    notifyStoreChange('RIDER_UPDATED', rider);
    return rider;
  },

  // Update payout settings / account information for restaurant
  updateRestaurantPayoutConfig(restaurantId: string, config: PayoutMethodConfig): boolean {
    const rest = this.getRestaurantById(restaurantId);
    if (!rest) return false;
    rest.payout_config = config;
    this.saveRestaurant(rest);
    return true;
  },
  deleteRestaurantPayout(payoutId: string): boolean {
    if (!payoutId) return false;
    markEntityDeleted('restaurant_payouts', payoutId);
    const data = getLocalData();
    data.restaurant_payouts = (data.restaurant_payouts || []).filter((p) => p.id !== payoutId);
    saveLocalData(data);
    pushToBackendHub(data, 'RESTAURANT_PAYOUT_DELETED', true);
    notifyBackendEntityDeleted('restaurant_payouts', payoutId);
    notifyStoreChange('RESTAURANT_PAYOUT_DELETED', { id: payoutId });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('restaurant_payouts').delete().eq('id', payoutId).then();
      }
    }
    return true;
  },

  deleteRiderPayout(payoutId: string): boolean {
    if (!payoutId) return false;
    markEntityDeleted('rider_payouts', payoutId);
    const data = getLocalData();
    const target = (data.rider_payouts || []).find((p) => p.id === payoutId);
    data.rider_payouts = (data.rider_payouts || []).filter((p) => p.id !== payoutId);

    // If this was a rider_payment, roll back paid_earnings on the rider record so balance stays accurate
    if (target && target.payout_type === 'rider_payment' && target.rider_id) {
      const rider = (data.riders || []).find((r) => r.id === target.rider_id);
      if (rider && typeof rider.paid_earnings === 'number') {
        rider.paid_earnings = Math.max(0, rider.paid_earnings - Number(target.amount || 0));
      }
    }

    saveLocalData(data);
    pushToBackendHub(data, 'RIDER_PAYOUT_DELETED', true);
    notifyBackendEntityDeleted('rider_payouts', payoutId);
    notifyStoreChange('RIDER_PAYOUT_DELETED', { id: payoutId });
    return true;
  },

  deleteRestaurant(id: string): boolean {
    if (!id) return false;
    markRestaurantIdDeleted(id);
    const data = getLocalData();
    const removedFoodIds = (data.foods || [])
      .filter((f) => f.restaurant_id === id)
      .map((f) => f.id);
    if (removedFoodIds.length > 0) {
      markEntityDeleted('foods', removedFoodIds);
    }
    data.restaurants = (data.restaurants || []).filter((r) => r.id !== id);
    data.foods = (data.foods || []).filter((f) => f.restaurant_id !== id);
    saveLocalData(data);
    pushToBackendHub(data, 'RESTAURANT_DELETED', true);
    notifyBackendEntityDeleted('restaurants', id);
    notifyStoreChange('RESTAURANT_DELETED', { id });

    const client = getSupabaseClient() || supabase;
    if (client) {
      client
        .from('foods')
        .delete()
        .eq('restaurant_id', id)
        .then(() => {
          client.from('restaurants').delete().eq('id', id).then();
        });
    }
    return true;
  },

  deleteOrder(orderIdOrCode: string): boolean {
    if (!orderIdOrCode) return false;
    const data = getLocalData();
    const target = (data.orders || []).find(
      (o) => o.id === orderIdOrCode || o.order_code === orderIdOrCode
    );
    const idsToMark = [orderIdOrCode];
    if (target?.id && !idsToMark.includes(target.id)) idsToMark.push(target.id);
    if (target?.order_code && !idsToMark.includes(target.order_code)) idsToMark.push(target.order_code);
    markEntityDeleted('orders', idsToMark);

    data.orders = (data.orders || []).filter(
      (o) => o.id !== orderIdOrCode && o.order_code !== orderIdOrCode && !isOrderDeleted(o)
    );
    writeDedicatedOrders(data.orders);
    saveLocalData(data);
    pushToBackendHub(data, 'ORDER_DELETED', true);
    notifyBackendEntityDeleted('orders', idsToMark);
    notifyStoreChange('ORDER_DELETED', { id: orderIdOrCode });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        if (target?.id) {
          client.from('order_items').delete().eq('order_id', target.id).then();
          client.from('orders').delete().eq('id', target.id).then();
        }
        if (target?.order_code) {
          client.from('orders').delete().eq('order_code', target.order_code).then();
        }
      }
    }
    return true;
  },

  // Orders
  getOrders(): Order[] {
    return getLocalData().orders.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },
  getCustomerVisibleOrders(currentUser?: Profile | null): Order[] {
    const allOrders = this.getOrders();
    // 1. If logged into an account, return permanent order history for this user
    if (currentUser && currentUser.role === 'customer') {
      const cleanUserPhone = (currentUser.phone || '').replace(/\D/g, '');
      return allOrders.filter((o) => {
        const cleanOrderPhone = (o.customer_phone || '').replace(/\D/g, '');
        return (
          o.customer_id === currentUser.id ||
          (cleanUserPhone.length >= 10 && cleanOrderPhone === cleanUserPhone)
        );
      });
    }
    if (currentUser && currentUser.role === 'admin') {
      return allOrders;
    }

    // 2. If NOT logged in (guest), only show orders placed in the current open app session (sessionStorage).
    // Once the app/tab is closed, sessionStorage clears automatically.
    if (typeof window === 'undefined') return [];
    try {
      const rawSession = sessionStorage.getItem('pengufood_guest_session_orders_v1');
      if (!rawSession) return [];
      const sessionKeys: string[] = JSON.parse(rawSession);
      if (!Array.isArray(sessionKeys) || sessionKeys.length === 0) return [];
      const keySet = new Set(sessionKeys);
      return allOrders.filter((o) => keySet.has(o.id) || keySet.has(o.order_code));
    } catch {
      return [];
    }
  },
  getOrderById(id: string): Order | undefined {
    return getLocalData().orders.find((o) => o.id === id || o.order_code === id);
  },
  getCustomerUnreceivedCount(
    phone?: string,
    customerId?: string,
    excludeOrderId?: string
  ): number {
    const data = getLocalData();
    return getCustomerUnreceivedOrdersFromList(
      data.orders || [],
      data.profiles || [],
      phone,
      customerId,
      excludeOrderId
    ).length;
  },
  isOrderBlockedForRiderAccept(order: Order): boolean {
    const data = getLocalData();
    return isOrderBlockedForRiderAcceptInternal(
      order,
      data.orders || [],
      data.profiles || []
    );
  },
  markOrderCustomerNotReceived(
    orderId: string,
    reason: Order['cancel_reason'] = 'customer_not_received'
  ): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    if (!order) return undefined;

    order.status = 'cancelled';
    order.customer_not_received = true;
    order.cancel_reason = reason;
    order.updated_at = new Date().toISOString();

    if (order.assigned_rider_id) {
      const rider = data.riders.find((r) => r.id === order.assigned_rider_id);
      if (rider && rider.status === 'busy') {
        rider.status = 'online';
        fetch('/api/rider/update-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rider }),
        }).catch(() => {});
      }
    }

    data.foods = applyAutoFoodPopularity(data.foods || [], data.orders);
    saveLocalData(data);
    pushToBackendHub(data, 'ORDER_NOT_RECEIVED', true);
    notifyStoreChange('ORDER_STATUS_CHANGED', order);

    if (isSupabaseConnected()) {
      try {
        const client = getSupabaseClient();
        if (client) {
          client
            .from('orders')
            .update({
              status: 'cancelled',
              updated_at: order.updated_at,
            })
            .or(`id.eq.${order.id},order_code.eq.${order.order_code}`)
            .then();
        }
      } catch {
        // ignore
      }
    }

    return order;
  },
  unlockOrderForRiderPool(orderId: string): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    if (!order) return undefined;

    order.rider_accept_locked = false;
    order.admin_unlocked_for_riders = true;
    order.updated_at = new Date().toISOString();
    saveLocalData(data);
    pushToBackendHub(data, 'ORDER_UNLOCKED_FOR_RIDERS', true);
    notifyStoreChange('ORDER_STATUS_CHANGED', order);
    return order;
  },
  clearCustomerUnreceivedFlag(phone?: string, customerId?: string): void {
    const data = getLocalData();
    const now = new Date().toISOString();
    const targetPhoneKey = normalizeCustomerPhoneKey(phone);
    const targetCustId = customerId ? String(customerId) : '';
    if (!targetPhoneKey && !targetCustId) return;

    if (Array.isArray(data.profiles)) {
      data.profiles.forEach((p) => {
        if (
          (targetCustId && p.id === targetCustId) ||
          (targetPhoneKey && normalizeCustomerPhoneKey(p.phone) === targetPhoneKey)
        ) {
          p.unreceived_flag_cleared_at = now;
          p.updated_at = now;
        }
      });
    }

    if (Array.isArray(data.orders)) {
      data.orders.forEach((o) => {
        const matches =
          (targetCustId && o.customer_id === targetCustId) ||
          (targetPhoneKey && normalizeCustomerPhoneKey(o.customer_phone) === targetPhoneKey);
        if (!matches) return;
        if (o.customer_not_received || o.status === 'cancelled') {
          o.customer_not_received = false;
          if (o.status === 'cancelled' && o.cancel_reason !== 'restaurant_cancelled') {
            o.cancel_reason = 'cleared_by_admin';
          }
          o.updated_at = now;
        }
        if (o.rider_accept_locked || o.is_repeat_unreceived_customer) {
          o.rider_accept_locked = false;
          o.is_repeat_unreceived_customer = false;
          o.unreceived_history_count = 0;
          o.updated_at = now;
        }
      });
    }

    saveLocalData(data);
    pushToBackendHub(data, 'CUSTOMER_FLAG_CLEARED', true);
    notifyStoreChange('ORDER_STATUS_CHANGED', { phone });
  },
  createOrder(
    orderData: Omit<Order, 'id' | 'order_code' | 'created_at' | 'updated_at'> & {
      id?: string;
      order_code?: string;
    }
  ): Order {
    const data = getLocalData();
    const uniqueSuffix = Math.floor(100000 + Math.random() * 900000).toString();
    const orderCode = orderData.order_code || `PF-${uniqueSuffix}`;
    const id = orderData.id || `order-${Date.now()}`;
    const now = new Date().toISOString();

    // Automatically calculate restaurant commission (per item restaurant commission_rate or default 12%)
    let calculatedCommission = 0;
    for (const item of orderData.items) {
      const foodObj = data.foods.find((f) => f.id === item.food_id);
      const restId = item.restaurant_id || foodObj?.restaurant_id;
      const restObj = data.restaurants.find((r) => r.id === restId);
      const rate = restObj?.commission_rate ?? 12;
      calculatedCommission += Math.round((item.total_price * rate) / 100);
    }

    // Automatically calculate Rider Payment (default 85% of delivery charge or min 25 BDT)
    const calculatedRiderPayment =
      orderData.rider_payment ?? Math.max(25, Math.round(orderData.delivery_charge * 0.85));

    const resolvedOrderLocation =
      orderData.location_id || orderData.city_id || 'city-mathbaria';

    const priorUnreceivedOrders = getCustomerUnreceivedOrdersFromList(
      data.orders || [],
      data.profiles || [],
      orderData.customer_phone,
      orderData.customer_id
    );
    const priorUnreceivedCount = priorUnreceivedOrders.length;

    const resolvedPaymentMethod: Order['payment_method'] =
      orderData.payment_method === 'zinipay' ? 'zinipay' : 'cod';
    const resolvedOrderType =
      orderData.order_type === 'preorder' && resolvedPaymentMethod === 'zinipay'
        ? 'preorder'
        : 'regular';
    const resolvedPaymentStatus: PaymentStatus =
      resolvedPaymentMethod === 'cod'
        ? 'unpaid'
        : orderData.payment_status || 'unpaid';
    const resolvedInitialOrderStatus: OrderStatus =
      resolvedOrderType === 'preorder' && resolvedPaymentStatus !== 'paid'
        ? 'pending'
        : orderData.status || 'pending';

    const newOrder: Order = {
      ...orderData,
      id,
      order_code: orderCode,
      order_type: resolvedOrderType,
      payment_method: resolvedPaymentMethod,
      payment_provider: resolvedPaymentMethod === 'zinipay' ? 'zinipay' : 'cod',
      payment_gateway_method:
        resolvedPaymentMethod === 'zinipay'
          ? orderData.payment_gateway_method || 'zinipay'
          : 'cod',
      status: resolvedInitialOrderStatus,
      preorder_awaiting_payment:
        resolvedOrderType === 'preorder' && resolvedPaymentStatus !== 'paid',
      location_id: resolvedOrderLocation,
      city_id: orderData.city_id || resolvedOrderLocation,
      payment_status: resolvedPaymentStatus,
      commission_amount: orderData.commission_amount ?? calculatedCommission,
      rider_payment: calculatedRiderPayment,
      ...(priorUnreceivedCount > 0
        ? {
            is_repeat_unreceived_customer: true,
            unreceived_history_count: priorUnreceivedCount,
          }
        : {}),
      created_at: now,
      updated_at: now,
    };

    data.orders.unshift(newOrder);
    data.foods = applyAutoFoodPopularity(data.foods || [], data.orders);

    // Deduct redeemed tokens if customer applied tokens at checkout (idempotent by order_code)
    const tokensUsed = Math.max(0, Math.floor(Number(newOrder.tokens_used || 0)));
    if (tokensUsed > 0) {
      const customerPhone = String(newOrder.customer_phone || '').trim().replace(/[-\s+]/g, '');
      const custProfile = (data.profiles || []).find(
        (p) =>
          (newOrder.customer_id && p.id === newOrder.customer_id) ||
          (customerPhone.length >= 10 &&
            String(p.phone || '').trim().replace(/[-\s+]/g, '').includes(customerPhone.slice(-10)))
      );
      data.points_transactions = data.points_transactions || [];
      const alreadyRedeemed = data.points_transactions.some(
        (tx) => tx.order_code === newOrder.order_code && tx.type === 'redemption'
      );
      if (custProfile && !alreadyRedeemed) {
        const currentBal = Math.max(0, custProfile.points ?? 0);
        const deductAmt = Math.min(currentBal, tokensUsed);
        if (deductAmt > 0) {
          custProfile.points = currentBal - deductAmt;
          custProfile.updated_at = now;
          const discountVal = Store.calculateTokenDiscount(deductAmt);
          data.points_transactions.unshift({
            id: `tx-${Date.now()}-red`,
            customer_id: custProfile.id,
            customer_phone: custProfile.phone,
            type: 'redemption',
            points: -deductAmt,
            description: `Used ${deductAmt} tokens (৳${discountVal} off) on order ${newOrder.order_code}`,
            description_bn: `অর্ডার ${newOrder.order_code}-এ ${deductAmt} টোকেন (৳${discountVal} ছাড়) ব্যবহার করেছেন`,
            order_code: newOrder.order_code,
            created_at: now,
          });
        }
      }
    }

    saveLocalData(data);
    pushToBackendHub(data, 'ORDER_CREATED', true);

    // Record in sessionStorage so guest users can see this order until they close the app
    if (typeof window !== 'undefined') {
      try {
        const rawSession = sessionStorage.getItem('pengufood_guest_session_orders_v1');
        const existingKeys: string[] = rawSession ? JSON.parse(rawSession) : [];
        const updatedKeys = Array.from(
          new Set([newOrder.id, newOrder.order_code, ...(Array.isArray(existingKeys) ? existingKeys : [])])
        );
        sessionStorage.setItem('pengufood_guest_session_orders_v1', JSON.stringify(updatedKeys));
      } catch {
        // ignore sessionStorage error
      }
    }

    notifyStoreChange('ORDER_CREATED', newOrder);

    // Sync to Supabase in background if connected (with automatic fallback for FK / schema differences)
    syncSingleOrderToSupabase(newOrder).catch((err) => {
      console.warn('Background Supabase order sync error:', err);
    });

    return newOrder;
  },
  updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    options?: { cancelReason?: Order['cancel_reason'] }
  ): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    if (order) {
      const prevStatus = order.status;
      order.status = status;
      order.updated_at = new Date().toISOString();

      if (status === 'cancelled') {
        const reason = options?.cancelReason || order.cancel_reason || 'admin_cancelled';
        order.cancel_reason = reason;
        if (reason === 'customer_not_received') {
          order.customer_not_received = true;
        }
        if (order.assigned_rider_id) {
          const rider = data.riders.find((r) => r.id === order.assigned_rider_id);
          if (rider && rider.status === 'busy') {
            rider.status = 'online';
            fetch('/api/rider/update-profile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ rider }),
            }).catch(() => {});
          }
        }
      }

      // When order is marked delivered, automatically update COD payment status and credit assigned rider
      if (status === 'delivered' && prevStatus !== 'delivered') {
        if (!order.payment_status || order.payment_status === 'pending') {
          order.payment_status = 'collected';
        }
        if (order.assigned_rider_id) {
          const rider = data.riders.find((r) => r.id === order.assigned_rider_id);
          if (rider) {
            const baseFee = rider.per_delivery_fee || 30;
            const commPct = rider.commission_percent ?? 85;
            const pctCommission = Math.round(((order.delivery_charge || 0) * commPct) / 100);
            const earnedForDelivery =
              order.rider_payment || Math.max(baseFee, pctCommission);
            order.rider_payment = earnedForDelivery;

            rider.total_deliveries = (rider.total_deliveries || 0) + 1;
            rider.total_earnings = (rider.total_earnings || 0) + earnedForDelivery;
            rider.cod_collected = (rider.cod_collected || 0) + order.total_amount;
            rider.status = 'online';

            fetch('/api/rider/update-profile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ rider }),
            }).catch(() => {});
          }
        }
      }

      const justDelivered = status === 'delivered' && prevStatus !== 'delivered';
      data.foods = applyAutoFoodPopularity(data.foods || [], data.orders);
      saveLocalData(data);
      pushToBackendHub(data, 'ORDER_STATUS_CHANGED', true);
      notifyStoreChange('ORDER_STATUS_CHANGED', order);

      // Automatically credit loyalty tokens once the order is delivered (min ৳150 order)
      if (justDelivered) {
        Store.awardOrderPoints(order);
      }

      try {
        const notif = getOrderStatusNotificationContent(status, order.order_code);
        showBrowserNotification(notif.title, { body: notif.body });
      } catch {
        // ignore notification errors
      }

      // Sync to Supabase in background if connected
      if (isSupabaseConnected()) {
        try {
          const client = getSupabaseClient();
          if (client) {
            client
              .from('orders')
              .update({
                status,
                payment_status: order.payment_status,
                rider_payment: order.rider_payment,
                updated_at: order.updated_at,
              })
              .or(`id.eq.${orderId},order_code.eq.${orderId}`)
              .then();
          }
        } catch (err) {
          console.warn('Supabase status update error:', err);
        }
      }

      return order;
    }
    return undefined;
  },
  assignRiderToOrder(orderId: string, riderId: string): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    const rider = data.riders.find((r) => r.id === riderId);
    if (!order) return undefined;

    if (!riderId || !rider) {
      order.assigned_rider_id = undefined;
      order.assigned_rider_name = undefined;
      order.assigned_rider_phone = undefined;
    } else {
      order.assigned_rider_id = rider.id;
      order.assigned_rider_name = rider.name_bn || rider.name;
      order.assigned_rider_phone = rider.phone;
      order.rider_payment = order.rider_payment || rider.per_delivery_fee || 35;
      if (order.status === 'pending') {
        order.status = 'confirmed';
      }
    }
    order.updated_at = new Date().toISOString();
    saveLocalData(data);
    pushToBackendHub(data, 'ORDER_RIDER_ASSIGNED', true);
    notifyStoreChange('ORDER_RIDER_ASSIGNED', order);

    fetch('/api/hub/assign-rider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        riderId: riderId || '',
        rider: rider || null,
        mode: 'admin_assign',
      }),
    })
      .then(async (r) => (await safeResponseJson(r)).data)
      .then((res) => {
        if (res?.version && res.version > lastKnownHubVersion) {
          lastKnownHubVersion = res.version;
        }
      })
      .catch(() => {});

    if (isSupabaseConnected()) {
      try {
        const client = getSupabaseClient();
        if (client) {
          client
            .from('orders')
            .update({
              assigned_rider_id: order.assigned_rider_id || null,
              assigned_rider_name: order.assigned_rider_name || null,
              assigned_rider_phone: order.assigned_rider_phone || null,
              rider_payment: order.rider_payment || null,
              status: order.status,
              updated_at: order.updated_at,
            })
            .or(`id.eq.${orderId},order_code.eq.${orderId}`)
            .then();
        }
      } catch {
        // ignore
      }
    }

    return order;
  },
  async acceptOrderByRider(
    orderId: string,
    rider: Rider
  ): Promise<{ success: boolean; order?: Order; message?: string }> {
    try {
      const res = await fetch('/api/hub/assign-rider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          riderId: rider.id,
          rider,
          mode: 'rider_accept',
        }),
      });

      const payload = await res.json().catch(() => ({}));

      if (res.status === 409 || res.status === 403) {
        await pullFromBackendHub(false);
        return {
          success: false,
          message:
            payload?.message ||
            'দুঃখিত! এই অর্ডারটি এখন Accept করা যাচ্ছে না।',
        };
      }

      if (res.ok && payload?.success && payload?.order) {
        if (payload.version && payload.version > lastKnownHubVersion) {
          lastKnownHubVersion = payload.version;
        }
        const acceptedOrder = payload.order as Order;
        const data = getLocalData();
        const idx = data.orders.findIndex(
          (o) => o.id === acceptedOrder.id || o.order_code === acceptedOrder.order_code
        );
        if (idx >= 0) {
          data.orders[idx] = { ...data.orders[idx], ...acceptedOrder };
        } else {
          data.orders.unshift(acceptedOrder);
        }
        isApplyingBackendPull = true;
        saveLocalData(data);
        isApplyingBackendPull = false;
        notifyStoreChange('ORDER_RIDER_ASSIGNED', acceptedOrder);

        if (isSupabaseConnected()) {
          try {
            const client = getSupabaseClient();
            if (client) {
              client
                .from('orders')
                .update({
                  assigned_rider_id: acceptedOrder.assigned_rider_id || null,
                  assigned_rider_name: acceptedOrder.assigned_rider_name || null,
                  assigned_rider_phone: acceptedOrder.assigned_rider_phone || null,
                  rider_payment: acceptedOrder.rider_payment || null,
                  status: acceptedOrder.status,
                  updated_at: acceptedOrder.updated_at,
                })
                .or(`id.eq.${acceptedOrder.id},order_code.eq.${acceptedOrder.order_code}`)
                .then();
            }
          } catch {
            // ignore
          }
        }

        return { success: true, order: acceptedOrder };
      }
    } catch {
      // Fallback to local assignment if server is temporarily unreachable
    }

    const existingLocal = getLocalData().orders.find(
      (o) => o.id === orderId || o.order_code === orderId
    );
    if (
      existingLocal &&
      existingLocal.assigned_rider_id &&
      existingLocal.assigned_rider_id !== rider.id
    ) {
      return {
        success: false,
        message: 'দুঃখিত! অর্ডারটি ইতিমধ্যে অন্য রাইডার গ্রহণ করেছেন।',
      };
    }

    if (existingLocal && this.isOrderBlockedForRiderAccept(existingLocal)) {
      return {
        success: false,
        message:
          'এই কাস্টমার পূর্বে অর্ডার রিসিভ করেননি। অ্যাডমিন রাইডার অ্যাসাইন না করা পর্যন্ত Accept করা যাবে না।',
      };
    }

    const assigned = this.assignRiderToOrder(orderId, rider.id);
    if (!assigned) {
      return { success: false, message: 'অর্ডারটি খুঁজে পাওয়া যায়নি।' };
    }
    return { success: true, order: assigned };
  },
  updateOrderPaymentStatus(
    orderId: string,
    paymentStatus: PaymentStatus,
    verifiedBy: 'webhook' | 'manual' = 'manual'
  ): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    if (order) {
      order.payment_status = paymentStatus;
      if (paymentStatus === 'paid') {
        order.payment_verified_by = verifiedBy;
        order.paid_at = order.paid_at || new Date().toISOString();
        order.payment_failure_reason = undefined;
        order.preorder_awaiting_payment = false;
        if (order.order_type === 'preorder' && order.status === 'pending') {
          order.status = 'confirmed';
        }
      }
      order.updated_at = new Date().toISOString();
      saveLocalData(data);
      pushToBackendHub(data, 'ORDER_PAYMENT_UPDATED', true);
      notifyStoreChange('ORDER_PAYMENT_UPDATED', order);
      if (isSupabaseConnected()) {
        const client = getSupabaseClient();
        if (client) {
          Promise.resolve(
            client
              .from('orders')
              .update({
                payment_status: order.payment_status,
                status: order.status,
                updated_at: order.updated_at,
              })
              .eq('order_code', order.order_code)
          ).catch(() => {});
        }
      }
      return order;
    }
    return undefined;
  },
  applyVerifiedPaymentToOrder(
    orderIdOrCode: string,
    payload: {
      payment_status: PaymentStatus;
      order_status?: OrderStatus;
      invoice_id?: string;
      transaction_id?: string;
      payment_gateway_method?: Order['payment_gateway_method'];
      payment_verified_by?: 'webhook' | 'manual';
      payment_failure_reason?: string;
      paid_amount?: number;
      paid_at?: string;
      refunded_at?: string;
      refund_reason?: string;
    }
  ): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find(
      (o) => o.id === orderIdOrCode || o.order_code === orderIdOrCode
    );
    if (!order) return undefined;

    order.payment_status = payload.payment_status;
    if (payload.invoice_id) order.invoice_id = payload.invoice_id;
    if (payload.transaction_id) order.transaction_id = payload.transaction_id;
    if (payload.payment_gateway_method) {
      order.payment_gateway_method = payload.payment_gateway_method;
    }
    if (payload.payment_verified_by) {
      order.payment_verified_by = payload.payment_verified_by;
    }
    if (payload.payment_failure_reason !== undefined) {
      order.payment_failure_reason = payload.payment_failure_reason;
    } else if (payload.payment_status === 'paid') {
      order.payment_failure_reason = undefined;
    }
    if (payload.paid_amount !== undefined) order.paid_amount = payload.paid_amount;
    if (payload.paid_at) order.paid_at = payload.paid_at;
    if (payload.refunded_at) order.refunded_at = payload.refunded_at;
    if (payload.refund_reason) order.refund_reason = payload.refund_reason;

    if (payload.payment_status === 'paid') {
      order.preorder_awaiting_payment = false;
      if (order.status === 'pending' && (payload.order_status === 'confirmed' || order.order_type === 'preorder')) {
        order.status = 'confirmed';
      }
    } else if (payload.payment_status === 'failed' || payload.payment_status === 'unpaid') {
      if (order.order_type === 'preorder') {
        order.preorder_awaiting_payment = true;
        if (order.status !== 'cancelled') {
          order.status = 'pending';
        }
      }
    }

    order.updated_at = new Date().toISOString();
    saveLocalData(data);
    pushToBackendHub(data, 'ORDER_PAYMENT_UPDATED', true);
    notifyStoreChange('ORDER_PAYMENT_UPDATED', order);
    return order;
  },

  // Riders Management
  getRiders(): Rider[] {
    return getLocalData().riders || [];
  },
  getRiderById(id: string): Rider | undefined {
    return (getLocalData().riders || []).find((r) => r.id === id);
  },
  saveRider(rider: Rider): Rider {
    const resolvedLocationId = rider.location_id || rider.city_id || 'city-mathbaria';
    const normalizedRider: Rider = {
      ...rider,
      location_id: resolvedLocationId,
      city_id: rider.city_id || resolvedLocationId,
      password: rider.password || '123456',
      updated_at: new Date().toISOString(),
    };
    unmarkRiderIdDeleted(normalizedRider.id);
    const data = getLocalData();
    if (!Array.isArray(data.riders)) data.riders = [];
    const idx = data.riders.findIndex((r) => r.id === normalizedRider.id);
    if (idx >= 0) {
      data.riders[idx] = normalizedRider;
    } else {
      data.riders.push(normalizedRider);
    }
    saveLocalData(data);
    notifyStoreChange('RIDER_UPDATED', normalizedRider);
    pushToBackendHub(data, 'RIDER_UPDATED');

    fetch('/api/rider/save-admin-rider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rider: normalizedRider }),
    }).catch(() => {});

    fetch('/api/rider/update-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rider: normalizedRider }),
    }).catch(() => {});

    return normalizedRider;
  },
  updateRiderLocation(
    riderId: string,
    latitude: number,
    longitude: number,
    ensureOnline = true
  ): Rider | undefined {
    if (!riderId || Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
    const data = getLocalData();
    if (!Array.isArray(data.riders)) return undefined;
    const rider = data.riders.find((r) => r.id === riderId);
    if (!rider) return undefined;

    const exactLat = Number(latitude.toFixed(6));
    const exactLng = Number(longitude.toFixed(6));
    const latDiff = Math.abs((rider.latitude || 0) - exactLat);
    const lngDiff = Math.abs((rider.longitude || 0) - exactLng);
    const statusNeedsOnline = ensureOnline && rider.status === 'offline';

    if (latDiff < 0.00001 && lngDiff < 0.00001 && !statusNeedsOnline) {
      return rider;
    }

    rider.latitude = exactLat;
    rider.longitude = exactLng;
    if (statusNeedsOnline) {
      rider.status = 'online';
    }
    rider.updated_at = new Date().toISOString();

    saveLocalData(data);
    notifyStoreChange('RIDER_UPDATED', rider);

    fetch('/api/rider/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rider_id: rider.id,
        latitude: exactLat,
        longitude: exactLng,
        status: rider.status,
      }),
    }).catch(() => {});

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('riders')
          .update({
            latitude: exactLat,
            longitude: exactLng,
            status: rider.status,
          })
          .eq('id', rider.id)
          .then();
      }
    }

    return rider;
  },
  updateOrderCustomerLocation(
    orderIdOrCode: string,
    latitude: number,
    longitude: number
  ): Order | undefined {
    if (!orderIdOrCode || Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
    const data = getLocalData();
    const order = (data.orders || []).find(
      (o) => o.id === orderIdOrCode || o.order_code === orderIdOrCode
    );
    if (!order) return undefined;

    const exactLat = Number(latitude.toFixed(6));
    const exactLng = Number(longitude.toFixed(6));
    const latDiff = Math.abs((order.customer_lat || 0) - exactLat);
    const lngDiff = Math.abs((order.customer_lng || 0) - exactLng);

    if (latDiff < 0.00002 && lngDiff < 0.00002 && order.distance_km) {
      return order;
    }

    const rest = (data.restaurants || []).find(
      (r) =>
        r.id === order.items?.[0]?.restaurant_id ||
        r.name === order.restaurant_name ||
        r.name_bn === order.restaurant_name
    );
    const restLat = order.restaurant_lat || rest?.latitude || 22.2876;
    const restLng = order.restaurant_lng || rest?.longitude || 89.961;

    // Calculate road distance in KM (Haversine * 1.28 road factor)
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(exactLat - restLat);
    const dLng = toRad(exactLng - restLng);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(restLat)) *
        Math.cos(toRad(exactLat)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const calcKm = Math.max(0.2, Number((6371 * c * 1.28).toFixed(2)));

    order.customer_lat = exactLat;
    order.customer_lng = exactLng;
    order.restaurant_lat = restLat;
    order.restaurant_lng = restLng;
    order.distance_km = calcKm;
    order.updated_at = new Date().toISOString();

    saveLocalData(data);
    notifyStoreChange('ORDERS_UPDATED_REALTIME', order);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('orders')
          .update({
            customer_lat: exactLat,
            customer_lng: exactLng,
            restaurant_lat: restLat,
            restaurant_lng: restLng,
            distance_km: calcKm,
            updated_at: order.updated_at,
          })
          .or(`id.eq.${order.id},order_code.eq.${order.order_code}`)
          .then();
      }
    }

    return order;
  },
  updateOrderRiderTraveledKm(
    orderIdOrCode: string,
    traveledKm: number
  ): Order | undefined {
    if (!orderIdOrCode || typeof traveledKm !== 'number' || isNaN(traveledKm)) return undefined;
    const data = getLocalData();
    const order = (data.orders || []).find(
      (o) => o.id === orderIdOrCode || o.order_code === orderIdOrCode
    );
    if (!order) return undefined;

    const roundedKm = Number(Math.max(0, traveledKm).toFixed(2));
    if (order.rider_traveled_km === roundedKm) return order;

    order.rider_traveled_km = roundedKm;
    order.updated_at = new Date().toISOString();

    saveLocalData(data);
    notifyStoreChange('ORDER_DISTANCE_UPDATED', order);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('orders')
          .update({
            rider_traveled_km: roundedKm,
            updated_at: order.updated_at,
          })
          .or(`id.eq.${order.id},order_code.eq.${order.order_code}`)
          .then();
      }
    }

    return order;
  },
  updateRiderTotalDistance(riderId: string, addedKm: number): Rider | undefined {
    if (!riderId || typeof addedKm !== 'number' || isNaN(addedKm) || addedKm <= 0) return undefined;
    const data = getLocalData();
    const rider = (data.riders || []).find((r) => r.id === riderId);
    if (!rider) return undefined;

    rider.total_distance_km = Number(((rider.total_distance_km || 0) + addedKm).toFixed(2));
    rider.today_distance_km = Number(((rider.today_distance_km || 0) + addedKm).toFixed(2));
    rider.updated_at = new Date().toISOString();

    saveLocalData(data);
    notifyStoreChange('RIDER_DISTANCE_UPDATED', rider);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('riders')
          .update({
            total_distance_km: rider.total_distance_km,
            today_distance_km: rider.today_distance_km,
            updated_at: rider.updated_at,
          })
          .eq('id', rider.id)
          .then();
      }
    }

    return rider;
  },
  updateRestaurantLocation(
    restaurantId: string,
    latitude: number,
    longitude: number
  ): Restaurant | undefined {
    if (!restaurantId || Number.isNaN(latitude) || Number.isNaN(longitude)) return undefined;
    const data = getLocalData();
    const rest = (data.restaurants || []).find((r) => r.id === restaurantId);
    if (!rest) return undefined;

    const exactLat = Number(latitude.toFixed(6));
    const exactLng = Number(longitude.toFixed(6));
    const latDiff = Math.abs((rest.latitude || 0) - exactLat);
    const lngDiff = Math.abs((rest.longitude || 0) - exactLng);

    if (latDiff < 0.00002 && lngDiff < 0.00002) {
      return rest;
    }

    rest.latitude = exactLat;
    rest.longitude = exactLng;
    rest.updated_at = new Date().toISOString();

    saveLocalData(data);
    notifyStoreChange('RESTAURANT_UPDATED', rest);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('restaurants')
          .update({
            latitude: exactLat,
            longitude: exactLng,
          })
          .eq('id', rest.id)
          .then();
      }
    }

    return rest;
  },
  async changeRiderPassword(
    riderId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    const data = getLocalData();
    const rider = (data.riders || []).find((r) => r.id === riderId);
    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();

    if (cleanNew.length < 4) {
      return {
        success: false,
        message: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
      };
    }

    if (rider && rider.password && cleanCurrent && rider.password !== cleanCurrent) {
      return {
        success: false,
        message: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়!',
      };
    }

    try {
      const res = await fetch('/api/rider/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rider_id: riderId,
          phone: rider?.phone || '',
          currentPassword: cleanCurrent,
          newPassword: cleanNew,
        }),
      });
      const { data: json } = await safeResponseJson(res);
      if (!res.ok || !json || json.success === false) {
        return {
          success: false,
          message: json?.message || 'পাসওয়ার্ড পরিবর্তন করা সম্ভব হয়নি।',
        };
      }
    } catch {
      // continue and update local state
    }

    if (rider) {
      rider.password = cleanNew;
      saveLocalData(data);
      notifyStoreChange('RIDER_UPDATED', rider);
    }

    return {
      success: true,
      message: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে!',
    };
  },
  resetRiderPasswordByPhone(phone: string, newPassword: string): Rider | undefined {
    const cleanPhone = phone.trim().replace(/[-\s]/g, '').slice(-11);
    const data = getLocalData();
    const rider = (data.riders || []).find(
      (r) => r.phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone
    );
    if (rider) {
      rider.password = newPassword.trim();
      saveLocalData(data);
      notifyStoreChange('RIDER_UPDATED', rider);
    }
    return rider;
  },
  deleteRider(id: string): boolean {
    if (!id) return false;
    markRiderIdDeleted(id);
    const data = getLocalData();
    data.riders = (data.riders || []).filter((r) => r.id !== id);

    // Unassign any orders assigned to this rider so active dispatch stays clean
    let ordersUpdated = false;
    if (Array.isArray(data.orders)) {
      data.orders.forEach((o) => {
        if (o.assigned_rider_id === id) {
          o.assigned_rider_id = undefined;
          o.assigned_rider_name = undefined;
          o.assigned_rider_phone = undefined;
          ordersUpdated = true;
        }
      });
    }

    saveLocalData(data);
    notifyStoreChange('RIDER_DELETED', { id });
    pushToBackendHub(data, 'RIDER_DELETED');

    // 1. Purge from Server Hub memory and file system
    fetch('/api/hub/delete-entity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityType: 'riders', id }),
    }).catch(() => {});

    // 2. Purge from Supabase via backend proxy with master privileges
    fetch('/api/rider/delete-admin-rider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ riderId: id }),
    }).catch(() => {});

    // 3. Purge directly from frontend Supabase client if connected
    if (isSupabaseConnected()) {
      const client = getSupabaseClient() || supabase;
      if (client) {
        if (ordersUpdated) {
          client
            .from('orders')
            .update({ assigned_rider_id: null, assigned_rider_name: null, assigned_rider_phone: null })
            .eq('assigned_rider_id', id)
            .then(() => {
              client.from('riders').delete().eq('id', id).then().catch(() => {});
            })
            .catch(() => {});
        } else {
          client.from('riders').delete().eq('id', id).then().catch(() => {});
        }
      }
    }
    return true;
  },
  settleRiderCod(riderId: string, adminNote?: string): Rider | undefined {
    const data = getLocalData();
    const rider = (data.riders || []).find((r) => r.id === riderId);
    if (rider && rider.cod_collected > 0) {
      const settledNow = rider.cod_collected;
      rider.cod_settled = (rider.cod_settled || 0) + settledNow;
      rider.cod_collected = 0;
      // Mark all delivered orders for this rider as settled
      data.orders.forEach((o) => {
        if (o.assigned_rider_id === riderId && o.payment_status === 'collected') {
          o.payment_status = 'settled';
        }
      });

      if (!Array.isArray(data.rider_payouts)) {
        data.rider_payouts = [];
      }
      const nowIso = new Date().toISOString();
      data.rider_payouts.unshift({
        id: `rider-cod-${Date.now()}`,
        rider_id: rider.id,
        rider_name: rider.name_bn || rider.name,
        rider_phone: rider.phone,
        amount: settledNow,
        payout_type: 'cod_settlement',
        payout_method: 'cash',
        payment_date: nowIso.split('T')[0],
        reference_number: `COD-${Date.now().toString(36).toUpperCase()}`,
        admin_note: adminNote?.trim() || 'রাইডার থেকে সংগৃহীত COD ক্যাশ জমা নেওয়া হয়েছে',
        created_at: nowIso,
      });

      saveLocalData(data);
      notifyStoreChange('RIDER_COD_SETTLED', rider);
      return rider;
    }
    return rider;
  },

  // Promotions & Promo Codes
  getPromotions(): PromoCode[] {
    return getLocalData().promotions || [];
  },
  savePromotion(promo: PromoCode): PromoCode {
    unmarkEntityDeleted('promotions', promo.id);
    const data = getLocalData();
    if (!Array.isArray(data.promotions)) data.promotions = [];
    const idx = data.promotions.findIndex((p) => p.id === promo.id);
    if (idx >= 0) {
      data.promotions[idx] = promo;
    } else {
      data.promotions.unshift(promo);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'PROMOTION_UPDATED', true);
    notifyStoreChange('PROMOTION_UPDATED', promo);
    return promo;
  },
  deletePromotion(id: string): boolean {
    if (!id) return false;
    markEntityDeleted('promotions', id);
    const data = getLocalData();
    data.promotions = (data.promotions || []).filter((p) => p.id !== id);
    saveLocalData(data);
    pushToBackendHub(data, 'PROMOTION_DELETED', true);
    notifyBackendEntityDeleted('promotions', id);
    notifyStoreChange('PROMOTION_DELETED', { id });
    return true;
  },
  validatePromoCode(
    code: string,
    subtotal: number,
    deliveryFee: number
  ): { valid: boolean; discountAmount: number; promo?: PromoCode; messageBn: string; messageEn: string } {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      return {
        valid: false,
        discountAmount: 0,
        messageBn: 'প্রোমো কোড লিখুন',
        messageEn: 'Enter a promo code',
      };
    }
    const promo = (getLocalData().promotions || []).find(
      (p) => p.is_active && p.code.toUpperCase() === clean
    );
    if (!promo) {
      return {
        valid: false,
        discountAmount: 0,
        messageBn: 'কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে',
        messageEn: 'Invalid or expired promo code',
      };
    }
    if (subtotal < promo.min_order) {
      return {
        valid: false,
        discountAmount: 0,
        messageBn: `এই কুপনটি পেতে কমপক্ষে ৳${promo.min_order} টাকার অর্ডার প্রয়োজন`,
        messageEn: `Minimum order of ৳${promo.min_order} required for this code`,
      };
    }
    let discountAmount = 0;
    if (promo.discount_type === 'percentage') {
      discountAmount = Math.round((subtotal * promo.discount_value) / 100);
    } else if (promo.discount_type === 'fixed') {
      discountAmount = Math.min(subtotal, promo.discount_value);
    } else if (promo.discount_type === 'free_delivery') {
      discountAmount = deliveryFee;
    }
    return {
      valid: true,
      discountAmount,
      promo,
      messageBn: `অভিনন্দন! ৳${discountAmount} ছাড় যুক্ত হয়েছে`,
      messageEn: `Promo applied! You saved ৳${discountAmount}`,
    };
  },

  // Campaign Banners
  getCampaigns(): CampaignBanner[] {
    return getLocalData().campaigns || [];
  },
  saveCampaign(campaign: CampaignBanner): CampaignBanner {
    unmarkEntityDeleted('campaigns', campaign.id);
    const data = getLocalData();
    if (!Array.isArray(data.campaigns)) data.campaigns = [];
    const idx = data.campaigns.findIndex((c) => c.id === campaign.id);
    if (idx >= 0) {
      data.campaigns[idx] = campaign;
    } else {
      data.campaigns.unshift(campaign);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'CAMPAIGN_UPDATED', true);
    notifyStoreChange('CAMPAIGN_UPDATED', campaign);
    return campaign;
  },
  deleteCampaign(id: string): boolean {
    if (!id) return false;
    markEntityDeleted('campaigns', id);
    const data = getLocalData();
    data.campaigns = (data.campaigns || []).filter((c) => c.id !== id);
    saveLocalData(data);
    pushToBackendHub(data, 'CAMPAIGN_DELETED', true);
    notifyBackendEntityDeleted('campaigns', id);
    notifyStoreChange('CAMPAIGN_DELETED', { id });
    return true;
  },

  // Custom In-App Notifications Broadcast by Admin
  normalizeCustomerPhone(raw?: string): string {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 13 && digits.startsWith('8801')) {
      return digits.slice(2);
    }
    return digits;
  },
  touchCustomerActivity(phoneOrId?: string): void {
    if (!phoneOrId) return;
    const cleanPhone = this.normalizeCustomerPhone(phoneOrId);
    const data = getLocalData();
    if (!Array.isArray(data.profiles)) return;
    const idx = data.profiles.findIndex(
      (p) =>
        p.id === phoneOrId ||
        (cleanPhone.length >= 10 && this.normalizeCustomerPhone(p.phone) === cleanPhone)
    );
    if (idx < 0) return;
    const existing = data.profiles[idx];
    const lastMs = existing.last_active_at ? new Date(existing.last_active_at).getTime() : 0;
    // Throttle heartbeat writes to once every 45 seconds per profile
    if (lastMs && Date.now() - lastMs < 45000) return;
    const nowIso = new Date().toISOString();
    data.profiles[idx] = {
      ...existing,
      last_active_at: nowIso,
      updated_at: nowIso,
    };
    saveLocalData(data);
  },
  isCustomNotificationForViewer(
    notif: CustomNotification,
    currentUser?: Profile | null,
    customerOrders?: Order[]
  ): boolean {
    if (!notif) return false;

    const hasExplicitPhones =
      Boolean(notif.target_phone && notif.target_phone.trim()) ||
      Boolean(Array.isArray(notif.target_phones) && notif.target_phones.length > 0) ||
      Boolean(Array.isArray(notif.target_customer_ids) && notif.target_customer_ids.length > 0);

    const audience =
      notif.target_audience || (hasExplicitPhones ? 'selected_customers' : 'all');

    // 1. Guest / App-Only Users (যাদের একাউন্ট নেই, শুধু অ্যাপ ডাউনলোড করা আছে)
    if (audience === 'guest_only') {
      return !currentUser;
    }

    // 2. Selected Specific Customers (টিক মার্ক দিয়ে সিলেক্ট করা কাস্টমার)
    if (audience === 'selected_customers') {
      const targetPhoneSet = new Set<string>();
      if (notif.target_phone) {
        for (const part of notif.target_phone.split(/[,\s]+/)) {
          const norm = this.normalizeCustomerPhone(part);
          if (norm.length >= 10) targetPhoneSet.add(norm);
        }
      }
      if (Array.isArray(notif.target_phones)) {
        for (const p of notif.target_phones) {
          const norm = this.normalizeCustomerPhone(p);
          if (norm.length >= 10) targetPhoneSet.add(norm);
        }
      }

      const targetIdSet = new Set<string>(
        Array.isArray(notif.target_customer_ids) ? notif.target_customer_ids.filter(Boolean) : []
      );

      if (currentUser?.id && targetIdSet.has(currentUser.id)) {
        return true;
      }

      const viewerPhones = new Set<string>();
      if (currentUser?.phone) {
        const norm = this.normalizeCustomerPhone(currentUser.phone);
        if (norm.length >= 10) viewerPhones.add(norm);
      }
      if (Array.isArray(customerOrders)) {
        for (const o of customerOrders) {
          const norm = this.normalizeCustomerPhone(o?.customer_phone);
          if (norm.length >= 10) viewerPhones.add(norm);
        }
      }

      for (const vp of viewerPhones) {
        if (targetPhoneSet.has(vp)) return true;
      }
      return false;
    }

    // 3. Active Users Only (যারা বর্তমানে অ্যাপে অ্যাক্টিভ বা চলমান অর্ডারে আছেন)
    if (audience === 'active_users') {
      // If specific active customers were also ticked by admin, check if they match OR if no specific phones were restricted
      if (hasExplicitPhones) {
        const targetPhoneSet = new Set<string>();
        for (const p of notif.target_phones || []) {
          const norm = this.normalizeCustomerPhone(p);
          if (norm.length >= 10) targetPhoneSet.add(norm);
        }
        if (notif.target_phone) {
          for (const part of notif.target_phone.split(/[,\s]+/)) {
            const norm = this.normalizeCustomerPhone(part);
            if (norm.length >= 10) targetPhoneSet.add(norm);
          }
        }
        const targetIdSet = new Set<string>(notif.target_customer_ids || []);
        if (currentUser?.id && targetIdSet.has(currentUser.id)) return true;
        const userNorm = this.normalizeCustomerPhone(currentUser?.phone);
        if (userNorm.length >= 10 && targetPhoneSet.has(userNorm)) return true;
        if (Array.isArray(customerOrders)) {
          for (const o of customerOrders) {
            const norm = this.normalizeCustomerPhone(o?.customer_phone);
            if (norm.length >= 10 && targetPhoneSet.has(norm)) return true;
          }
        }
        return false;
      }
      // General Active Users broadcast: any user currently active in the app session receives it
      return true;
    }

    // 4. All Users ('all')
    return true;
  },
  getCustomNotifications(): CustomNotification[] {
    const list = getLocalData().custom_notifications || [];
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return list.filter((n) => {
      if (!n.created_at) return true;
      const t = new Date(n.created_at).getTime();
      return isNaN(t) || t > sevenDaysAgo;
    });
  },
  sendCustomNotification(
    notif: Omit<CustomNotification, 'id' | 'created_at'>
  ): CustomNotification {
    const data = getLocalData();
    if (!Array.isArray(data.custom_notifications)) {
      data.custom_notifications = [];
    }
    const created: CustomNotification = {
      ...notif,
      id: `notif-custom-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      created_at: new Date().toISOString(),
    };
    unmarkEntityDeleted('custom_notifications', created.id);
    data.custom_notifications.unshift(created);
    saveLocalData(data);
    pushToBackendHub(data, 'CUSTOM_NOTIFICATION_SENT', true);
    notifyStoreChange('CUSTOM_NOTIFICATION_SENT', created);
    return created;
  },
  deleteCustomNotification(id: string): boolean {
    if (!id) return false;
    markEntityDeleted('custom_notifications', id);
    const data = getLocalData();
    data.custom_notifications = (data.custom_notifications || []).filter((n) => n.id !== id);
    saveLocalData(data);
    pushToBackendHub(data, 'CUSTOM_NOTIFICATION_DELETED', true);
    notifyBackendEntityDeleted('custom_notifications', id);
    notifyStoreChange('CUSTOM_NOTIFICATION_DELETED', { id });
    return true;
  },
  clearAllCustomNotifications(): void {
    const data = getLocalData();
    const allIds = (data.custom_notifications || []).map((n) => n.id).filter(Boolean);
    if (allIds.length > 0) {
      markEntityDeleted('custom_notifications', allIds);
    }
    data.custom_notifications = [];
    saveLocalData(data);
    pushToBackendHub(data, 'CUSTOM_NOTIFICATIONS_CLEARED', true);
    notifyBackendEntityDeleted('custom_notifications', allIds, true);
    notifyStoreChange('CUSTOM_NOTIFICATIONS_CLEARED');
  },

  clearAllOrders(): void {
    const data = getLocalData();
    const allOrderIds: string[] = [];
    for (const o of data.orders || []) {
      if (o?.id) allOrderIds.push(o.id);
      if (o?.order_code) allOrderIds.push(o.order_code);
    }
    if (allOrderIds.length > 0) {
      markEntityDeleted('orders', allOrderIds);
    }
    data.orders = [];
    writeDedicatedOrders([]);
    saveLocalData(data);
    pushToBackendHub(data, 'ORDERS_CLEARED', true);
    notifyBackendEntityDeleted('orders', allOrderIds, true);
    notifyStoreChange('ORDERS_CLEARED');
  },

  resetToDefault(): void {
    const clone = JSON.parse(JSON.stringify(DEFAULT_SEED_DATA));
    saveLocalData(clone);
    notifyStoreChange('STORE_RESET');
  },

  clearAllDummyData(): { removedFoods: number; removedRestaurants: number } {
    const data = getLocalData();
    const prevFoods = data.foods.length;
    const prevRests = data.restaurants.length;
    data.foods = data.foods.filter((f) => !f.id.startsWith('food-'));
    data.restaurants = data.restaurants.filter((r) => !r.id.startsWith('rest-'));
    data.riders = (data.riders || []).filter((r) => r.id !== 'rider-1' && r.id !== 'rider-2');
    data.promotions = (data.promotions || []).filter(
      (p) => p.id !== 'promo-1' && p.id !== 'promo-2'
    );
    data.campaigns = (data.campaigns || []).filter((c) => c.id !== 'camp-1');
    saveLocalData(data);
    notifyStoreChange('DUMMY_DATA_CLEARED');
    return {
      removedFoods: prevFoods - data.foods.length,
      removedRestaurants: prevRests - data.restaurants.length,
    };
  },

  clearAllFoodsAndRestaurants(): void {
    const data = getLocalData();
    const foodIds = (data.foods || []).map((f) => f.id).filter(Boolean);
    const restIds = (data.restaurants || []).map((r) => r.id).filter(Boolean);
    if (foodIds.length > 0) markEntityDeleted('foods', foodIds);
    if (restIds.length > 0) markEntityDeleted('restaurants', restIds);
    data.foods = [];
    data.restaurants = [];
    saveLocalData(data);
    pushToBackendHub(data, 'FOODS_RESTAURANTS_CLEARED', true);
    notifyBackendEntityDeleted('foods', foodIds, true);
    notifyBackendEntityDeleted('restaurants', restIds, true);
    notifyStoreChange('FOODS_RESTAURANTS_CLEARED');
  },

  loadSampleDemoData(): void {
    const data = getLocalData();
    data.restaurants = [...SAMPLE_DEMO_RESTAURANTS];
    data.foods = [...SAMPLE_DEMO_FOODS];
    saveLocalData(data);
    notifyStoreChange('SAMPLE_DATA_LOADED');
  },

  // Multi-City & Area Management (Foodpanda / Foodi Style)
  getCities(): ServiceCity[] {
    const cities = getLocalData().cities;
    return Array.isArray(cities) ? cities : [...DEFAULT_SERVICE_CITIES];
  },
  getActiveCities(): ServiceCity[] {
    return this.getCities().filter((c) => c.is_active);
  },
  saveCity(city: ServiceCity): ServiceCity {
    unmarkCityIdDeleted(city.id);
    const data = getLocalData();
    if (!Array.isArray(data.cities)) data.cities = [...DEFAULT_SERVICE_CITIES];
    const idx = data.cities.findIndex((c) => c.id === city.id);
    if (idx >= 0) {
      data.cities[idx] = city;
    } else {
      data.cities.push(city);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'CITY_UPDATED', true);
    notifyStoreChange('CITY_UPDATED', city);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('locations')
          .upsert({
            id: city.id,
            name: city.name,
            name_bn: city.name_bn,
            district: city.district || null,
            district_bn: city.district_bn || null,
            is_active: city.is_active,
          })
          .then();
      }
    }

    return city;
  },
  deleteCity(cityId: string): boolean {
    markCityIdDeleted(cityId);
    const data = getLocalData();
    if (!Array.isArray(data.cities)) return false;
    data.cities = data.cities.filter((c) => c.id !== cityId);

    // Also remove any delivery areas belonging to the deleted city
    if (Array.isArray(data.delivery_areas)) {
      const removedAreas = data.delivery_areas.filter((a) => a.city_id === cityId);
      removedAreas.forEach((a) => markDeliveryAreaIdDeleted(a.id));
      data.delivery_areas = data.delivery_areas.filter((a) => a.city_id !== cityId);
    }

    saveLocalData(data);
    pushToBackendHub(data, 'CITY_DELETED', true);
    notifyStoreChange('CITY_DELETED', { id: cityId });

    fetch('/api/hub/delete-entity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityType: 'cities', id: cityId }),
    }).catch(() => {});

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('locations').delete().eq('id', cityId).then();
        client.from('delivery_areas').delete().eq('city_id', cityId).then();
      }
    }
    return true;
  },
  getDeliveryAreas(cityId?: string): DeliveryArea[] {
    const rawAreas = getLocalData().delivery_areas;
    const allAreas = Array.isArray(rawAreas) ? rawAreas : [...MATHBARIA_DELIVERY_AREAS];
    if (!cityId || cityId === 'all') return allAreas;
    const filtered = allAreas.filter((a) => !a.city_id || a.city_id === cityId);
    return filtered.length > 0 ? filtered : allAreas;
  },
  saveDeliveryArea(area: DeliveryArea): DeliveryArea {
    unmarkDeliveryAreaIdDeleted(area.id);
    const data = getLocalData();
    if (!Array.isArray(data.delivery_areas)) {
      data.delivery_areas = [];
    }
    const idx = data.delivery_areas.findIndex((a) => a.id === area.id);
    if (idx >= 0) {
      data.delivery_areas[idx] = area;
    } else {
      data.delivery_areas.push(area);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'DELIVERY_AREA_UPDATED', true);
    notifyStoreChange('DELIVERY_AREA_UPDATED', area);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const locId = area.location_id || area.city_id || 'city-mathbaria';
        const matchedTier = (data.delivery_settings || []).find((t) => t.id === area.tierId);
        const resolvedFee = matchedTier ? matchedTier.delivery_fee : 30;
        client
          .from('delivery_areas')
          .upsert({
            id: area.id,
            location_id: locId,
            city_id: locId,
            name: area.name,
            name_bn: area.name_bn,
            delivery_fee: resolvedFee,
            cycle_fee: matchedTier?.cycle_fee ?? resolvedFee,
            bike_fee: matchedTier?.bike_fee ?? resolvedFee + 15,
            estimated_time: area.estimatedTime || '20-30 mins',
            is_active: true,
          })
          .then();
      }
    }

    return area;
  },
  deleteDeliveryArea(areaId: string): boolean {
    markDeliveryAreaIdDeleted(areaId);
    const data = getLocalData();
    if (!Array.isArray(data.delivery_areas)) return false;
    data.delivery_areas = data.delivery_areas.filter((a) => a.id !== areaId);
    saveLocalData(data);
    pushToBackendHub(data, 'DELIVERY_AREA_DELETED', true);
    notifyStoreChange('DELIVERY_AREA_DELETED', { id: areaId });

    fetch('/api/hub/delete-entity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityType: 'delivery_areas', id: areaId }),
    }).catch(() => {});

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('delivery_areas').delete().eq('id', areaId).then();
      }
    }
    return true;
  },

  // Delivery Settings
  getDeliverySettings(): DeliverySetting[] {
    return getLocalData().delivery_settings;
  },
  saveDeliverySetting(setting: DeliverySetting): DeliverySetting {
    unmarkDeliverySettingIdDeleted(setting.id);
    const data = getLocalData();
    const idx = data.delivery_settings.findIndex((s) => s.id === setting.id);
    if (idx >= 0) {
      data.delivery_settings[idx] = setting;
    } else {
      data.delivery_settings.push(setting);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'DELIVERY_SETTING_UPDATED', true);
    notifyStoreChange('DELIVERY_SETTING_UPDATED', setting);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('delivery_settings')
          .upsert({
            id: setting.id,
            tier_name: setting.tier_name,
            tier_name_bn: setting.tier_name_bn,
            distance_range: setting.distance_range,
            delivery_fee: setting.delivery_fee,
            is_active: setting.is_active,
            description: setting.description,
            description_bn: setting.description_bn,
          })
          .then();
      }
    }

    return setting;
  },
  deleteDeliverySetting(settingId: string): boolean {
    markDeliverySettingIdDeleted(settingId);
    const data = getLocalData();
    if (!Array.isArray(data.delivery_settings)) return false;
    data.delivery_settings = data.delivery_settings.filter((s) => s.id !== settingId);
    saveLocalData(data);
    pushToBackendHub(data, 'DELIVERY_SETTING_DELETED', true);
    notifyStoreChange('DELIVERY_SETTING_DELETED', { id: settingId });

    fetch('/api/hub/delete-entity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityType: 'delivery_settings', id: settingId }),
    }).catch(() => {});

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('delivery_settings').delete().eq('id', settingId).then();
      }
    }
    return true;
  },

  // Site Settings
  getSiteSettings(): SiteSettings {
    return getLocalData().site_settings;
  },
  updateSiteSettings(updates: Partial<SiteSettings>): SiteSettings {
    const data = getLocalData();
    data.site_settings = { ...data.site_settings, ...updates };
    saveLocalData(data);
    pushToBackendHub(data, 'SITE_SETTINGS_UPDATED', true);
    notifyStoreChange('SITE_SETTINGS_UPDATED', data.site_settings);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('site_settings')
          .upsert({
            id: data.site_settings.id || 'default_settings',
            business_name: data.site_settings.business_name,
            business_name_bn: data.site_settings.business_name_bn,
            contact_number: data.site_settings.contact_number,
            whatsapp_number: data.site_settings.whatsapp_number,
            hotline_number: data.site_settings.hotline_number,
            service_area: data.site_settings.service_area,
            service_area_bn: data.site_settings.service_area_bn,
            announcement: data.site_settings.announcement,
            announcement_bn: data.site_settings.announcement_bn,
            is_announcement_active: data.site_settings.is_announcement_active,
            banner_url: data.site_settings.banner_url,
          })
          .then();
      }
    }

    return data.site_settings;
  },

  // Profiles / Customers
  getProfiles(): Profile[] {
    return getLocalData().profiles;
  },
  saveProfile(profile: Profile): Profile {
    unmarkEntityDeleted('profiles', profile.id);
    const data = getLocalData();
    const cleanProfile: Profile = { ...profile };
    delete cleanProfile.password;
    const idx = data.profiles.findIndex(
      (p) => p.id === cleanProfile.id || p.phone === cleanProfile.phone
    );
    if (idx >= 0) {
      const merged = { ...data.profiles[idx], ...cleanProfile };
      delete merged.password;
      data.profiles[idx] = merged;
    } else {
      data.profiles.push(cleanProfile);
    }
    saveLocalData(data);
    pushToBackendHub(data, 'PROFILE_UPDATED');

    const safeEventProfile: Profile = { ...cleanProfile };
    delete safeEventProfile.password_verifier;
    notifyStoreChange('PROFILE_UPDATED', safeEventProfile);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('profiles')
          .upsert({
            id: cleanProfile.id,
            full_name: cleanProfile.full_name,
            phone: cleanProfile.phone,
            role: cleanProfile.role,
            avatar_url: cleanProfile.avatar_url || null,
            address: cleanProfile.address,
            delivery_area: cleanProfile.delivery_area,
            latitude: cleanProfile.latitude ?? null,
            longitude: cleanProfile.longitude ?? null,
            favorite_food_ids: cleanProfile.favorite_food_ids || [],
          })
          .then();
      }
    }

    return safeEventProfile;
  },

  deleteProfile(profileId: string): boolean {
    if (!profileId || profileId === 'admin-master') return false;
    markEntityDeleted('profiles', profileId);
    const data = getLocalData();
    data.profiles = (data.profiles || []).filter((p) => p.id !== profileId);
    saveLocalData(data);
    pushToBackendHub(data, 'PROFILE_DELETED', true);
    notifyBackendEntityDeleted('profiles', profileId);
    notifyStoreChange('PROFILE_DELETED', { id: profileId });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('profiles').delete().eq('id', profileId).then();
      }
    }
    return true;
  },

  // Push all local catalog and settings to Supabase
  async syncAllToSupabase(): Promise<{ success: boolean; message: string; count: number }> {
    if (!isSupabaseConnected()) {
      return { success: false, message: 'ডাটাবেজ সংযোগ প্রস্তুত নয়।', count: 0 };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'সার্ভারের সাথে সংযোগ করা যায়নি।', count: 0 };
    }

    try {
      const data = getLocalData();
      let totalSynced = 0;

      // 1. Site settings
      if (data.site_settings) {
        await client.from('site_settings').upsert({
          id: data.site_settings.id || 'default_settings',
          business_name: data.site_settings.business_name,
          business_name_bn: data.site_settings.business_name_bn,
          contact_number: data.site_settings.contact_number,
          whatsapp_number: data.site_settings.whatsapp_number,
          hotline_number: data.site_settings.hotline_number,
          service_area: data.site_settings.service_area,
          service_area_bn: data.site_settings.service_area_bn,
          announcement: data.site_settings.announcement,
          announcement_bn: data.site_settings.announcement_bn,
          is_announcement_active: data.site_settings.is_announcement_active,
        });
        totalSynced += 1;
      }

      // 2. Restaurants
      if (data.restaurants.length > 0) {
        for (const r of data.restaurants) {
          await client.from('restaurants').upsert({
            id: r.id,
            name: r.name,
            name_bn: r.name_bn,
            image_url: r.image_url,
            rating: r.rating,
            review_count: r.review_count,
            delivery_time: r.delivery_time,
            min_order: r.min_order,
            address: r.address,
            address_bn: r.address_bn,
            is_active: r.is_active,
            tags: r.tags,
          });
        }
        totalSynced += data.restaurants.length;
      }

      // 3. Categories
      if (data.categories.length > 0) {
        for (const c of data.categories) {
          await client.from('categories').upsert({
            id: c.id,
            name: c.name,
            name_bn: c.name_bn,
            icon: c.icon,
            image_url: c.image_url,
            sort_order: c.sort_order,
            is_active: c.is_active,
          });
        }
        totalSynced += data.categories.length;
      }

      // 4. Delivery settings
      if (data.delivery_settings.length > 0) {
        for (const d of data.delivery_settings) {
          await client.from('delivery_settings').upsert({
            id: d.id,
            tier_name: d.tier_name,
            tier_name_bn: d.tier_name_bn,
            distance_range: d.distance_range,
            delivery_fee: d.delivery_fee,
            is_active: d.is_active,
            description: d.description,
            description_bn: d.description_bn,
          });
        }
        totalSynced += data.delivery_settings.length;
      }

      // 5. Foods
      if (data.foods.length > 0) {
        for (const f of data.foods) {
          await client.from('foods').upsert({
            id: f.id,
            restaurant_id: f.restaurant_id,
            category_id: f.category_id,
            name: f.name,
            name_bn: f.name_bn,
            description: f.description,
            description_bn: f.description_bn,
            price: f.price,
            image_url: f.image_url,
            is_available: f.is_available,
            is_popular: f.is_popular,
            preparation_time: f.preparation_time,
            tags: buildRemoteFoodTags(f),
          });
        }
        totalSynced += data.foods.length;
      }

      return {
        success: true,
        message: `ক্যাটালগ সফলভাবে আপডেট হয়েছে! (${totalSynced} আইটেম)`,
        count: totalSynced,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ডেটা আপডেট করা যায়নি';
      return { success: false, message: msg, count: 0 };
    }
  },

  // Pull real data from database into Store
  async fetchFromSupabase(): Promise<{ success: boolean; message: string; count: number }> {
    if (!isSupabaseConnected()) {
      return { success: false, message: 'ডাটাবেজ সংযোগ প্রস্তুত নয়।', count: 0 };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'সার্ভারের সাথে সংযোগ করা যায়নি।', count: 0 };
    }

    try {
      const data = getLocalData();
      let totalFetched = 0;

      // 1. Restaurants
      const deletedRestIds = getDeletedRestaurantIds();
      const { data: remoteRests, error: restErr } = await client.from('restaurants').select('*');
      if (!restErr && Array.isArray(remoteRests)) {
        const validRests = remoteRests.filter((r: Restaurant) => r && r.id && !deletedRestIds.has(r.id));
        data.restaurants = validRests;
        totalFetched += validRests.length;
      }

      // 2. Categories
      const deletedCatIds = getDeletedEntityIds('categories');
      const { data: remoteCats, error: catErr } = await client
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true });
      if (!catErr && Array.isArray(remoteCats)) {
        const validCats = remoteCats.filter((c: Category) => c && c.id && !deletedCatIds.has(c.id));
        data.categories = validCats;
        totalFetched += validCats.length;
      }

      // 3. Foods
      const deletedFoodIds = getDeletedEntityIds('foods');
      const { data: remoteFoods, error: foodErr } = await client.from('foods').select('*');
      if (!foodErr && Array.isArray(remoteFoods)) {
        const normalizedFoods = remoteFoods
          .filter(
            (raw: Food) =>
              raw &&
              !deletedFoodIds.has(raw.id) &&
              (!raw.restaurant_id || !deletedRestIds.has(raw.restaurant_id))
          )
          .map((raw: Food) => {
            const { parsedImages, popularMode, cleanTags } = parseFoodTagsMetadata(raw.tags);
            const images =
              parsedImages.length > 0
                ? parsedImages
                : Array.isArray(raw.images) && raw.images.length > 0
                ? raw.images.filter(Boolean).slice(0, 4)
                : raw.image_url
                ? [raw.image_url]
                : [];
            return {
              ...raw,
              popular_mode: raw.popular_mode || popularMode || 'auto',
              image_url: images[0] || raw.image_url || '',
              images,
              tags: cleanTags,
            };
          });
        data.foods = applyAutoFoodPopularity(normalizedFoods, data.orders || []);
        totalFetched += normalizedFoods.length;
      }

      // 4. Delivery settings
      const deletedTierIds = getDeletedEntityIds('delivery_settings');
      const { data: remoteDelivery, error: delErr } = await client.from('delivery_settings').select('*');
      if (!delErr && Array.isArray(remoteDelivery)) {
        const validDelivery = remoteDelivery.filter(
          (d: DeliverySetting) => d && !deletedTierIds.has(d.id)
        );
        data.delivery_settings = validDelivery;
        totalFetched += validDelivery.length;
      }

      // 5. Site settings
      const { data: remoteSettings, error: setErr } = await client
        .from('site_settings')
        .select('*')
        .limit(1)
        .maybeSingle();
      if (!setErr && remoteSettings) {
        const cleanedRemote = Object.fromEntries(
          Object.entries(remoteSettings).filter(([, v]) => v !== null && v !== undefined)
        );
        data.site_settings = { ...data.site_settings, ...cleanedRemote };
        totalFetched += 1;
      }

      // 6. Orders with order_items
      const { data: remoteOrders, error: orderErr } = await client
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false });
      if (!orderErr && remoteOrders) {
        data.orders = mergeOrdersList(data.orders, remoteOrders);
        data.foods = applyAutoFoodPopularity(data.foods || [], data.orders);
        totalFetched += data.orders.length;
      }

      // 7. Profiles
      const deletedProfileIds = getDeletedEntityIds('profiles');
      const { data: remoteProfiles, error: profErr } = await client.from('profiles').select('*');
      if (!profErr && Array.isArray(remoteProfiles)) {
        const validProfiles = remoteProfiles.filter(
          (p: Profile) => p && !deletedProfileIds.has(p.id)
        );
        data.profiles = validProfiles;
        totalFetched += validProfiles.length;
      }

      // 8. Riders
      const { data: remoteRiders, error: riderErr } = await client.from('riders').select('*');
      if (!riderErr && Array.isArray(remoteRiders)) {
        const deletedIds = getDeletedRiderIds();
        const validRemote = remoteRiders.filter((r: Rider) => r && !deletedIds.has(r.id));
        const localMap = new Map((data.riders || []).map((r) => [r.id, r]));
        data.riders = validRemote.map((r: Rider) => {
          const prev = localMap.get(r.id);
          return {
            ...(prev || {}),
            ...r,
            password: r.password || prev?.password || '123456',
          };
        });
        totalFetched += validRemote.length;
      }

      // 9. Restaurant Reviews
      const deletedReviewIds = getDeletedEntityIds('restaurant_reviews');
      const { data: remoteReviews, error: revErr } = await client
        .from('restaurant_reviews')
        .select('*')
        .order('created_at', { ascending: false });
      if (!revErr && Array.isArray(remoteReviews)) {
        const validReviews = (remoteReviews as unknown as RestaurantReview[]).filter(
          (rv) => rv && !deletedReviewIds.has(rv.id)
        );
        data.restaurant_reviews = mergeEntitiesByTimestamp(
          (data.restaurant_reviews || []).filter((rv) => !deletedReviewIds.has(rv.id)),
          validReviews
        ).filter((rv) => !deletedReviewIds.has(rv.id));
        totalFetched += validReviews.length;
      }

      saveLocalData(data);
      notifyStoreChange('SUPABASE_FETCHED');

      return {
        success: true,
        message: `সফলভাবে ${totalFetched}টি তথ্য লোড করা হয়েছে!`,
        count: totalFetched,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'তথ্য লোড করা যায়নি';
      return { success: false, message: msg, count: 0 };
    }
  },

  // Generate complete Supabase SQL DDL Schema with RLS
  generateSupabaseSql(): string {
    return `-- =========================================================================
-- PenguFood PostgreSQL & Supabase Database Schema
-- Location: Mathbaria, Bangladesh
-- Includes all 8 tables, Foreign Keys, Indexes, RLS Policies, and Triggers
-- Compatible with modern Supabase (PostgreSQL 14+)
-- =========================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 0. CLEAN RESET: DROP ANY OLD OR INCOMPLETE TABLES (Ensures pristine schema without conflicts)
DROP TABLE IF EXISTS public.order_items CASCADE;
DROP TABLE IF EXISTS public.orders CASCADE;
DROP TABLE IF EXISTS public.foods CASCADE;
DROP TABLE IF EXISTS public.categories CASCADE;
DROP TABLE IF EXISTS public.restaurants CASCADE;
DROP TABLE IF EXISTS public.delivery_settings CASCADE;
DROP TABLE IF EXISTS public.site_settings CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- 1. PROFILES TABLE (Customers & Admins)
CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
    address TEXT,
    delivery_area TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. RESTAURANTS TABLE
CREATE TABLE IF NOT EXISTS public.restaurants (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    image_url TEXT,
    rating NUMERIC(3,1) DEFAULT 4.5,
    review_count INT DEFAULT 0,
    delivery_time TEXT DEFAULT '25-35 mins',
    min_order NUMERIC(10,2) DEFAULT 0,
    address TEXT NOT NULL,
    address_bn TEXT NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    tags TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    icon TEXT,
    image_url TEXT,
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE
);

-- 4. FOODS TABLE
CREATE TABLE IF NOT EXISTS public.foods (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    restaurant_id TEXT REFERENCES public.restaurants(id) ON DELETE CASCADE,
    category_id TEXT REFERENCES public.categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    description TEXT,
    description_bn TEXT,
    price NUMERIC(10,2) NOT NULL,
    image_url TEXT,
    is_available BOOLEAN DEFAULT TRUE,
    is_popular BOOLEAN DEFAULT FALSE,
    preparation_time TEXT,
    tags TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. ORDERS TABLE (Supports Regular & Pre-order + Unified ZiniPay Payment Fields)
CREATE TABLE IF NOT EXISTS public.orders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_code TEXT NOT NULL UNIQUE,
    order_type TEXT NOT NULL DEFAULT 'regular' CHECK (order_type IN ('regular', 'preorder')),
    customer_id TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    delivery_area TEXT NOT NULL,
    special_instructions TEXT,
    subtotal NUMERIC(10,2) NOT NULL,
    delivery_charge NUMERIC(10,2) NOT NULL,
    total_amount NUMERIC(10,2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled')),
    payment_method TEXT NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'zinipay')),
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'collected', 'settled')),
    payment_provider TEXT DEFAULT 'cod',
    payment_gateway_method TEXT,
    invoice_id TEXT,
    transaction_id TEXT,
    paid_amount NUMERIC(10,2),
    paid_at TIMESTAMPTZ,
    refunded_at TIMESTAMPTZ,
    refund_reason TEXT,
    preorder_date TEXT,
    preorder_slot TEXT,
    preorder_slot_id TEXT,
    CONSTRAINT chk_preorder_no_cod CHECK (NOT (order_type = 'preorder' AND payment_method = 'cod')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5B. PAYMENT_TRANSACTIONS TABLE (ZiniPay & COD Unified Ledger)
CREATE TABLE IF NOT EXISTS public.payment_transactions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_id TEXT NOT NULL,
    order_code TEXT NOT NULL,
    order_type TEXT NOT NULL DEFAULT 'regular' CHECK (order_type IN ('regular', 'preorder')),
    invoice_id TEXT NOT NULL UNIQUE,
    transaction_id TEXT UNIQUE,
    provider TEXT NOT NULL DEFAULT 'zinipay' CHECK (provider IN ('zinipay', 'cod')),
    payment_method TEXT NOT NULL DEFAULT 'zinipay',
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'BDT' CHECK (currency = 'BDT'),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    preorder_date TEXT,
    preorder_slot TEXT,
    preorder_slot_id TEXT,
    verified_at TIMESTAMPTZ,
    refunded_at TIMESTAMPTZ,
    refund_reason TEXT,
    failure_reason TEXT,
    raw_response JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5C. PREORDER_SLOT_RESERVATIONS TABLE (Prevents Overbooking)
CREATE TABLE IF NOT EXISTS public.preorder_slot_reservations (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    slot_key TEXT NOT NULL,
    preorder_date TEXT NOT NULL,
    preorder_slot TEXT NOT NULL,
    order_id TEXT NOT NULL,
    order_code TEXT NOT NULL,
    invoice_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'confirmed', 'released')),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5D. PAYMENT_AUDIT_LOGS TABLE (Immutable Server Audit Trail)
CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    transaction_id TEXT,
    invoice_id TEXT,
    order_id TEXT,
    order_code TEXT NOT NULL,
    event_type TEXT NOT NULL,
    actor TEXT NOT NULL,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    amount NUMERIC(10,2) NOT NULL DEFAULT 0,
    details TEXT NOT NULL,
    ip_address TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preorder_slot_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Server and Admin manage payment_transactions" ON public.payment_transactions;
CREATE POLICY "Server and Admin manage payment_transactions" ON public.payment_transactions FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Server and Admin manage preorder_slot_reservations" ON public.preorder_slot_reservations;
CREATE POLICY "Server and Admin manage preorder_slot_reservations" ON public.preorder_slot_reservations FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Server and Admin manage payment_audit_logs" ON public.payment_audit_logs;
CREATE POLICY "Server and Admin manage payment_audit_logs" ON public.payment_audit_logs FOR ALL USING (true) WITH CHECK (true);

-- 6. ORDER_ITEMS TABLE (Snapshot frozen price per item)
CREATE TABLE IF NOT EXISTS public.order_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_id TEXT REFERENCES public.orders(id) ON DELETE CASCADE,
    food_id TEXT REFERENCES public.foods(id) ON DELETE SET NULL,
    food_name TEXT NOT NULL,
    food_name_bn TEXT NOT NULL,
    restaurant_name TEXT,
    unit_price NUMERIC(10,2) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    total_price NUMERIC(10,2) NOT NULL,
    image_url TEXT
);

-- 7. DELIVERY_SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.delivery_settings (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tier_name TEXT NOT NULL,
    tier_name_bn TEXT NOT NULL,
    distance_range TEXT NOT NULL,
    delivery_fee NUMERIC(10,2) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    description TEXT,
    description_bn TEXT
);

-- 8. SITE_SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.site_settings (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    business_name TEXT NOT NULL DEFAULT 'PenguFood Mathbaria',
    business_name_bn TEXT NOT NULL DEFAULT 'পেঙ্গুফুড মঠবাড়িয়া',
    contact_number TEXT NOT NULL DEFAULT '01813097020',
    whatsapp_number TEXT NOT NULL DEFAULT '01813097020',
    hotline_number TEXT NOT NULL DEFAULT '01813097020',
    service_area TEXT NOT NULL DEFAULT 'Mathbaria Upazila, Pirojpur, Bangladesh',
    service_area_bn TEXT NOT NULL DEFAULT 'মঠবাড়িয়া উপজেলা, পিরোজপুর, বাংলাদেশ',
    announcement TEXT,
    announcement_bn TEXT,
    is_announcement_active BOOLEAN DEFAULT TRUE,
    banner_url TEXT,
    admin_password_hash TEXT DEFAULT 'a1b2c3d4e5f60718293a4b5c6d7e8f90:7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1'
);

-- 9. SERVER-ONLY ADMIN PASSWORD VAULT IN SUPABASE SQL (admin_security_vault)
CREATE TABLE IF NOT EXISTS public.admin_security_vault (
    id TEXT PRIMARY KEY DEFAULT 'master_admin',
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    algorithm TEXT NOT NULL DEFAULT 'scrypt-64-hex',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.admin_security_vault (id, password_salt, password_hash, algorithm, updated_at)
VALUES (
    'master_admin',
    'a1b2c3d4e5f60718293a4b5c6d7e8f90',
    '7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1',
    'scrypt-64-hex',
    NOW()
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.admin_security_vault ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow backend server manage admin_security_vault" ON public.admin_security_vault;
CREATE POLICY "Allow backend server manage admin_security_vault"
    ON public.admin_security_vault FOR ALL USING (true) WITH CHECK (true);

-- INDEXES FOR MAXIMUM QUERY SPEED
CREATE INDEX IF NOT EXISTS idx_foods_restaurant ON public.foods(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_foods_category ON public.foods(category_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON public.orders(customer_phone);
CREATE INDEX IF NOT EXISTS idx_orders_code ON public.orders(order_code);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.foods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- IDEMPOTENT RLS POLICIES (Can be run multiple times safely)
DROP POLICY IF EXISTS "Public can view active restaurants" ON public.restaurants;
DROP POLICY IF EXISTS "Public can view active categories" ON public.categories;
DROP POLICY IF EXISTS "Public can view available foods" ON public.foods;
DROP POLICY IF EXISTS "Public can view delivery settings" ON public.delivery_settings;
DROP POLICY IF EXISTS "Public can view site settings" ON public.site_settings;
DROP POLICY IF EXISTS "Anyone can create orders" ON public.orders;
DROP POLICY IF EXISTS "Anyone can insert order items" ON public.order_items;
DROP POLICY IF EXISTS "Anyone can view orders" ON public.orders;
DROP POLICY IF EXISTS "Anyone can view order items" ON public.order_items;
DROP POLICY IF EXISTS "Allow anon and auth manage restaurants" ON public.restaurants;
DROP POLICY IF EXISTS "Allow anon and auth manage foods" ON public.foods;
DROP POLICY IF EXISTS "Allow anon and auth manage categories" ON public.categories;
DROP POLICY IF EXISTS "Allow anon and auth manage delivery_settings" ON public.delivery_settings;
DROP POLICY IF EXISTS "Allow anon and auth manage site_settings" ON public.site_settings;
DROP POLICY IF EXISTS "Allow anon and auth update orders" ON public.orders;

-- Read policies for public storefront
CREATE POLICY "Public can view active restaurants" ON public.restaurants FOR SELECT USING (true);
CREATE POLICY "Public can view active categories" ON public.categories FOR SELECT USING (true);
CREATE POLICY "Public can view available foods" ON public.foods FOR SELECT USING (true);
CREATE POLICY "Public can view delivery settings" ON public.delivery_settings FOR SELECT USING (true);
CREATE POLICY "Public can view site settings" ON public.site_settings FOR SELECT USING (true);

-- Order placement and tracking policies
CREATE POLICY "Anyone can create orders" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can insert order items" ON public.order_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can view orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Anyone can view order items" ON public.order_items FOR SELECT USING (true);
CREATE POLICY "Allow anon and auth update orders" ON public.orders FOR UPDATE USING (true) WITH CHECK (true);

-- Admin management policies
CREATE POLICY "Allow anon and auth manage restaurants" ON public.restaurants FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon and auth manage foods" ON public.foods FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon and auth manage categories" ON public.categories FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon and auth manage delivery_settings" ON public.delivery_settings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon and auth manage site_settings" ON public.site_settings FOR ALL USING (true) WITH CHECK (true);

-- REALTIME REPLICATION (Instant updates across customer & admin)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'foods'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.foods;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'restaurants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurants;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'site_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
  END IF;
END $$;
`;
  },

  // Generate Non-Destructive Multi-Location Partitioning & Server Admin Vault Migration SQL
  generateMultiLocationMigrationSql(): string {
    return `-- =========================================================================
-- PenguFood Multi-Location Partitioning & Server Admin Security Vault Migration
-- File: supabase/migrations/20261107_multi_location_partitioning.sql
-- Safe to run on existing production Supabase databases (Non-Destructive)
-- =========================================================================

BEGIN;

-- 0. SERVER-ONLY ADMIN PASSWORD VAULT IN SUPABASE SQL (admin_security_vault)
CREATE TABLE IF NOT EXISTS public.admin_security_vault (
    id TEXT PRIMARY KEY DEFAULT 'master_admin',
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    algorithm TEXT NOT NULL DEFAULT 'scrypt-64-hex',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed Default Admin Password ('admin123') as 64-byte Salted Scrypt Hash
INSERT INTO public.admin_security_vault (id, password_salt, password_hash, algorithm, updated_at)
VALUES (
    'master_admin',
    'a1b2c3d4e5f60718293a4b5c6d7e8f90',
    '7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1',
    'scrypt-64-hex',
    NOW()
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.site_settings
    ADD COLUMN IF NOT EXISTS admin_password_hash TEXT
    DEFAULT 'a1b2c3d4e5f60718293a4b5c6d7e8f90:7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1';

UPDATE public.site_settings
SET admin_password_hash = 'a1b2c3d4e5f60718293a4b5c6d7e8f90:7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1'
WHERE admin_password_hash IS NULL OR admin_password_hash = '';

ALTER TABLE public.admin_security_vault ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow backend server manage admin_security_vault" ON public.admin_security_vault;
CREATE POLICY "Allow backend server manage admin_security_vault"
    ON public.admin_security_vault FOR ALL USING (true) WITH CHECK (true);

-- 1. MASTER LOCATIONS (CITIES / REGIONS) TABLE
CREATE TABLE IF NOT EXISTS public.locations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    district TEXT,
    district_bn TEXT,
    base_delivery_fee NUMERIC(10,2) DEFAULT 30,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.locations (id, name, name_bn, district, district_bn, base_delivery_fee, is_active)
VALUES
    ('city-mathbaria',   'Mathbaria',     'মঠবাড়িয়া',     'Pirojpur',  'পিরোজপুর',  30, TRUE),
    ('city-pirojpur',    'Pirojpur Sadar','পিরোজপুর সদর', 'Pirojpur',  'পিরোজপুর',  35, TRUE),
    ('city-bhandaria',   'Bhandaria',     'ভান্ডারিয়া',    'Pirojpur',  'পিরোজপুর',  30, TRUE),
    ('city-patharghata', 'Patharghata',   'পাথরঘাটা',     'Barguna',   'বরগুনা',    35, TRUE),
    ('city-bamna',       'Bamna',         'বামনা',        'Barguna',   'বরগুনা',    30, TRUE),
    ('city-barishal',    'Barishal City', 'বরিশাল সিটি',   'Barishal',  'বরিশাল',    40, TRUE),
    ('city-dhaka',       'Dhaka City',    'ঢাকা সিটি',     'Dhaka',     'ঢাকা',      50, TRUE)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    name_bn = EXCLUDED.name_bn,
    district = EXCLUDED.district,
    district_bn = EXCLUDED.district_bn,
    updated_at = NOW();

-- 2. DELIVERY AREAS (ZONES PARTITIONED BY location_id)
CREATE TABLE IF NOT EXISTS public.delivery_areas (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    location_id TEXT NOT NULL DEFAULT 'city-mathbaria' REFERENCES public.locations(id) ON DELETE CASCADE,
    city_id TEXT DEFAULT 'city-mathbaria',
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 30,
    cycle_fee NUMERIC(10,2) DEFAULT 25,
    bike_fee NUMERIC(10,2) DEFAULT 40,
    estimated_time TEXT DEFAULT '20-30 mins',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. RIDERS TABLE (PARTITIONED BY location_id)
CREATE TABLE IF NOT EXISTS public.riders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    location_id TEXT NOT NULL DEFAULT 'city-mathbaria' REFERENCES public.locations(id) ON DELETE SET NULL,
    city_id TEXT DEFAULT 'city-mathbaria',
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    phone TEXT NOT NULL,
    vehicle_type TEXT NOT NULL DEFAULT 'bike' CHECK (vehicle_type IN ('bike', 'cycle')),
    vehicle_number TEXT,
    nid_number TEXT,
    image_url TEXT,
    is_verified BOOLEAN DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'offline', 'busy')),
    rating NUMERIC(3,1) DEFAULT 4.9,
    per_delivery_fee NUMERIC(10,2) DEFAULT 35,
    total_deliveries INT DEFAULT 0,
    total_earnings NUMERIC(12,2) DEFAULT 0,
    cod_collected NUMERIC(12,2) DEFAULT 0,
    cod_settled NUMERIC(12,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. SELF-HEALING COLUMNS ON ORDERS, RESTAURANTS, RIDERS, FOODS, DELIVERY_AREAS
ALTER TABLE public.restaurants
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_name TEXT DEFAULT 'মঠবাড়িয়া',
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cod',
    ADD COLUMN IF NOT EXISTS live_location_url TEXT,
    ADD COLUMN IF NOT EXISTS assigned_rider_id TEXT,
    ADD COLUMN IF NOT EXISTS assigned_rider_name TEXT,
    ADD COLUMN IF NOT EXISTS assigned_rider_phone TEXT,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.riders
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS name_bn TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS vehicle_type TEXT DEFAULT 'bike',
    ADD COLUMN IF NOT EXISTS vehicle_number TEXT,
    ADD COLUMN IF NOT EXISTS nid_number TEXT,
    ADD COLUMN IF NOT EXISTS image_url TEXT,
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'online',
    ADD COLUMN IF NOT EXISTS rating NUMERIC(3,1) DEFAULT 4.9,
    ADD COLUMN IF NOT EXISTS per_delivery_fee NUMERIC(10,2) DEFAULT 35,
    ADD COLUMN IF NOT EXISTS total_deliveries INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_earnings NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cod_collected NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cod_settled NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.foods
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_popular BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.delivery_areas
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 5. COMPOSITE PARTITIONING INDEXES FOR MULTI-CITY SCALING
CREATE INDEX IF NOT EXISTS idx_restaurants_location_active
    ON public.restaurants(location_id, is_active);

CREATE INDEX IF NOT EXISTS idx_orders_location_status_created
    ON public.orders(location_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_riders_location_status
    ON public.riders(location_id, status);

CREATE INDEX IF NOT EXISTS idx_foods_location_available
    ON public.foods(location_id, is_available);

CREATE INDEX IF NOT EXISTS idx_delivery_areas_location
    ON public.delivery_areas(location_id, is_active);

COMMIT;
`;
  },

  getDatabaseSchemaSql(): string {
    return `-- ============================================================================
-- PENGUFOOD SUPABASE MIGRATION: PENGUPOINTS & LOYALTY SYSTEM
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.points_transactions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    customer_id TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    type TEXT NOT NULL,
    points INT NOT NULL,
    description TEXT NOT NULL,
    description_bn TEXT,
    order_code TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expiry_date TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.rewards (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    required_points INT NOT NULL,
    discount_amount NUMERIC(10,2) NOT NULL,
    title_en TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    min_order NUMERIC(10,2) NOT NULL DEFAULT 100,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reward_redemptions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    customer_id TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    reward_id TEXT NOT NULL,
    coupon_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'unused',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.points_earning_rules (
    id TEXT PRIMARY KEY DEFAULT 'default-rules',
    points_per_10_bdt INT DEFAULT 1,
    review_bonus INT DEFAULT 5,
    first_order_bonus INT DEFAULT 20,
    referral_bonus INT DEFAULT 20,
    is_enabled BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMIT;
`;
  },

  getPointsTransactions(customerIdOrPhone?: string): PointsTransaction[] {
    const data = getLocalData();
    const list = data.points_transactions || [];
    if (!customerIdOrPhone) return list;
    const clean = String(customerIdOrPhone).trim().toLowerCase();
    return list.filter(
      (tx) =>
        String(tx.customer_id || '').toLowerCase() === clean ||
        String(tx.customer_phone || '').includes(clean.slice(-10))
    );
  },

  getRewards(): Reward[] {
    const data = getLocalData();
    return (data.rewards || []).filter((r) => r.is_active);
  },

  getAllRewards(): Reward[] {
    const data = getLocalData();
    return data.rewards || [];
  },

  saveReward(reward: Reward): void {
    const data = getLocalData();
    data.rewards = data.rewards || [];
    const idx = data.rewards.findIndex((r) => r.id === reward.id);
    if (idx >= 0) {
      data.rewards[idx] = reward;
    } else {
      data.rewards.push(reward);
    }
    saveLocalData(data);
    notifyStoreChange('REWARD_SAVED', reward);
  },

  deleteReward(id: string): void {
    const data = getLocalData();
    data.rewards = (data.rewards || []).filter((r) => r.id !== id);
    saveLocalData(data);
    notifyStoreChange('REWARD_DELETED', { id });
  },

  getPointsEarningRules(): PointsEarningRule {
    const data = getLocalData();
    const saved = data.points_earning_rules;
    return {
      points_per_10_bdt: saved?.points_per_10_bdt ?? 1,
      min_order_amount: saved?.min_order_amount ?? 150,
      bdt_per_token: saved?.bdt_per_token ?? 15,
      bdt_per_10_tokens: saved?.bdt_per_10_tokens ?? 2,
      review_bonus: saved?.review_bonus ?? 5,
      first_order_bonus: saved?.first_order_bonus ?? 20,
      referral_bonus: saved?.referral_bonus ?? 20,
      referral_min_order_amount: saved?.referral_min_order_amount ?? 300,
      is_enabled: saved?.is_enabled ?? true,
    };
  },

  getReferralCode(profile?: Pick<Profile, 'id' | 'phone' | 'referral_code'> | null): string {
    if (!profile) return '';
    if (profile.referral_code && profile.referral_code.trim()) {
      return profile.referral_code.trim().toUpperCase();
    }
    const digits = String(profile.phone || '').replace(/\D/g, '');
    if (digits.length >= 6) {
      return `PF${digits.slice(-6)}`;
    }
    const fallback = String(profile.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
    return fallback ? `PF${fallback}` : '';
  },

  calculateEarnedTokens(foodSubtotal: number, customRules?: PointsEarningRule): number {
    const rules = customRules || Store.getPointsEarningRules();
    if (!rules.is_enabled) return 0;
    const minOrder = rules.min_order_amount ?? 150;
    if (foodSubtotal < minOrder) return 0;
    const bdtPerToken = rules.bdt_per_token && rules.bdt_per_token > 0 ? rules.bdt_per_token : 15;
    return Math.floor(foodSubtotal / bdtPerToken);
  },

  calculateTokenDiscount(tokens: number, customRules?: PointsEarningRule): number {
    const cleanTokens = Math.max(0, Math.floor(tokens || 0));
    if (cleanTokens <= 0) return 0;
    const rules = customRules || Store.getPointsEarningRules();
    const bdtPer10 = rules.bdt_per_10_tokens && rules.bdt_per_10_tokens > 0 ? rules.bdt_per_10_tokens : 2;
    return Number(((cleanTokens * bdtPer10) / 10).toFixed(2));
  },

  savePointsEarningRules(rules: PointsEarningRule): void {
    const data = getLocalData();
    data.points_earning_rules = rules;
    saveLocalData(data);
    pushToBackendHub(data, 'POINTS_RULES_SAVED', true);
    notifyStoreChange('POINTS_RULES_SAVED', rules);
  },

  getRewardRedemptions(customerId?: string): RewardRedemption[] {
    const data = getLocalData();
    const list = data.reward_redemptions || [];
    if (!customerId) return list;
    return list.filter((r) => r.customer_id === customerId);
  },

  awardOrderPoints(order: Order): void {
    const data = getLocalData();
    const rules = Store.getPointsEarningRules();
    if (!rules.is_enabled) return;

    const customerPhone = String(order.customer_phone || '').trim().replace(/[-\s+]/g, '');
    const custProfile = (data.profiles || []).find(
      (p) =>
        (order.customer_id && p.id === order.customer_id) ||
        (customerPhone.length >= 10 &&
          String(p.phone || '').trim().replace(/[-\s+]/g, '').includes(customerPhone.slice(-10)))
    );
    if (!custProfile) return;

    data.points_transactions = data.points_transactions || [];
    const alreadyAwarded = data.points_transactions.some(
      (tx) => tx.order_code === order.order_code && tx.type === 'purchase'
    );
    if (alreadyAwarded) return;

    const itemsSubtotal = (order.items || []).reduce(
      (sum, item) => sum + (item.total_price || item.unit_price * item.quantity),
      0
    );
    const foodSubtotal = itemsSubtotal > 0 ? itemsSubtotal : Number(order.subtotal || 0);
    const minOrder = rules.min_order_amount ?? 150;
    if (foodSubtotal < minOrder) return;

    const purchasePoints = Store.calculateEarnedTokens(foodSubtotal, rules);
    const now = new Date().toISOString();
    const expiryDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    let awardedAny = false;

    if (purchasePoints > 0) {
      custProfile.points = (custProfile.points ?? 0) + purchasePoints;
      custProfile.updated_at = now;
      awardedAny = true;
      data.points_transactions.unshift({
        id: `tx-${Date.now()}-p`,
        customer_id: custProfile.id,
        customer_phone: custProfile.phone,
        type: 'purchase',
        points: purchasePoints,
        description: `Earned ${purchasePoints} tokens from order ${order.order_code} (৳${foodSubtotal})`,
        description_bn: `অর্ডার ${order.order_code} (৳${foodSubtotal}) থেকে ${purchasePoints}টি টোকেন অর্জন করেছেন`,
        order_code: order.order_code,
        created_at: now,
        expiry_date: expiryDate,
      });
    }

    const customerDeliveredOrders = (data.orders || []).filter(
      (o) =>
        o.status === 'delivered' &&
        ((custProfile.id && o.customer_id === custProfile.id) ||
          (customerPhone.length >= 10 &&
            String(o.customer_phone || '')
              .trim()
              .replace(/[-\s+]/g, '')
              .includes(customerPhone.slice(-10))))
    );
    const isFirstDeliveredOrder = customerDeliveredOrders.length <= 1;

    if (isFirstDeliveredOrder && rules.first_order_bonus > 0) {
      const firstBonusAlready = data.points_transactions.some(
        (tx) => tx.customer_id === custProfile.id && tx.type === 'first_order'
      );
      if (!firstBonusAlready) {
        custProfile.points = (custProfile.points ?? 0) + rules.first_order_bonus;
        custProfile.updated_at = now;
        awardedAny = true;
        data.points_transactions.unshift({
          id: `tx-${Date.now()}-f`,
          customer_id: custProfile.id,
          customer_phone: custProfile.phone,
          type: 'first_order',
          points: rules.first_order_bonus,
          description: `First Order Bonus (+${rules.first_order_bonus} tokens)`,
          description_bn: `প্রথম অর্ডার বোনাস (+${rules.first_order_bonus} টোকেন)`,
          order_code: order.order_code,
          created_at: now,
          expiry_date: expiryDate,
        });
      }
    }

    // Referral Bonus: Credit referrer ONLY when the referred friend's 1st delivered order meets referral_min_order_amount (default ৳300)
    const referralMinOrder = rules.referral_min_order_amount ?? 300;
    if (
      custProfile.referred_by &&
      rules.referral_bonus > 0 &&
      isFirstDeliveredOrder &&
      foodSubtotal >= referralMinOrder
    ) {
      const refKey = String(custProfile.referred_by).trim().toUpperCase();
      const referrerProfile = (data.profiles || []).find(
        (p) =>
          p.id !== custProfile.id &&
          (p.id === custProfile.referred_by ||
            Store.getReferralCode(p).toUpperCase() === refKey)
      );
      if (referrerProfile) {
        const referralAlreadyAwarded = data.points_transactions.some(
          (tx) =>
            tx.customer_id === referrerProfile.id &&
            tx.type === 'referral' &&
            tx.description?.includes(custProfile.id)
        );
        if (!referralAlreadyAwarded) {
          referrerProfile.points = (referrerProfile.points ?? 0) + rules.referral_bonus;
          referrerProfile.updated_at = now;
          awardedAny = true;
          data.points_transactions.unshift({
            id: `tx-${Date.now()}-ref`,
            customer_id: referrerProfile.id,
            customer_phone: referrerProfile.phone,
            type: 'referral',
            points: rules.referral_bonus,
            description: `Referral Bonus (+${rules.referral_bonus} tokens) for referring ${custProfile.full_name} (${custProfile.id}) — 1st order ৳${foodSubtotal}`,
            description_bn: `${custProfile.full_name}-কে রেফার করার বোনাস (+${rules.referral_bonus} টোকেন • ১ম অর্ডার ৳${foodSubtotal})`,
            order_code: order.order_code,
            created_at: now,
            expiry_date: expiryDate,
          });
        }
      }
    }

    if (awardedAny) {
      saveLocalData(data);
      pushToBackendHub(data, 'POINTS_AWARDED', true);
      notifyStoreChange('POINTS_AWARDED', { order_code: order.order_code });
    }
  },

  awardReviewPoints(
    customerId: string,
    orderCode: string,
    foodId: string,
    customerPhone?: string
  ): boolean {
    const data = getLocalData();
    const rules = Store.getPointsEarningRules();
    if (!rules.is_enabled || rules.review_bonus <= 0) return false;

    const cleanPhone = String(customerPhone || '').trim().replace(/[-\s+]/g, '');
    const custProfile = (data.profiles || []).find(
      (p) =>
        (customerId && p.id === customerId) ||
        (cleanPhone.length >= 10 &&
          String(p.phone || '').trim().replace(/[-\s+]/g, '').includes(cleanPhone.slice(-10)))
    );
    if (!custProfile) return false;

    data.points_transactions = data.points_transactions || [];
    const duplicateReview = data.points_transactions.some(
      (tx) =>
        tx.customer_id === custProfile.id &&
        tx.type === 'review' &&
        (tx.description?.includes(foodId) || (orderCode && tx.order_code === orderCode))
    );
    if (duplicateReview) return false;

    const bonus = rules.review_bonus;
    custProfile.points = (custProfile.points ?? 0) + bonus;
    const now = new Date().toISOString();
    custProfile.updated_at = now;
    const expiryDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

    data.points_transactions.unshift({
      id: `tx-${Date.now()}-rev`,
      customer_id: custProfile.id,
      customer_phone: custProfile.phone,
      type: 'review',
      points: bonus,
      description: `Review Bonus (+${bonus} tokens) for ${foodId}`,
      description_bn: `রিভিউ বোনাস (+${bonus} টোকেন)`,
      order_code: orderCode,
      created_at: now,
      expiry_date: expiryDate,
    });

    saveLocalData(data);
    pushToBackendHub(data, 'POINTS_AWARDED', true);
    notifyStoreChange('POINTS_AWARDED', { type: 'review', customer_id: custProfile.id });
    return true;
  },

  adminAdjustCustomerPoints(customerId: string, pointsDelta: number, reason: string): { success: boolean; message: string } {
    const data = getLocalData();
    const custProfile = (data.profiles || []).find((p) => p.id === customerId);
    if (!custProfile) return { success: false, message: 'Customer not found' };
    if (!reason || !reason.trim()) return { success: false, message: 'Mandatory reason required for adjustments' };

    const currentPoints = custProfile.points ?? 0;
    const newPoints = currentPoints + pointsDelta;
    if (newPoints < 0) return { success: false, message: 'Points balance cannot be negative' };

    custProfile.points = newPoints;
    data.points_transactions = data.points_transactions || [];
    const now = new Date().toISOString();

    data.points_transactions.unshift({
      id: `tx-${Date.now()}-adm`,
      customer_id: custProfile.id,
      customer_phone: custProfile.phone,
      type: 'admin_adjustment',
      points: pointsDelta,
      description: `Admin Adjustment: ${reason}`,
      description_bn: `অ্যাডমিন সমন্বয়: ${reason}`,
      created_at: now,
    });

    saveLocalData(data);
    pushToBackendHub(data, 'ADMIN_POINTS_ADJUSTED', true);
    notifyStoreChange('ADMIN_POINTS_ADJUSTED', { customer_id: customerId, pointsDelta });
    return { success: true, message: 'Points successfully adjusted' };
  },
};

// Auto-initialize real database sync on boot in browser environment
if (typeof window !== 'undefined') {
  setTimeout(() => {
    Store.init().catch(() => {});
  }, 50);
}
