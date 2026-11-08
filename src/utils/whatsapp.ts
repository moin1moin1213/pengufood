import {
  extractOrderCoordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
} from '../services/geo';
import { Order, OrderStatus, SiteSettings } from '../types';

export function formatPhoneForWhatsApp(phone: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '8801813097020';
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('0')) return `88${digits}`;
  return `880${digits}`;
}

const STATUS_LABEL_BN: Record<OrderStatus, string> = {
  pending: 'অর্ডার গ্রহণ করা হয়েছে (Pending)',
  confirmed: 'অর্ডার কনফার্ম হয়েছে ✅',
  preparing: 'রেস্তোরাঁয় খাবার প্রস্তুত হচ্ছে 🍳',
  ready: 'খাবার পিকআপের জন্য প্রস্তুত 📦',
  out_for_delivery: 'রাইডার খাবার নিয়ে পথে আছেন 🛵',
  delivered: 'ডেলিভারি সফলভাবে সম্পন্ন হয়েছে 🎉',
  cancelled: 'অর্ডারটি বাতিল করা হয়েছে ❌',
};

export function buildCustomerOrderWhatsAppMessage(
  order: Order,
  mode: 'new_order' | 'status_update' = 'new_order'
): string {
  const itemsText = (order.items || [])
    .map(
      (i) =>
        `• ${i.quantity}x ${i.food_name_bn || i.food_name}${
          i.portion_size ? ` (${i.portion_size})` : ''
        } - ৳${i.total_price}`
    )
    .join('\n');

  const statusText = STATUS_LABEL_BN[order.status] || order.status;
  const coords = extractOrderCoordinates(order);
  const coordStr = coords ? formatGoogleMapsCoords(coords.latitude, coords.longitude) : '';
  const mapUrl = getGoogleMapsSearchUrl(
    coords?.latitude,
    coords?.longitude,
    order.live_location_url
  );

  if (mode === 'status_update') {
    const riderLine = order.assigned_rider_name
      ? `\n🛵 ডেলিভারি রাইডার: ${order.assigned_rider_name}${
          order.assigned_rider_phone ? ` (${order.assigned_rider_phone})` : ''
        }`
      : '';

    return [
      `🐧 *PenguFood - অর্ডার আপডেট*`,
      `হ্যালো *${order.customer_name}*,`,
      `আপনার অর্ডার *#${order.order_code}*-এর বর্তমান অবস্থা:`,
      `👉 *${statusText}*`,
      ``,
      `📦 *খাবারের তালিকা:*`,
      itemsText,
      `💰 মোট বিল (COD): *৳${order.total_amount}*`,
      `📍 ঠিকানা: ${order.delivery_area}, ${order.delivery_address}${riderLine}`,
      coordStr ? `📌 *GPS কোঅর্ডিনেট (Google Maps):* ${coordStr}` : '',
      mapUrl ? `🗺️ *লাইভ লোকেশন ম্যাপ:* ${mapUrl}` : '',
      ``,
      `ধন্যবাদান্তে,`,
      `*PenguFood (Family time, Food time)*`,
      `হেল্পলাইন: 01813097020`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `🐧 *PenguFood - নতুন অর্ডার কনফার্মেশন*`,
    `অর্ডার আইডি: *#${order.order_code}*`,
    `গ্রাহকের নাম: ${order.customer_name}`,
    `মোবাইল: ${order.customer_phone}`,
    `এলাকা: ${order.delivery_area}`,
    `ঠিকানা: ${order.delivery_address}`,
    coordStr ? `📌 *Google Maps কোঅর্ডিনেট (Copy & Paste):* ${coordStr}` : '',
    mapUrl ? `🗺️ *গুগল ম্যাপ লোকেশন লিংক:* ${mapUrl}` : '',
    order.special_instructions ? `নির্দেশনা: ${order.special_instructions}` : '',
    ``,
    `🍔 *অর্ডারকৃত খাবার:*`,
    itemsText,
    ``,
    `সাবটোটাল: ৳${order.subtotal}`,
    `ডেলিভারি চার্জ: ৳${order.delivery_charge}`,
    order.discount_amount ? `ডিসকাউন্ট: -৳${order.discount_amount}` : '',
    `💵 *সর্বমোট বিল (ক্যাশ অন ডেলিভারি): ৳${order.total_amount}*`,
    ``,
    `অবস্থা: ${statusText}`,
    `হটলাইন: 01813097020`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Builds the comprehensive WhatsApp message sent to a Rider when assigned to an order.
 * Includes Delivery ID / Order Code, Customer Mobile, Area, Detailed Address,
 * Google Maps Search-Optimized Coordinates (Lat, Lng), Live Location link, Kitchen/Restaurant names, Items list, and Cash collection amount.
 */
export function buildRiderOrderAssignmentMessage(
  order: Order,
  riderName?: string
): string {
  const itemsText = (order.items || [])
    .map(
      (i) =>
        `• ${i.quantity}x ${i.food_name_bn || i.food_name}${
          i.portion_size ? ` (${i.portion_size})` : ''
        }${i.restaurant_name ? ` [কিচেন: ${i.restaurant_name}]` : ''}`
    )
    .join('\n');

  const kitchenNames = Array.from(
    new Set((order.items || []).map((i) => i.restaurant_name).filter(Boolean))
  ).join(', ');

  const coords = extractOrderCoordinates(order);
  const coordStr = coords ? formatGoogleMapsCoords(coords.latitude, coords.longitude) : '';
  const mapUrl = getGoogleMapsSearchUrl(
    coords?.latitude,
    coords?.longitude,
    order.live_location_url
  );

  return [
    `🛵 *নতুন ডেলিভারি অ্যাসাইনমেন্ট | PenguFood*`,
    riderName ? `হ্যালো *${riderName}*, আপনাকে একটি নতুন ডেলিভারি অ্যাসাইন করা হয়েছে!` : '',
    ``,
    `🆔 *ডেলিভারি / অর্ডার আইডি:* #${order.order_code}`,
    `👤 *কাস্টমারের নাম:* ${order.customer_name}`,
    `📞 *কাস্টমারের মোবাইল:* ${order.customer_phone}`,
    `📍 *ডেলিভারি এলাকা:* ${order.delivery_area}`,
    `🏠 *বিস্তারিত ঠিকানা:* ${order.delivery_address}`,
    coordStr ? `📌 *Google Maps কোঅর্ডিনেট (Copy & Paste):* ${coordStr}` : '',
    mapUrl ? `🗺️ *কাস্টমারের গুগল ম্যাপ লোকেশন:* ${mapUrl}` : '',
    order.special_instructions ? `📝 *বিশেষ নির্দেশনা:* ${order.special_instructions}` : '',
    kitchenNames ? `🍳 *পিকআপ রেস্তোরাঁ / কিচেন:* ${kitchenNames}` : '',
    ``,
    `📦 *খাবারের তালিকা:*`,
    itemsText,
    ``,
    `💵 *কাস্টমারের কাছ থেকে ক্যাশ আদায় (COD):* ৳${order.total_amount}`,
    `🛵 *আপনার ডেলিভারি ফি:* ৳${order.rider_payment || order.delivery_charge || 35}`,
    ``,
    `অর্ডারটি দ্রুত পিকআপ করে কাস্টমারকে ডেলিভারি করুন। প্রয়োজনে কাস্টমারের নম্বরে কল করুন।`,
    `কন্ট্রোল রুম / হটলাইন: 01813097020`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Generates a direct WhatsApp URL to send a message to a target phone number.
 * Supported on both WhatsApp and WhatsApp Business across Android, iOS and Web.
 * When a phone has both WhatsApp and WhatsApp Business, the OS opens an App Chooser / Suggestion prompt
 * asking "Open with: WhatsApp or WhatsApp Business".
 */
export function getWhatsAppUrl(targetPhone: string, message: string): string {
  const formattedPhone = formatPhoneForWhatsApp(targetPhone);
  return `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(message)}`;
}

/**
 * Universal WhatsApp launcher that triggers the system app chooser dialog
 * (showing both Personal WhatsApp and WhatsApp Business as suggestions).
 */
export function getWhatsAppBusinessUrl(targetPhone: string, message: string): string {
  const formattedPhone = formatPhoneForWhatsApp(targetPhone);
  const encodedText = encodeURIComponent(message);
  
  // Using universal whatsapp:// protocol or api.whatsapp.com causes Android/iOS 
  // to show the App Selector / Disambiguation popup ("Open with WhatsApp or WhatsApp Business")
  if (typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent)) {
    return `whatsapp://send?phone=${formattedPhone}&text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodedText}`;
}

/**
 * Opens WhatsApp with system prompt allowing choice between WhatsApp & WhatsApp Business
 */
export function openWhatsAppBusiness(targetPhone: string, message: string): void {
  if (typeof window === 'undefined') return;
  const url = getWhatsAppBusinessUrl(targetPhone, message);
  window.location.href = url;
}

/**
 * Triggers automatic WhatsApp dispatch:
 * Automatically supports Green-API (green-api.com), UltraMsg (ultramsg.com), WaSender, or custom Webhook URLs!
 */
export async function triggerAutoWhatsAppOrder(
  order: Order,
  settings: SiteSettings,
  mode: 'new_order' | 'status_update',
  openBrowserTab = false
): Promise<void> {
  const message = buildCustomerOrderWhatsAppMessage(order, mode);
  const customerWaPhone = formatPhoneForWhatsApp(order.customer_phone);
  const adminWaPhone = formatPhoneForWhatsApp(settings.whatsapp_number || '01813097020');

  // 1. Background API / Webhook Auto-Send (if configured by Admin)
  if (settings.whatsapp_webhook_url && settings.whatsapp_webhook_url.trim().startsWith('http')) {
    const rawUrl = settings.whatsapp_webhook_url.trim();
    const token = (settings.whatsapp_api_token || '').trim();

    try {
      if (rawUrl.includes('green-api.com') || rawUrl.includes('greenapi.com')) {
        // Green-API format: { chatId: "8801XXXXXXXXX@c.us", message: "..." }
        await fetch(rawUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chatId: `${customerWaPhone}@c.us`,
            message,
          }),
        });
      } else if (rawUrl.includes('ultramsg.com')) {
        // UltraMsg format: { token: "...", to: "+8801XXXXXXXXX", body: "..." }
        await fetch(rawUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token,
            to: `+${customerWaPhone}`,
            body: message,
          }),
        });
      } else {
        // Universal payload supporting WaSender / Custom Webhooks
        await fetch(rawUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            event: mode,
            order_code: order.order_code,
            to: customerWaPhone,
            phone: customerWaPhone,
            chatId: `${customerWaPhone}@c.us`,
            body: message,
            message,
            token: token || undefined,
            customer_phone: customerWaPhone,
            admin_phone: adminWaPhone,
            customer_name: order.customer_name,
            total_amount: order.total_amount,
            status: order.status,
          }),
        });
      }
    } catch (err) {
      console.warn('Auto WhatsApp webhook dispatch notice:', err);
    }
  }

  // 2. Direct WhatsApp Launch if enabled and no background gateway is set
  if (openBrowserTab && typeof window !== 'undefined') {
    const targetPhone =
      mode === 'status_update' ? order.customer_phone : settings.whatsapp_number || '01813097020';
    const url = getWhatsAppUrl(targetPhone, message);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
