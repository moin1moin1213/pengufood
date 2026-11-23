export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus =
  | 'unpaid'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'collected'
  | 'settled';

export type OrderType = 'regular' | 'preorder';
export type PaymentMethod = 'cod' | 'zinipay';
export type ZiniPayChannel = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'card' | 'zinipay' | 'cod';


export type UserRole = 'customer' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  email?: string;
  auth_provider?: 'phone' | 'google';
  password?: string;
  password_verifier?: string;
  role: UserRole;
  avatar_url?: string;
  address?: string;
  delivery_area?: string;
  latitude?: number;
  longitude?: number;
  favorite_food_ids?: string[];
  unreceived_flag_cleared_at?: string;
  last_active_at?: string;
  created_at: string;
  updated_at?: string;
  points?: number;
  referral_code?: string;
  referred_by?: string;
  claimed_vouchers?: any[];
}

export type RestaurantCardLayout = 'overlay' | 'split' | 'circle' | 'compact' | 'offer';
export type RestaurantCardBorder = 'none' | 'solid' | 'glow';

export interface RestaurantCardDesign {
  themePreset:
    | 'orange_sunset'
    | 'dark_luxe'
    | 'emerald_fresh'
    | 'crimson_spice'
    | 'royal_purple'
    | 'gold_feast'
    | 'ocean_blue'
    | 'clean_white'
    | 'custom';
  bgColor: string;
  bgGradientEnd: string;
  textColor: string;
  badgeText: string;
  badgeColor: string;
  layoutStyle: RestaurantCardLayout;
  borderStyle: RestaurantCardBorder;
  show_full_offer_card?: boolean; // When true, displays 100% full creative/offer banner with no name/rating text on top
  offer_banner_url?: string; // Optional custom offer card image
}

export interface ServiceCity {
  id: string;
  name: string;
  name_bn: string;
  district?: string;
  district_bn?: string;
  is_active: boolean;
}

export type RestaurantApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface PayoutMethodConfig {
  type: 'bkash' | 'nagad' | 'rocket' | 'bank';
  account_number: string;
  account_name: string;
  bank_name?: string;
  branch_name?: string;
  routing_number?: string;
}

export type PayoutStatus = 'pending' | 'processing' | 'settled' | 'rejected';

export interface RestaurantPayoutRecord {
  id: string;
  restaurant_id: string;
  amount: number;
  payout_method: 'bkash' | 'nagad' | 'rocket' | 'bank';
  account_details: string;
  status: PayoutStatus;
  reference_number?: string;
  admin_note?: string;
  created_at: string;
  settled_at?: string;
}

export interface Restaurant {
  id: string;
  location_id?: string; // Multi-location partitioning ID (e.g. 'city-mathbaria', 'city-barishal', 'city-dhaka')
  city_id?: string; // Multi-city support (synced with location_id)
  district?: string; // Nationwide Bangladesh district (e.g. Dhaka, Chittagong, Pirojpur, Barishal)
  upazila?: string; // Nationwide upazila / thana
  category_name?: string; // Restaurant category (e.g. Biryani & Kacchi, Fast Food, Cafe, Chinese)
  name: string;
  name_bn: string;
  image_url: string;
  banner_url?: string; // Header cover image for restaurant page
  rating: number;
  review_count: number;
  delivery_time: string;
  min_order: number;
  address: string;
  address_bn: string;
  is_active: boolean;
  approval_status?: RestaurantApprovalStatus; // 'pending' | 'approved' | 'rejected'
  owner_name?: string;
  latitude?: number;
  longitude?: number;
  tags: string[];
  commission_rate?: number;
  discount_percent?: number;
  account_phone?: string;
  alternative_phone?: string;
  contact_email?: string;
  account_password?: string;
  payout_config?: PayoutMethodConfig;
  settled_amount?: number;
  card_design?: RestaurantCardDesign;
  // QR Premium & Nationwide SaaS Configuration
  restaurant_category?: string;
  qr_premium_enabled?: boolean;
  qr_subscription_status?: 'inactive' | 'pending' | 'active' | 'expired';
  qr_subscription_expires_at?: string;
  bkash_merchant_number?: string;
  service_mode?: 'delivery_and_qr' | 'qr_only' | 'delivery_only';
  created_at: string;
  updated_at?: string;
}

