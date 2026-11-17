-- ============================================================================
-- PENGUFOOD V2.0 — RESTAURANT PORTAL, QR PREMIUM & KITCHEN DISPLAY SYSTEM (KDS)
-- Safe idempotent migration with foreign keys, indexes & Row-Level Security (RLS)
-- ============================================================================

-- Extend existing restaurants table for nationwide QR Premium support
ALTER TABLE IF EXISTS public.restaurants
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS upazila TEXT,
  ADD COLUMN IF NOT EXISTS category_name TEXT,
  ADD COLUMN IF NOT EXISTS qr_premium_enabled BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS qr_subscription_status TEXT DEFAULT 'inactive',
  ADD COLUMN IF NOT EXISTS qr_subscription_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bkash_merchant_number TEXT,
  ADD COLUMN IF NOT EXISTS service_mode TEXT DEFAULT 'delivery_and_qr';

-- 1. qr_subscriptions
CREATE TABLE IF NOT EXISTS public.qr_subscriptions (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  plan_name TEXT NOT NULL DEFAULT 'QR Premium',
  price NUMERIC(10, 2) NOT NULL DEFAULT 250.00,
  duration_days INTEGER NOT NULL DEFAULT 30,
  payment_method TEXT NOT NULL DEFAULT 'bkash',
  status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('inactive', 'pending', 'active', 'expired')),
  qr_ordering_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  activated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  approved_by TEXT,
  last_reminder_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_subscriptions_restaurant ON public.qr_subscriptions(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_qr_subscriptions_status ON public.qr_subscriptions(status, expires_at);

-- 2. qr_subscription_payments
CREATE TABLE IF NOT EXISTS public.qr_subscription_payments (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  restaurant_phone TEXT,
  district TEXT,
  upazila TEXT,
  plan_name TEXT NOT NULL DEFAULT 'QR Premium',
  amount NUMERIC(10, 2) NOT NULL DEFAULT 250.00,
  payment_method TEXT NOT NULL DEFAULT 'bkash',
  sender_number TEXT NOT NULL,
  transaction_id TEXT NOT NULL UNIQUE,
  payment_datetime TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_sub_payments_restaurant ON public.qr_subscription_payments(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_qr_sub_payments_status ON public.qr_subscription_payments(status);

-- 3. restaurant_tables
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  table_number TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4,
  qr_token TEXT NOT NULL UNIQUE,
  qr_status TEXT NOT NULL DEFAULT 'active' CHECK (qr_status IN ('active', 'revoked')),
  table_status TEXT NOT NULL DEFAULT 'active' CHECK (table_status IN ('active', 'inactive')),
  scan_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_tables_rest ON public.restaurant_tables(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_token ON public.restaurant_tables(qr_token);

-- 4. restaurant_qr_codes
CREATE TABLE IF NOT EXISTS public.restaurant_qr_codes (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  table_id TEXT NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  table_number TEXT NOT NULL,
  qr_token TEXT NOT NULL UNIQUE,
  qr_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  scan_count INTEGER NOT NULL DEFAULT 0,
  regenerated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_qr_codes_rest ON public.restaurant_qr_codes(restaurant_id);

-- 5. qr_orders
CREATE TABLE IF NOT EXISTS public.qr_orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  order_source TEXT NOT NULL DEFAULT 'qr_ordering' CHECK (order_source IN ('qr_ordering', 'pengufood_delivery')),
  order_type TEXT NOT NULL CHECK (order_type IN ('dine_in', 'takeaway', 'delivery')),
  table_id TEXT,
  table_number TEXT,
  qr_token TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  special_instructions TEXT,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_charge NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (delivery_charge = 0),
  commission_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (commission_amount = 0),
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash_at_counter', 'bkash_online')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  preparation_status TEXT NOT NULL DEFAULT 'new' CHECK (preparation_status IN ('new', 'accepted', 'preparing', 'ready', 'completed', 'cancelled')),
  bkash_sender_number TEXT,
  bkash_trx_id TEXT,
  payment_verified_at TIMESTAMPTZ,
  payment_verified_by TEXT,
  accepted_at TIMESTAMPTZ,
  preparing_started_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_orders_restaurant ON public.qr_orders(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_orders_prep_status ON public.qr_orders(restaurant_id, preparation_status);

-- 6. qr_order_items
CREATE TABLE IF NOT EXISTS public.qr_order_items (
  id TEXT PRIMARY KEY,
  qr_order_id TEXT NOT NULL REFERENCES public.qr_orders(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL,
  food_id TEXT NOT NULL,
  food_name TEXT NOT NULL,
  food_name_bn TEXT NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  total_price NUMERIC(10, 2) NOT NULL,
  image_url TEXT,
  special_note TEXT
);

CREATE INDEX IF NOT EXISTS idx_qr_order_items_order ON public.qr_order_items(qr_order_id);

-- 7. qr_order_payments
CREATE TABLE IF NOT EXISTS public.qr_order_payments (
  id TEXT PRIMARY KEY,
  qr_order_id TEXT NOT NULL REFERENCES public.qr_orders(id) ON DELETE CASCADE,
  order_code TEXT NOT NULL,
  restaurant_id TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash_at_counter', 'bkash_online')),
  sender_number TEXT,
  transaction_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_order_payments_rest ON public.qr_order_payments(restaurant_id);

-- 8. kitchen_order_events
CREATE TABLE IF NOT EXISTS public.kitchen_order_events (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  order_code TEXT NOT NULL,
  order_source TEXT NOT NULL CHECK (order_source IN ('pengufood_delivery', 'qr_ordering')),
  order_type TEXT NOT NULL CHECK (order_type IN ('delivery', 'dine_in', 'takeaway')),
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kitchen_events_rest ON public.kitchen_order_events(restaurant_id, created_at DESC);

-- 9. restaurant_staff
CREATE TABLE IF NOT EXISTS public.restaurant_staff (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'kitchen_staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  can_manage_tables BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_staff_rest ON public.restaurant_staff(restaurant_id);

-- 10. qr_subscription_audit_logs
CREATE TABLE IF NOT EXISTS public.qr_subscription_audit_logs (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  subscription_id TEXT,
  payment_id TEXT,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_sub_audit_rest ON public.qr_subscription_audit_logs(restaurant_id, created_at DESC);

-- Enable Row Level Security (RLS) on all 10 tables
ALTER TABLE public.qr_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_order_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kitchen_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_subscription_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read access for resolving active QR table tokens; mutations enforced via backend server API
DROP POLICY IF EXISTS "Public read active tables by token" ON public.restaurant_tables;
CREATE POLICY "Public read active tables by token" ON public.restaurant_tables
  FOR SELECT USING (table_status = 'active' AND qr_status = 'active');

DROP POLICY IF EXISTS "Service role full access qr_subscriptions" ON public.qr_subscriptions;
CREATE POLICY "Service role full access qr_subscriptions" ON public.qr_subscriptions
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access qr_subscription_payments" ON public.qr_subscription_payments;
CREATE POLICY "Service role full access qr_subscription_payments" ON public.qr_subscription_payments
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access restaurant_tables" ON public.restaurant_tables;
CREATE POLICY "Service role full access restaurant_tables" ON public.restaurant_tables
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access restaurant_qr_codes" ON public.restaurant_qr_codes;
CREATE POLICY "Service role full access restaurant_qr_codes" ON public.restaurant_qr_codes
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access qr_orders" ON public.qr_orders;
CREATE POLICY "Service role full access qr_orders" ON public.qr_orders
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access qr_order_items" ON public.qr_order_items;
CREATE POLICY "Service role full access qr_order_items" ON public.qr_order_items
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access qr_order_payments" ON public.qr_order_payments;
CREATE POLICY "Service role full access qr_order_payments" ON public.qr_order_payments
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access kitchen_order_events" ON public.kitchen_order_events;
CREATE POLICY "Service role full access kitchen_order_events" ON public.kitchen_order_events
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access restaurant_staff" ON public.restaurant_staff;
CREATE POLICY "Service role full access restaurant_staff" ON public.restaurant_staff
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role full access qr_subscription_audit_logs" ON public.qr_subscription_audit_logs;
CREATE POLICY "Service role full access qr_subscription_audit_logs" ON public.qr_subscription_audit_logs
  FOR ALL USING (true) WITH CHECK (true);
