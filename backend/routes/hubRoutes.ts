import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router, type Request, type Response } from 'express';
import { serverSupabase, stripSensitiveFields } from '../config/supabaseServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const HUB_DB_FILE = path.join(DATA_DIR, 'pengufood_hub_state.json');

export const hubRouter = Router();

interface HubDatabaseWrapper {
  version: number;
  updatedAt: string;
  lastActor: string;
  state: Record<string, any>;
}

let hubMemory: HubDatabaseWrapper = {
  version: 1,
  updatedAt: new Date().toISOString(),
  lastActor: 'server_init',
  state: {},
};

function loadHubFromDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(HUB_DB_FILE)) {
      const raw = fs.readFileSync(HUB_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.state) {
        hubMemory = {
          version: Number(parsed.version) || 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          lastActor: parsed.lastActor || 'disk',
          state: parsed.state,
        };
      }
    }
  } catch (err) {
    console.warn('Failed to load hub state from disk:', err);
  }
}

function saveHubToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(HUB_DB_FILE, JSON.stringify(hubMemory), 'utf-8');
  } catch (err) {
    console.warn('Failed to persist hub state to disk:', err);
  }
}

loadHubFromDisk();

function normalizeCustomerPhoneKey(phone?: unknown): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function isOrderNotReceivedRecord(order: any): boolean {
  if (!order || typeof order !== 'object') return false;
  if (order.customer_not_received === true) return true;
  return order.status === 'cancelled' && order.cancel_reason !== 'restaurant_cancelled' && order.cancel_reason !== 'cleared_by_admin';
}

function isOrderBlockedForRiderAccept(targetOrder: any, allOrders: any[] = [], profiles: any[] = []): boolean {
  if (!targetOrder) return false;
  if (targetOrder.admin_unlocked_for_riders === true) return false;
  if (targetOrder.rider_accept_locked === true) return true;

  const targetPhoneKey = normalizeCustomerPhoneKey(targetOrder.customer_phone);
  const targetCustId = targetOrder.customer_id ? String(targetOrder.customer_id) : '';
  if (!targetPhoneKey && !targetCustId) return false;

  const matchedProfile = Array.isArray(profiles)
    ? profiles.find((p: any) => {
        if (!p) return false;
        if (targetCustId && p.id === targetCustId) return true;
        const pKey = normalizeCustomerPhoneKey(p.phone);
        return Boolean(targetPhoneKey && pKey === targetPhoneKey);
      })
    : null;
  const clearedAtMs = matchedProfile?.unreceived_flag_cleared_at
    ? new Date(matchedProfile.unreceived_flag_cleared_at).getTime()
    : 0;

  return (Array.isArray(allOrders) ? allOrders : []).some((o: any) => {
    if (!o || o.id === targetOrder.id || o.order_code === targetOrder.order_code) return false;
    const matchesCustomer =
      (targetCustId && o.customer_id === targetCustId) ||
      (targetPhoneKey && normalizeCustomerPhoneKey(o.customer_phone) === targetPhoneKey);
    if (!matchesCustomer) return false;
    if (!isOrderNotReceivedRecord(o)) return false;
    const ordTime = new Date(o.updated_at || o.created_at || 0).getTime();
    return clearedAtMs > 0 ? ordTime > clearedAtMs : true;
  });
}

/**
 * Helper to merge arrays of entities by `id` (or `order_code` for orders)
 * so concurrent actions from Customer, Partner, Rider, and Admin websites never overwrite each other's new records.
 */
