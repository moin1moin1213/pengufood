-- =========================================================================
-- PenguFood Unified ZiniPay Payment, Pre-order Slot Reservation & Audit Schema
-- File: supabase/migrations/20261115_zinipay_unified_payments.sql
-- Safe & Idempotent Migration for Supabase PostgreSQL
-- =========================================================================

BEGIN;

-- 1. Extend public.orders with Regular vs Pre-order & ZiniPay Payment Fields
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'regular' CHECK (order_type IN ('regular', 'preorder')),
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'collected', 'settled')),
  ADD COLUMN IF NOT EXISTS payment_provider TEXT DEFAULT 'cod',
  ADD COLUMN IF NOT EXISTS payment_gateway_method TEXT,
  ADD COLUMN IF NOT EXISTS invoice_id TEXT,
  ADD COLUMN IF NOT EXISTS transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_reason TEXT,
  ADD COLUMN IF NOT EXISTS preorder_date TEXT,
  ADD COLUMN IF NOT EXISTS preorder_slot TEXT,
  ADD COLUMN IF NOT EXISTS preorder_slot_id TEXT;

-- Strictly prevent COD on pre-orders at the database constraint level
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_preorder_no_cod'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT chk_preorder_no_cod CHECK (NOT (order_type = 'preorder' AND payment_method = 'cod'));
  END IF;
END $$;

-- 2. Create public.payment_transactions table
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

CREATE INDEX IF NOT EXISTS idx_payment_tx_order_code ON public.payment_transactions(order_code);
CREATE INDEX IF NOT EXISTS idx_payment_tx_invoice ON public.payment_transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_status ON public.payment_transactions(status);

-- 3. Create public.preorder_slot_reservations table (Overbooking Prevention)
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

CREATE INDEX IF NOT EXISTS idx_preorder_slot_key ON public.preorder_slot_reservations(slot_key, status);

-- 4. Create public.payment_audit_logs table (Immutable Audit Trail)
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

CREATE INDEX IF NOT EXISTS idx_payment_audit_order ON public.payment_audit_logs(order_code, created_at DESC);

-- 5. Enable Row Level Security (RLS) & Policies
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preorder_slot_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read own payment status by invoice" ON public.payment_transactions;
CREATE POLICY "Public read own payment status by invoice"
    ON public.payment_transactions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Server service role full access payment_transactions" ON public.payment_transactions;
CREATE POLICY "Server service role full access payment_transactions"
    ON public.payment_transactions FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public view slot reservations" ON public.preorder_slot_reservations;
CREATE POLICY "Public view slot reservations"
    ON public.preorder_slot_reservations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Server manage slot reservations" ON public.preorder_slot_reservations;
CREATE POLICY "Server manage slot reservations"
    ON public.preorder_slot_reservations FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Admin view payment audit logs" ON public.payment_audit_logs;
CREATE POLICY "Admin view payment audit logs"
    ON public.payment_audit_logs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Server insert payment audit logs" ON public.payment_audit_logs;
CREATE POLICY "Server insert payment audit logs"
    ON public.payment_audit_logs FOR INSERT WITH CHECK (true);

COMMIT;
