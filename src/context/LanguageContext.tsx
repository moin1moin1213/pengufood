import React, { createContext, useContext, useEffect, useState } from 'react';
import { Language, OrderStatus } from '../types';

interface LanguageContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: string) => string;
  formatPrice: (amount: number) => string;
  formatNumber: (num: number | string) => string;
  getStatusText: (status: OrderStatus) => string;
}

const translations: Record<string, { bn: string; en: string }> = {
  // Brand & Nav
  'brand.name': { bn: 'পেঙ্গুফুড', en: 'PenguFood' },
  'brand.tagline': { bn: 'মঠবাড়িয়ার নির্ভরযোগ্য খাবার ডেলিভারি', en: 'Reliable Food Delivery in Mathbaria' },
  'nav.home': { bn: 'হোম', en: 'Home' },
  'nav.menu': { bn: 'মেন্যু', en: 'Menu' },
  'nav.cart': { bn: 'কার্ট', en: 'Cart' },
  'nav.orders': { bn: 'অর্ডারসমূহ', en: 'Orders' },
  'nav.profile': { bn: 'প্রোফাইল', en: 'Profile' },
  'nav.admin': { bn: 'অ্যাডমিন প্যানেল', en: 'Admin Panel' },
  'nav.login': { bn: 'লগইন', en: 'Login' },
  'nav.logout': { bn: 'লগআউট', en: 'Logout' },
  'location.label': { bn: 'মঠবাড়িয়া, বাংলাদেশ', en: 'Mathbaria, Bangladesh' },

  // Home
  'home.search_placeholder': { bn: 'পছন্দের খাবার বা রেস্তোরাঁ খুঁজুন...', en: 'Search for food or restaurant...' },
  'home.categories_title': { bn: 'খাবারের ক্যাটাগরি', en: 'Food Categories' },
  'home.categories_subtitle': { bn: 'আপনার স্বাদের সেরা খাবার বেছে নিন', en: 'Choose the best food for your taste' },
  'home.featured_restaurants': { bn: 'জনপ্রিয় রেস্তোরাঁ', en: 'Featured Restaurants' },
  'home.featured_subtitle': { bn: 'মঠবাড়িয়ার শীর্ষস্থানীয় রেস্তোরাঁ ও ক্যাফে', en: 'Top restaurants & cafes in Mathbaria' },
  'home.popular_foods': { bn: 'সবচেয়ে জনপ্রিয় খাবার', en: 'Most Popular Foods' },
  'home.recommended_foods': { bn: 'বিশেষ সুপারিশকৃত খাবার', en: 'Recommended For You' },
  'home.view_all': { bn: 'সবগুলো দেখুন', en: 'View All' },
  'home.fast_delivery_banner': { bn: 'গরম গরম খাবার সরাসরি আপনার দরজায়', en: 'Hot and fresh food delivered right to your doorstep' },
  'home.cod_available': { bn: 'ক্যাশ অন ডেলিভারি সুবিধা রয়েছে', en: 'Cash on Delivery Available' },

  // Menu
  'menu.title': { bn: 'আমাদের সম্পূর্ণ ফুড মেন্যু', en: 'Our Complete Food Menu' },
  'menu.subtitle': { bn: 'মঠবাড়িয়ার রেস্তোরাঁ ও মজাদার খাবারের সম্পূর্ণ তালিকা', en: 'Complete catalog of top restaurants & dishes in Mathbaria' },
  'menu.all_categories': { bn: 'সকল খাবার', en: 'All Items' },
  'menu.filter_search': { bn: 'খাবারের নাম বা ক্যাটাগরি দিয়ে খুঁজুন', en: 'Search food by name or category' },
  'menu.search_placeholder': { bn: 'খাবারের নাম বা ক্যাটাগরি খুঁজুন (যেমন: কাচ্চি, বিরিয়ানি, মিষ্টি, কাবাব)...', en: 'Search food or category (e.g. Kacchi, Biryani, Sweets, Kabab)...' },
  'menu.all_categories_filter': { bn: 'সকল ক্যাটাগরি', en: 'All Categories' },
  'menu.quick_suggestions': { bn: 'দ্রুত খুঁজুন:', en: 'Quick Search:' },
  'menu.clear_search': { bn: 'সার্চ মুছুন', en: 'Clear search' },
  'menu.active_filters': { bn: 'সক্রিয় ফিল্টার:', en: 'Active Filters:' },
  'menu.reset_all': { bn: 'সকল ফিল্টার রিসেট', en: 'Reset all' },
  'menu.filter_price': { bn: 'সর্বোচ্চ মূল্য', en: 'Max Price' },
  'menu.items_count': { bn: 'টি খাবার পাওয়া গেছে', en: 'items available' },
  'menu.no_items': { bn: 'কোন খাবার পাওয়া যায়নি', en: 'No food items found' },

  // Food Card & Details
  'food.add_to_cart': { bn: 'কার্টে যোগ করুন', en: 'Add to Cart' },
  'food.added': { bn: 'যোগ হয়েছে', en: 'Added' },
  'food.out_of_stock': { bn: 'বর্তমানে শেষ', en: 'Out of Stock' },
  'food.available': { bn: 'পাওয়া যাচ্ছে', en: 'Available' },
  'food.popular': { bn: 'জনপ্রিয়', en: 'Popular' },
  'food.details': { bn: 'বিস্তারিত দেখুন', en: 'View Details' },
  'food.restaurant': { bn: 'রেস্তোরাঁ', en: 'Restaurant' },
  'food.prep_time': { bn: 'প্রস্তুতির সময়', en: 'Prep Time' },

  // Favorites Feature
  'favorites.title': { bn: 'পছন্দের খাবার তালিকা', en: 'Favorite Dishes' },
  'favorites.subtitle': { bn: 'আপনার পছন্দের সংরক্ষিত খাবারসমূহ', en: 'Your saved dishes for easy reordering' },
  'favorites.empty_title': { bn: 'পছন্দের তালিকায় কোনো খাবার নেই', en: 'No favorite dishes saved yet' },
  'favorites.empty_desc': { bn: 'খাবারের ছবির কোণায় থাকা ❤️ আইকনে ক্লিক করে পছন্দের খাবার তালিকায় রাখুন। পরবর্তীতে এখান থেকেই সহজেই এক ক্লিকে অর্ডার করতে পারবেন।', en: 'Tap the heart icon on any food item to save it here for instant one-click reordering.' },
  'favorites.browse_menu': { bn: 'মেন্যু দেখতে ক্লিক করুন', en: 'Browse Menu' },
  'favorites.reorder': { bn: 'অর্ডার করুন', en: 'Reorder' },
  'favorites.added_toast': { bn: 'পছন্দের তালিকায় যুক্ত হয়েছে! ❤️', en: 'Added to your favorites! ❤️' },
  'favorites.removed_toast': { bn: 'পছন্দের তালিকা থেকে সরানো হয়েছে', en: 'Removed from favorites' },
  'favorites.filter_chip': { bn: 'পছন্দের খাবার', en: 'Favorites' },
  'favorites.count_label': { bn: 'টি সংরক্ষিত খাবার', en: 'saved items' },
  'favorites.tab_favorites': { bn: 'পছন্দের খাবার', en: 'Favorites' },
  'favorites.tab_profile': { bn: 'প্রোফাইল তথ্য', en: 'Profile Info' },

  // Cart
  'cart.title': { bn: 'আপনার শপিং কার্ট', en: 'Your Shopping Cart' },
  'cart.empty_title': { bn: 'আপনার কার্ট এখন খালি', en: 'Your cart is empty' },
  'cart.empty_subtitle': { bn: 'সুস্বাদু খাবার পছন্দ করে এখনই কার্টে যোগ করুন।', en: 'Browse delicious items and add them to your cart.' },
  'cart.browse_food': { bn: 'মেন্যু দেখতে ক্লিক করুন', en: 'Browse Menu' },
  'cart.items_summary': { bn: 'নির্বাচিত আইটেম', en: 'Order Summary' },
  'cart.subtotal': { bn: 'সাবটোটাল', en: 'Subtotal' },
  'cart.delivery_fee': { bn: 'ডেলিভারি চার্জ', en: 'Delivery Fee' },
  'cart.total': { bn: 'সর্বমোট প্রদেয়', en: 'Grand Total' },
  'cart.proceed_to_checkout': { bn: 'অর্ডার নিশ্চিত করতে এগিয়ে যান', en: 'Proceed to Checkout' },
  'cart.clear': { bn: 'কার্ট খালি করুন', en: 'Clear Cart' },

  // Checkout
  'checkout.title': { bn: 'অর্ডার সম্পন্ন করুন', en: 'Complete Order' },
  'checkout.customer_info': { bn: 'গ্রাহকের তথ্য ও ঠিকানা', en: 'Customer & Delivery Info' },
  'checkout.name': { bn: 'আপনার পূর্ণ নাম', en: 'Full Name' },
  'checkout.name_placeholder': { bn: 'যেমন: মঈন ফরাজী', en: 'e.g. Moin Farazi' },
  'checkout.phone': { bn: 'সচল মোবাইল নম্বর', en: 'Phone Number' },
  'checkout.phone_placeholder': { bn: 'যেমন: 01813097020', en: 'e.g. 01813097020' },
  'checkout.delivery_area': { bn: 'মঠবাড়িয়ার ডেলিভারি এলাকা', en: 'Delivery Area in Mathbaria' },
  'checkout.select_area': { bn: '-- এলাকা নির্বাচন করুন --', en: '-- Select Delivery Area --' },
  'checkout.address': { bn: 'পূর্ণ ডেলিভারি ঠিকানা', en: 'Full Delivery Address' },
  'checkout.address_placeholder': { bn: 'বাড়ি নং, রোড নং, ল্যান্ডমার্ক বা পরিচিত স্থান...', en: 'House no, Road no, landmark or well-known spot...' },
  'checkout.instructions': { bn: 'অতিরিক্ত নির্দেশনা (ঐচ্ছিক)', en: 'Special Instructions (Optional)' },
  'checkout.instructions_placeholder': { bn: 'যেমন: কম ঝাল দিন, আসার আগে ফোন করুন...', en: 'e.g. Less spicy, call before arriving...' },
  'checkout.payment_method': { bn: 'পেমেন্ট পদ্ধতি', en: 'Payment Method' },
  'checkout.cod': { bn: 'ক্যাশ অন ডেলিভারি (পণ্য পেয়ে টাকা পরিশোধ)', en: 'Cash on Delivery (COD)' },
  'checkout.cod_desc': { bn: 'রাইডার আপনার দরজায় খাবার নিয়ে আসার পর নগদ টাকায় মূল্য পরিশোধ করবেন।', en: 'Pay cash to the rider when your food arrives at your door.' },
  'checkout.place_order': { bn: 'অর্ডার কনফার্ম করুন', en: 'Confirm Order' },
  'checkout.submitting': { bn: 'অর্ডার প্রক্রিয়া করা হচ্ছে...', en: 'Processing Order...' },
  'checkout.distance_tier_note': { bn: 'অ্যাডমিন নির্ধারিত দূরত্ব অনুযায়ী চার্জ হিসাব করা হয়েছে', en: 'Delivery fee calculated based on admin distance tiers' },

  // Order Tracking
  'order.tracking_title': { bn: 'লাইভ অর্ডার ট্র্যাকিং', en: 'Live Order Tracking' },
  'order.code': { bn: 'অর্ডার আইডি', en: 'Order ID' },
  'order.placed_on': { bn: 'অর্ডারের সময়', en: 'Order Time' },
  'order.status': { bn: 'বর্তমান অবস্থা', en: 'Current Status' },
  'order.rider_call': { bn: 'হেল্পলাইনে যোগাযোগ', en: 'Contact Helpline' },
  'order.summary': { bn: 'অর্ডারের বিবরণ', en: 'Order Summary' },
  'order.items': { bn: 'খাবারের তালিকা', en: 'Items' },
  'order.recipient': { bn: 'প্রাপকের নাম', en: 'Recipient' },
  'order.delivery_to': { bn: 'ডেলিভারির স্থান', en: 'Delivery To' },
  'order.history_title': { bn: 'আপনার পূর্ববর্তী অর্ডারসমূহ', en: 'Your Past Orders' },
  'order.no_orders': { bn: 'এখনও কোনো অর্ডার করেননি', en: 'No past orders yet' },

  // Order Statuses
  'status.pending': { bn: 'অপেক্ষমান (Pending)', en: 'Pending' },
  'status.confirmed': { bn: 'নিশ্চিত করা হয়েছে (Confirmed)', en: 'Confirmed' },
  'status.preparing': { bn: 'রান্না প্রস্তুত হচ্ছে (Preparing)', en: 'Preparing' },
  'status.ready': { bn: 'পিকআপের জন্য প্রস্তুত (Ready)', en: 'Ready for Pickup' },
  'status.out_for_delivery': { bn: 'ডেলিভারির পথে (Out for Delivery)', en: 'Out for Delivery' },
  'status.delivered': { bn: 'ডেলিভারি সম্পন্ন (Delivered)', en: 'Delivered' },
  'status.cancelled': { bn: 'বাতিল করা হয়েছে (Cancelled)', en: 'Cancelled' },

  // Status Descriptions
  'status_desc.pending': { bn: 'আপনার অর্ডারটি রেস্তোরাঁ ও অ্যাডমিন ডেস্কে পৌঁছেছে।', en: 'Your order has been received by restaurant & admin desk.' },
  'status_desc.confirmed': { bn: 'রেস্তোরাঁ আপনার অর্ডারটি গ্রহণ করেছে।', en: 'Restaurant has accepted and verified your order.' },
  'status_desc.preparing': { bn: 'শেফ আপনার খাবার তাজা ও গরমভাবে প্রস্তুত করছেন।', en: 'Chef is freshly preparing your dishes in the kitchen.' },
  'status_desc.ready': { bn: 'খাবার প্রস্তুত এবং প্যাকিং শেষ, রাইডার নেওয়ার অপেক্ষায়।', en: 'Food packed and ready for delivery rider pickup.' },
  'status_desc.out_for_delivery': { bn: 'রাইডার আপনার ঠিকানার উদ্দেশ্যে রওয়ানা হয়েছে।', en: 'Our rider is on the way to your delivery address.' },
  'status_desc.delivered': { bn: 'খাবার সফলভাবে পৌঁছে দেওয়া হয়েছে। ধন্যবাদ!', en: 'Order successfully delivered. Enjoy your meal!' },
  'status_desc.cancelled': { bn: 'অর্ডারটি কোনো কারণে বাতিল করা হয়েছে।', en: 'This order has been cancelled.' },

  // Admin
  'admin.dashboard': { bn: 'অ্যাডমিন ড্যাশবোর্ড', en: 'Admin Dashboard' },
  'admin.overview': { bn: 'সারসংক্ষেপ', en: 'Overview' },
  'admin.orders': { bn: 'অর্ডার ব্যবস্থাপনা', en: 'Order Dispatch' },
  'admin.foods': { bn: 'খাবার তালিকা', en: 'Food Catalog' },
  'admin.categories': { bn: 'ক্যাটাগরি', en: 'Categories' },
  'admin.restaurants': { bn: 'রেস্তোরাঁ', en: 'Restaurants' },
  'admin.customers': { bn: 'গ্রাহক তালিকা', en: 'Customers' },
  'admin.delivery': { bn: 'ডেলিভারি চার্জ রেট', en: 'Delivery Rules' },
  'admin.settings': { bn: 'সিস্টেম সেটিংস', en: 'Settings' },
  'admin.total_orders': { bn: 'মোট অর্ডার', en: 'Total Orders' },
  'admin.today_orders': { bn: 'আজকের অর্ডার', en: "Today's Orders" },
  'admin.total_revenue': { bn: 'মোট বিক্রয় রাজস্ব', en: 'Total Revenue' },
  'admin.today_revenue': { bn: 'আজকের রাজস্ব', en: "Today's Revenue" },
  'admin.pending_orders': { bn: 'অপেক্ষমান অর্ডার', en: 'Pending Orders' },
  'admin.active_foods': { bn: 'সক্রিয় খাবার', en: 'Active Foods' },
  'admin.total_customers': { bn: 'মোট গ্রাহক', en: 'Total Customers' },
  'admin.recent_orders': { bn: 'সাম্প্রতিক অর্ডারসমূহ', en: 'Recent Orders' },
  'admin.save_changes': { bn: 'পরিবর্তন সংরক্ষণ করুন', en: 'Save Changes' },
  'admin.cancel': { bn: 'বাতিল', en: 'Cancel' },
  'admin.delete': { bn: 'মুছে ফেলুন', en: 'Delete' },
  'admin.edit': { bn: 'সম্পাদনা', en: 'Edit' },
  'admin.add_new': { bn: 'নতুন যোগ করুন', en: 'Add New' },
};

const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

function toBengaliNumerals(num: number | string): string {
  return num
    .toString()
    .replace(/[0-9]/g, (digit) => bengaliDigits[parseInt(digit, 10)]);
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('pengufood_lang');
      if (saved === 'en' || saved === 'bn') return saved;
    }
    return 'bn'; // Default language: Bangla
  });

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('pengufood_lang', newLang);
      document.documentElement.lang = newLang;
    }
  };

  const toggleLang = () => {
    setLang(lang === 'bn' ? 'en' : 'bn');
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = (key: string): string => {
    const item = translations[key];
    if (!item) return key;
    return item[lang] || item.bn || key;
  };

  const formatNumber = (num: number | string): string => {
    if (lang === 'bn') {
      return toBengaliNumerals(num);
    }
    return num.toString();
  };

  const formatPrice = (amount: number): string => {
    const formattedNum = formatNumber(amount);
    return `৳ ${formattedNum}`;
  };

  const getStatusText = (status: OrderStatus): string => {
    const key = `status.${status}`;
    return t(key);
  };

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t,
        formatPrice,
        formatNumber,
        getStatusText,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextType {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