function mergeEntityArrays(
  existingArr: any[] | undefined,
  incomingArr: any[] | undefined,
  replaceCompletely = false
): any[] {
  if (!Array.isArray(incomingArr)) {
    return Array.isArray(existingArr) ? existingArr : [];
  }
  if (replaceCompletely || !Array.isArray(existingArr) || existingArr.length === 0) {
    return incomingArr;
  }

  // Build map from incoming first (incoming is the latest snapshot from the acting portal)
  const map = new Map<string, any>();
  for (const item of existingArr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || item.order_code || '');
    if (key) map.set(key, item);
  }

  for (const item of incomingArr) {
    if (!item || typeof item !== 'object') continue;
    const key = String(item.id || item.order_code || '');
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
    } else {
      // Compare updated_at if present so newer status/GPS always wins, while never wiping non-null GPS fields
      const prevTime = prev.updated_at ? new Date(prev.updated_at).getTime() : 0;
      const nextTime = item.updated_at ? new Date(item.updated_at).getTime() : 0;
      const base = nextTime >= prevTime ? { ...prev, ...item } : { ...item, ...prev };
      const newer = nextTime >= prevTime ? item : prev;
      const older = nextTime >= prevTime ? prev : item;

      if (base.customer_lat == null && older.customer_lat != null) base.customer_lat = older.customer_lat;
      if (base.customer_lng == null && older.customer_lng != null) base.customer_lng = older.customer_lng;
      if (base.restaurant_lat == null && older.restaurant_lat != null) base.restaurant_lat = older.restaurant_lat;
      if (base.restaurant_lng == null && older.restaurant_lng != null) base.restaurant_lng = older.restaurant_lng;
      if (base.distance_km == null && older.distance_km != null) base.distance_km = older.distance_km;
      if (!base.live_location_url && older.live_location_url) base.live_location_url = older.live_location_url;
      if (newer.latitude != null) base.latitude = newer.latitude;
      else if (older.latitude != null) base.latitude = older.latitude;
      if (newer.longitude != null) base.longitude = newer.longitude;
      else if (older.longitude != null) base.longitude = older.longitude;

      map.set(key, base);
    }
  }

  return Array.from(map.values());
}

function sanitizeHubProfiles(profiles: any): any[] {
  if (!Array.isArray(profiles)) return [];
  return profiles.map((p: any) => {
    if (!p || typeof p !== 'object') return p;
    const copy = { ...p };
    delete copy.password;
    delete copy.password_hash;
    delete copy.password_verifier;
    delete copy.admin_password_hash;
    return copy;
  });
}

// 1. GET /api/hub/state — Central Backend State Pull for all 4 Websites (Customer, Partner, Rider, Admin)
hubRouter.get('/state', async (req: Request, res: Response) => {
  const clientSince = Number(req.query.since) || 0;

  // Check Supabase central hub vault row so serverless & multi-instance deployments stay synced
  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > hubMemory.version || Object.keys(hubMemory.state).length === 0) {
          const parsedState = JSON.parse(vaultRow.password_hash);
          if (parsedState && typeof parsedState === 'object') {
            hubMemory = {
              version: remoteVersion,
              updatedAt: vaultRow.updated_at || new Date().toISOString(),
              lastActor: 'supabase_hub',
              state: parsedState,
            };
            saveHubToDisk();
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // If hubMemory is still empty and Supabase is connected, hydrate from Supabase tables once
  if (Object.keys(hubMemory.state).length === 0 && serverSupabase) {
    try {
      const [rests, foods, cats, orders, riders, settings] = await Promise.all([
        serverSupabase.from('restaurants').select('*'),
        serverSupabase.from('foods').select('*'),
        serverSupabase.from('categories').select('*').order('sort_order', { ascending: true }),
        serverSupabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }),
        serverSupabase.from('riders').select('*'),
        serverSupabase.from('site_settings').select('*').limit(1).maybeSingle(),
      ]);

      if (rests.data?.length) hubMemory.state.restaurants = rests.data;
      if (foods.data?.length) hubMemory.state.foods = foods.data;
      if (cats.data?.length) hubMemory.state.categories = cats.data;
      if (orders.data?.length) hubMemory.state.orders = orders.data;
      if (riders.data?.length) hubMemory.state.riders = riders.data;
      if (settings.data) hubMemory.state.site_settings = stripSensitiveFields(settings.data);
      hubMemory.version += 1;
      hubMemory.updatedAt = new Date().toISOString();
      saveHubToDisk();
    } catch {
      // ignore initial supabase hydration error
    }
  }

  if (clientSince > 0 && clientSince >= hubMemory.version) {
    res.json({
      connected: true,
      unchanged: true,
      version: hubMemory.version,
      updatedAt: hubMemory.updatedAt,
      lastActor: hubMemory.lastActor,
    });
    return;
  }

  const safeState = {
    ...(hubMemory.state || {}),
    ...(Array.isArray(hubMemory.state?.profiles)
      ? { profiles: sanitizeHubProfiles(hubMemory.state.profiles) }
      : {}),
  };

  res.json({
    connected: true,
    unchanged: false,
    version: hubMemory.version,
    updatedAt: hubMemory.updatedAt,
    lastActor: hubMemory.lastActor,
    state: safeState,
  });
});

