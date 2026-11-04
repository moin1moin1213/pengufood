import { SAMPLE_DEMO_RESTAURANTS, SAMPLE_DEMO_FOODS } from './sampleData';
import {
  CampaignBanner,
  Category,
  DeliverySetting,
  Food,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Profile,
  PromoCode,
  Restaurant,
  Rider,
  SiteSettings,
} from '../types';
import { supabase, getSupabaseClient, isSupabaseConnected } from './supabase';

const STORAGE_KEY = 'pengufood_database_v2_prod';
const ORDERS_STORAGE_KEY = 'pengufood_orders_v2_store';
const BROADCAST_CHANNEL_NAME = 'pengufood_realtime_events';

let memoryOrdersCache: Order[] | null = null;

function readDedicatedOrders(): Order[] {
  if (typeof window === 'undefined') return memoryOrdersCache || [];
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryOrdersCache = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to memory cache
  }
  return memoryOrdersCache || [];
}

function writeDedicatedOrders(orders: Order[]): void {
  memoryOrdersCache = orders;
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  } catch (e) {
    console.warn('Dedicated orders storage quota warning, trimming base64 thumbnails in orders:', e);
    try {
      const compactOrders = orders.map((o) => ({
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

/**
 * Non-destructive merge of local orders and remote Supabase orders.
 * Guarantees that newly placed orders never disappear even if Supabase insert is pending or schema differs.
 */
function mergeOrdersList(localOrders: Order[], remoteOrders: any[]): Order[] {
  const byKey = new Map<string, Order>();

  // 1. Seed with existing local orders first
  for (const lo of localOrders) {
    const key = lo.order_code || lo.id;
    if (key) byKey.set(key, lo);
  }

  // 2. Merge remote orders from Supabase
  for (const ro of remoteOrders || []) {
    const key = ro.order_code || ro.id;
    if (!key) continue;
    const existing = byKey.get(key) || localOrders.find((l) => l.id === ro.id || l.order_code === ro.order_code);
    const remoteItems = Array.isArray(ro.order_items) && ro.order_items.length > 0
      ? ro.order_items
      : Array.isArray(ro.items) && ro.items.length > 0
      ? ro.items
      : existing?.items || [];

    const existingTime = existing?.updated_at ? new Date(existing.updated_at).getTime() : 0;
    const remoteTime = ro.updated_at ? new Date(ro.updated_at).getTime() : 0;
    const resolvedStatus =
      existing && existingTime > remoteTime ? existing.status : (ro.status || existing?.status || 'pending');

    const merged: Order = {
      ...(existing || {}),
      ...ro,
      id: existing?.id || ro.id,
      order_code: ro.order_code || existing?.order_code,
      status: resolvedStatus,
      payment_status: ro.payment_status || existing?.payment_status || 'pending',
      assigned_rider_id: ro.assigned_rider_id || existing?.assigned_rider_id,
      assigned_rider_name: ro.assigned_rider_name || existing?.assigned_rider_name,
      assigned_rider_phone: ro.assigned_rider_phone || existing?.assigned_rider_phone,
      commission_amount: ro.commission_amount ?? existing?.commission_amount,
      rider_payment: ro.rider_payment ?? existing?.rider_payment,
      discount_amount: ro.discount_amount ?? existing?.discount_amount,
      promo_code: ro.promo_code || existing?.promo_code,
      vehicle_preference: ro.vehicle_preference || existing?.vehicle_preference,
      items: remoteItems,
      created_at: ro.created_at || existing?.created_at || new Date().toISOString(),
      updated_at:
        existingTime > remoteTime
          ? existing!.updated_at
          : ro.updated_at || existing?.updated_at || new Date().toISOString(),
    };
    byKey.set(key, merged);
  }

  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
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
        if (remoteFoods && remoteFoods.length > 0) {
          const data = getLocalData();
          data.foods = remoteFoods;
          saveLocalData(data);
          notifyStoreChange('FOODS_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants' }, async () => {
        const { data: remoteRests } = await client.from('restaurants').select('*');
        if (remoteRests && remoteRests.length > 0) {
          const data = getLocalData();
          data.restaurants = remoteRests;
          saveLocalData(data);
          notifyStoreChange('RESTAURANTS_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, async () => {
        const { data: remoteCats } = await client.from('categories').select('*');
        if (remoteCats && remoteCats.length > 0) {
          const data = getLocalData();
          data.categories = remoteCats;
          saveLocalData(data);
          notifyStoreChange('CATEGORIES_UPDATED_REALTIME');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, async () => {
        const { data: remoteSettings } = await client.from('site_settings').select('*').limit(1).maybeSingle();
        if (remoteSettings) {
          const data = getLocalData();
          data.site_settings = { ...data.site_settings, ...remoteSettings };
          saveLocalData(data);
          notifyStoreChange('SITE_SETTINGS_UPDATED_REALTIME');
        }
      })
      .subscribe();
  } catch (e) {
    console.warn('Realtime subscription error:', e);
  }
}

// Mathbaria pre-configured areas mapped to delivery distance tiers
export interface DeliveryArea {
  id: string;
  name: string;
  name_bn: string;
  tierId: string;
  estimatedTime: string;
  estimatedTimeBn: string;
}

export const MATHBARIA_DELIVERY_AREAS: DeliveryArea[] = [
  {
    id: 'area-sadar',
    name: 'Mathbaria Sadar Bazar',
    name_bn: 'মঠবাড়িয়া সদর বাজার',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-bandar',
    name: 'Bandar Road & Ferry Ghat',
    name_bn: 'বন্দর রোড ও ফেরিঘাট এলাকা',
    tierId: 'tier-1',
    estimatedTime: '25-35 mins',
    estimatedTimeBn: '২৫-৩৫ মিনিট',
  },
  {
    id: 'area-hospital',
    name: 'Hospital Road & Upazila Parishad',
    name_bn: 'হাসপাতাল রোড ও উপজেলা পরিষদ',
    tierId: 'tier-1',
    estimatedTime: '20-30 mins',
    estimatedTimeBn: '২০-৩০ মিনিট',
  },
  {
    id: 'area-mirukhali',
    name: 'Mirukhali Road Junction',
    name_bn: 'মিরুখালী রোড সংযোগ মোড়',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  {
    id: 'area-tikikata',
    name: 'Tikikata Union Road',
    name_bn: 'টিকিকাটা ইউনিয়ন রোড',
    tierId: 'tier-2',
    estimatedTime: '35-45 mins',
    estimatedTimeBn: '৩৫-৪৫ মিনিট',
  },
  {
    id: 'area-tuskhali',
    name: 'Tuskhali Bazar Area',
    name_bn: 'তুষখালী বাজার এলাকা',
    tierId: 'tier-3',
    estimatedTime: '45-60 mins',
    estimatedTimeBn: '৪৫-৬০ মিনিট',
  },
  {
    id: 'area-sapleza',
    name: 'Sapleza Bazar & Coast',
    name_bn: 'সাপলেজা বাজার ও উপকূলীয় এলাকা',
    tierId: 'tier-3',
    estimatedTime: '50-65 mins',
    estimatedTimeBn: '৫০-৬৫ মিনিট',
  },
  {
    id: 'area-betmore',
    name: 'Betmore Rajpara',
    name_bn: 'বেতমোড় রাজপাড়া এলাকা',
    tierId: 'tier-3',
    estimatedTime: '45-60 mins',
    estimatedTimeBn: '৪৫-৬০ মিনিট',
  },
];

interface InitialState {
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
}

const DEFAULT_SEED_DATA: InitialState = {
  site_settings: {
    id: 'site-settings-1',
    business_name: 'PenguFood Mathbaria',
    business_name_bn: 'পেঙ্গুফুড মঠবাড়িয়া',
    contact_number: '01813097020',
    whatsapp_number: '01813097020',
    hotline_number: '01813097020',
    service_area: 'Mathbaria Upazila, Pirojpur, Bangladesh',
    service_area_bn: 'মঠবাড়িয়া উপজেলা, পিরোজপুর, বাংলাদেশ',
    announcement: '🎉 Fast & fresh delivery across Mathbaria! Hotline & WhatsApp: 01813097020',
    announcement_bn: '🎉 মঠবাড়িয়া শহরে দ্রুত ও গরম খাবারের নির্ভরযোগ্য ডেলিভারি! হটলাইন ও হোয়াটসঅ্যাপ: ০১৮১৩০৯৭০২০',
    is_announcement_active: true,
  },
  delivery_settings: [
    {
      id: 'tier-1',
      tier_name: '0–2 km (Mathbaria Town / Sadar)',
      tier_name_bn: '০–২ কিমি (মঠবাড়িয়া পৌরসভা / সদর)',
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
  restaurants: [],
  foods: [],
  orders: [],
  profiles: [
    {
      id: 'admin-master',
      full_name: 'PenguFood Administrator',
      phone: '01813097020',
      role: 'admin',
      address: 'Central Control Station, Mathbaria',
      created_at: new Date().toISOString(),
    },
  ],
  riders: [
    {
      id: 'rider-1',
      name: 'Imran Hossain',
      name_bn: 'ইমরান হোসেন',
      phone: '01711223344',
      vehicle_type: 'bike',
      vehicle_number: 'Pirojpur-Ha-11-2450',
      nid_number: '1998791580001',
      is_verified: true,
      status: 'online',
      rating: 4.9,
      per_delivery_fee: 35,
      total_deliveries: 18,
      total_earnings: 630,
      cod_collected: 0,
      cod_settled: 4200,
      created_at: new Date().toISOString(),
    },
    {
      id: 'rider-2',
      name: 'Rakibul Islam',
      name_bn: 'রাকিবুল ইসলাম',
      phone: '01822334455',
      vehicle_type: 'cycle',
      vehicle_number: 'PF-Cycle-02',
      nid_number: '2001791580042',
      is_verified: true,
      status: 'online',
      rating: 4.8,
      per_delivery_fee: 25,
      total_deliveries: 12,
      total_earnings: 300,
      cod_collected: 0,
      cod_settled: 2800,
      created_at: new Date().toISOString(),
    },
  ],
  promotions: [
    {
      id: 'promo-1',
      code: 'MATHBARIA20',
      title: '20% Off Special Welcome Offer',
      title_bn: 'মঠবাড়িয়া স্পেশাল ২০% ডিসকাউন্ট',
      discount_type: 'percentage',
      discount_value: 20,
      min_order: 200,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: 'promo-2',
      code: 'FREEDEL',
      title: 'Free Delivery on Orders ৳350+',
      title_bn: '৩৫০+ টাকার অর্ডারে ফ্রি ডেলিভারি',
      discount_type: 'free_delivery',
      discount_value: 100,
      min_order: 350,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ],
  campaigns: [
    {
      id: 'camp-1',
      title: 'Order Now in Mathbaria! Up to 20% Off',
      title_bn: 'এখনই অর্ডার করুন মঠবাড়িয়ায়! কুপন: MATHBARIA20',
      subtitle: 'Use code MATHBARIA20 on orders over ৳200 for instant discount',
      subtitle_bn: '২০০ টাকার বেশি অর্ডারে MATHBARIA20 কোড ব্যবহারে ২০% ছাড়!',
      promo_code: 'MATHBARIA20',
      image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80',
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ],
};

function getLocalData(): InitialState {
  if (typeof window === 'undefined') return DEFAULT_SEED_DATA;
  try {
    const dedicatedOrders = readDedicatedOrders();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = {
        ...DEFAULT_SEED_DATA,
        orders: dedicatedOrders.length > 0 ? dedicatedOrders : DEFAULT_SEED_DATA.orders,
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

    // Always merge dedicated orders store so orders are never lost
    if (!Array.isArray(parsed.orders)) {
      parsed.orders = dedicatedOrders;
      modified = true;
    } else if (dedicatedOrders.length > 0) {
      parsed.orders = mergeOrdersList(parsed.orders, dedicatedOrders);
    }

    // Auto-purge dummy/sample seed items (starting with 'food-' and 'rest-') so user can set real items
    if (parsed.foods && parsed.foods.some((f) => f.id.startsWith('food-'))) {
      parsed.foods = parsed.foods.filter((f) => !f.id.startsWith('food-'));
      modified = true;
    }
    if (parsed.restaurants && parsed.restaurants.some((r) => r.id.startsWith('rest-'))) {
      parsed.restaurants = parsed.restaurants.filter((r) => !r.id.startsWith('rest-'));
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
            '🎉 Fast & fresh delivery across Mathbaria! Hotline & WhatsApp: 01813097020';
          parsed.site_settings.announcement_bn =
            '🎉 মঠবাড়িয়া শহরে দ্রুত ও গরম খাবারের নির্ভরযোগ্য ডেলিভারি! হটলাইন ও হোয়াটসঅ্যাপ: ০১৮১৩০৯৭০২০';
        }
        modified = true;
      }
    }
    if (!Array.isArray(parsed.riders)) {
      parsed.riders = DEFAULT_SEED_DATA.riders;
      modified = true;
    }
    if (!Array.isArray(parsed.promotions)) {
      parsed.promotions = DEFAULT_SEED_DATA.promotions;
      modified = true;
    }
    if (!Array.isArray(parsed.campaigns)) {
      parsed.campaigns = DEFAULT_SEED_DATA.campaigns;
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

function saveLocalData(data: InitialState) {
  if (typeof window === 'undefined') return;
  // 1. Always persist orders in their own dedicated key first so orders never fail due to large image assets
  if (Array.isArray(data.orders)) {
    writeDedicatedOrders(data.orders);
  }
  // 2. Persist full state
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
      payment_method: newOrder.payment_method,
    };

    // Attempt 1: insert with explicit id
    let { data: remoteOrder, error: orderErr } = await client
      .from('orders')
      .upsert({ id: newOrder.id, ...basePayload }, { onConflict: 'order_code' })
      .select()
      .maybeSingle();

    // Attempt 2: fallback if orders.id column is UUID type in an older Supabase table
    if (orderErr) {
      const retry = await client
        .from('orders')
        .insert(basePayload)
        .select()
        .maybeSingle();
      remoteOrder = retry.data;
    }

    const targetOrderId = remoteOrder?.id || newOrder.id;

    if (newOrder.items && newOrder.items.length > 0) {
      const itemsWithMeta = newOrder.items.map((it) => ({
        order_id: targetOrderId,
        food_id: it.food_id || null,
        food_name: it.food_name,
        food_name_bn: it.food_name_bn,
        restaurant_name: it.restaurant_name || null,
        unit_price: it.unit_price,
        quantity: it.quantity,
        total_price: it.total_price,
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
  // Initialization & live sync
  async init(): Promise<void> {
    if (isInitialized) return;
    isInitialized = true;
    if (isSupabaseConnected()) {
      try {
        await this.fetchFromSupabase();
        initSupabaseRealtime();
      } catch (err) {
        console.warn('Supabase initial fetch failed:', err);
      }
    }
  },

  // Direct Async Fetch Methods from Supabase Database
  async fetchFoods(): Promise<Food[]> {
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        const { data, error } = await client.from('foods').select('*');
        if (!error && data && data.length > 0) {
          const local = getLocalData();
          local.foods = data;
          saveLocalData(local);
          notifyStoreChange('FOODS_FETCHED', data);
          return data;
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
        if (!error && data && data.length > 0) {
          const local = getLocalData();
          local.restaurants = data;
          saveLocalData(local);
          notifyStoreChange('RESTAURANTS_FETCHED', data);
          return data;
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
        if (!error && data && data.length > 0) {
          const local = getLocalData();
          local.categories = data;
          saveLocalData(local);
          notifyStoreChange('CATEGORIES_FETCHED', data);
          return data;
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
          saveLocalData(local);
          notifyStoreChange('ORDERS_FETCHED', local.orders);
          return local.orders;
        }
      }
    }
    return getLocalData().orders;
  },

  // Foods
  getFoods(): Food[] {
    return getLocalData().foods;
  },
  getFoodById(id: string): Food | undefined {
    return getLocalData().foods.find((f) => f.id === id);
  },
  saveFood(food: Food): Food {
    const data = getLocalData();
    const existingIndex = data.foods.findIndex((f) => f.id === food.id);
    if (existingIndex >= 0) {
      data.foods[existingIndex] = food;
    } else {
      data.foods.unshift(food);
    }
    saveLocalData(data);
    notifyStoreChange('FOOD_UPDATED', food);

    // Write through to Supabase if connected
    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('foods')
          .upsert({
            id: food.id,
            restaurant_id: food.restaurant_id,
            category_id: food.category_id,
            name: food.name,
            name_bn: food.name_bn,
            description: food.description,
            description_bn: food.description_bn,
            price: food.price,
            image_url: food.image_url,
            is_available: food.is_available,
            is_popular: food.is_popular,
            preparation_time: food.preparation_time,
            tags: food.tags,
            updated_at: new Date().toISOString(),
          })
          .then();
      }
    }

    return food;
  },
  deleteFood(id: string): boolean {
    const data = getLocalData();
    const prevLen = data.foods.length;
    data.foods = data.foods.filter((f) => f.id !== id);
    if (data.foods.length !== prevLen) {
      saveLocalData(data);
      notifyStoreChange('FOOD_DELETED', { id });

      if (isSupabaseConnected()) {
        const client = getSupabaseClient();
        if (client) {
          client.from('foods').delete().eq('id', id).then();
        }
      }
      return true;
    }
    return false;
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

  // Categories
  getCategories(): Category[] {
    return getLocalData().categories;
  },
  saveCategory(category: Category): Category {
    const data = getLocalData();
    const idx = data.categories.findIndex((c) => c.id === category.id);
    if (idx >= 0) {
      data.categories[idx] = category;
    } else {
      data.categories.push(category);
    }
    saveLocalData(data);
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
    const data = getLocalData();
    data.categories = data.categories.filter((c) => c.id !== id);
    saveLocalData(data);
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
      if (!r.card_design && Array.isArray(r.tags)) {
        const designTag = r.tags.find((t) => typeof t === 'string' && t.startsWith('__design__:'));
        if (designTag) {
          try {
            const parsed = JSON.parse(designTag.slice('__design__:'.length));
            return {
              ...r,
              card_design: parsed,
              tags: r.tags.filter((t) => !t.startsWith('__design__:')),
            };
          } catch {
            // ignore invalid JSON
          }
        }
      }
      return r;
    });
  },
  getRestaurantById(id: string): Restaurant | undefined {
    return this.getRestaurants().find((r) => r.id === id);
  },
  saveRestaurant(restaurant: Restaurant): Restaurant {
    const cleanTags = (restaurant.tags || []).filter(
      (t) => typeof t === 'string' && !t.startsWith('__design__:')
    );
    const normalizedRestaurant: Restaurant = {
      ...restaurant,
      tags: cleanTags,
    };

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
        client
          .from('restaurants')
          .upsert({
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
          })
          .then();
      }
    }

    return normalizedRestaurant;
  },
  deleteRestaurant(id: string): boolean {
    const data = getLocalData();
    data.restaurants = data.restaurants.filter((r) => r.id !== id);
    saveLocalData(data);
    notifyStoreChange('RESTAURANT_DELETED', { id });

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client.from('restaurants').delete().eq('id', id).then();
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
  getOrderById(id: string): Order | undefined {
    return getLocalData().orders.find((o) => o.id === id || o.order_code === id);
  },
  createOrder(orderData: Omit<Order, 'id' | 'order_code' | 'created_at' | 'updated_at'>): Order {
    const data = getLocalData();
    const uniqueSuffix = Math.floor(100000 + Math.random() * 900000).toString();
    const orderCode = `PF-${uniqueSuffix}`;
    const id = `order-${Date.now()}`;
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

    const newOrder: Order = {
      ...orderData,
      id,
      order_code: orderCode,
      payment_status: orderData.payment_status || 'pending',
      commission_amount: orderData.commission_amount ?? calculatedCommission,
      rider_payment: calculatedRiderPayment,
      created_at: now,
      updated_at: now,
    };

    data.orders.unshift(newOrder);
    saveLocalData(data);
    notifyStoreChange('ORDER_CREATED', newOrder);

    // Sync to Supabase in background if connected (with automatic fallback for FK / schema differences)
    syncSingleOrderToSupabase(newOrder).catch((err) => {
      console.warn('Background Supabase order sync error:', err);
    });

    return newOrder;
  },
  updateOrderStatus(orderId: string, status: OrderStatus): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    if (order) {
      const prevStatus = order.status;
      order.status = status;
      order.updated_at = new Date().toISOString();

      // When order is marked delivered, automatically update COD payment status and credit assigned rider
      if (status === 'delivered' && prevStatus !== 'delivered') {
        if (!order.payment_status || order.payment_status === 'pending') {
          order.payment_status = 'collected';
        }
        if (order.assigned_rider_id) {
          const rider = data.riders.find((r) => r.id === order.assigned_rider_id);
          if (rider) {
            rider.total_deliveries = (rider.total_deliveries || 0) + 1;
            rider.total_earnings =
              (rider.total_earnings || 0) + (order.rider_payment || rider.per_delivery_fee || 35);
            rider.cod_collected = (rider.cod_collected || 0) + order.total_amount;
            rider.status = 'online';
          }
        }
      }

      saveLocalData(data);
      notifyStoreChange('ORDER_STATUS_CHANGED', order);

      // Sync to Supabase in background if connected
      if (isSupabaseConnected()) {
        try {
          const client = getSupabaseClient();
          if (client) {
            client
              .from('orders')
              .update({ status, updated_at: order.updated_at })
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
    notifyStoreChange('ORDER_RIDER_ASSIGNED', order);
    return order;
  },
  updateOrderPaymentStatus(orderId: string, paymentStatus: PaymentStatus): Order | undefined {
    const data = getLocalData();
    const order = data.orders.find((o) => o.id === orderId || o.order_code === orderId);
    if (order) {
      order.payment_status = paymentStatus;
      order.updated_at = new Date().toISOString();
      saveLocalData(data);
      notifyStoreChange('ORDER_PAYMENT_UPDATED', order);
      return order;
    }
    return undefined;
  },

  // Riders Management
  getRiders(): Rider[] {
    return getLocalData().riders || [];
  },
  getRiderById(id: string): Rider | undefined {
    return (getLocalData().riders || []).find((r) => r.id === id);
  },
  saveRider(rider: Rider): Rider {
    const data = getLocalData();
    if (!Array.isArray(data.riders)) data.riders = [];
    const idx = data.riders.findIndex((r) => r.id === rider.id);
    if (idx >= 0) {
      data.riders[idx] = rider;
    } else {
      data.riders.push(rider);
    }
    saveLocalData(data);
    notifyStoreChange('RIDER_UPDATED', rider);
    return rider;
  },
  deleteRider(id: string): boolean {
    const data = getLocalData();
    data.riders = (data.riders || []).filter((r) => r.id !== id);
    saveLocalData(data);
    notifyStoreChange('RIDER_DELETED', { id });
    return true;
  },
  settleRiderCod(riderId: string): Rider | undefined {
    const data = getLocalData();
    const rider = (data.riders || []).find((r) => r.id === riderId);
    if (rider && rider.cod_collected > 0) {
      rider.cod_settled = (rider.cod_settled || 0) + rider.cod_collected;
      rider.cod_collected = 0;
      // Mark all delivered orders for this rider as settled
      data.orders.forEach((o) => {
        if (o.assigned_rider_id === riderId && o.payment_status === 'collected') {
          o.payment_status = 'settled';
        }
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
    const data = getLocalData();
    if (!Array.isArray(data.promotions)) data.promotions = [];
    const idx = data.promotions.findIndex((p) => p.id === promo.id);
    if (idx >= 0) {
      data.promotions[idx] = promo;
    } else {
      data.promotions.unshift(promo);
    }
    saveLocalData(data);
    notifyStoreChange('PROMOTION_UPDATED', promo);
    return promo;
  },
  deletePromotion(id: string): boolean {
    const data = getLocalData();
    data.promotions = (data.promotions || []).filter((p) => p.id !== id);
    saveLocalData(data);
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
    const data = getLocalData();
    if (!Array.isArray(data.campaigns)) data.campaigns = [];
    const idx = data.campaigns.findIndex((c) => c.id === campaign.id);
    if (idx >= 0) {
      data.campaigns[idx] = campaign;
    } else {
      data.campaigns.unshift(campaign);
    }
    saveLocalData(data);
    notifyStoreChange('CAMPAIGN_UPDATED', campaign);
    return campaign;
  },
  deleteCampaign(id: string): boolean {
    const data = getLocalData();
    data.campaigns = (data.campaigns || []).filter((c) => c.id !== id);
    saveLocalData(data);
    notifyStoreChange('CAMPAIGN_DELETED', { id });
    return true;
  },

  clearAllOrders(): void {
    const data = getLocalData();
    data.orders = [];
    saveLocalData(data);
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
    saveLocalData(data);
    notifyStoreChange('DUMMY_DATA_CLEARED');
    return {
      removedFoods: prevFoods - data.foods.length,
      removedRestaurants: prevRests - data.restaurants.length,
    };
  },

  clearAllFoodsAndRestaurants(): void {
    const data = getLocalData();
    data.foods = [];
    data.restaurants = [];
    saveLocalData(data);
    notifyStoreChange('FOODS_RESTAURANTS_CLEARED');
  },

  loadSampleDemoData(): void {
    const data = getLocalData();
    data.restaurants = [...SAMPLE_DEMO_RESTAURANTS];
    data.foods = [...SAMPLE_DEMO_FOODS];
    saveLocalData(data);
    notifyStoreChange('SAMPLE_DATA_LOADED');
  },

  // Delivery Settings
  getDeliverySettings(): DeliverySetting[] {
    return getLocalData().delivery_settings;
  },
  saveDeliverySetting(setting: DeliverySetting): DeliverySetting {
    const data = getLocalData();
    const idx = data.delivery_settings.findIndex((s) => s.id === setting.id);
    if (idx >= 0) {
      data.delivery_settings[idx] = setting;
    } else {
      data.delivery_settings.push(setting);
    }
    saveLocalData(data);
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

  // Site Settings
  getSiteSettings(): SiteSettings {
    return getLocalData().site_settings;
  },
  updateSiteSettings(updates: Partial<SiteSettings>): SiteSettings {
    const data = getLocalData();
    data.site_settings = { ...data.site_settings, ...updates };
    saveLocalData(data);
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
    const data = getLocalData();
    const idx = data.profiles.findIndex((p) => p.id === profile.id || p.phone === profile.phone);
    if (idx >= 0) {
      data.profiles[idx] = { ...data.profiles[idx], ...profile };
    } else {
      data.profiles.push(profile);
    }
    saveLocalData(data);
    notifyStoreChange('PROFILE_UPDATED', profile);

    if (isSupabaseConnected()) {
      const client = getSupabaseClient();
      if (client) {
        client
          .from('profiles')
          .upsert({
            id: profile.id,
            full_name: profile.full_name,
            phone: profile.phone,
            role: profile.role,
            address: profile.address,
            delivery_area: profile.delivery_area,
          })
          .then();
      }
    }

    return profile;
  },

  // Push all local catalog and settings to Supabase
  async syncAllToSupabase(): Promise<{ success: boolean; message: string; count: number }> {
    if (!isSupabaseConnected()) {
      return { success: false, message: 'Supabase credentials are not configured yet.', count: 0 };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Could not initialize Supabase client.', count: 0 };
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
            tags: f.tags,
          });
        }
        totalSynced += data.foods.length;
      }

      return {
        success: true,
        message: `Mathbaria catalog synced to Supabase! (${totalSynced} items uploaded)`,
        count: totalSynced,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync to Supabase failed';
      return { success: false, message: msg, count: 0 };
    }
  },

  // Pull real data from Supabase into Store
  async fetchFromSupabase(): Promise<{ success: boolean; message: string; count: number }> {
    if (!isSupabaseConnected()) {
      return { success: false, message: 'Supabase credentials are not configured yet.', count: 0 };
    }
    const client = getSupabaseClient();
    if (!client) {
      return { success: false, message: 'Could not initialize Supabase client.', count: 0 };
    }

    try {
      const data = getLocalData();
      let totalFetched = 0;

      // 1. Restaurants
      const { data: remoteRests, error: restErr } = await client.from('restaurants').select('*');
      if (!restErr && remoteRests && remoteRests.length > 0) {
        data.restaurants = remoteRests;
        totalFetched += remoteRests.length;
      }

      // 2. Categories
      const { data: remoteCats, error: catErr } = await client
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true });
      if (!catErr && remoteCats && remoteCats.length > 0) {
        data.categories = remoteCats;
        totalFetched += remoteCats.length;
      }

      // 3. Foods
      const { data: remoteFoods, error: foodErr } = await client.from('foods').select('*');
      if (!foodErr && remoteFoods && remoteFoods.length > 0) {
        data.foods = remoteFoods;
        totalFetched += remoteFoods.length;
      }

      // 4. Delivery settings
      const { data: remoteDelivery, error: delErr } = await client.from('delivery_settings').select('*');
      if (!delErr && remoteDelivery && remoteDelivery.length > 0) {
        data.delivery_settings = remoteDelivery;
        totalFetched += remoteDelivery.length;
      }

      // 5. Site settings
      const { data: remoteSettings, error: setErr } = await client
        .from('site_settings')
        .select('*')
        .limit(1)
        .maybeSingle();
      if (!setErr && remoteSettings) {
        data.site_settings = { ...data.site_settings, ...remoteSettings };
        totalFetched += 1;
      }

      // 6. Orders with order_items
      const { data: remoteOrders, error: orderErr } = await client
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false });
      if (!orderErr && remoteOrders) {
        data.orders = mergeOrdersList(data.orders, remoteOrders);
        totalFetched += remoteOrders.length;
      }

      // 7. Profiles
      const { data: remoteProfiles, error: profErr } = await client.from('profiles').select('*');
      if (!profErr && remoteProfiles && remoteProfiles.length > 0) {
        data.profiles = remoteProfiles;
        totalFetched += remoteProfiles.length;
      }

      saveLocalData(data);
      notifyStoreChange('SUPABASE_FETCHED');

      return {
        success: true,
        message: `Successfully loaded ${totalFetched} records from Supabase cloud database!`,
        count: totalFetched,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Fetch from Supabase failed';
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

-- 5. ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.orders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_code TEXT NOT NULL UNIQUE,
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
    payment_method TEXT NOT NULL DEFAULT 'cod',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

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
    banner_url TEXT
);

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
};

// Auto-initialize real database sync on boot in browser environment
if (typeof window !== 'undefined') {
  setTimeout(() => {
    Store.init().catch(() => {});
  }, 50);
}
