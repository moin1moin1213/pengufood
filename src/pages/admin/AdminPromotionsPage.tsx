import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Edit2,
  Eye,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Play,
  Plus,
  Search,
  Send,
  Sliders,
  Smartphone,
  Sparkles,
  Store as StoreIcon,
  Tag,
  Trash2,
  UserCheck,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { HeroBannerSlider } from '../../components/customer/HeroBannerSlider';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import {
  BannerLinkType,
  CampaignBanner,
  CustomNotification,
  Food,
  NotificationTargetAudience,
  Order,
  Profile,
  PromoCode,
  Restaurant,
  SiteSettings,
} from '../../types';

interface AdminPromotionsPageProps {
  currentRoute?: string;
  navigate?: (to: string) => void;
}

interface SelectableCustomerItem {
  id: string;
  name: string;
  phone: string;
  area: string;
  totalOrders: number;
  hasAccount: boolean;
  isActive: boolean;
  activeReasonBn: string;
  lastSeenMs: number;
}

type MainSectionPage = 'notifications' | 'banners' | 'coupons' | 'special_card';
type NotificationSubPage =
  | 'hub'
  | 'select-customers'
  | 'active-users'
  | 'guest-users'
  | 'all-users'
  | 'history';

const BUTTON_COLOR_PRESETS = [
  { label: 'অরেঞ্জ', color: '#FF6B1A' },
  { label: 'এমেরাল্ড গ্রিন', color: '#10B981' },
  { label: 'ক্রিমসন রেড', color: '#E11D48' },
  { label: 'রয়্যাল পার্পল', color: '#7C3AED' },
  { label: 'ডার্ক ব্ল্যাক', color: '#202124' },
];