// 2. POST /api/hub/sync — Central Backend State Push from any of the 4 Websites
hubRouter.post('/sync', async (req: Request, res: Response) => {
  const { state: incomingState, actor = 'portal', eventType = 'STATE_SYNC' } = req.body || {};

  if (!incomingState || typeof incomingState !== 'object') {
    res.status(400).json({ success: false, message: 'Missing state payload' });
    return;
  }

  // Pull latest remote version from Supabase before merging so serverless instances never overwrite each other
  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > hubMemory.version || Object.keys(hubMemory.state).length === 0) {
          const parsedState = JSON.parse(vaultRow.password_hash);
          if (parsedState && typeof parsedState === 'object') {
            hubMemory.version = remoteVersion;
            hubMemory.state = parsedState;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const isDestructiveEvent =
    eventType.includes('DELETED') ||
    eventType.includes('CLEARED') ||
    eventType.includes('RESET');

  const isAdminConfigSync = isDestructiveEvent || actor === 'admin_website';

  const current = hubMemory.state || {};

  hubMemory.state = {
    ...current,
    ...incomingState,
    orders: mergeEntityArrays(current.orders, incomingState.orders, isDestructiveEvent),
    riders: mergeEntityArrays(current.riders, incomingState.riders, isDestructiveEvent),
    restaurants: mergeEntityArrays(current.restaurants, incomingState.restaurants, isDestructiveEvent),
    foods: mergeEntityArrays(current.foods, incomingState.foods, isDestructiveEvent),
    categories: mergeEntityArrays(current.categories, incomingState.categories, isDestructiveEvent),
    profiles: sanitizeHubProfiles(
      mergeEntityArrays(current.profiles, incomingState.profiles, isDestructiveEvent)
    ),
    rider_payouts: mergeEntityArrays(current.rider_payouts, incomingState.rider_payouts, isDestructiveEvent),
    restaurant_payouts: mergeEntityArrays(
      current.restaurant_payouts,
      incomingState.restaurant_payouts,
      isDestructiveEvent
    ),
    promotions: mergeEntityArrays(current.promotions, incomingState.promotions, isAdminConfigSync),
    campaigns: mergeEntityArrays(current.campaigns, incomingState.campaigns, isAdminConfigSync),
    cities: mergeEntityArrays(current.cities, incomingState.cities, isAdminConfigSync),
    delivery_areas: mergeEntityArrays(
      current.delivery_areas,
      incomingState.delivery_areas,
      isAdminConfigSync
    ),
    delivery_settings: mergeEntityArrays(
      current.delivery_settings,
      incomingState.delivery_settings,
      isAdminConfigSync
    ),
    custom_notifications: mergeEntityArrays(
      current.custom_notifications,
      incomingState.custom_notifications,
      isDestructiveEvent
    ),
    restaurant_reviews: mergeEntityArrays(
      current.restaurant_reviews,
      incomingState.restaurant_reviews,
      isDestructiveEvent
    ),
    site_settings: incomingState.site_settings
      ? { ...(current.site_settings || {}), ...incomingState.site_settings }
      : current.site_settings,
  };

  // Sort orders newest first
  if (Array.isArray(hubMemory.state.orders)) {
    hubMemory.state.orders.sort(
      (a: any, b: any) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }

  hubMemory.version += 1;
  hubMemory.updatedAt = new Date().toISOString();
  hubMemory.lastActor = String(actor);

  saveHubToDisk();

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(hubMemory.version),
          password_hash: JSON.stringify(hubMemory.state),
          algorithm: 'json-hub-v1',
          updated_at: hubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    version: hubMemory.version,
    updatedAt: hubMemory.updatedAt,
    lastActor: hubMemory.lastActor,
  });
});

