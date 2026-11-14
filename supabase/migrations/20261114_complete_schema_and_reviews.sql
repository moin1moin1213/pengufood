-- =========================================================================
-- PenguFood Complete Schema, Reviews, Payouts & Notifications Migration
-- File: supabase/migrations/20261114_complete_schema_and_reviews.sql
-- 100% Idempotent — Safe to run multiple times on existing Supabase databases
-- =========================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    name_bn TEXT NOT NULL,
    icon TEXT DEFAULT '',
    image_url TEXT,
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    discount_percent NUMERIC(5,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.categories
    ADD COLUMN IF NOT EXISTS discount_percent NUMERIC(5,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 2. PROFILES ENHANCEMENTS (Avatars, GPS, Favorite Food IDs, Admin Flag Clear)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS favorite_food_ids TEXT[] DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS unreceived_flag_cleared_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 3. RESTAURANTS ENHANCEMENTS (Partner Portal, Design, Discounts, Payouts)
ALTER TABLE public.restaurants
    ADD COLUMN IF NOT EXISTS banner_url TEXT,
    ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS owner_name TEXT,
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(10,7) DEFAULT 22.2876,
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(10,7) DEFAULT 89.9610,
    ADD COLUMN IF NOT EXISTS account_phone TEXT,
    ADD COLUMN IF NOT EXISTS alternative_phone TEXT,
    ADD COLUMN IF NOT EXISTS contact_email TEXT,
    ADD COLUMN IF NOT EXISTS account_password TEXT,
    ADD COLUMN IF NOT EXISTS payout_config JSONB,
    ADD COLUMN IF NOT EXISTS settled_amount NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS card_design JSONB,
    ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 12,
    ADD COLUMN IF NOT EXISTS discount_percent NUMERIC(5,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 4. FOODS ENHANCEMENTS (Discounts, Multi-Image Gallery, Popular Mode)
ALTER TABLE public.foods
    ADD COLUMN IF NOT EXISTS original_price NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS discount_percent NUMERIC(5,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS images TEXT[] DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS popular_mode TEXT DEFAULT 'auto';

-- 5. ORDERS ENHANCEMENTS (Discounts, Commissions, Geo, Unreceived Safeguards)
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS restaurant_name TEXT,
    ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS promo_code TEXT,
    ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS rider_payment NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS vehicle_preference TEXT DEFAULT 'bike',
    ADD COLUMN IF NOT EXISTS rider_traveled_km NUMERIC(8,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS customer_lat NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS customer_lng NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS restaurant_lat NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS restaurant_lng NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS distance_km NUMERIC(8,2),
    ADD COLUMN IF NOT EXISTS customer_not_received BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS cancel_reason TEXT,
    ADD COLUMN IF NOT EXISTS is_repeat_unreceived_customer BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS unreceived_history_count INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rider_accept_locked BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS admin_unlocked_for_riders BOOLEAN DEFAULT FALSE;

-- 6. ORDER_ITEMS TABLE & COLUMNS (Portion Sizes & Special Kitchen Notes)
CREATE TABLE IF NOT EXISTS public.order_items (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_id TEXT REFERENCES public.orders(id) ON DELETE CASCADE,
    food_id TEXT,
    food_name TEXT NOT NULL,
    food_name_bn TEXT NOT NULL,
    restaurant_id TEXT,
    restaurant_name TEXT,
    unit_price NUMERIC(10,2) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    total_price NUMERIC(10,2) NOT NULL,
    image_url TEXT,
    portion_size TEXT,
    special_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.order_items
    ADD COLUMN IF NOT EXISTS restaurant_id TEXT,
    ADD COLUMN IF NOT EXISTS restaurant_name TEXT,
    ADD COLUMN IF NOT EXISTS portion_size TEXT,
    ADD COLUMN IF NOT EXISTS special_note TEXT,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 7. RIDERS ENHANCEMENTS (Zones, Credentials, Distance & Commission)
ALTER TABLE public.riders
    ADD COLUMN IF NOT EXISTS zone TEXT,
    ADD COLUMN IF NOT EXISTS password TEXT,
    ADD COLUMN IF NOT EXISTS commission_percent NUMERIC(5,2) DEFAULT 85,
    ADD COLUMN IF NOT EXISTS paid_earnings NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_distance_km NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS today_distance_km NUMERIC(10,2) DEFAULT 0;

-- 8. RIDER LIVE LOCATIONS TABLE
CREATE TABLE IF NOT EXISTS public.rider_locations (
    rider_id TEXT PRIMARY KEY,
    latitude NUMERIC(10,7) NOT NULL,
    longitude NUMERIC(10,7) NOT NULL,
    status TEXT DEFAULT 'online',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. PROMOTIONS (COUPONS) TABLE
CREATE TABLE IF NOT EXISTS public.promotions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    discount_type TEXT NOT NULL DEFAULT 'percentage' CHECK (discount_type IN ('percentage', 'fixed', 'free_delivery')),
    discount_value NUMERIC(10,2) NOT NULL DEFAULT 0,
    min_order NUMERIC(10,2) DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. CAMPAIGNS (HERO BANNERS) TABLE
CREATE TABLE IF NOT EXISTS public.campaigns (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    subtitle_bn TEXT DEFAULT '',
    promo_code TEXT,
    image_url TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN DEFAULT TRUE,
    link_type TEXT DEFAULT 'menu',
    target_food_id TEXT,
    target_restaurant_id TEXT,
    target_url TEXT,
    show_button BOOLEAN DEFAULT TRUE,
    button_text TEXT DEFAULT 'Order now',
    button_text_bn TEXT DEFAULT 'অর্ডার করুন',
    button_color TEXT DEFAULT '#FF6B1A',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. DELIVERY SETTINGS & RULES TABLES
CREATE TABLE IF NOT EXISTS public.delivery_settings (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tier_name TEXT NOT NULL,
    tier_name_bn TEXT NOT NULL,
    distance_range TEXT NOT NULL,
    delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 40,
    cycle_fee NUMERIC(10,2) DEFAULT 30,
    bike_fee NUMERIC(10,2) DEFAULT 40,
    zone_type TEXT DEFAULT 'regular',
    is_active BOOLEAN DEFAULT TRUE,
    description TEXT,
    description_bn TEXT
);

CREATE TABLE IF NOT EXISTS public.delivery_rules (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    tier_name TEXT NOT NULL,
    tier_name_bn TEXT NOT NULL,
    distance_range TEXT NOT NULL,
    delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 40,
    cycle_fee NUMERIC(10,2) DEFAULT 30,
    bike_fee NUMERIC(10,2) DEFAULT 40,
    zone_type TEXT DEFAULT 'regular',
    is_active BOOLEAN DEFAULT TRUE,
    description TEXT,
    description_bn TEXT
);

-- 12. CUSTOM NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.custom_notifications (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    title_bn TEXT NOT NULL,
    message TEXT NOT NULL,
    message_bn TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'offer' CHECK (type IN ('offer', 'announcement', 'alert', 'order_update')),
    target_phone TEXT,
    target_route TEXT DEFAULT '/',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. RESTAURANT REVIEWS TABLE (Customer Reviews on Screen #7)
CREATE TABLE IF NOT EXISTS public.restaurant_reviews (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    restaurant_id TEXT NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    order_id TEXT,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    rating NUMERIC(2,1) NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. RESTAURANT & RIDER PAYOUT LEDGERS
CREATE TABLE IF NOT EXISTS public.restaurant_payouts (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    restaurant_id TEXT NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    amount NUMERIC(12,2) NOT NULL,
    payout_method TEXT NOT NULL CHECK (payout_method IN ('bkash', 'nagad', 'rocket', 'bank')),
    account_details TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'settled', 'rejected')),
    reference_number TEXT,
    admin_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    settled_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.rider_payouts (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    rider_id TEXT NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
    rider_name TEXT NOT NULL,
    rider_phone TEXT NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    payout_type TEXT NOT NULL DEFAULT 'rider_payment' CHECK (payout_type IN ('rider_payment', 'cod_settlement')),
    payout_method TEXT NOT NULL CHECK (payout_method IN ('cash', 'bkash', 'nagad', 'rocket', 'bank')),
    payment_date TEXT,
    reference_number TEXT,
    admin_note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 15. SITE_SETTINGS ENHANCEMENTS
ALTER TABLE public.site_settings
    ADD COLUMN IF NOT EXISTS banner_slide_mode TEXT DEFAULT 'auto',
    ADD COLUMN IF NOT EXISTS banner_slide_interval NUMERIC(4,1) DEFAULT 5.5,
    ADD COLUMN IF NOT EXISTS auto_whatsapp_order BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS auto_whatsapp_admin_status BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS whatsapp_webhook_url TEXT,
    ADD COLUMN IF NOT EXISTS whatsapp_api_token TEXT,
    ADD COLUMN IF NOT EXISTS default_restaurant_commission_rate NUMERIC(5,2) DEFAULT 12;

-- 16. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_categories_sort ON public.categories(sort_order, is_active);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_reviews_rest ON public.restaurant_reviews(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_promotions_code ON public.promotions(code, is_active);
CREATE INDEX IF NOT EXISTS idx_custom_notifications_created ON public.custom_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_restaurant_payouts_rest ON public.restaurant_payouts(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rider_payouts_rider ON public.rider_payouts(rider_id, created_at DESC);

-- 17. ENABLE ROW LEVEL SECURITY (RLS) + IDEMPOTENT POLICIES
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public manage categories" ON public.categories;
CREATE POLICY "Public manage categories" ON public.categories FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage order_items" ON public.order_items;
CREATE POLICY "Public manage order_items" ON public.order_items FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage rider_locations" ON public.rider_locations;
CREATE POLICY "Public manage rider_locations" ON public.rider_locations FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage promotions" ON public.promotions;
CREATE POLICY "Public manage promotions" ON public.promotions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage campaigns" ON public.campaigns;
CREATE POLICY "Public manage campaigns" ON public.campaigns FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage delivery_settings" ON public.delivery_settings;
CREATE POLICY "Public manage delivery_settings" ON public.delivery_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage delivery_rules" ON public.delivery_rules;
CREATE POLICY "Public manage delivery_rules" ON public.delivery_rules FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage custom_notifications" ON public.custom_notifications;
CREATE POLICY "Public manage custom_notifications" ON public.custom_notifications FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage restaurant_reviews" ON public.restaurant_reviews;
CREATE POLICY "Public manage restaurant_reviews" ON public.restaurant_reviews FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage restaurant_payouts" ON public.restaurant_payouts;
CREATE POLICY "Public manage restaurant_payouts" ON public.restaurant_payouts FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public manage rider_payouts" ON public.rider_payouts;
CREATE POLICY "Public manage rider_payouts" ON public.rider_payouts FOR ALL USING (true) WITH CHECK (true);

-- 18. REALTIME PUBLICATION TABLES
DO $$
DECLARE
  tbl TEXT;
  tbls TEXT[] := ARRAY[
    'categories',
    'orders',
    'order_items',
    'foods',
    'restaurants',
    'promotions',
    'campaigns',
    'custom_notifications',
    'restaurant_reviews',
    'rider_locations',
    'site_settings'
  ];
BEGIN
  FOREACH tbl IN ARRAY tbls LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

COMMIT;