export const AdminPromotionsPage: React.FC<AdminPromotionsPageProps> = ({
  currentRoute = '/admin/promotions',
  navigate,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [promotions, setPromotions] = useState<PromoCode[]>(() => Store.getPromotions());
  const [campaigns, setCampaigns] = useState<CampaignBanner[]>(() => Store.getCampaigns());
  const [foods, setFoods] = useState<Food[]>(() => Store.getFoods());
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => Store.getSiteSettings());
  const [customNotifications, setCustomNotifications] = useState<CustomNotification[]>(() =>
    Store.getCustomNotifications()
  );
  const [profiles, setProfiles] = useState<Profile[]>(() => Store.getProfiles());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());

  // Determine active page & sub-page from URL route or local state
  const [mainPage, setMainPage] = useState<MainSectionPage>(() => {
    if (currentRoute.startsWith('/admin/notifications')) return 'notifications';
    if (currentRoute.startsWith('/admin/promotions/coupons')) return 'coupons';
    if (currentRoute.startsWith('/admin/promotions/special-card')) return 'special_card';
    if (currentRoute.startsWith('/admin/promotions')) return 'banners';
    return 'notifications';
  });

  const [notifSubPage, setNotifSubPage] = useState<NotificationSubPage>(() => {
    if (currentRoute === '/admin/notifications/select-customers') return 'select-customers';
    if (currentRoute === '/admin/notifications/active-users') return 'active-users';
    if (currentRoute === '/admin/notifications/guest-users') return 'guest-users';
    if (currentRoute === '/admin/notifications/all-users') return 'all-users';
    if (currentRoute === '/admin/notifications/history') return 'history';
    return 'hub';
  });

  // Step inside "Select Customers" or "Active Users" page: 'list' (tick customers) vs 'compose' (write message)
  const [customerSelectStep, setCustomerSelectStep] = useState<'list' | 'compose'>('list');

  useEffect(() => {
    if (currentRoute.startsWith('/admin/notifications')) {
      setMainPage('notifications');
      if (currentRoute === '/admin/notifications/select-customers') {
        setNotifSubPage('select-customers');
      } else if (currentRoute === '/admin/notifications/active-users') {
        setNotifSubPage('active-users');
      } else if (currentRoute === '/admin/notifications/guest-users') {
        setNotifSubPage('guest-users');
      } else if (currentRoute === '/admin/notifications/all-users') {
        setNotifSubPage('all-users');
      } else if (currentRoute === '/admin/notifications/history') {
        setNotifSubPage('history');
      } else {
        setNotifSubPage('hub');
      }
    } else if (currentRoute === '/admin/promotions/coupons') {
      setMainPage('coupons');
    } else if (currentRoute === '/admin/promotions/special-card') {
      setMainPage('special_card');
    } else if (currentRoute.startsWith('/admin/promotions')) {
      setMainPage('banners');
    }
  }, [currentRoute]);

  const switchMainPage = (page: MainSectionPage) => {
    setMainPage(page);
    setNotifErrorMsg('');
    if (page === 'notifications') {
      setNotifSubPage('hub');
      navigate?.('/admin/notifications');
    } else if (page === 'banners') {
      navigate?.('/admin/promotions/banners');
    } else if (page === 'coupons') {
      navigate?.('/admin/promotions/coupons');
    } else if (page === 'special_card') {
      navigate?.('/admin/promotions/special-card');
    }
  };

  const openNotifSubPage = (sub: NotificationSubPage) => {
    setMainPage('notifications');
    setNotifSubPage(sub);
    setNotifErrorMsg('');
    setCustomerSelectStep('list');
    if (sub === 'hub') {
      navigate?.('/admin/notifications');
    } else {
      navigate?.(`/admin/notifications/${sub}`);
    }
  };

  // Notification Broadcast Form State
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifType, setNotifType] = useState<'offer' | 'announcement' | 'alert' | 'order_update'>(
    'offer'
  );
  const [selectedCustomerPhones, setSelectedCustomerPhones] = useState<string[]>([]);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerListFilter, setCustomerListFilter] = useState<'all' | 'active' | 'selected'>('all');
  const [notifTargetPhone, setNotifTargetPhone] = useState('');
  const [notifTargetRoute, setNotifTargetRoute] = useState('/');
  const [notifSentSuccess, setNotifSentSuccess] = useState(false);
  const [notifErrorMsg, setNotifErrorMsg] = useState('');
  const [activeSendMode, setActiveSendMode] = useState<'all_active' | 'selected_active'>('all_active');

  // Special Discount Card Form State
  const [specialActive, setSpecialActive] = useState<boolean>(siteSettings.special_discount_active !== false);
  const [specialBadge, setSpecialBadge] = useState<string>(siteSettings.special_discount_badge || 'Special Discount');
  const [specialBadgeBn, setSpecialBadgeBn] = useState<string>(siteSettings.special_discount_badge_bn || 'স্পেশাল অফার');
  const [specialTitle, setSpecialTitle] = useState<string>(siteSettings.special_discount_title || '50% Discount');
  const [specialTitleBn, setSpecialTitleBn] = useState<string>(siteSettings.special_discount_title_bn || '৫০% ডিসকাউন্ট');
  const [specialSubtitle, setSpecialSubtitle] = useState<string>(siteSettings.special_discount_subtitle || 'on Delivery Charge!');
  const [specialSubtitleBn, setSpecialSubtitleBn] = useState<string>(siteSettings.special_discount_subtitle_bn || 'ডেলিভারি চার্জে বিশাল ছাড়!');
  const [specialImageUrl, setSpecialImageUrl] = useState<string>(siteSettings.special_discount_image_url || '/assets/aistudio/file_0000000056f481fa98a55b97eec17c4b_3783b80b.png');
  const [specialTheme, setSpecialTheme] = useState<'orange' | 'emerald' | 'rose' | 'purple' | 'dark'>(
    siteSettings.special_discount_theme || 'orange'
  );
  const [specialLinkType, setSpecialLinkType] = useState<'food' | 'restaurant' | 'menu' | 'custom'>(siteSettings.special_discount_link_type || 'menu');
  const [specialLinkId, setSpecialLinkId] = useState<string>(siteSettings.special_discount_link_id || '');
  const [specialCustomUrl, setSpecialCustomUrl] = useState<string>(siteSettings.special_discount_custom_url || '/menu');
  const [specialSavedSuccess, setSpecialSavedSuccess] = useState<boolean>(false);
  const [specialSavedMsg, setSpecialSavedMsg] = useState<string>('');
  const specialFormDirtyRef = useRef<boolean>(false);

  const handleToggleSpecialActive = () => {
    const next = !specialActive;
    setSpecialActive(next);
    const updated = Store.updateSiteSettings({ special_discount_active: next });
    setSiteSettings(updated);
    setSpecialSavedMsg(
      next
        ? 'স্পেশাল ডিসকাউন্ট কার্ড হোমপেজে চালু (ON) করা হয়েছে!'
        : 'স্পেশাল ডিসকাউন্ট কার্ড হোমপেজ থেকে বন্ধ (OFF) করা হয়েছে!'
    );
    setSpecialSavedSuccess(true);
    setTimeout(() => setSpecialSavedSuccess(false), 3000);
  };

  const handleSaveSpecialDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = Store.updateSiteSettings({
      special_discount_active: specialActive,
      special_discount_badge: specialBadge.trim(),
      special_discount_badge_bn: specialBadgeBn.trim(),
      special_discount_title: specialTitle.trim(),
      special_discount_title_bn: specialTitleBn.trim(),
      special_discount_subtitle: specialSubtitle.trim(),
      special_discount_subtitle_bn: specialSubtitleBn.trim(),
      special_discount_image_url: specialImageUrl.trim(),
      special_discount_theme: specialTheme,
      special_discount_link_type: specialLinkType,
      special_discount_link_id: specialLinkId,
      special_discount_custom_url: specialCustomUrl.trim(),
    });
    setSiteSettings(updated);
    specialFormDirtyRef.current = false;
    setSpecialSavedMsg('স্পেশাল ডিসকাউন্ট কার্ড সফলভাবে আপডেট ও সেভ হয়েছে!');
    setSpecialSavedSuccess(true);
    setTimeout(() => setSpecialSavedSuccess(false), 3200);
  };
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromoCode | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed' | 'free_delivery'>(
    'percentage'
  );
  const [discountValue, setDiscountValue] = useState(20);
  const [minOrder, setMinOrder] = useState(200);
  const [promoActive, setPromoActive] = useState(true);

  // Campaign Slide Banner Modal State
  const [isCampModalOpen, setIsCampModalOpen] = useState(false);
  const [editingCamp, setEditingCamp] = useState<CampaignBanner | null>(null);
  const [campTitle, setCampTitle] = useState('');
  const [campTitleBn, setCampTitleBn] = useState('');
  const [campSub, setCampSub] = useState('');
  const [campSubBn, setCampSubBn] = useState('');
  const [campPromoCode, setCampPromoCode] = useState('');
  const [campImage, setCampImage] = useState('');
  const [campActive, setCampActive] = useState(true);
  const [campLinkType, setCampLinkType] = useState<BannerLinkType>('menu');
  const [campTargetFoodId, setCampTargetFoodId] = useState('');
  const [campTargetRestId, setCampTargetRestId] = useState('');
  const [campTargetUrl, setCampTargetUrl] = useState('/menu');
  const [campShowButton, setCampShowButton] = useState(true);
  const [campBtnTextBn, setCampBtnTextBn] = useState('অর্ডার করুন');
  const [campBtnTextEn, setCampBtnTextEn] = useState('Order Now');
  const [campBtnColor, setCampBtnColor] = useState('#FF6B1A');

  useEffect(() => {
    const refresh = () => {
      setPromotions(Store.getPromotions());
      setCampaigns(Store.getCampaigns());
      setFoods(Store.getFoods());
      setRestaurants(Store.getRestaurants());
      const latestSettings = Store.getSiteSettings();
      setSiteSettings(latestSettings);
      if (!specialFormDirtyRef.current) {
        setSpecialActive(latestSettings.special_discount_active !== false);
        setSpecialBadge(latestSettings.special_discount_badge || 'Special Discount');
        setSpecialBadgeBn(latestSettings.special_discount_badge_bn || 'স্পেশাল অফার');
        setSpecialTitle(latestSettings.special_discount_title || '50% Discount');
        setSpecialTitleBn(latestSettings.special_discount_title_bn || '৫০% ডিসকাউন্ট');
        setSpecialSubtitle(latestSettings.special_discount_subtitle || 'on Delivery Charge!');
        setSpecialSubtitleBn(latestSettings.special_discount_subtitle_bn || 'ডেলিভারি চার্জে বিশাল ছাড়!');
        setSpecialImageUrl(latestSettings.special_discount_image_url || '/assets/aistudio/file_0000000056f481fa98a55b97eec17c4b_3783b80b.png');
        setSpecialTheme(latestSettings.special_discount_theme || 'orange');
        setSpecialLinkType(latestSettings.special_discount_link_type || 'menu');
        setSpecialLinkId(latestSettings.special_discount_link_id || '');
        setSpecialCustomUrl(latestSettings.special_discount_custom_url || '/menu');
      }
      setCustomNotifications(Store.getCustomNotifications());
      setProfiles(Store.getProfiles());
      setOrders(Store.getOrders());
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, []);

  // Build unified selectable customer list from registered profiles + order history
  const selectableCustomers = useMemo<SelectableCustomerItem[]>(() => {
    const map = new Map<string, SelectableCustomerItem>();
    const now = Date.now();
    const thirtyMinsMs = 30 * 60 * 1000;
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;

    for (const p of profiles) {
      if (!p || p.role === 'admin') continue;
      const cleanPhone = Store.normalizeCustomerPhone(p.phone);
      if (!cleanPhone || cleanPhone.length < 10) continue;

      const lastActiveMs = p.last_active_at ? new Date(p.last_active_at).getTime() : 0;
      const updatedMs = p.updated_at ? new Date(p.updated_at).getTime() : 0;
      const createdMs = p.created_at ? new Date(p.created_at).getTime() : 0;
      const bestTime = Math.max(
        isNaN(lastActiveMs) ? 0 : lastActiveMs,
        isNaN(updatedMs) ? 0 : updatedMs,
        isNaN(createdMs) ? 0 : createdMs
      );

      const isOnlineRecently = lastActiveMs > 0 && now - lastActiveMs <= thirtyMinsMs;
      const isRecent24h = bestTime > 0 && now - bestTime <= twentyFourHoursMs;

      map.set(cleanPhone, {
        id: p.id,
        name: p.full_name || 'কাস্টমার',
        phone: cleanPhone,
        area: p.delivery_area || p.address || 'মঠবাড়িয়া',
        totalOrders: 0,
        hasAccount: true,
        isActive: isOnlineRecently || isRecent24h,
        activeReasonBn: isOnlineRecently
          ? 'অ্যাপে অনলাইন'
          : isRecent24h
          ? 'আজ সক্রিয়'
          : 'একাউন্ট ইউজার',
        lastSeenMs: bestTime,
      });
    }

    for (const o of orders) {
      if (!o || !o.customer_phone) continue;
      const cleanPhone = Store.normalizeCustomerPhone(o.customer_phone);
      if (!cleanPhone || cleanPhone.length < 10) continue;

      const orderMs = new Date(o.updated_at || o.created_at).getTime();
      const validOrderMs = isNaN(orderMs) ? 0 : orderMs;
      const isLiveOrder = o.status !== 'delivered' && o.status !== 'cancelled';
      const isRecentOrder = validOrderMs > 0 && now - validOrderMs <= twentyFourHoursMs;

      const existing = map.get(cleanPhone);
      if (existing) {
        existing.totalOrders += 1;
        if (!existing.name || existing.name === 'কাস্টমার') {
          existing.name = o.customer_name || existing.name;
        }
        if (!existing.area || existing.area === 'মঠবাড়িয়া') {
          existing.area = o.delivery_area || o.delivery_address || existing.area;
        }
        if (validOrderMs > existing.lastSeenMs) {
          existing.lastSeenMs = validOrderMs;
        }
        if (isLiveOrder) {
          existing.isActive = true;
          existing.activeReasonBn = 'চলমান অর্ডার';
        } else if (isRecentOrder && !existing.isActive) {
          existing.isActive = true;
          existing.activeReasonBn = 'সম্প্রতি অর্ডার করেছেন';
        }
      } else {
        map.set(cleanPhone, {
          id: o.customer_id || `cust-${cleanPhone}`,
          name: o.customer_name || 'কাস্টমার',
          phone: cleanPhone,
          area: o.delivery_area || o.delivery_address || 'মঠবাড়িয়া',
          totalOrders: 1,
          hasAccount: Boolean(o.customer_id),
          isActive: isLiveOrder || isRecentOrder,
          activeReasonBn: isLiveOrder
            ? 'চলমান অর্ডার'
            : isRecentOrder
            ? 'সম্প্রতি অর্ডার করেছেন'
            : 'অর্ডার কাস্টমার',
          lastSeenMs: validOrderMs,
        });
      }
    }

    const list = Array.from(map.values()).sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (b.lastSeenMs !== a.lastSeenMs) return b.lastSeenMs - a.lastSeenMs;
      return b.totalOrders - a.totalOrders;
    });

    if (list.length > 0 && !list.some((c) => c.isActive)) {
      list.slice(0, Math.min(3, list.length)).forEach((c) => {
        c.isActive = true;
        c.activeReasonBn = 'অ্যাক্টিভ কাস্টমার';
      });
    }

    return list;
  }, [profiles, orders]);

  const activeCustomersList = useMemo(
    () => selectableCustomers.filter((c) => c.isActive),
    [selectableCustomers]
  );

  const filteredCustomersForList = useMemo(() => {
    const q = customerSearchQuery.trim().toLowerCase();
    const baseList =
      notifSubPage === 'active-users' ? activeCustomersList : selectableCustomers;
    return baseList.filter((c) => {
      if (notifSubPage !== 'active-users') {
        if (customerListFilter === 'active' && !c.isActive) return false;
        if (customerListFilter === 'selected' && !selectedCustomerPhones.includes(c.phone)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q)
      );
    });
  }, [
    selectableCustomers,
    activeCustomersList,
    notifSubPage,
    customerSearchQuery,
    customerListFilter,
    selectedCustomerPhones,
  ]);

  const toggleSelectCustomerPhone = (phone: string) => {
    setNotifErrorMsg('');
    setSelectedCustomerPhones((prev) =>
      prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone]
    );
  };

  const handleSelectAllFilteredCustomers = () => {
    setNotifErrorMsg('');
    const phonesToAdd = filteredCustomersForList.map((c) => c.phone);
    setSelectedCustomerPhones((prev) => Array.from(new Set([...prev, ...phonesToAdd])));
  };

  const handleSelectOnlyActiveCustomers = () => {
    setNotifErrorMsg('');
    setSelectedCustomerPhones(activeCustomersList.map((c) => c.phone));
  };

  const handleClearSelectedCustomers = () => {
    setNotifErrorMsg('');
    setSelectedCustomerPhones([]);
  };

  const handleUpdateSlideSettings = (mode: 'auto' | 'manual', intervalSec: number) => {
    const updated: SiteSettings = {
      ...siteSettings,
      banner_slide_mode: mode,
      banner_slide_interval: intervalSec,
    };
    setSiteSettings(updated);
    Store.updateSiteSettings(updated);
  };

  const handleSendNotificationForPage = (
    e: React.FormEvent,
    targetAudienceMode: NotificationTargetAudience
  ) => {
    e.preventDefault();
    setNotifErrorMsg('');
    if (!notifTitle.trim() || !notifMessage.trim()) return;

    const manualPhones = notifTargetPhone
      .split(/[,\s]+/)
      .map((p) => Store.normalizeCustomerPhone(p))
      .filter((p) => p.length >= 10);

    const combinedSelectedPhones = Array.from(
      new Set([...selectedCustomerPhones, ...manualPhones])
    );

    if (targetAudienceMode === 'selected_customers' && combinedSelectedPhones.length === 0) {
      setNotifErrorMsg(
        'অনুগ্রহ করে কাস্টমার লিস্ট থেকে অন্তত একজন কাস্টমারকে টিক (☑️) দিন অথবা নম্বর লিখুন।'
      );
      setCustomerSelectStep('list');
      return;
    }

    if (
      targetAudienceMode === 'active_users' &&
      activeSendMode === 'selected_active' &&
      combinedSelectedPhones.length === 0
    ) {
      setNotifErrorMsg('অনুগ্রহ করে অন্তত একজন অ্যাক্টিভ কাস্টমারকে টিক (☑️) দিন।');
      return;
    }

    const matchedCustomers = selectableCustomers.filter((c) =>
      combinedSelectedPhones.includes(c.phone)
    );
    const matchedCustomerIds = matchedCustomers.map((c) => c.id).filter(Boolean);

    let targetSummaryBn = 'সকল ইউজার';
    if (targetAudienceMode === 'guest_only') {
      targetSummaryBn = 'শুধু অ্যাপ ইউজার (একাউন্ট ছাড়া)';
    } else if (targetAudienceMode === 'active_users') {
      targetSummaryBn =
        activeSendMode === 'selected_active' && combinedSelectedPhones.length > 0
          ? `অ্যাক্টিভ ইউজার (${combinedSelectedPhones.length} জন নির্বাচিত)`
          : `সকল অ্যাক্টিভ ইউজার (${activeCustomersList.length} জন অনলাইন)`;
    } else if (targetAudienceMode === 'selected_customers') {
      if (matchedCustomers.length === 1) {
        targetSummaryBn = `${matchedCustomers[0].name} (${matchedCustomers[0].phone})`;
      } else if (combinedSelectedPhones.length === 1) {
        targetSummaryBn = combinedSelectedPhones[0];
      } else {
        targetSummaryBn = `নির্বাচিত কাস্টমার (${combinedSelectedPhones.length} জন)`;
      }
    }

    const shouldAttachPhones =
      targetAudienceMode === 'selected_customers' ||
      (targetAudienceMode === 'active_users' &&
        activeSendMode === 'selected_active' &&
        combinedSelectedPhones.length > 0);

    Store.sendCustomNotification({
      title: notifTitle.trim(),
      title_bn: notifTitle.trim(),
      message: notifMessage.trim(),
      message_bn: notifMessage.trim(),
      type: notifType,
      target_audience: targetAudienceMode,
      target_phone:
        shouldAttachPhones && combinedSelectedPhones.length === 1
          ? combinedSelectedPhones[0]
          : undefined,
      target_phones: shouldAttachPhones ? combinedSelectedPhones : undefined,
      target_customer_ids:
        shouldAttachPhones && matchedCustomerIds.length > 0 ? matchedCustomerIds : undefined,
      target_summary_bn: targetSummaryBn,
      target_route: notifTargetRoute || (targetAudienceMode === 'guest_only' ? '/auth' : '/'),
    });

    setNotifTitle('');
    setNotifMessage('');
    setNotifTargetPhone('');
    setCustomNotifications(Store.getCustomNotifications());
    setNotifSentSuccess(true);
    setTimeout(() => setNotifSentSuccess(false), 3500);
  };

  // Promo Handlers
  const openAddPromo = () => {
    setEditingPromo(null);
    setCode('');
    setTitle('');
    setTitleBn('');
    setDiscountType('percentage');
    setDiscountValue(15);
    setMinOrder(200);
    setPromoActive(true);
    setIsPromoModalOpen(true);
  };

  const openEditPromo = (p: PromoCode) => {
    setEditingPromo(p);
    setCode(p.code);
    setTitle(p.title);
    setTitleBn(p.title_bn);
    setDiscountType(p.discount_type);
    setDiscountValue(p.discount_value);
    setMinOrder(p.min_order);
    setPromoActive(p.is_active);
    setIsPromoModalOpen(true);
  };

  const handleSavePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const saved: PromoCode = {
      id: editingPromo ? editingPromo.id : `promo-${Date.now()}`,
      code: code.trim().toUpperCase(),
      title: title.trim() || titleBn.trim() || 'Special Discount',
      title_bn: titleBn.trim() || title.trim() || 'স্পেশাল ডিসকাউন্ট',
      discount_type: discountType,
      discount_value: Number(discountValue) || 0,
      min_order: Number(minOrder) || 0,
      is_active: promoActive,
      created_at: editingPromo ? editingPromo.created_at : new Date().toISOString(),
    };
    Store.savePromotion(saved);
    setIsPromoModalOpen(false);
  };

  // Campaign Slide Banner Handlers
  const openAddCampaign = () => {
    setEditingCamp(null);
    setCampTitle('');
    setCampTitleBn('');
    setCampSub('');
    setCampSubBn('');
    setCampPromoCode('SPECIAL OFFER');
    setCampImage('');
    setCampActive(true);
    setCampLinkType('menu');
    setCampTargetFoodId(foods[0]?.id || '');
    setCampTargetRestId(restaurants[0]?.id || '');
    setCampTargetUrl('/menu');
    setCampShowButton(true);
    setCampBtnTextBn('অর্ডার করুন');
    setCampBtnTextEn('Order Now');
    setCampBtnColor('#FF6B1A');
    setIsCampModalOpen(true);
  };

  const openEditCampaign = (c: CampaignBanner) => {
    setEditingCamp(c);
    setCampTitle(c.title);
    setCampTitleBn(c.title_bn);
    setCampSub(c.subtitle);
    setCampSubBn(c.subtitle_bn);
    setCampPromoCode(c.promo_code || '');
    setCampImage(c.image_url);
    setCampActive(c.is_active);
    setCampLinkType(c.link_type || 'menu');
    setCampTargetFoodId(c.target_food_id || foods[0]?.id || '');
    setCampTargetRestId(c.target_restaurant_id || restaurants[0]?.id || '');
    setCampTargetUrl(c.target_url || '/menu');
    setCampShowButton(c.show_button !== false);
    setCampBtnTextBn(c.button_text_bn || 'অর্ডার করুন');
    setCampBtnTextEn(c.button_text || 'Order Now');
    setCampBtnColor(c.button_color || '#FF6B1A');
    setIsCampModalOpen(true);
  };

  const handleSaveCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const saved: CampaignBanner = {
      id: editingCamp ? editingCamp.id : `camp-${Date.now()}`,
      title: campTitle.trim() || campTitleBn.trim() || 'Special Campaign',
      title_bn: campTitleBn.trim() || campTitle.trim() || 'স্পেশাল অফার ক্যাম্পেইন',
      subtitle: campSub.trim() || campSubBn.trim(),
      subtitle_bn: campSubBn.trim() || campSub.trim(),
      promo_code: campPromoCode.trim() || undefined,
      image_url:
        campImage.trim() ||
        'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
      is_active: campActive,
      link_type: campLinkType,
      target_food_id: campLinkType === 'food' ? campTargetFoodId : undefined,
      target_restaurant_id: campLinkType === 'restaurant' ? campTargetRestId : undefined,
      target_url: campLinkType === 'custom' ? campTargetUrl.trim() : undefined,
      show_button: campShowButton,
      button_text_bn: campBtnTextBn.trim() || 'অর্ডার করুন',
      button_text: campBtnTextEn.trim() || campBtnTextBn.trim() || 'Order Now',
      button_color: campBtnColor || '#FF6B1A',
      created_at: editingCamp ? editingCamp.created_at : new Date().toISOString(),
    };
    Store.saveCampaign(saved);
    setIsCampModalOpen(false);
  };

  const livePreviewBanner: CampaignBanner = {
    id: editingCamp?.id || 'preview-banner',
    title: campTitle.trim() || campTitleBn.trim() || 'আপনার ব্যানার হেডলাইন এখানে দেখা যাবে',
    title_bn: campTitleBn.trim() || campTitle.trim() || 'আপনার ব্যানার হেডলাইন এখানে দেখা যাবে',
    subtitle:
      campSub.trim() ||
      campSubBn.trim() ||
      'ব্যানারের সাব-টাইটেল বা অফারের বিস্তারিত বিবরণ এখানে লাইভ দেখা যাবে',
    subtitle_bn:
      campSubBn.trim() ||
      campSub.trim() ||
      'ব্যানারের সাব-টাইটেল বা অফারের বিস্তারিত বিবরণ এখানে লাইভ দেখা যাবে',
    promo_code: campPromoCode.trim() || undefined,
    image_url:
      campImage.trim() ||
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    is_active: true,
    link_type: campLinkType,
    target_food_id: campLinkType === 'food' ? campTargetFoodId : undefined,
    target_restaurant_id: campLinkType === 'restaurant' ? campTargetRestId : undefined,
    target_url: campLinkType === 'custom' ? campTargetUrl : undefined,
    show_button: campShowButton,
    button_text_bn: campBtnTextBn.trim() || 'অর্ডার করুন',
    button_text: campBtnTextEn.trim() || campBtnTextBn.trim() || 'Order Now',
    button_color: campBtnColor || '#FF6B1A',
    created_at: new Date().toISOString(),
  };

  // Reusable Clean Message Compose Form for the active notification sub-page
  const renderCleanComposeForm = (
    audienceMode: NotificationTargetAudience,
    submitButtonLabel: string,
    accentColorClass = 'bg-[#FF6B1A] hover:bg-[#E85B0D]'
  ) => (
    <form
      onSubmit={(e) => handleSendNotificationForPage(e, audienceMode)}
      className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4"
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
        <div className="sm:col-span-6">
          <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
            নোটিফিকেশন শিরোনাম (Title) *
          </label>
          <input
            type="text"
            required
            value={notifTitle}
            onChange={(e) => setNotifTitle(e.target.value)}
            placeholder="যেমন: আজ কাচ্চি বিরিয়ানিতে ৩০% বিশেষ ছাড়!"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm font-semibold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
            নোটিফিকেশন ধরন
          </label>
          <select
            value={notifType}
            onChange={(e) =>
              setNotifType(
                e.target.value as 'offer' | 'announcement' | 'alert' | 'order_update'
              )
            }
            className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm font-bold text-slate-800"
          >
            <option value="offer">স্পেশাল অফার</option>
            <option value="announcement">ঘোষণা / আপডেট</option>
            <option value="order_update">অর্ডার বার্তা</option>
            <option value="alert">জরুরি অ্যালার্ট</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
            ক্লিক করলে কোথায় যাবে?
          </label>
          <select
            value={notifTargetRoute}
            onChange={(e) => setNotifTargetRoute(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm font-bold text-slate-800"
          >
            <option value="/">হোম পেজ</option>
            <option value="/menu">সকল খাবার (মেনু)</option>
            <option value="/auth">লগইন / একাউন্ট রেজিস্ট্রেশন পেজ</option>
            <option value="/orders">অর্ডার ট্র্যাকিং পেজ</option>
            <option value="/cart">কার্ট পেজ</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
          বিস্তারিত বার্তা (Message) *
        </label>
        <textarea
          rows={3}
          required
          value={notifMessage}
          onChange={(e) => setNotifMessage(e.target.value)}
          placeholder="আপনার অফার বা ঘোষণার বিস্তারিত সুন্দরভাবে লিখুন..."
          className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
        />
      </div>

      {notifErrorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between">
          <span>{notifErrorMsg}</span>
          <button
            type="button"
            onClick={() => setNotifErrorMsg('')}
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
        <div className="text-xs text-slate-500 font-semibold">
          পাঠানোর সাথে সাথে কাস্টমার অ্যাপের বেল আইকন ও ফোনের পুশ নোটিফিকেশনে চলে যাবে।
        </div>
        <button
          type="submit"
          className={`px-6 py-3 rounded-xl text-white text-xs sm:text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 ${accentColorClass}`}
        >
          <Send className="w-4 h-4" />
          <span>{submitButtonLabel}</span>
        </button>
      </div>
    </form>
  );

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Header & Clean Section Switcher (3 Separate Main Pages) */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E2026] tracking-tight">
            {mainPage === 'notifications'
              ? 'কাস্টমার নোটিফিকেশন সেন্টার'
              : mainPage === 'banners'
              ? 'হোমপেজ স্লাইড ব্যানার'
              : 'প্রোমো কোড ও ডিসকাউন্ট কুপন'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            প্রতিটি বিষয়ের জন্য আলাদা পরিষ্কার পেজ — নিচের ট্যাব থেকে যেকোনো পেজে যান
          </p>
        </div>

        {/* 3 Main Page Tabs */}
        <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-xl">
          <button
            type="button"
            onClick={() => switchMainPage('notifications')}
            className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              mainPage === 'notifications'
                ? 'bg-[#FF6B1A] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>নোটিফিকেশন পেজ</span>
          </button>

          <button
            type="button"
            onClick={() => switchMainPage('banners')}
            className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              mainPage === 'banners'
                ? 'bg-[#FF6B1A] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            <span>স্লাইড ব্যানার ({campaigns.length})</span>
          </button>

          <button
            type="button"
            onClick={() => switchMainPage('coupons')}
            className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              mainPage === 'coupons'
                ? 'bg-[#FF6B1A] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            <Tag className="w-4 h-4" />
            <span>প্রোমো কোড ({promotions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => switchMainPage('special_card')}
            className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              mainPage === 'special_card'
                ? 'bg-[#FF6B1A] text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>স্পেশাল ডিসকাউন্ট কার্ড</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                specialActive
                  ? mainPage === 'special_card'
                    ? 'bg-white/25 text-white'
                    : 'bg-emerald-100 text-emerald-700'
                  : mainPage === 'special_card'
                  ? 'bg-black/25 text-white/80'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {specialActive ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Global Success Banner when Notification is Sent */}
      {notifSentSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-extrabold flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>নোটিফিকেশন সফলভাবে পাঠানো হয়েছে!</span>
          </div>
          <button
            type="button"
            onClick={() => openNotifSubPage('history')}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
          >
            পাঠানো তালিকা দেখুন →
          </button>
        </div>
      )}

      {/* =====================================================================
          MAIN PAGE 1: NOTIFICATIONS (WITH SEPARATE DEDICATED PAGES PER TOPIC)
         ===================================================================== */}
      {mainPage === 'notifications' && (
        <div className="space-y-5">
          {/* Sub-Page Navigation Bar when inside a specific Notification Page */}
          {notifSubPage !== 'hub' && (
            <div className="bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => openNotifSubPage('hub')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>সব অপশন পেজে ফিরে যান</span>
              </button>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openNotifSubPage('select-customers')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    notifSubPage === 'select-customers'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  ☑️ কাস্টমার সিলেক্ট পেজ
                </button>
                <button
                  type="button"
                  onClick={() => openNotifSubPage('active-users')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    notifSubPage === 'active-users'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  🟢 অ্যাক্টিভ ইউজার পেজ
                </button>
                <button
                  type="button"
                  onClick={() => openNotifSubPage('guest-users')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    notifSubPage === 'guest-users'
                      ? 'bg-purple-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  📱 একাউন্ট ছাড়া ইউজার পেজ
                </button>
                <button
                  type="button"
                  onClick={() => openNotifSubPage('all-users')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    notifSubPage === 'all-users'
                      ? 'bg-[#FF6B1A] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  🌐 সকল ইউজার পেজ
                </button>
                <button
                  type="button"
                  onClick={() => openNotifSubPage('history')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    notifSubPage === 'history'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  📋 পাঠানো তালিকা ({customNotifications.length})
                </button>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
              SUB-PAGE 0: CLEAN TOPIC SELECTION HUB (এক একটা বিষয় সিলেক্ট করার কার্ড)
             ----------------------------------------------------------------- */}
          {notifSubPage === 'hub' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Card 1: Select Customers by Tick Mark */}
                <button
                  type="button"
                  onClick={() => openNotifSubPage('select-customers')}
                  className="bg-white hover:border-blue-500 p-6 rounded-2xl border border-slate-200/90 shadow-2xs text-left transition-all cursor-pointer group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
                        <CheckSquare className="w-6 h-6" />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-extrabold">
                        মোট {selectableCustomers.length} জন কাস্টমার
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        ১. কাস্টমার সিলেক্ট করে পাঠান (☑️)
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        আলাদা পেজে কাস্টমারদের তালিকা বের করে পাশে টিক মার্ক (☑️) দিয়ে একজন বা একাধিক কাস্টমারকে নোটিফিকেশন পাঠান।
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-blue-600">
                    <span>কাস্টমার সিলেক্ট পেজে যান</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>

                {/* Card 2: Active Users Only */}
                <button
                  type="button"
                  onClick={() => openNotifSubPage('active-users')}
                  className="bg-white hover:border-emerald-500 p-6 rounded-2xl border border-slate-200/90 shadow-2xs text-left transition-all cursor-pointer group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                        <UserCheck className="w-6 h-6" />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-extrabold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        {activeCustomersList.length} জন অ্যাক্টিভ
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        ২. অ্যাক্টিভ ইউজার নোটিফিকেশন
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        যারা এখন অ্যাপে অনলাইন/সক্রিয় আছেন বা যাদের অর্ডার চলমান আছে, তাদের আলাদা পেজ থেকে নোটিফিকেশন পাঠান।
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-emerald-600">
                    <span>অ্যাক্টিভ ইউজার পেজে যান</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>

                {/* Card 3: Guest / App-Only Users Without Account */}
                <button
                  type="button"
                  onClick={() => {
                    setNotifTargetRoute('/auth');
                    openNotifSubPage('guest-users');
                  }}
                  className="bg-white hover:border-purple-500 p-6 rounded-2xl border border-slate-200/90 shadow-2xs text-left transition-all cursor-pointer group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center group-hover:bg-purple-600 group-hover:text-white transition-colors">
                        <Smartphone className="w-6 h-6" />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-extrabold">
                        স্পেশাল টার্গেট
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        ৩. একাউন্ট ছাড়া অ্যাপ ইউজার
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        যাদের একাউন্ট নেই, শুধু অ্যাপ ডাউনলোড বা ওপেন করা আছে—তাদের জন্য স্পেশাল ওয়েলকাম অফার পাঠানোর আলাদা পেজ।
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-purple-600">
                    <span>গেস্ট ইউজার পেজে যান</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>

                {/* Card 4: All Users Broadcast */}
                <button
                  type="button"
                  onClick={() => openNotifSubPage('all-users')}
                  className="bg-white hover:border-[#FF6B1A] p-6 rounded-2xl border border-slate-200/90 shadow-2xs text-left transition-all cursor-pointer group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center group-hover:bg-[#FF6B1A] group-hover:text-white transition-colors">
                        <Users className="w-6 h-6" />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-orange-50 text-[#FF6B1A] text-xs font-extrabold">
                        সবার জন্য
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        ৪. সকল ইউজার ব্রডকাস্ট
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        একাউন্টধারী ও সাধারণ অ্যাপ ইউজার—সবার কাছে এক ক্লিকে সাধারণ অফার বা ঘোষণা পাঠানোর পেজ।
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-[#FF6B1A]">
                    <span>সকল ইউজার পেজে যান</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>

                {/* Card 5: Sent Notifications History Page */}
                <button
                  type="button"
                  onClick={() => openNotifSubPage('history')}
                  className="bg-white hover:border-slate-800 p-6 rounded-2xl border border-slate-200/90 shadow-2xs text-left transition-all cursor-pointer group flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white transition-colors">
                        <Clock className="w-6 h-6" />
                      </div>
                      <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold">
                        মোট {customNotifications.length}টি পাঠানো হয়েছে
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        ৫. পাঠানো নোটিফিকেশন হিস্ট্রি
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        আগে যেসব নোটিফিকেশন পাঠানো হয়েছে সেগুলোর তালিকা দেখুন এবং প্রয়োজনে যেকোনোটি মুছে ফেলুন।
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-slate-800">
                    <span>পাঠানো তালিকা দেখুন</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
              SUB-PAGE 1: SELECT CUSTOMERS WITH SIDE CHECKBOXES (কাস্টমার সিলেক্ট পেজ)
             ----------------------------------------------------------------- */}
          {notifSubPage === 'select-customers' && (
            <div className="space-y-5">
              {/* Step Switcher Header */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <CheckSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                      কাস্টমার লিস্ট থেকে টিক (☑️) দিয়ে সিলেক্ট করুন
                    </h2>
                    <p className="text-xs text-slate-500">
                      মোট কাস্টমার: {selectableCustomers.length} জন • টিক দেওয়া হয়েছে:{' '}
                      <span className="font-extrabold text-blue-600">
                        {selectedCustomerPhones.length} জন
                      </span>
                    </p>
                  </div>
                </div>

                {/* 2 Clean Sub-Steps on this page: 1. কাস্টমার লিস্ট | 2. মেসেজ লিখুন */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomerSelectStep('list')}
                    className={`px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                      customerSelectStep === 'list'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    ১. কাস্টমার লিস্ট ({selectedCustomerPhones.length} সিলেক্টেড)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerSelectStep('compose')}
                    className={`px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all flex items-center gap-1.5 ${
                      customerSelectStep === 'compose'
                        ? 'bg-[#FF6B1A] text-white shadow-xs'
                        : 'bg-orange-50 text-[#FF6B1A] border border-orange-200 hover:bg-orange-100'
                    }`}
                  >
                    <span>২. মেসেজ লিখুন ও পাঠান</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* VIEW A: Full-Width Clean Customer List with Side Tick Marks */}
              {customerSelectStep === 'list' && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                  {/* Search, Filter & Quick Tick Bar */}
                  <div className="p-4 bg-slate-50 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                        placeholder="কাস্টমারের নাম, মোবাইল নম্বর বা এলাকা লিখে খুঁজুন..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-hidden focus:border-blue-600"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex p-1 rounded-xl bg-slate-200/75 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setCustomerListFilter('all')}
                          className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                            customerListFilter === 'all'
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600'
                          }`}
                        >
                          সব ({selectableCustomers.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomerListFilter('active')}
                          className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                            customerListFilter === 'active'
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'text-emerald-700'
                          }`}
                        >
                          🟢 অ্যাক্টিভ ({activeCustomersList.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomerListFilter('selected')}
                          className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                            customerListFilter === 'selected'
                              ? 'bg-blue-600 text-white shadow-2xs'
                              : 'text-blue-700'
                          }`}
                        >
                          ☑️ টিক দেওয়া ({selectedCustomerPhones.length})
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleSelectAllFilteredCustomers}
                        className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                      >
                        সব টিক দিন
                      </button>
                      <button
                        type="button"
                        onClick={handleSelectOnlyActiveCustomers}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer"
                      >
                        অ্যাক্টিভদের টিক দিন
                      </button>
                      {selectedCustomerPhones.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearSelectedCustomers}
                          className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold cursor-pointer"
                        >
                          রিসেট
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clean Customer Rows with Prominent Side Checkbox */}
                  <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                    {filteredCustomersForList.length > 0 ? (
                      filteredCustomersForList.map((cust) => {
                        const isChecked = selectedCustomerPhones.includes(cust.phone);
                        return (
                          <div
                            key={cust.phone}
                            onClick={() => toggleSelectCustomerPhone(cust.phone)}
                            className={`px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer transition-colors select-none ${
                              isChecked
                                ? 'bg-blue-50/70 hover:bg-blue-50'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all shrink-0 ${
                                  isChecked
                                    ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                                    : 'bg-white border-slate-300 text-transparent'
                                }`}
                              >
                                <Check className="w-4 h-4 stroke-[3]" />
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-extrabold text-slate-900">
                                    {cust.name}
                                  </span>
                                  {cust.isActive && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                      {cust.activeReasonBn}
                                    </span>
                                  )}
                                  {cust.hasAccount && (
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                      একাউন্ট ইউজার
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                  <span className="font-mono font-bold text-slate-800">
                                    {cust.phone}
                                  </span>
                                  <span>•</span>
                                  <span>{cust.area}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              {cust.totalOrders > 0 && (
                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                                  {cust.totalOrders} অর্ডার
                                </span>
                              )}
                              <span
                                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                                  isChecked
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {isChecked ? '✓ টিক দেওয়া হয়েছে' : 'টিক দিন'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-10 text-center text-sm text-slate-500 font-semibold">
                        কোনো কাস্টমার পাওয়া যায়নি।
                      </div>
                    )}
                  </div>

                  {/* Bottom Sticky Bar to Proceed to Compose Step */}
                  <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-800">
                      নির্বাচিত কাস্টমার: {selectedCustomerPhones.length} জন
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomerSelectStep('compose')}
                      className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <span>পরবর্তী ধাপ: মেসেজ লিখুন ({selectedCustomerPhones.length} জন)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* VIEW B: Clean Compose Form for Selected Customers */}
              {customerSelectStep === 'compose' && (
                <div className="space-y-4">
                  <div className="bg-blue-50/90 border border-blue-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-extrabold text-blue-950">
                        ☑️ মোট {selectedCustomerPhones.length} জন কাস্টমার সিলেক্ট করা হয়েছে
                      </p>
                      {selectedCustomerPhones.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {selectedCustomerPhones.slice(0, 10).map((ph) => {
                            const c = selectableCustomers.find((item) => item.phone === ph);
                            return (
                              <span
                                key={ph}
                                className="px-2.5 py-0.5 rounded-lg bg-white border border-blue-200 text-[11px] font-bold text-slate-800"
                              >
                                {c ? `${c.name} (${ph})` : ph}
                              </span>
                            );
                          })}
                          {selectedCustomerPhones.length > 10 && (
                            <span className="px-2 py-0.5 text-[11px] font-bold text-blue-700">
                              +{selectedCustomerPhones.length - 10} জন আরও
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomerSelectStep('list')}
                      className="px-3.5 py-2 rounded-xl bg-white border border-blue-300 text-blue-700 text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      ← কাস্টমার পরিবর্তন করুন
                    </button>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-slate-200/80">
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      অতিরিক্ত মোবাইল নম্বর যোগ করুন (ঐচ্ছিক)
                    </label>
                    <input
                      type="tel"
                      value={notifTargetPhone}
                      onChange={(e) => setNotifTargetPhone(e.target.value)}
                      placeholder="চাইলে এখানেও সরাসরি নম্বর লিখতে পারেন (যেমন: 017XXXXXXXX)"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                    />
                  </div>

                  {renderCleanComposeForm(
                    'selected_customers',
                    `নির্বাচিত কাস্টমারদের নোটিফিকেশন পাঠান (${selectedCustomerPhones.length} জন)`,
                    'bg-blue-600 hover:bg-blue-700'
                  )}
                </div>
              )}
            </div>
          )}

          {/* -----------------------------------------------------------------
              SUB-PAGE 2: ACTIVE USERS PAGE (অ্যাক্টিভ ইউজার পেজ)
             ----------------------------------------------------------------- */}
          {notifSubPage === 'active-users' && (
            <div className="space-y-5">
              <div className="bg-emerald-50/90 border border-emerald-200 p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-emerald-950">
                      অ্যাক্টিভ ইউজার নোটিফিকেশন পেজ ({activeCustomersList.length} জন সক্রিয়)
                    </h2>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      যারা বর্তমানে অ্যাপে অনলাইন আছেন বা চলমান অর্ডারে আছেন তাদের কাছে সরাসরি নোটিফিকেশন পাঠান।
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNotifTitle('🔥 অ্যাক্টিভ ইউজারদের জন্য ৩০ মিনিটের ফ্ল্যাশ ডিল!');
                    setNotifMessage(
                      'আপনি এখন অ্যাপে অ্যাক্টিভ আছেন! এখনই অর্ডার করলে পাচ্ছেন স্পেশাল ডিসকাউন্ট ও সুপার ফাস্ট ডেলিভারি।'
                    );
                    setNotifTargetRoute('/menu');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  + রেডিমেড ফ্ল্যাশ অফার বসান
                </button>
              </div>

              {/* Clean Toggle: All Active Users vs Specific Ticked Active Users */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-extrabold text-slate-700">
                  অ্যাক্টিভ ইউজার পাঠানোর ধরন:
                </span>
                <div className="inline-flex p-1 rounded-xl bg-slate-100 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => setActiveSendMode('all_active')}
                    className={`px-3.5 py-2 rounded-lg cursor-pointer transition-all ${
                      activeSendMode === 'all_active'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    সব অ্যাক্টিভ ইউজার ({activeCustomersList.length} জন)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSendMode('selected_active')}
                    className={`px-3.5 py-2 rounded-lg cursor-pointer transition-all ${
                      activeSendMode === 'selected_active'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    ☑️ অ্যাক্টিভ লিস্ট থেকে টিক দিয়ে সিলেক্ট করুন
                  </button>
                </div>
              </div>

              {activeSendMode === 'selected_active' && (
                <div className="bg-white rounded-2xl border border-emerald-200 overflow-hidden shadow-2xs">
                  <div className="p-3.5 bg-emerald-950 text-white flex items-center justify-between">
                    <span className="text-xs font-extrabold">
                      অ্যাক্টিভ কাস্টমার তালিকা (পাশে টিক দিন)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectOnlyActiveCustomers}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        সব অ্যাক্টিভ টিক দিন
                      </button>
                      <button
                        type="button"
                        onClick={handleClearSelectedCustomers}
                        className="px-2.5 py-1 rounded-lg bg-white/15 text-white text-[11px] font-bold cursor-pointer"
                      >
                        রিসেট
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {activeCustomersList.map((cust) => {
                      const isChecked = selectedCustomerPhones.includes(cust.phone);
                      return (
                        <div
                          key={cust.phone}
                          onClick={() => toggleSelectCustomerPhone(cust.phone)}
                          className={`px-4 py-3 flex items-center justify-between cursor-pointer ${
                            isChecked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${
                                isChecked
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-300 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                            <div>
                              <span className="text-xs font-extrabold text-slate-900">
                                {cust.name}
                              </span>
                              <span className="ml-2 font-mono text-xs text-slate-600">
                                {cust.phone}
                              </span>
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            🟢 {cust.activeReasonBn}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {renderCleanComposeForm(
                'active_users',
                activeSendMode === 'selected_active'
                  ? `নির্বাচিত অ্যাক্টিভ ইউজারদের পাঠান (${selectedCustomerPhones.length} জন)`
                  : `সকল অ্যাক্টিভ ইউজারকে পাঠান (${activeCustomersList.length} জন)`,
                'bg-emerald-600 hover:bg-emerald-700'
              )}
            </div>
          )}

          {/* -----------------------------------------------------------------
              SUB-PAGE 3: GUEST / APP-ONLY USERS PAGE (একাউন্ট ছাড়া অ্যাপ ইউজার পেজ)
             ----------------------------------------------------------------- */}
          {notifSubPage === 'guest-users' && (
            <div className="space-y-5">
              <div className="bg-purple-50/90 border border-purple-200 p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-purple-950">
                      একাউন্ট ছাড়া অ্যাপ ইউজারদের স্পেশাল নোটিফিকেশন পেজ
                    </h2>
                    <p className="text-xs text-purple-800 mt-0.5">
                      যাদের এখনো একাউন্ট নেই, শুধু অ্যাপ ডাউনলোড বা ওপেন করা আছে—শুধুমাত্র তাদের কাছে এই নোটিফিকেশন যাবে।
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifTitle('🎁 একাউন্ট খুললেই প্রথম অর্ডারে স্পেশাল ছাড়!');
                      setNotifMessage(
                        'আপনি এখনো একাউন্ট খোলেননি! এখনই ফ্রি একাউন্ট রেজিস্টার করে আপনার প্রথম অর্ডারে উপভোগ করুন দারুণ ডিসকাউন্ট ও দ্রুত ডেলিভারি।'
                      );
                      setNotifTargetRoute('/auth');
                    }}
                    className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    + ওয়েলকাম অফার টেমপ্লেট
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifTitle('📱 অ্যাপ থেকে মাত্র ১ ক্লিকেই খাবার অর্ডার করুন!');
                      setNotifMessage(
                        'PenguFood অ্যাপ ডাউনলোড করার জন্য ধন্যবাদ! আজই আপনার মোবাইল নম্বর দিয়ে একাউন্ট খুলে গরম গরম খাবার অর্ডার করুন।'
                      );
                      setNotifTargetRoute('/auth');
                    }}
                    className="px-3 py-2 rounded-xl bg-white border border-purple-300 text-purple-800 text-xs font-extrabold cursor-pointer"
                  >
                    + রেজিস্ট্রেশন রিমাইন্ডার
                  </button>
                </div>
              </div>

              {renderCleanComposeForm(
                'guest_only',
                'একাউন্ট ছাড়া অ্যাপ ইউজারদের কাছে পাঠান',
                'bg-purple-600 hover:bg-purple-700'
              )}
            </div>
          )}

          {/* -----------------------------------------------------------------
              SUB-PAGE 4: ALL USERS BROADCAST PAGE (সকল ইউজার পেজ)
             ----------------------------------------------------------------- */}
          {notifSubPage === 'all-users' && (
            <div className="space-y-5">
              <div className="bg-orange-50/90 border border-orange-200 p-5 rounded-2xl flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    সকল ইউজার ব্রডকাস্ট নোটিফিকেশন পেজ
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    একাউন্টধারী ও সাধারণ অ্যাপ ইউজার—সবার ফোনে একসাথে নোটিফিকেশন পাঠান।
                  </p>
                </div>
              </div>

              {renderCleanComposeForm('all', 'সকল ইউজারের কাছে নোটিফিকেশন পাঠান')}
            </div>
          )}

          {/* -----------------------------------------------------------------
              SUB-PAGE 5: SENT NOTIFICATIONS HISTORY PAGE (পাঠানো তালিকা পেজ)
             ----------------------------------------------------------------- */}
          {notifSubPage === 'history' && (
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    পাঠানো নোটিফিকেশন তালিকা ({customNotifications.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    আগে পাঠানো সকল নোটিফিকেশন এখান থেকে দেখুন অথবা ডিলিট করুন
                  </p>
                </div>

                {customNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      Store.clearAllCustomNotifications();
                      setCustomNotifications([]);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>সব নোটিফিকেশন মুছুন</span>
                  </button>
                )}
              </div>

              {customNotifications.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {customNotifications.map((item) => {
                    const badgeText =
                      item.target_summary_bn ||
                      (item.target_audience === 'guest_only'
                        ? 'শুধু অ্যাপ ইউজার (একাউন্ট ছাড়া)'
                        : item.target_audience === 'active_users'
                        ? 'অ্যাক্টিভ ইউজার'
                        : item.target_phones && item.target_phones.length > 0
                        ? `নির্বাচিত কাস্টমার (${item.target_phones.length} জন)`
                        : item.target_phone
                        ? item.target_phone
                        : 'সকল কাস্টমার');

                    const badgeColorClass =
                      item.target_audience === 'guest_only'
                        ? 'bg-purple-100 text-purple-700'
                        : item.target_audience === 'active_users'
                        ? 'bg-emerald-100 text-emerald-700'
                        : item.target_audience === 'selected_customers' || item.target_phone
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-orange-100 text-[#FF6B1A]';

                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                              {item.title_bn}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${badgeColorClass}`}
                            >
                              {badgeText}
                            </span>
                          </div>
                          <p className="text-slate-600 text-xs leading-relaxed">
                            {item.message_bn}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            Store.deleteCustomNotification(item.id);
                            setCustomNotifications(Store.getCustomNotifications());
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                          title="Delete notification"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-10 text-center text-sm text-slate-500 font-semibold">
                  এখনো কোনো নোটিফিকেশন পাঠানো হয়নি।
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MAIN PAGE 2: HOMEPAGE SLIDE BANNERS (হোমপেজ স্লাইড ব্যানার পেজ)
         ===================================================================== */}
      {mainPage === 'banners' && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  হোমপেজ স্লাইড ব্যানার স্টুডিও
                </h2>
                <p className="text-xs text-slate-500">
                  কাস্টমার হোমপেজের উপরের স্লাইডার ব্যানার যোগ, এডিট ও ডিলিট করুন
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200/80">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Sliders className="w-3.5 h-3.5 text-[#FF6B1A]" />
                  <span>স্লাইড মোড:</span>
                </div>

                <div className="inline-flex p-0.5 rounded-lg bg-white border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateSlideSettings('auto', siteSettings.banner_slide_interval || 4)
                    }
                    className={`px-3 py-1.5 rounded-md flex items-center gap-1 transition-colors cursor-pointer ${
                      (siteSettings.banner_slide_mode || 'auto') === 'auto'
                        ? 'bg-[#FF6B1A] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    <Play className="w-3 h-3" />
                    <span>অটো স্লাইড</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateSlideSettings('manual', siteSettings.banner_slide_interval || 4)
                    }
                    className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                      siteSettings.banner_slide_mode === 'manual'
                        ? 'bg-[#FF6B1A] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    <span>ম্যানুয়াল</span>
                  </button>
                </div>

                {(siteSettings.banner_slide_mode || 'auto') === 'auto' && (
                  <select
                    value={siteSettings.banner_slide_interval || 4}
                    onChange={(e) =>
                      handleUpdateSlideSettings('auto', Number(e.target.value) || 4)
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800"
                  >
                    <option value={3}>৩ সেকেন্ড</option>
                    <option value={4}>৪ সেকেন্ড</option>
                    <option value={5}>৫ সেকেন্ড</option>
                    <option value={7}>৭ সেকেন্ড</option>
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={openAddCampaign}
                className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন ব্যানার যোগ করুন</span>
              </button>
            </div>
          </div>

          {/* Live Slider Preview */}
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF6B1A] flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              <span>
                হোমপেজ স্লাইডার লাইভ প্রিভিউ (সক্রিয় ব্যানার:{' '}
                {campaigns.filter((c) => c.is_active).length}টি)
              </span>
            </span>

            <HeroBannerSlider
              banners={campaigns.filter((c) => c.is_active)}
              slideMode={siteSettings.banner_slide_mode || 'auto'}
              slideIntervalSeconds={siteSettings.banner_slide_interval || 4}
              navigate={() => {}}
            />
          </div>

          {/* Banner Cards */}
          {campaigns.length > 0 ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 pt-2">
              {campaigns.map((camp, index) => {
                const linkedFood =
                  camp.link_type === 'food' && camp.target_food_id
                    ? Store.getFoodById(camp.target_food_id)
                    : undefined;
                const linkedRest =
                  camp.link_type === 'restaurant' && camp.target_restaurant_id
                    ? Store.getRestaurantById(camp.target_restaurant_id)
                    : undefined;

                const targetSummary =
                  camp.link_type === 'food' && linkedFood
                    ? `${linkedFood.name_bn} (${formatPrice(linkedFood.price)})`
                    : camp.link_type === 'restaurant' && linkedRest
                    ? linkedRest.name_bn
                    : camp.link_type === 'custom'
                    ? camp.target_url || '/menu'
                    : 'All Menu Items';

                return (
                  <div
                    key={camp.id}
                    className={`bg-white rounded-2xl border p-4 shadow-2xs flex flex-col sm:flex-row gap-4 transition-all ${
                      camp.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-65'
                    }`}
                  >
                    <div className="relative sm:w-3/5 h-44 rounded-xl bg-slate-900 overflow-hidden shrink-0">
                      <img
                        src={camp.image_url}
                        alt={camp.title_bn}
                        className="w-full h-full object-cover opacity-75"
                      />
                      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent p-4 flex flex-col justify-between text-white">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-white/20 text-white text-[10px] font-bold font-mono">
                            #{index + 1}
                          </span>
                          {camp.promo_code && (
                            <span
                              style={{ backgroundColor: camp.button_color || '#FF6B1A' }}
                              className="px-2 py-0.5 rounded text-white text-[10px] font-extrabold uppercase tracking-wider"
                            >
                              {camp.promo_code}
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-base font-extrabold leading-snug line-clamp-1">
                            {camp.title_bn}
                          </h3>
                          <p className="text-xs text-slate-200 mt-0.5 line-clamp-1">
                            {camp.subtitle_bn}
                          </p>
                          {camp.show_button !== false && (
                            <span
                              style={{ backgroundColor: camp.button_color || '#FF6B1A' }}
                              className="inline-block mt-2 px-3 py-1 rounded-lg text-white text-[11px] font-bold"
                            >
                              {camp.button_text_bn || 'অর্ডার করুন'} →
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 flex flex-col justify-between gap-3 py-1">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#1E2026]">
                            {camp.is_active ? 'Active' : 'Paused'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              Store.saveCampaign({ ...camp, is_active: !camp.is_active })
                            }
                            aria-label={camp.is_active ? 'Disable banner' : 'Enable banner'}
                            className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                              camp.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                camp.is_active ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        <div>
                          <span className="text-[11px] font-semibold text-slate-400 block mb-1">
                            Link Target
                          </span>
                          <div className="rounded-xl border border-slate-200 bg-[#F6F7FB] px-3 py-2 text-xs font-bold text-[#1E2026] flex items-center gap-1.5 truncate">
                            <Link2 className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                            <span className="truncate">{targetSummary}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openEditCampaign(camp)}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer"
                          title="Edit Banner"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            Store.deleteCampaign(camp.id);
                            setCampaigns(Store.getCampaigns());
                          }}
                          className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors cursor-pointer"
                          title="Delete Banner"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
              <p className="text-xs sm:text-sm font-bold text-slate-700">
                এখনো কোনো কাস্টম স্লাইড ব্যানার যোগ করা হয়নি
              </p>
              <button
                type="button"
                onClick={openAddCampaign}
                className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>প্রথম স্লাইড ব্যানার তৈরি করুন</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MAIN PAGE 3: PROMO CODES & COUPONS (প্রোমো কোড ও কুপন পেজ)
         ===================================================================== */}
      {mainPage === 'coupons' && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  প্রোমো কোড, ডিসকাউন্ট ও ফ্রি ডেলিভারি কুপন ({promotions.length})
                </h2>
                <p className="text-xs text-slate-500">
                  চেকআউট পেজে ব্যবহারের জন্য নতুন প্রোমো কোড তৈরি ও নিয়ন্ত্রণ করুন
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddPromo}
              className="px-4 py-2.5 rounded-xl bg-[#1E2026] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4 text-[#FF6B1A]" />
              <span>নতুন প্রোমো কোড তৈরি করুন</span>
            </button>
          </div>

          {promotions.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {promotions.map((promo) => (
                <div
                  key={promo.id}
                  className={`bg-slate-50/70 p-5 rounded-2xl border flex flex-col justify-between ${
                    promo.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-60'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-3 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[#FF6B1A] font-mono font-extrabold text-sm tracking-wider">
                        {promo.code}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          Store.savePromotion({ ...promo, is_active: !promo.is_active })
                        }
                        className={`px-2.5 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                          promo.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-600 border-red-200'
                        }`}
                      >
                        {promo.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{promo.title_bn}</h3>
                      <p className="text-xs text-slate-500">{promo.title}</p>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">
                          ছাড়ের পরিমাণ
                        </span>
                        <span className="font-extrabold text-slate-900 font-mono text-sm">
                          {promo.discount_type === 'percentage'
                            ? `${promo.discount_value}% ছাড়`
                            : promo.discount_type === 'free_delivery'
                            ? 'ফ্রি ডেলিভারি'
                            : `${formatPrice(promo.discount_value)} ছাড়`}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">
                          ন্যূনতম অর্ডার
                        </span>
                        <span className="font-bold text-slate-700 font-mono">
                          {formatPrice(promo.min_order)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-200/70 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">চেকআউট কুপন</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditPromo(promo)}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          Store.deletePromotion(promo.id);
                          setPromotions(Store.getPromotions());
                        }}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-slate-500 font-semibold">
              কোনো প্রোমো কোড নেই। উপরে বাটনে ক্লিক করে নতুন প্রোমো কোড যোগ করুন।
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Promo Code Modal */}
      {isPromoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editingPromo ? 'প্রোমো কোড এডিট করুন' : 'নতুন প্রোমো কোড তৈরি করুন'}
              </h3>
              <button
                onClick={() => setIsPromoModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePromo} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  প্রোমো কোড *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="যেমন: SPECIAL20 বা FREEDEL"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold uppercase focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  অফারের নাম (বাংলা) *
                </label>
                <input
                  type="text"
                  required
                  value={titleBn}
                  onChange={(e) => {
                    setTitleBn(e.target.value);
                    if (!title) setTitle(e.target.value);
                  }}
                  placeholder="যেমন: স্পেশাল ২০% ডিসকাউন্ট"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ছাড়ের ধরন
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) =>
                      setDiscountType(
                        e.target.value as 'percentage' | 'fixed' | 'free_delivery'
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    <option value="percentage">% শতাংশ ছাড়</option>
                    <option value="fixed">৳ নির্দিষ্ট টাকা ছাড়</option>
                    <option value="free_delivery">ফ্রি ডেলিভারি</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ছাড়ের মান ({discountType === 'percentage' ? '%' : '৳'})
                  </label>
                  <input
                    type="number"
                    disabled={discountType === 'free_delivery'}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Min Order (৳)
                  </label>
                  <input
                    type="number"
                    value={minOrder}
                    onChange={(e) => setMinOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={promoActive}
                  onChange={(e) => setPromoActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>কুপনটি সচল রাখুন</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsPromoModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold cursor-pointer"
                >
                  সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Slide Banner Modal with LIVE PREVIEW */}
      {isCampModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {editingCamp ? 'স্লাইড ব্যানার এডিট' : 'নতুন স্লাইড ব্যানার'}
                </h3>
              </div>
              <button
                onClick={() => setIsCampModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5 bg-slate-950/5 p-3 rounded-2xl border border-orange-200/80">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#FF6B1A] uppercase tracking-wider px-1">
                <span className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>লাইভ ব্যানার প্রিভিউ</span>
                </span>
                <span className="text-slate-500 font-semibold">
                  {campLinkType === 'food'
                    ? 'খাবারে লিংকড'
                    : campLinkType === 'restaurant'
                    ? 'রেস্তোরাঁয় লিংকড'
                    : campLinkType === 'custom'
                    ? 'কাস্টম লিংক'
                    : 'মেন্যু পেজ'}
                </span>
              </div>
              <HeroBannerSlider
                banners={[livePreviewBanner]}
                slideMode="manual"
                navigate={() => {}}
              />
            </div>

            <form onSubmit={handleSaveCampaign} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ব্যানার হেডলাইন *
                  </label>
                  <input
                    type="text"
                    required
                    value={campTitleBn}
                    onChange={(e) => {
                      setCampTitleBn(e.target.value);
                      setCampTitle(e.target.value);
                    }}
                    placeholder="যেমন: কাচ্চি বিরিয়ানিতে আজ ২০% ছাড়!"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    উপরের ব্যাজ / প্রোমো কোড (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={campPromoCode}
                    onChange={(e) => setCampPromoCode(e.target.value)}
                    placeholder="যেমন: SPECIAL OFFER বা CODE: OFF20"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সাব-টাইটেল / সংক্ষিপ্ত বিবরণ
                </label>
                <input
                  type="text"
                  value={campSubBn}
                  onChange={(e) => {
                    setCampSubBn(e.target.value);
                    setCampSub(e.target.value);
                  }}
                  placeholder="যেমন: গরম গরম খাবার দ্রুত ডেলিভারি পেতে এখনই অর্ডার করুন"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
                <label className="block text-xs font-extrabold text-slate-800">
                  ব্যানারে ক্লিক করলে কোথায় নিয়ে যাবে?
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setCampLinkType('food');
                      if (campBtnTextBn === 'অর্ডার করুন') setCampBtnTextBn('খাবারটি অর্ডার করুন');
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'food'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Utensils className="w-4 h-4" />
                    <span>নির্দিষ্ট খাবার</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCampLinkType('restaurant');
                      if (
                        campBtnTextBn === 'অর্ডার করুন' ||
                        campBtnTextBn === 'খাবারটি অর্ডার করুন'
                      ) {
                        setCampBtnTextBn('রেস্তোরাঁয় যান');
                      }
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'restaurant'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <StoreIcon className="w-4 h-4" />
                    <span>নির্দিষ্ট রেস্তোরাঁ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCampLinkType('menu');
                      setCampBtnTextBn('অর্ডার করুন');
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'menu'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>সকল খাবার মেন্যু</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCampLinkType('custom')}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      campLinkType === 'custom'
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Link2 className="w-4 h-4" />
                    <span>কাস্টম লিংক</span>
                  </button>
                </div>

                {campLinkType === 'food' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কোন খাবারটি লিংক করতে চান নির্বাচন করুন *
                    </label>
                    {foods.length > 0 ? (
                      <select
                        value={campTargetFoodId}
                        onChange={(e) => setCampTargetFoodId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                      >
                        {foods.map((f) => {
                          const r = Store.getRestaurantById(f.restaurant_id);
                          return (
                            <option key={f.id} value={f.id}>
                              {f.name_bn} — {formatPrice(f.price)}
                              {r ? ` (${r.name_bn})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <p className="text-xs text-red-600 font-semibold">
                        এখনো কোনো খাবার যোগ করা হয়নি। আগে খাবার যোগ করুন।
                      </p>
                    )}
                  </div>
                )}

                {campLinkType === 'restaurant' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কোন রেস্তোরাঁটি লিংক করতে চান নির্বাচন করুন *
                    </label>
                    {restaurants.length > 0 ? (
                      <select
                        value={campTargetRestId}
                        onChange={(e) => setCampTargetRestId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
                      >
                        {restaurants.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name_bn} ({r.name})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-red-600 font-semibold">
                        এখনো কোনো রেস্তোরাঁ যোগ করা হয়নি। আগে রেস্তোরাঁ যোগ করুন।
                      </p>
                    )}
                  </div>
                )}

                {campLinkType === 'custom' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কাস্টম পেজ পাথ বা ওয়েবসাইট লিংক (যেমন: /orders বা https://...)
                    </label>
                    <input
                      type="text"
                      value={campTargetUrl}
                      onChange={(e) => setCampTargetUrl(e.target.value)}
                      placeholder="/menu অথবা https://..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-orange-50/50 border border-orange-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-extrabold text-slate-800">
                    <input
                      type="checkbox"
                      checked={campShowButton}
                      onChange={(e) => setCampShowButton(e.target.checked)}
                      className="w-4 h-4 text-[#FF6B1A] rounded"
                    />
                    <span>ব্যানারে বাটন দেখান</span>
                  </label>
                </div>

                {campShowButton && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        বাটনের লেখা
                      </label>
                      <input
                        type="text"
                        value={campBtnTextBn}
                        onChange={(e) => {
                          setCampBtnTextBn(e.target.value);
                          setCampBtnTextEn(e.target.value);
                        }}
                        placeholder="যেমন: অর্ডার করুন / রেস্তোরাঁ দেখুন"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        বাটনের রঙ
                      </label>
                      <div className="flex items-center gap-2">
                        {BUTTON_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.color}
                            type="button"
                            onClick={() => setCampBtnColor(preset.color)}
                            style={{ backgroundColor: preset.color }}
                            title={preset.label}
                            className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                              campBtnColor === preset.color
                                ? 'border-slate-900 scale-110 shadow-sm'
                                : 'border-white opacity-80 hover:opacity-100'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          value={campBtnColor}
                          onChange={(e) => setCampBtnColor(e.target.value)}
                          className="w-8 h-7 rounded cursor-pointer border border-slate-200 bg-white p-0.5"
                          title="Custom Color"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <DirectImageUpload
                value={campImage}
                onChange={setCampImage}
                label="ব্যানারের ছবি সরাসরি গ্যালারি থেকে আপলোড করুন *"
                required
              />

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={campActive}
                  onChange={(e) => setCampActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>হোমপেজ স্লাইডারে দেখান</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCampModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  ব্যানার সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {mainPage === 'special_card' && (() => {
        const themeOptions: { id: 'orange' | 'emerald' | 'rose' | 'purple' | 'dark'; label: string; gradient: string }[] = [
          { id: 'orange', label: 'অরেঞ্জ (Default)', gradient: 'from-[#FF5500] via-[#FF620D] to-[#FF6B1A]' },
          { id: 'emerald', label: 'সবুজ (Emerald)', gradient: 'from-[#059669] via-[#10B981] to-[#14B8A6]' },
          { id: 'rose', label: 'লাল / রোজ', gradient: 'from-[#E11D48] via-[#F43F5E] to-[#FB7185]' },
          { id: 'purple', label: 'পার্পল', gradient: 'from-[#6D28D9] via-[#7C3AED] to-[#9333EA]' },
          { id: 'dark', label: 'ডার্ক ব্ল্যাক', gradient: 'from-[#18181B] via-[#27272A] to-[#3F3F46]' },
        ];
        const previewGradient =
          themeOptions.find((t) => t.id === specialTheme)?.gradient || themeOptions[0].gradient;

        return (
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    হোমপেজ স্পেশাল ডিসকাউন্ট কার্ড কাস্টমাইজার
                  </h2>
                  <p className="text-xs text-slate-500">
                    এখান থেকেই কার্ডটি On/Off করুন এবং লেখা, কালার, ছবি ও লিংক পরিবর্তন করুন
                  </p>
                </div>
              </div>

              {/* Instant ON/OFF Toggle Switch */}
              <div
                className={`flex items-center justify-between sm:justify-end gap-3 px-4 py-2.5 rounded-xl border transition-colors ${
                  specialActive
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-slate-100 border-slate-200'
                }`}
              >
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {specialActive ? 'হোমপেজে চালু আছে (ON)' : 'হোমপেজে বন্ধ আছে (OFF)'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {specialActive ? 'কাস্টমাররা কার্ডটি দেখতে পাচ্ছে' : 'কার্ডটি কাস্টমারদের কাছে লুকানো আছে'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={specialActive}
                  onClick={handleToggleSpecialActive}
                  className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    specialActive ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                >
                  <span
                    className={`inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-sm transition-transform ${
                      specialActive ? 'translate-x-6.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {specialSavedSuccess && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{specialSavedMsg || 'স্পেশাল ডিসকাউন্ট কার্ড সফলভাবে আপডেট ও সেভ হয়েছে!'}</span>
              </div>
            )}

            <form onSubmit={handleSaveSpecialDiscount} className="space-y-5">
              {/* Live Card Preview at top for instant visual feedback */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-700">লাইভ প্রিভিউ (Live Preview):</span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                      specialActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {specialActive ? 'কাস্টমার হোমপেজে দৃশ্যমান' : 'বর্তমানে বন্ধ (Hidden)'}
                  </span>
                </div>
                <div
                  className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${previewGradient} p-4 sm:p-5 text-white shadow-md flex items-center justify-between transition-opacity ${
                    specialActive ? 'opacity-100' : 'opacity-45 grayscale-[35%]'
                  }`}
                >
                  <div className="space-y-1 z-10 max-w-[65%]">
                    <span className="text-xs font-extrabold tracking-wide uppercase bg-white/20 px-2.5 py-0.5 rounded-full inline-block">
                      {specialBadge || 'Special Discount'}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                      {specialTitle || '50% Discount'}
                    </h3>
                    <p className="text-xs sm:text-sm font-medium text-white/90">
                      {specialSubtitle || 'on Delivery Charge!'}
                    </p>
                  </div>
                  <div className="shrink-0 z-10">
                    <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center overflow-hidden border-2 border-white/20">
                      <img
                        src={specialImageUrl || '/assets/aistudio/file_0000000056f481fa98a55b97eec17c4b_3783b80b.png'}
                        alt="Preview"
                        className="w-full h-full object-contain scale-125"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Color Theme Picker */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-2">
                  কার্ডের রঙ (Card Color Theme)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {themeOptions.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        setSpecialTheme(theme.id);
                        specialFormDirtyRef.current = true;
                      }}
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        specialTheme === theme.id
                          ? 'border-slate-900 bg-slate-50 ring-2 ring-slate-900/15'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full bg-gradient-to-r ${theme.gradient} shrink-0`} />
                      <span className="truncate text-slate-800">{theme.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    ব্যাজ (English Badge)
                  </label>
                  <input
                    type="text"
                    value={specialBadge}
                    onChange={(e) => {
                      setSpecialBadge(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="Special Discount"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    ব্যাজ (বাংলা Badge)
                  </label>
                  <input
                    type="text"
                    value={specialBadgeBn}
                    onChange={(e) => {
                      setSpecialBadgeBn(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="স্পেশাল অফার"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    টাইটেল (English Title — যেমন: 50% Discount)
                  </label>
                  <input
                    type="text"
                    value={specialTitle}
                    onChange={(e) => {
                      setSpecialTitle(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="50% Discount"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    টাইটেল (বাংলা Title — যেমন: ৫০% ডিসকাউন্ট)
                  </label>
                  <input
                    type="text"
                    value={specialTitleBn}
                    onChange={(e) => {
                      setSpecialTitleBn(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="৫০% ডিসকাউন্ট"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    সাবটাইটেল (English Subtitle)
                  </label>
                  <input
                    type="text"
                    value={specialSubtitle}
                    onChange={(e) => {
                      setSpecialSubtitle(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="on Delivery Charge!"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">
                    সাবটাইটেল (বাংলা Subtitle)
                  </label>
                  <input
                    type="text"
                    value={specialSubtitleBn}
                    onChange={(e) => {
                      setSpecialSubtitleBn(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="ডেলিভারি চার্জে বিশাল ছাড়!"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  কার্ডের ডানপাশের ছবি (Image URL বা আপলোড)
                </label>
                <div className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={specialImageUrl}
                    onChange={(e) => {
                      setSpecialImageUrl(e.target.value);
                      specialFormDirtyRef.current = true;
                    }}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A]"
                    placeholder="https://..."
                  />
                  <DirectImageUpload
                    value={specialImageUrl}
                    onChange={(url: string) => {
                      setSpecialImageUrl(url);
                      specialFormDirtyRef.current = true;
                    }}
                  />
                </div>
              </div>

              {/* Linkage Section */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
                <h3 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#FF6B1A]" />
                  <span>কার্ডে ক্লিক করলে কোথায় যাবে? (Link Target)</span>
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'menu', label: 'মেনু পেজ (Menu)' },
                    { id: 'food', label: 'নির্দিষ্ট খাবার (Food)' },
                    { id: 'restaurant', label: 'নির্দিষ্ট রেস্তোরাঁ (Restaurant)' },
                    { id: 'custom', label: 'কাস্টম লিংক (Custom URL)' },
                  ].map((lt) => (
                    <button
                      key={lt.id}
                      type="button"
                      onClick={() => {
                        setSpecialLinkType(lt.id as 'food' | 'restaurant' | 'menu' | 'custom');
                        specialFormDirtyRef.current = true;
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer text-center ${
                        specialLinkType === lt.id
                          ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {lt.label}
                    </button>
                  ))}
                </div>

                {specialLinkType === 'food' && (
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      খাবার নির্বাচন করুন ({foods.length} টি খাবার)
                    </label>
                    <select
                      value={specialLinkId}
                      onChange={(e) => {
                        setSpecialLinkId(e.target.value);
                        specialFormDirtyRef.current = true;
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A] bg-white"
                    >
                      <option value="">-- খাবার সিলেক্ট করুন --</option>
                      {foods.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.name_bn}) - {formatPrice(f.price)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {specialLinkType === 'restaurant' && (
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      রেস্তোরাঁ নির্বাচন করুন ({restaurants.length} টি রেস্তোরাঁ)
                    </label>
                    <select
                      value={specialLinkId}
                      onChange={(e) => {
                        setSpecialLinkId(e.target.value);
                        specialFormDirtyRef.current = true;
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A] bg-white"
                    >
                      <option value="">-- রেস্তোরাঁ সিলেক্ট করুন --</option>
                      {restaurants.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.name_bn})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {specialLinkType === 'custom' && (
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      কাস্টম রুট / ইউআরএল (যেমন: /menu, /popular, /orders)
                    </label>
                    <input
                      type="text"
                      value={specialCustomUrl}
                      onChange={(e) => {
                        setSpecialCustomUrl(e.target.value);
                        specialFormDirtyRef.current = true;
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#FF6B1A] bg-white"
                      placeholder="/menu"
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="py-3 px-6 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)] transition-colors cursor-pointer flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>পরিবর্তন সংরক্ষণ করুন (Save Changes)</span>
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};