// 2b. POST /api/hub/delete-entity — Explicit entity deletion from Central Hub Memory & Disk
hubRouter.post('/delete-entity', async (req: Request, res: Response) => {
  const { entityType, id } = req.body || {};
  if (!entityType || !id) {
    res.status(400).json({ success: false, message: 'Missing entityType or id' });
    return;
  }

  if (Array.isArray(hubMemory.state[entityType])) {
    hubMemory.state[entityType] = hubMemory.state[entityType].filter(
      (item: any) => item && item.id !== id
    );
    if (entityType === 'cities' && Array.isArray(hubMemory.state.delivery_areas)) {
      hubMemory.state.delivery_areas = hubMemory.state.delivery_areas.filter(
        (area: any) => area && area.city_id !== id
      );
    }
    hubMemory.version += 1;
    hubMemory.updatedAt = new Date().toISOString();
    hubMemory.lastActor = 'admin_delete';
    saveHubToDisk();

    if (serverSupabase) {
      try {
        await serverSupabase.from('admin_security_vault').upsert(
          {
            id: 'hub_live_state',
            password_salt: String(hubMemory.version),
            password_hash: JSON.stringify(hubMemory.state),
            algorithm: 'json-hub-v1',
            updated_at: hubMemory.updatedAt,
          },
          { onConflict: 'id' }
        );
      } catch {
        // ignore
      }
    }
  }

  res.json({ success: true, entityType, id, version: hubMemory.version });
});