export interface RestaurantReview {
  id: string;
  restaurant_id: string;
  order_id?: string;
  customer_id?: string;
  customer_name: string;
  customer_phone?: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  name_bn: string;
  icon: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
  discount_percent?: number;
}

export interface Food {
  id: string;
  location_id?: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  name_bn: string;
  description: string;
  description_bn: string;
  price: number;
  original_price?: number;
  discount_percent?: number;
  image_url: string;
  images?: string[]; // Up to 4 directly uploaded food photos
  is_available: boolean;
  is_popular: boolean;
  popular_mode?: 'auto' | 'admin_on' | 'admin_off';
  preparation_time?: string;
  tags?: string[];
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  food_id: string;
  food_name: string;
  food_name_bn: string;
  restaurant_id?: string;
  restaurant_name?: string;
  unit_price: number;
  quantity: number;
  total_price: number;
  image_url?: string;
  portion_size?: string;
  special_note?: string;
}

export interface Order {
  id: string;
  order_code: string;
  restaurant_name?: string;
  location_id?: string; // Multi-location partitioning ID
  city_id?: string;
  city_name?: string;
  customer_id?: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_area: string;
  customer_lat?: number;
  customer_lng?: number;
  restaurant_lat?: number;
  restaurant_lng?: number;
  distance_km?: number;
  rider_traveled_km?: number; // Actual cumulative GPS distance traveled by rider for this order
  live_location_url?: string; // Optional Google Maps / WhatsApp live location shared by customer
  special_instructions?: string;
  subtotal: number;
  delivery_charge: number;
  discount_amount?: number;
  promo_code?: string;
  tokens_used?: number;
  token_discount?: number;
  total_amount: number;
  status: OrderStatus;
  order_type?: OrderType;
  payment_method: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_provider?: 'zinipay' | 'cod';
  payment_gateway_method?: ZiniPayChannel;
  invoice_id?: string;
  transaction_id?: string;
  payment_verified_by?: 'webhook' | 'manual';
  payment_failure_reason?: string;
  paid_amount?: number;
  paid_at?: string;
  refunded_at?: string;
  refund_reason?: string;
  preorder_date?: string;
  preorder_slot?: string;
  preorder_slot_id?: string;
  preorder_awaiting_payment?: boolean;
  assigned_rider_id?: string;
  assigned_rider_name?: string;
  assigned_rider_phone?: string;
  commission_amount?: number;
  rider_payment?: number;
  vehicle_preference?: 'bike' | 'cycle';
  customer_not_received?: boolean;
  cancel_reason?: 'customer_not_received' | 'admin_cancelled' | 'restaurant_cancelled' | string;
  is_repeat_unreceived_customer?: boolean;
  unreceived_history_count?: number;
  rider_accept_locked?: boolean;
  admin_unlocked_for_riders?: boolean;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface PaymentTransaction {
  id: string;
  order_id: string;
  order_code: string;
  order_type: OrderType;
  invoice_id: string;
  transaction_id?: string;
  provider: 'zinipay' | 'cod';
  payment_method: ZiniPayChannel;
  amount: number;
  currency: 'BDT';
  status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  customer_name: string;
  customer_phone: string;
  preorder_date?: string;
  preorder_slot?: string;
  preorder_slot_id?: string;
  payment_url?: string;
  verified_at?: string;
  verified_by?: 'webhook' | 'manual';
  refunded_at?: string;
  refund_reason?: string;
  failure_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentAuditLog {
  id: string;
  transaction_id?: string;
  invoice_id?: string;
  order_id?: string;
  order_code: string;
  event_type:
    | 'PAYMENT_INITIATED'
    | 'SLOT_RESERVED'
    | 'PAYMENT_VERIFIED_PAID'
    | 'PAYMENT_FAILED'
    | 'PAYMENT_CANCELLED'
    | 'DUPLICATE_PAYMENT_BLOCKED'
    | 'WEBHOOK_RECEIVED'
    | 'PAYMENT_REFUNDED'
    | 'COD_RECORDED';
  actor: 'customer' | 'system' | 'zinipay_webhook' | 'admin' | 'rider';
  previous_status?: string;
  new_status: string;
  amount: number;
  details: string;
  created_at: string;
}

export interface PreorderSlotReservation {
  id: string;
  slot_key: string;
  preorder_date: string;
  preorder_slot: string;
  reserved_count: number;
  max_capacity: number;
  updated_at: string;
}

export interface Rider {
  id: string;
  location_id?: string; // Multi-location partitioning ID
  city_id?: string;
  zone?: string; // Delivery zone / area for the rider
  name: string;
  name_bn: string;
  phone: string;
  password?: string;
  vehicle_type: 'bike' | 'cycle';
  vehicle_number?: string;
  nid_number?: string;
  image_url?: string;
  is_verified: boolean;
  status: 'online' | 'offline' | 'busy';
  latitude?: number;
  longitude?: number;
  rating: number;
  per_delivery_fee: number;
  commission_percent?: number;
  total_deliveries: number;
  total_earnings: number;
  paid_earnings?: number;
  cod_collected: number;
  cod_settled: number;
  total_distance_km?: number; // Lifetime bike distance traveled by rider (KM)
  today_distance_km?: number; // Distance traveled today (KM)
  created_at: string;
  updated_at?: string;
}

export interface RiderPayoutRecord {
  id: string;
  rider_id: string;
  rider_name: string;
  rider_phone: string;
  amount: number;
  payout_type: 'rider_payment' | 'cod_settlement';
  payout_method: 'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank';
  payment_date?: string;
  reference_number?: string;
  admin_note?: string;
  created_at: string;
}

export interface PromoCode {
  id: string;
  code: string;
  title: string;
  title_bn: string;
  discount_type: 'percentage' | 'fixed' | 'free_delivery';
  discount_value: number;
  min_order: number;
  is_active: boolean;
  created_at: string;
}

export type BannerLinkType = 'food' | 'restaurant' | 'menu' | 'custom';

export interface CampaignBanner {
  id: string;
  title: string;
  title_bn: string;
  subtitle: string;
  subtitle_bn: string;
  promo_code?: string;
  image_url: string;
  is_active: boolean;
  link_type?: BannerLinkType;
  target_food_id?: string;
  target_restaurant_id?: string;
  target_url?: string;
  show_button?: boolean;
  button_text?: string;
  button_text_bn?: string;
  button_color?: string;
  created_at: string;
}

export interface DeliverySetting {
  id: string;
  tier_name: string;
  tier_name_bn: string;
  distance_range: string;
  delivery_fee: number;
  cycle_fee?: number;
  bike_fee?: number;
  zone_type?: 'regular' | 'special';
  is_active: boolean;
  description?: string;
  description_bn?: string;
}

export type NotificationTargetAudience =
  | 'all'
  | 'active_users'
  | 'guest_only'
  | 'selected_customers';

export interface CustomNotification {
  id: string;
  title: string;
  title_bn: string;
  message: string;
  message_bn: string;
  type: 'offer' | 'announcement' | 'alert' | 'order_update';
  target_audience?: NotificationTargetAudience;
  target_phone?: string;
  target_phones?: string[];
  target_customer_ids?: string[];
  target_summary_bn?: string;
  target_route?: string;
  created_at: string;
}

export interface SiteSettings {
  id: string;
  business_name: string;
  business_name_bn: string;
  contact_number: string;
  whatsapp_number: string;
  hotline_number: string;
  service_area: string;
  service_area_bn: string;
  announcement: string;
  announcement_bn: string;
  is_announcement_active: boolean;
  banner_url?: string;
  banner_slide_mode?: 'auto' | 'manual';
  banner_slide_interval?: number;
  auto_whatsapp_order?: boolean;
  auto_whatsapp_admin_status?: boolean;
  whatsapp_webhook_url?: string;
  whatsapp_api_token?: string;
  default_restaurant_commission_rate?: number;
  special_discount_active?: boolean;
  special_discount_badge?: string;
  special_discount_badge_bn?: string;
  special_discount_title?: string;
  special_discount_title_bn?: string;
  special_discount_subtitle?: string;
  special_discount_subtitle_bn?: string;
  special_discount_image_url?: string;
  special_discount_theme?: 'orange' | 'emerald' | 'rose' | 'purple' | 'dark';
  special_discount_link_type?: 'food' | 'restaurant' | 'menu' | 'custom';
  special_discount_link_id?: string;
  special_discount_custom_url?: string;
}

export interface CartItem {
  food: Food;
  quantity: number;
  portion_size?: string;
  special_note?: string;
}

export type Language = 'bn' | 'en';

// ============================================================================
// PENGUFOOD V2.0 — QR PREMIUM, TABLE MANAGEMENT, KDS & STAFF RBAC TYPES
// ============================================================================

export type QrSubscriptionStatus = 'inactive' | 'pending' | 'active' | 'expired';
export type QrSubscriptionPaymentStatus = 'pending' | 'approved' | 'rejected';
export type QrPremiumPlanId =
  | 'tier1_1m'
  | 'tier1_6m'
  | 'tier1_1y'
  | 'tier2_1m'
  | 'tier2_6m'
  | 'tier2_1y'
  | 'tier3_1m'
  | 'tier3_6m'
  | 'tier3_1y'
  | '1_month'
  | '6_months'
  | '1_year';

export interface QrPremiumPlanSpec {
  id: QrPremiumPlanId;
  nameEn: string;
  nameBn: string;
  priceBdt: number;
  durationDays: number;
  maxTables: number;
  tableLimitLabelEn: string;
  tableLimitLabelBn: string;
  badgeEn?: string;
  badgeBn?: string;
}

export const QR_PREMIUM_PLANS: QrPremiumPlanSpec[] = [
  // Tier 1: 5 Tables
  {
    id: 'tier1_1m',
    nameEn: '1 Month (5 Tables)',
    nameBn: '১ মাস (৫ টেবিল)',
    priceBdt: 250,
    durationDays: 30,
    maxTables: 5,
    tableLimitLabelEn: 'Up to 5 Tables',
    tableLimitLabelBn: 'সর্বোচ্চ ৫টি টেবিল',
  },
  {
    id: 'tier1_6m',
    nameEn: '6 Months (5 Tables)',
    nameBn: '৬ মাস (৫ টেবিল)',
    priceBdt: 1200,
    durationDays: 180,
    maxTables: 5,
    tableLimitLabelEn: 'Up to 5 Tables',
    tableLimitLabelBn: 'সর্বোচ্চ ৫টি টেবিল',
  },
  {
    id: 'tier1_1y',
    nameEn: '1 Year (5 Tables)',
    nameBn: '১ বছর (৫ টেবিল)',
    priceBdt: 2100,
    durationDays: 365,
    maxTables: 5,
    tableLimitLabelEn: 'Up to 5 Tables',
    tableLimitLabelBn: 'সর্বোচ্চ ৫টি টেবিল',
    badgeEn: 'Best Value',
    badgeBn: 'সেরা সাশ্রয়',
  },

  // Tier 2: 10 Tables
  {
    id: 'tier2_1m',
    nameEn: '1 Month (10 Tables)',
    nameBn: '১ মাস (১০ টেবিল)',
    priceBdt: 350,
    durationDays: 30,
    maxTables: 10,
    tableLimitLabelEn: 'Up to 10 Tables',
    tableLimitLabelBn: 'সর্বোচ্চ ১০টি টেবিল',
  },
  {
    id: 'tier2_6m',
    nameEn: '6 Months (10 Tables)',
    nameBn: '৬ মাস (১০ টেবিল)',
    priceBdt: 1800,
    durationDays: 180,
    maxTables: 10,
    tableLimitLabelEn: 'Up to 10 Tables',
    tableLimitLabelBn: 'সর্বোচ্চ ১০টি টেবিল',
  },
  {
    id: 'tier2_1y',
    nameEn: '1 Year (10 Tables)',
    nameBn: '১ বছর (১০ টেবিল)',
    priceBdt: 3300,
    durationDays: 365,
    maxTables: 10,
    tableLimitLabelEn: 'Up to 10 Tables',
    tableLimitLabelBn: 'সর্বোচ্চ ১০টি টেবিল',
    badgeEn: 'Popular',
    badgeBn: 'জনপ্রিয়',
  },

  // Tier 3: Unlimited Tables
  {
    id: 'tier3_1m',
    nameEn: '1 Month (Unlimited)',
    nameBn: '১ মাস (আনলিমিটেড)',
    priceBdt: 500,
    durationDays: 30,
    maxTables: 999,
    tableLimitLabelEn: 'Unlimited Tables',
    tableLimitLabelBn: 'আনলিমিটেড টেবিল',
  },
  {
    id: 'tier3_6m',
    nameEn: '6 Months (Unlimited)',
    nameBn: '৬ মাস (আনলিমিটেড)',
    priceBdt: 2300,
    durationDays: 180,
    maxTables: 999,
    tableLimitLabelEn: 'Unlimited Tables',
    tableLimitLabelBn: 'আনলিমিটেড টেবিল',
  },
  {
    id: 'tier3_1y',
    nameEn: '1 Year (Unlimited)',
    nameBn: '১ বছর (আনলিমিটেড)',
    priceBdt: 4000,
    durationDays: 365,
    maxTables: 999,
    tableLimitLabelEn: 'Unlimited Tables',
    tableLimitLabelBn: 'আনলিমিটেড টেবিল',
    badgeEn: 'VIP',
    badgeBn: 'ভিআইপি',
  },
];

export interface QrSubscription {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  plan_id?: QrPremiumPlanId;
  plan_name: 'QR Premium';
  price: number;
  duration_days: number;
  payment_method: 'zinipay' | 'bkash';
  status: QrSubscriptionStatus;
  qr_ordering_enabled: boolean;
  activated_at?: string;
  expires_at?: string;
  approved_by?: string;
  last_reminder_sent_at?: string;
  created_at: string;
  updated_at: string;
}

export interface QrSubscriptionPayment {
  id: string;
  subscription_id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_phone?: string;
  district?: string;
  upazila?: string;
  plan_id?: QrPremiumPlanId;
  plan_name: 'QR Premium';
  duration_days?: number;
  amount: number;
  payment_method: 'zinipay' | 'bkash';
  invoice_id?: string;
  payment_url?: string;
  gateway_channel?: string;
  verified_via?: 'zinipay_auto' | 'zinipay_webhook' | 'admin_verify' | 'admin_manual';
  sender_number: string;
  transaction_id: string;
  payment_datetime: string;
  status: QrSubscriptionPaymentStatus;
  reviewed_by?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  created_at: string;
}

export interface RestaurantTable {
  id: string;
  restaurant_id: string;
  table_number: string; // e.g. 'Table 01', 'Table 02'
  capacity: number;
  qr_token: string; // Secure opaque token (does not expose DB IDs)
  qr_status: 'active' | 'revoked';
  table_status: 'active' | 'inactive';
  scan_count?: number;
  created_at: string;
  updated_at: string;
}

export interface RestaurantQrCodeRecord {
  id: string;
  restaurant_id: string;
  table_id: string;
  table_number: string;
  qr_token: string;
  qr_url: string;
  status: 'active' | 'revoked';
  scan_count: number;
  regenerated_at?: string;
  created_at: string;
}

export type QrOrderSource = 'qr_ordering' | 'pengufood_delivery';
export type QrOrderMode = 'dine_in' | 'takeaway' | 'delivery';
export type QrOrderPaymentMethod = 'cash_at_counter' | 'bkash_online';
export type QrOrderPaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type KitchenPreparationStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export interface QrOrderItem {
  id: string;
  qr_order_id: string;
  restaurant_id: string;
  food_id: string;
  food_name: string;
  food_name_bn: string;
  unit_price: number;
  quantity: number;
  total_price: number;
  image_url?: string;
  special_note?: string;
}

export interface QrOrder {
  id: string;
  order_code: string;
  restaurant_id: string;
  restaurant_name: string;
  order_source: QrOrderSource;
  order_type: QrOrderMode;
  table_id?: string;
  table_number?: string;
  qr_token?: string;
  customer_name?: string;
  customer_phone?: string;
  special_instructions?: string;
  subtotal: number;
  delivery_charge: number; // Always 0 for QR Dine-in & Takeaway
  commission_amount: number; // Always 0 for QR Dine-in & Takeaway (0% commission)
  total_amount: number;
  payment_method: QrOrderPaymentMethod;
  payment_status: QrOrderPaymentStatus;
  preparation_status: KitchenPreparationStatus;
  bkash_sender_number?: string;
  bkash_trx_id?: string;
  payment_verified_at?: string;
  payment_verified_by?: string;
  accepted_at?: string;
  preparing_started_at?: string;
  ready_at?: string;
  completed_at?: string;
  cancelled_at?: string;
  items: QrOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface QrOrderPaymentRecord {
  id: string;
  qr_order_id: string;
  order_code: string;
  restaurant_id: string;
  amount: number;
  payment_method: QrOrderPaymentMethod;
  sender_number?: string;
  transaction_id?: string;
  status: QrOrderPaymentStatus;
  verified_by?: string;
  verified_at?: string;
  created_at: string;
}

export interface KitchenOrderEvent {
  id: string;
  restaurant_id: string;
  order_id: string;
  order_code: string;
  order_source: QrOrderSource;
  order_type: QrOrderMode;
  previous_status?: string;
  new_status: KitchenPreparationStatus;
  actor_role: RestaurantStaffRole | 'system';
  actor_name: string;
  created_at: string;
}

export type RestaurantStaffRole = 'owner' | 'manager' | 'kitchen_staff';

export interface RestaurantStaffMember {
  id: string;
  restaurant_id: string;
  name: string;
  phone: string;
  pin_code: string;
  role: RestaurantStaffRole;
  is_active: boolean;
  can_manage_tables?: boolean;
  created_at: string;
  updated_at: string;
}

export interface QrSubscriptionAuditLog {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  subscription_id?: string;
  payment_id?: string;
  event_type:
    | 'SUBSCRIPTION_PAYMENT_SUBMITTED'
    | 'SUBSCRIPTION_PAYMENT_APPROVED'
    | 'SUBSCRIPTION_PAYMENT_REJECTED'
    | 'SUBSCRIPTION_ACTIVATED'
    | 'SUBSCRIPTION_DEACTIVATED'
    | 'SUBSCRIPTION_EXTENDED'
    | 'SUBSCRIPTION_EXPIRED'
    | 'SUBSCRIPTION_REMINDER_SENT'
    | 'DUPLICATE_TRX_BLOCKED';
  actor: string;
  details: string;
  created_at: string;
}

export interface PointsTransaction {
  id: string;
  customer_id: string;
  customer_phone: string;
  type: 'purchase' | 'review' | 'first_order' | 'referral' | 'campaign' | 'redemption' | 'expiry' | 'admin_adjustment';
  points: number;
  description: string;
  description_bn?: string;
  order_code?: string;
  created_at: string;
  expiry_date?: string;
}

export interface Reward {
  id: string;
  required_points: number;
  discount_amount: number;
  title_en: string;
  title_bn: string;
  min_order: number;
  is_active: boolean;
  created_at: string;
}

export interface RewardRedemption {
  id: string;
  customer_id: string;
  customer_phone: string;
  reward_id: string;
  coupon_code: string;
  status: 'unused' | 'used' | 'expired' | 'cancelled';
  created_at: string;
}

export interface PointsEarningRule {
  points_per_10_bdt: number;
  min_order_amount?: number;
  bdt_per_token?: number;
  bdt_per_10_tokens?: number;
  review_bonus: number;
  first_order_bonus: number;
  referral_bonus: number;
  referral_min_order_amount?: number;
  is_enabled: boolean;
}

export interface PointsCampaign {
  id: string;
  title: string;
  title_bn: string;
  bonus_points: number;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}


