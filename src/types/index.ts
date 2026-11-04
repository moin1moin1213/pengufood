export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'collected' | 'settled';

export type UserRole = 'customer' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  role: UserRole;
  address?: string;
  delivery_area?: string;
  favorite_food_ids?: string[];
  created_at: string;
}

export type RestaurantCardLayout = 'overlay' | 'split' | 'circle' | 'compact';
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
}

export interface Restaurant {
  id: string;
  name: string;
  name_bn: string;
  image_url: string;
  rating: number;
  review_count: number;
  delivery_time: string;
  min_order: number;
  address: string;
  address_bn: string;
  is_active: boolean;
  tags: string[];
  commission_rate?: number;
  account_phone?: string;
  account_password?: string;
  card_design?: RestaurantCardDesign;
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
}

export interface Food {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  name_bn: string;
  description: string;
  description_bn: string;
  price: number;
  image_url: string;
  is_available: boolean;
  is_popular: boolean;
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
  customer_id?: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_area: string;
  special_instructions?: string;
  subtotal: number;
  delivery_charge: number;
  discount_amount?: number;
  promo_code?: string;
  total_amount: number;
  status: OrderStatus;
  payment_method: 'cod';
  payment_status?: PaymentStatus;
  assigned_rider_id?: string;
  assigned_rider_name?: string;
  assigned_rider_phone?: string;
  commission_amount?: number;
  rider_payment?: number;
  vehicle_preference?: 'bike' | 'cycle';
  items: OrderItem[];
  created_at: string;
  updated_at: string;
}

export interface Rider {
  id: string;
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
  rating: number;
  per_delivery_fee: number;
  total_deliveries: number;
  total_earnings: number;
  cod_collected: number;
  cod_settled: number;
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

export interface CampaignBanner {
  id: string;
  title: string;
  title_bn: string;
  subtitle: string;
  subtitle_bn: string;
  promo_code?: string;
  image_url: string;
  is_active: boolean;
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
}

export interface CartItem {
  food: Food;
  quantity: number;
  portion_size?: string;
  special_note?: string;
}

export type Language = 'bn' | 'en';