// 2c. POST /api/hub/assign-rider — Atomic Rider Acceptance & Admin Rider Assignment
hubRouter.post('/assign-rider', async (req: Request, res: Response) => {
  const { orderId, riderId, rider: incomingRider, mode = 'rider_accept' } = req.body || {};

  if (!orderId) {
    res.status(400).json({ success: false, message: 'Missing orderId' });
    return;
  }

  // Pull latest remote state if Supabase vault is newer
  if (serverSupabase) {
    try {
      const { data: vaultRow } = await serverSupabase
        .from('admin_security_vault')
        .select('password_salt, password_hash, updated_at')
        .eq('id', 'hub_live_state')
        .maybeSingle();

      if (vaultRow && vaultRow.password_hash) {
        const remoteVersion = Number(vaultRow.password_salt) || 1;
        if (remoteVersion > hubMemory.version || Object.keys(hubMemory.state).length === 0) {
          const parsedState = JSON.parse(vaultRow.password_hash);
          if (parsedState && typeof parsedState === 'object') {
            hubMemory.version = remoteVersion;
            hubMemory.state = parsedState;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (!Array.isArray(hubMemory.state.orders)) {
    res.status(404).json({ success: false, message: 'অর্ডার পাওয়া যায়নি।' });
    return;
  }

  const orderIndex = hubMemory.state.orders.findIndex(
    (o: any) => o && (o.id === orderId || o.order_code === orderId)
  );

  if (orderIndex < 0) {
    res.status(404).json({ success: false, message: 'অর্ডারটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  const targetOrder = { ...hubMemory.state.orders[orderIndex] };

  if (mode === 'rider_accept') {
    if (!riderId) {
      res.status(400).json({ success: false, message: 'Missing riderId' });
      return;
    }

    if (targetOrder.status === 'cancelled' || targetOrder.status === 'delivered') {
      res.status(409).json({
        success: false,
        alreadyAssigned: true,
        message: 'এই অর্ডারটি ইতিমধ্যে সম্পন্ন বা বাতিল হয়ে গেছে।',
      });
      return;
    }

    if (targetOrder.assigned_rider_id && targetOrder.assigned_rider_id !== riderId) {
      res.status(409).json({
        success: false,
        alreadyAssigned: true,
        assignedRiderName: targetOrder.assigned_rider_name || '',
        message: `দুঃখিত! অর্ডারটি ইতিমধ্যে ${targetOrder.assigned_rider_name || 'অন্য রাইডার'} গ্রহণ করেছেন।`,
      });
      return;
    }

    if (
      !targetOrder.assigned_rider_id &&
      isOrderBlockedForRiderAccept(
        targetOrder,
        hubMemory.state.orders,
        hubMemory.state.profiles
      )
    ) {
      res.status(403).json({
        success: false,
        restrictedOrder: true,
        message:
          'এই কাস্টমার পূর্বে অর্ডার রিসিভ করেননি। অ্যাডমিন রাইডার সিলেক্ট না করা পর্যন্ত রাইডার সরাসরি Accept করতে পারবেন না।',
      });
      return;
    }
  }

  const ridersList = Array.isArray(hubMemory.state.riders) ? hubMemory.state.riders : [];
  const matchedRider =
    ridersList.find((r: any) => r && r.id === riderId) ||
    (incomingRider && incomingRider.id === riderId ? incomingRider : null);

  if (!riderId || !matchedRider) {
    targetOrder.assigned_rider_id = undefined;
    targetOrder.assigned_rider_name = undefined;
    targetOrder.assigned_rider_phone = undefined;
  } else {
    targetOrder.assigned_rider_id = matchedRider.id;
    targetOrder.assigned_rider_name = matchedRider.name_bn || matchedRider.name;
    targetOrder.assigned_rider_phone = matchedRider.phone;
    targetOrder.rider_payment = targetOrder.rider_payment || matchedRider.per_delivery_fee || 35;
    if (targetOrder.status === 'pending') {
      targetOrder.status = 'confirmed';
    }
  }

  targetOrder.updated_at = new Date().toISOString();
  hubMemory.state.orders[orderIndex] = targetOrder;
  hubMemory.version += 1;
  hubMemory.updatedAt = targetOrder.updated_at;
  hubMemory.lastActor = mode === 'admin_assign' ? 'admin_assign_rider' : 'rider_accept_order';
  saveHubToDisk();

  if (serverSupabase) {
    try {
      await serverSupabase.from('admin_security_vault').upsert(
        {
          id: 'hub_live_state',
          password_salt: String(hubMemory.version),
          password_hash: JSON.stringify(hubMemory.state),
          algorithm: 'json-hub-v1',
          updated_at: hubMemory.updatedAt,
        },
        { onConflict: 'id' }
      );
    } catch {
      // ignore
    }
  }

  res.json({
    success: true,
    order: targetOrder,
    version: hubMemory.version,
  });
});

// 3. GET /api/hub/portals — Status overview of the 4 Separate Websites connected via Backend
hubRouter.get('/portals', (_req: Request, res: Response) => {
  const s = hubMemory.state || {};
  res.json({
    connected: true,
    architecture: '4-Website Isolated Architecture Connected via Central Express Backend & Supabase',
    version: hubMemory.version,
    updatedAt: hubMemory.updatedAt,
    stats: {
      ordersCount: Array.isArray(s.orders) ? s.orders.length : 0,
      restaurantsCount: Array.isArray(s.restaurants) ? s.restaurants.length : 0,
      ridersCount: Array.isArray(s.riders) ? s.riders.length : 0,
      foodsCount: Array.isArray(s.foods) ? s.foods.length : 0,
    },
    websites: [
      {
        id: 'customer',
        name: 'PenguFood Customer Website',
        path: '/',
        subdomain: 'pengufood.com',
        role: 'Customer Food Ordering, Cart, Checkout & Live Order Tracking',
      },
      {
        id: 'partner',
        name: 'PenguFood Partner Website',
        path: '/partner',
        subdomain: 'partner.pengufood.com',
        role: 'Restaurant Partner Registration, Menu Management, Order Preparation & Payouts',
      },
      {
        id: 'rider',
        name: 'PenguFood Rider Website',
        path: '/rider',
        subdomain: 'rider.pengufood.com',
        role: 'Delivery Rider Dispatch, Open Order Pool, Live GPS Map, Earnings & Password Control',
      },
      {
        id: 'admin',
        name: 'PenguFood Admin Website',
        path: '/admin',
        subdomain: 'admin.pengufood.com',
        role: 'Central Super Admin Control, Multi-City, Restaurant/Rider Verification & Finance',
      },
    ],
  });
});
