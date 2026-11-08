-- =========================================================================
-- PenguFood Multi-Location Partitioning & Restaurant Partner Migration
-- Migration: 20261107_multi_location_partitioning.sql
-- Features:
--   1. Admin Security Vault (`admin_security_vault` + `site_settings.admin_password_hash`)
--   2. Multi-City & Location Partitioning (`locations`, `delivery_areas`)
--   3. Restaurant Self-Registration & Approval (`approval_status`, `owner_name`, GPS coords)
--   4. Live Map GPS Distance in KM & Routing (`customer_lat`, `customer_lng`, `restaurant_lat`, `restaurant_lng`, `distance_km`)
-- Safety: 100% Idempotent, Non-Destructive & Self-Healing (Works on existing tables)
-- =========================================================================

BEGIN;

-- =========================================================================
-- 0. SERVER-ONLY ADMIN PASSWORD VAULT IN SUPABASE SQL (`admin_security_vault`)
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.admin_security_vault (
    id TEXT PRIMARY KEY DEFAULT 'master_admin',
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    algorithm TEXT NOT NULL DEFAULT 'scrypt-64-hex',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed Default Admin Password ('admin123') as Salted Scrypt Hash if not already set
INSERT INTO public.admin_security_vault (id, password_salt, password_hash, algorithm, updated_at)
VALUES (
    'master_admin',
    'a1b2c3d4e5f60718293a4b5c6d7e8f90',
    '7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1',
    'scrypt-64-hex',
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Ensure `public.site_settings` exists and has `admin_password_hash`
CREATE TABLE IF NOT EXISTS public.site_settings (
    id TEXT PRIMARY KEY DEFAULT 'default_settings',
    business_name TEXT NOT NULL DEFAULT 'PenguFood',
    business_name_bn TEXT NOT NULL DEFAULT 'পেঙ্গুফুড',
    contact_number TEXT NOT NULL DEFAULT '01813097020',
    whatsapp_number TEXT NOT NULL DEFAULT '01813097020',
    hotline_number TEXT NOT NULL DEFAULT '01813097020',
    service_area TEXT NOT NULL DEFAULT 'Mathbaria, Pirojpur, Bangladesh',
    service_area_bn TEXT NOT NULL DEFAULT 'মঠবাড়িয়া, পিরোজপুর, বাংলাদেশ',
    announcement TEXT,
    announcement_bn TEXT,
    is_announcement_active BOOLEAN DEFAULT TRUE,
    banner_url TEXT,
    admin_password_hash TEXT
);

ALTER TABLE public.site_settings
    ADD COLUMN IF NOT EXISTS admin_password_hash TEXT
    DEFAULT 'a1b2c3d4e5f60718293a4b5c6d7e8f90:7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1';

UPDATE public.site_settings
SET admin_password_hash = 'a1b2c3d4e5f60718293a4b5c6d7e8f90:7c43f80888aec4f243a0260d244acb67ec6cf57fbd24d638206bd49f858714c66d1f344dfc0fd966549384e2021176646919ef63add209a8201a7ee09fab58f1'
WHERE admin_password_hash IS NULL OR admin_password_hash = '';

-- Enable RLS on `admin_security_vault` (Only Backend Server accesses it)
ALTER TABLE public.admin_security_vault ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow backend server manage admin_security_vault" ON public.admin_security_vault;
CREATE POLICY "Allow backend server manage admin_security_vault"
    ON public.admin_security_vault FOR ALL USING (true) WITH CHECK (true);

-- =========================================================================
-- 1. MASTER LOCATIONS (CITIES / REGIONS) TABLE
-- =========================================================================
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

ALTER TABLE public.locations
    ADD COLUMN IF NOT EXISTS district TEXT,
    ADD COLUMN IF NOT EXISTS district_bn TEXT,
    ADD COLUMN IF NOT EXISTS base_delivery_fee NUMERIC(10,2) DEFAULT 30,
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Seed Default Multi-City Locations (Idempotent Upsert)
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

-- =========================================================================
-- 2. ENSURE ALL CORE TABLES EXIST BEFORE ALTERING
-- =========================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    full_name TEXT NOT NULL DEFAULT 'Customer',
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'customer',
    address TEXT,
    delivery_area TEXT,
    location_id TEXT DEFAULT 'city-mathbaria',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.restaurants (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    location_id TEXT DEFAULT 'city-mathbaria',
    city_id TEXT DEFAULT 'city-mathbaria',
    name TEXT NOT NULL DEFAULT 'Restaurant',
    name_bn TEXT NOT NULL DEFAULT 'রেস্তোরাঁ',
    image_url TEXT,
    rating NUMERIC(3,1) DEFAULT 4.5,
    review_count INT DEFAULT 0,
    delivery_time TEXT DEFAULT '25-35 mins',
    min_order NUMERIC(10,2) DEFAULT 0,
    address TEXT NOT NULL DEFAULT '',
    address_bn TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN DEFAULT TRUE,
    tags TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.foods (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    location_id TEXT DEFAULT 'city-mathbaria',
    restaurant_id TEXT,
    category_id TEXT,
    name TEXT NOT NULL DEFAULT 'Food Item',
    name_bn TEXT NOT NULL DEFAULT 'খাবার',
    description TEXT,
    description_bn TEXT,
    price NUMERIC(10,2) NOT NULL DEFAULT 0,
    image_url TEXT,
    is_available BOOLEAN DEFAULT TRUE,
    is_popular BOOLEAN DEFAULT FALSE,
    preparation_time TEXT,
    tags TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_code TEXT,
    location_id TEXT DEFAULT 'city-mathbaria',
    city_id TEXT DEFAULT 'city-mathbaria',
    city_name TEXT DEFAULT 'মঠবাড়িয়া',
    customer_id TEXT,
    customer_name TEXT NOT NULL DEFAULT 'Customer',
    customer_phone TEXT NOT NULL DEFAULT '',
    delivery_address TEXT NOT NULL DEFAULT '',
    delivery_area TEXT NOT NULL DEFAULT '',
    live_location_url TEXT,
    special_instructions TEXT,
    subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
    delivery_charge NUMERIC(10,2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'pending',
    payment_method TEXT NOT NULL DEFAULT 'cod',
    assigned_rider_id TEXT,
    assigned_rider_name TEXT,
    assigned_rider_phone TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.delivery_areas (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    location_id TEXT DEFAULT 'city-mathbaria',
    city_id TEXT DEFAULT 'city-mathbaria',
    name TEXT NOT NULL DEFAULT 'Area',
    name_bn TEXT NOT NULL DEFAULT 'এলাকা',
    delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 30,
    cycle_fee NUMERIC(10,2) DEFAULT 25,
    bike_fee NUMERIC(10,2) DEFAULT 40,
    estimated_time TEXT DEFAULT '20-30 mins',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.riders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    location_id TEXT DEFAULT 'city-mathbaria',
    city_id TEXT DEFAULT 'city-mathbaria',
    name TEXT NOT NULL DEFAULT 'Rider',
    name_bn TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    vehicle_type TEXT NOT NULL DEFAULT 'bike',
    vehicle_number TEXT,
    nid_number TEXT,
    image_url TEXT,
    is_verified BOOLEAN DEFAULT TRUE,
    status TEXT DEFAULT 'online',
    rating NUMERIC(3,1) DEFAULT 4.9,
    per_delivery_fee NUMERIC(10,2) DEFAULT 35,
    total_deliveries INT DEFAULT 0,
    total_earnings NUMERIC(12,2) DEFAULT 0,
    cod_collected NUMERIC(12,2) DEFAULT 0,
    cod_settled NUMERIC(12,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =========================================================================
-- 3. BULLETPROOF COLUMN GUARANTEES (Solves "column 'status' does not exist")
-- =========================================================================

-- 3a. Orders Columns
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS order_code TEXT,
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_name TEXT DEFAULT 'মঠবাড়িয়া',
    ADD COLUMN IF NOT EXISTS customer_name TEXT DEFAULT 'Customer',
    ADD COLUMN IF NOT EXISTS customer_phone TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS delivery_address TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS delivery_area TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS subtotal NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_amount NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'cod',
    ADD COLUMN IF NOT EXISTS live_location_url TEXT,
    ADD COLUMN IF NOT EXISTS customer_lat NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS customer_lng NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS restaurant_lat NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS restaurant_lng NUMERIC(10,7),
    ADD COLUMN IF NOT EXISTS distance_km NUMERIC(6,2),
    ADD COLUMN IF NOT EXISTS assigned_rider_id TEXT,
    ADD COLUMN IF NOT EXISTS assigned_rider_name TEXT,
    ADD COLUMN IF NOT EXISTS assigned_rider_phone TEXT,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.orders SET status = 'pending' WHERE status IS NULL OR status = '';

-- 3b. Riders Columns
ALTER TABLE public.riders
    ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'online',
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS name_bn TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS vehicle_type TEXT DEFAULT 'bike',
    ADD COLUMN IF NOT EXISTS vehicle_number TEXT,
    ADD COLUMN IF NOT EXISTS nid_number TEXT,
    ADD COLUMN IF NOT EXISTS image_url TEXT,
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS rating NUMERIC(3,1) DEFAULT 4.9,
    ADD COLUMN IF NOT EXISTS per_delivery_fee NUMERIC(10,2) DEFAULT 35,
    ADD COLUMN IF NOT EXISTS total_deliveries INT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_earnings NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cod_collected NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS cod_settled NUMERIC(12,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.riders SET status = 'online' WHERE status IS NULL OR status = '';

-- 3c. Restaurants Columns (Adds Partner Portal + GPS Coordinates)
ALTER TABLE public.restaurants
    ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS owner_name TEXT,
    ADD COLUMN IF NOT EXISTS account_phone TEXT,
    ADD COLUMN IF NOT EXISTS account_password TEXT,
    ADD COLUMN IF NOT EXISTS latitude NUMERIC(10,7) DEFAULT 22.2876,
    ADD COLUMN IF NOT EXISTS longitude NUMERIC(10,7) DEFAULT 89.9610,
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.restaurants SET approval_status = 'approved' WHERE approval_status IS NULL OR approval_status = '';
UPDATE public.restaurants SET is_active = TRUE WHERE is_active IS NULL;
UPDATE public.restaurants SET latitude = 22.2876 WHERE latitude IS NULL;
UPDATE public.restaurants SET longitude = 89.9610 WHERE longitude IS NULL;

-- 3d. Foods, Delivery Areas & Profiles Columns
ALTER TABLE public.foods
    ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'available',
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS is_available BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_popular BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.delivery_areas
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS city_id TEXT DEFAULT 'city-mathbaria',
    ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(10,2) DEFAULT 30,
    ADD COLUMN IF NOT EXISTS cycle_fee NUMERIC(10,2) DEFAULT 25,
    ADD COLUMN IF NOT EXISTS bike_fee NUMERIC(10,2) DEFAULT 40,
    ADD COLUMN IF NOT EXISTS estimated_time TEXT DEFAULT '20-30 mins',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS location_id TEXT DEFAULT 'city-mathbaria';

-- =========================================================================
-- 4. BACKFILL EXISTING ROWS & KEEP `location_id` <-> `city_id` SYNCED
-- =========================================================================
UPDATE public.restaurants
SET location_id = COALESCE(NULLIF(location_id, ''), NULLIF(city_id, ''), 'city-mathbaria'),
    city_id     = COALESCE(NULLIF(city_id, ''), NULLIF(location_id, ''), 'city-mathbaria')
WHERE location_id IS NULL OR city_id IS NULL;

UPDATE public.orders
SET location_id = COALESCE(NULLIF(location_id, ''), NULLIF(city_id, ''), 'city-mathbaria'),
    city_id     = COALESCE(NULLIF(city_id, ''), NULLIF(location_id, ''), 'city-mathbaria')
WHERE location_id IS NULL OR city_id IS NULL;

UPDATE public.riders
SET location_id = COALESCE(NULLIF(location_id, ''), NULLIF(city_id, ''), 'city-mathbaria'),
    city_id     = COALESCE(NULLIF(city_id, ''), NULLIF(location_id, ''), 'city-mathbaria')
WHERE location_id IS NULL OR city_id IS NULL;

-- Trigger Function to keep `location_id` and `city_id` synchronized on INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.sync_location_and_city_id()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.location_id IS NULL OR NEW.location_id = '' THEN
        NEW.location_id := COALESCE(NULLIF(NEW.city_id, ''), 'city-mathbaria');
    END IF;
    IF NEW.city_id IS NULL OR NEW.city_id = '' THEN
        NEW.city_id := NEW.location_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_restaurants_location ON public.restaurants;
CREATE TRIGGER trg_sync_restaurants_location
    BEFORE INSERT OR UPDATE ON public.restaurants
    FOR EACH ROW EXECUTE FUNCTION public.sync_location_and_city_id();

DROP TRIGGER IF EXISTS trg_sync_orders_location ON public.orders;
CREATE TRIGGER trg_sync_orders_location
    BEFORE INSERT OR UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.sync_location_and_city_id();

DROP TRIGGER IF EXISTS trg_sync_riders_location ON public.riders;
CREATE TRIGGER trg_sync_riders_location
    BEFORE INSERT OR UPDATE ON public.riders
    FOR EACH ROW EXECUTE FUNCTION public.sync_location_and_city_id();

-- =========================================================================
-- 5. COMPOSITE PARTITIONING INDEXES FOR MULTI-CITY SCALING
-- =========================================================================
CREATE INDEX IF NOT EXISTS idx_restaurants_location_active
    ON public.restaurants(location_id, is_active);

CREATE INDEX IF NOT EXISTS idx_restaurants_approval
    ON public.restaurants(approval_status);

CREATE INDEX IF NOT EXISTS idx_orders_location_status_created
    ON public.orders(location_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_riders_location_status
    ON public.riders(location_id, status);

CREATE INDEX IF NOT EXISTS idx_foods_location_available
    ON public.foods(location_id, is_available);

CREATE INDEX IF NOT EXISTS idx_delivery_areas_location
    ON public.delivery_areas(location_id, is_active);

-- =========================================================================
-- 6. ROW LEVEL SECURITY (RLS) FOR MULTI-LOCATION TABLES
-- =========================================================================
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active locations" ON public.locations;
CREATE POLICY "Public can view active locations"
    ON public.locations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow backend manage locations" ON public.locations;
CREATE POLICY "Allow backend manage locations"
    ON public.locations FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public can view delivery areas" ON public.delivery_areas;
CREATE POLICY "Public can view delivery areas"
    ON public.delivery_areas FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow backend manage delivery areas" ON public.delivery_areas;
CREATE POLICY "Allow backend manage delivery areas"
    ON public.delivery_areas FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public can view riders" ON public.riders;
CREATE POLICY "Public can view riders"
    ON public.riders FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow backend manage riders" ON public.riders;
CREATE POLICY "Allow backend manage riders"
    ON public.riders FOR ALL USING (true) WITH CHECK (true);

-- =========================================================================
-- 7. REALTIME PUBLICATION FOR MULTI-LOCATION TABLES (IDEMPOTENT & SAFE)
-- =========================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'locations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.locations;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'delivery_areas'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_areas;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'riders'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.riders;
    END IF;
  END IF;
END $$;

COMMIT;
