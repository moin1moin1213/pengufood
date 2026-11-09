import { Heart, MessageCircle } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PhonePushNotificationBar } from './components/common/PhonePushNotificationBar';
import { FoodModal } from './components/customer/FoodModal';
import { MobileBottomNav } from './components/customer/MobileBottomNav';
import { Navbar } from './components/customer/Navbar';
import { SplashScreen } from './components/customer/SplashScreen';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { FavoritesProvider, useFavorites } from './context/FavoritesContext';
import { LanguageProvider } from './context/LanguageContext';
import { CartPage } from './pages/customer/CartPage';
import { CategoriesPage } from './pages/customer/CategoriesPage';
import { CheckoutPage } from './pages/customer/CheckoutPage';
import { HomePage } from './pages/customer/HomePage';
import { MenuPage } from './pages/customer/MenuPage';
import { OrdersHistoryPage } from './pages/customer/OrdersHistoryPage';
import { OrderTrackingPage } from './pages/customer/OrderTrackingPage';
import { PopularItemsPage } from './pages/customer/PopularItemsPage';
import { ProfilePage } from './pages/customer/ProfilePage';
import { RestaurantStorePage } from './pages/customer/RestaurantStorePage';
import { syncCatalogForSocialPreview } from './services/share';
import { Store, subscribeToStore } from './services/store';
import { Food } from './types';
import {
  getOrderStatusNotificationContent,
  registerPushServiceWorker,
  showBrowserNotification,
  subscribeToPushNotifications,
} from './utils/notifications';

function AppContent() {
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return (window.location.pathname + window.location.search) || '/';
    }
    return '/';
  });

  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [seoTick, setSeoTick] = useState(0);
  const { toast } = useFavorites();
  const orderStatusSnapshotRef = useRef<Map<string, string>>(new Map());
  const orderListenerReadyRef = useRef(false);

  const navigate = (to: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (to !== currentRoute) {
      window.history.pushState({}, '', to);
      setCurrentRoute(to);
    }
  };

  // Register Service Worker, initialize Push Notification subscription, and listen for notification clicks
  useEffect(() => {
    registerPushServiceWorker().then(() => {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        subscribeToPushNotifications('customer');
      }
    });

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NOTIFICATION_CLICK_NAVIGATE' && event.data.url) {
        navigate(String(event.data.url));
      }
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      };
    }
  }, [currentRoute]);

  // Initialize Store from Supabase on mount, keep social OG preview cache synced, and dispatch real-time order alerts
  useEffect(() => {
    const checkAndDispatchOrderAlerts = (shouldNotify: boolean) => {
      const allOrders = Store.getOrders();
      let activeUserPhone = '';
      if (typeof window !== 'undefined') {
        try {
          const rawAuth = localStorage.getItem('pengufood_auth_user');
          if (rawAuth) {
            const parsed = JSON.parse(rawAuth);
            if (parsed?.phone) activeUserPhone = String(parsed.phone).trim();
          }
        } catch {
          // ignore
        }
      }

      if (
        shouldNotify &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        for (const order of allOrders) {
          const prevStatus = orderStatusSnapshotRef.current.get(order.id);
          const matchesCustomer =
            !activeUserPhone ||
            order.customer_phone?.includes(activeUserPhone) ||
            activeUserPhone.includes(order.customer_phone || '');

          if (!prevStatus && matchesCustomer) {
            showBrowserNotification(
              `🎉 আপনার অর্ডার সফলভাবে প্লেস হয়েছে! (#${order.order_code})`,
              {
                body: `মোট বিল: ৳${order.total_amount}। অর্ডার ট্র্যাক করতে ট্যাপ করুন।`,
                tag: `customer-new-${order.id}`,
                url: `/orders/${order.order_code}`,
              }
            );
          } else if (prevStatus && prevStatus !== order.status && matchesCustomer) {
            const notif = getOrderStatusNotificationContent(order.status, order.order_code);
            showBrowserNotification(notif.title, {
              body: notif.body,
              tag: `customer-status-${order.id}-${order.status}`,
              url: `/orders/${order.order_code}`,
            });
          }
        }
      }

      const nextMap = new Map<string, string>();
      for (const order of allOrders) {
        nextMap.set(order.id, order.status);
      }
      orderStatusSnapshotRef.current = nextMap;
    };

    checkAndDispatchOrderAlerts(false);
    orderListenerReadyRef.current = true;

    Store.init().then(() => {
      syncCatalogForSocialPreview();
      checkAndDispatchOrderAlerts(false);
      setSeoTick((t) => t + 1);
    });
    syncCatalogForSocialPreview();
    const unsub = subscribeToStore(() => {
      syncCatalogForSocialPreview();
      checkAndDispatchOrderAlerts(orderListenerReadyRef.current);
      setSeoTick((t) => t + 1);
    });
    return () => unsub();
  }, []);

  // Handle browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute((window.location.pathname + window.location.search) || '');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [pathname, searchStr] = currentRoute.split('?');
  const queryParams = new URLSearchParams(searchStr || '');

  // Dynamic Client-Side SEO & OpenGraph Manager (Pulls live Restaurant, Category & Food images/details from Store)
  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const defaultBrandImage = `${origin}/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png`;

    const resolveStoreOgImage = (rawUrl?: string, proxyPath?: string): string => {
      if (!rawUrl || !rawUrl.trim()) {
        return proxyPath ? `${origin}${proxyPath}` : defaultBrandImage;
      }
      const trimmed = rawUrl.trim();
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
      }
      if (trimmed.startsWith('data:image/')) {
        return proxyPath ? `${origin}${proxyPath}` : trimmed;
      }
      if (trimmed.startsWith('/')) {
        return `${origin}${trimmed}`;
      }
      return `${origin}/${trimmed}`;
    };

    const allRestaurants = Store.getRestaurants().filter((r) => r.is_active);
    const allCategories = Store.getCategories().filter((c) => c.is_active);
    const allFoods = Store.getFoods().filter((f) => f.is_available);

    let canonicalPath = pathname || '/';
    if (searchStr) {
      const sp = new URLSearchParams(searchStr);
      const keepParams = new URLSearchParams();
      if (sp.get('restaurant')) keepParams.set('restaurant', sp.get('restaurant')!);
      if (sp.get('category')) keepParams.set('category', sp.get('category')!);
      if (sp.get('id')) keepParams.set('id', sp.get('id')!);
      const qs = keepParams.toString();
      if (qs) canonicalPath = `${canonicalPath}?${qs}`;
    }
    const canonicalUrl = `${origin}${canonicalPath}`;

    let seoTitle = 'PenguFood – Online Food Delivery | Family time, Food time';
    let seoDesc =
      'PenguFood – নম্বর ১ অনলাইন ফুড ডেলিভারি প্ল্যাটফর্ম। আপনার প্রিয় রেস্তোরাঁর বিরিয়ানি, কাচ্চি, বার্গার ও ফাস্টফুড অর্ডার করুন দ্রুত হোম ডেলিভারিতে।';
    let seoKeywords =
      'PenguFood, pengufood, Pengu Food, online food delivery Bangladesh, Biryani, Kacchi, Burger, Fast Food';
    let seoImage = resolveStoreOgImage(
      allRestaurants[0]?.banner_url || allRestaurants[0]?.image_url || allFoods[0]?.image_url
    );
    let seoImageAlt = 'PenguFood – Family time, Food time';
    let ogType = 'website';
    let routeJsonLd: Record<string, unknown> | null = null;

    // 1. Check if viewing a Restaurant Page (/restaurant/:id or /menu?restaurant=:id)
    const restaurantIdFromRoute = pathname.startsWith('/restaurant/')
      ? decodeURIComponent(pathname.replace('/restaurant/', '').trim())
      : pathname === '/menu'
      ? queryParams.get('restaurant') || ''
      : '';

    // 2. Check if viewing a Category Page (/categories, /categories/:id, /categories?id=:id, or /menu?category=:id)
    const categoryIdFromRoute = pathname.startsWith('/categories/')
      ? decodeURIComponent(pathname.replace('/categories/', '').trim())
      : pathname === '/categories'
      ? queryParams.get('id') || queryParams.get('category') || ''
      : pathname === '/menu'
      ? queryParams.get('category') || ''
      : '';

    if (restaurantIdFromRoute) {
      const rest = Store.getRestaurantById(restaurantIdFromRoute);
      if (rest) {
        const restNameBn = rest.name_bn || rest.name;
        const restNameEn = rest.name || rest.name_bn;
        const restAddress = rest.address_bn || rest.address || 'মঠবাড়িয়া';
        const restFoods = allFoods.filter((f) => f.restaurant_id === rest.id);
        const topDishes = restFoods
          .slice(0, 4)
          .map((f) => f.name_bn || f.name)
          .join(', ');
        const rawRestImg =
          rest.banner_url ||
          rest.card_design?.offer_banner_url ||
          rest.image_url ||
          restFoods[0]?.image_url;

        seoTitle = `${restNameBn} (${restNameEn}) – ★${rest.rating} | মেন্যু ও অনলাইন অর্ডার | PenguFood`;
        seoDesc = topDishes
          ? `${restNameBn} (${restAddress}) থেকে অনলাইনে খাবার অর্ডার করুন PenguFood-এ! জনপ্রিয় মেন্যু: ${topDishes} সহ মোট ${restFoods.length}টি খাবার। ডেলিভারি সময়: ${rest.delivery_time}, মিনিমাম অর্ডার ৳${rest.min_order}।`
          : `${restNameBn} (${restAddress})-এর সম্পূর্ণ খাবারের মেন্যু দেখুন ও অর্ডার করুন PenguFood-এ। ডেলিভারি সময়: ${rest.delivery_time}।`;
        seoKeywords = `${restNameBn}, ${restNameEn}, ${topDishes}, PenguFood, ${restAddress}`;
        seoImage = resolveStoreOgImage(
          rawRestImg,
          `/api/og-media/restaurant/${encodeURIComponent(rest.id)}`
        );
        seoImageAlt = `${restNameBn} (${restNameEn}) – PenguFood Restaurant`;
        ogType = 'restaurant.restaurant';

        routeJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Restaurant',
          '@id': `${origin}/restaurant/${encodeURIComponent(rest.id)}`,
          name: restNameBn,
          alternateName: restNameEn,
          image: seoImage,
          logo: resolveStoreOgImage(rest.image_url),
          url: `${origin}/restaurant/${encodeURIComponent(rest.id)}`,
          description: seoDesc,
          address: {
            '@type': 'PostalAddress',
            streetAddress: restAddress,
            addressCountry: 'BD',
          },
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: String(rest.rating || 4.8),
            reviewCount: String(rest.review_count || 25),
          },
          servesCuisine: rest.tags && rest.tags.length > 0 ? rest.tags : ['Bangladeshi', 'Fast Food'],
        };
      }
    } else if (categoryIdFromRoute || pathname === '/categories' || pathname.startsWith('/categories/')) {
      const matchedCategory = categoryIdFromRoute
        ? allCategories.find((c) => c.id === categoryIdFromRoute) ||
          Store.getCategories().find((c) => c.id === categoryIdFromRoute)
        : undefined;

      if (matchedCategory) {
        const catNameBn = matchedCategory.name_bn || matchedCategory.name;
        const catNameEn = matchedCategory.name || matchedCategory.name_bn;
        const catFoods = allFoods.filter((f) => f.category_id === matchedCategory.id);
        const topDishes = catFoods
          .slice(0, 4)
          .map((f) => f.name_bn || f.name)
          .join(', ');
        const minPrice =
          catFoods.length > 0 ? Math.min(...catFoods.map((f) => f.price)) : undefined;
        const rawCatImg =
          matchedCategory.image_url || catFoods[0]?.image_url || allFoods[0]?.image_url;

        seoTitle = `${matchedCategory.icon ? matchedCategory.icon + ' ' : ''}${catNameBn} (${catNameEn}) – ${catFoods.length}টি খাবার | PenguFood`;
        seoDesc = topDishes
          ? `${catNameBn} (${catNameEn}) ক্যাটাগরির ${catFoods.length}টি সুস্বাদু খাবার এখন PenguFood-এ! জনপ্রিয় আইটেম: ${topDishes}${minPrice ? ` — মাত্র ৳${minPrice} থেকে শুরু` : ''}। দ্রুত হোম ডেলিভারিতে অর্ডার করুন।`
          : `${catNameBn} (${catNameEn}) ক্যাটাগরির সকল সুস্বাদু খাবার দেখুন ও অর্ডার করুন PenguFood-এ দ্রুত হোম ডেলিভারিতে।`;
        seoKeywords = `${catNameBn}, ${catNameEn}, ${topDishes}, PenguFood, অনলাইন ফুড ডেলিভারি`;
        seoImage = resolveStoreOgImage(
          rawCatImg,
          `/api/og-media/category/${encodeURIComponent(matchedCategory.id)}`
        );
        seoImageAlt = `${catNameBn} (${catNameEn}) – PenguFood Category`;

        routeJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: `${catNameBn} (${catNameEn}) – PenguFood`,
          description: seoDesc,
          url: canonicalUrl,
          numberOfItems: catFoods.length,
          itemListElement: catFoods.slice(0, 10).map((f, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: f.name_bn || f.name,
            url: `${origin}/food/${encodeURIComponent(f.id)}`,
          })),
        };
      } else {
        const catNamesList = allCategories
          .slice(0, 6)
          .map((c) => c.name_bn || c.name)
          .join(', ');
        const firstCatWithImg =
          allCategories.find((c) => c.image_url) || allCategories[0];
        const fallbackCatFoodImg = firstCatWithImg
          ? allFoods.find((f) => f.category_id === firstCatWithImg.id)?.image_url
          : allFoods[0]?.image_url;
        const rawAllCatsImg =
          firstCatWithImg?.image_url || fallbackCatFoodImg || allFoods[0]?.image_url;

        seoTitle = `খাবারের ক্যাটাগরি সমূহ (${allCategories.length}টি ক্যাটাগরি) – Food Categories | PenguFood`;
        seoDesc = catNamesList
          ? `${catNamesList} সহ মোট ${allCategories.length}টি ক্যাটাগরির ${allFoods.length}+ সুস্বাদু খাবার দেখুন ও অর্ডার করুন PenguFood-এ দ্রুত হোম ডেলিভারিতে।`
          : 'বিরিয়ানি, ফাস্টফুড, বার্গার, মিষ্টি ও পানীয়—আপনার পছন্দের ক্যাটাগরি থেকে খাবার অর্ডার করুন PenguFood-এ।';
        seoKeywords = `${catNamesList}, Food Categories, PenguFood`;
        seoImage = resolveStoreOgImage(
          rawAllCatsImg,
          firstCatWithImg
            ? `/api/og-media/category/${encodeURIComponent(firstCatWithImg.id)}`
            : undefined
        );
        seoImageAlt = 'খাবারের ক্যাটাগরি সমূহ – PenguFood';
      }
    } else if (pathname.startsWith('/food/')) {
      const foodId = decodeURIComponent(pathname.replace('/food/', '').trim());
      const food = Store.getFoodById(foodId);
      if (food) {
        const foodNameBn = food.name_bn || food.name;
        const rest = food.restaurant_id ? Store.getRestaurantById(food.restaurant_id) : undefined;
        const restLabel = rest ? rest.name_bn || rest.name : 'PenguFood';
        seoTitle = `${foodNameBn} – ৳${food.price} (${restLabel}) | PenguFood`;
        seoDesc =
          food.description_bn ||
          food.description ||
          `${restLabel}-এর সুস্বাদু ${foodNameBn} মাত্র ৳${food.price}-এ এখনই অর্ডার করুন PenguFood-এ দ্রুত হোম ডেলিভারিতে!`;
        seoKeywords = `${foodNameBn}, ${food.name}, ${restLabel}, PenguFood`;
        seoImage = resolveStoreOgImage(
          food.image_url,
          `/api/og-media/food/${encodeURIComponent(food.id)}`
        );
        seoImageAlt = `${foodNameBn} – ৳${food.price} | PenguFood`;
        ogType = 'product';

        routeJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: foodNameBn,
          description: seoDesc,
          image: seoImage,
          brand: {
            '@type': 'Brand',
            name: restLabel,
          },
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'BDT',
            price: String(food.price),
            availability: 'https://schema.org/InStock',
          },
        };
      }
    } else if (pathname === '/popular') {
      const topFoods = allFoods.filter((f) => f.is_popular);
      const samplePopular = (topFoods.length > 0 ? topFoods : allFoods)
        .slice(0, 4)
        .map((f) => f.name_bn || f.name)
        .join(', ');
      const heroFood = topFoods[0] || allFoods[0];
      seoTitle = 'জনপ্রিয় খাবার (Popular Foods) | PenguFood';
      seoDesc = samplePopular
        ? `PenguFood-এ সবচেয়ে বেশি অর্ডার হওয়া জনপ্রিয় খাবার: ${samplePopular}। এখনই অর্ডার করুন দ্রুত হোম ডেলিভারিতে!`
        : 'PenguFood-এ সবচেয়ে বেশি অর্ডার হওয়া এবং সর্বোচ্চ রেটিংপ্রাপ্ত জনপ্রিয় খাবারগুলো অর্ডার করুন।';
      if (heroFood) {
        seoImage = resolveStoreOgImage(
          heroFood.image_url,
          `/api/og-media/food/${encodeURIComponent(heroFood.id)}`
        );
        seoImageAlt = `${heroFood.name_bn || heroFood.name} – Popular on PenguFood`;
      }
    } else if (pathname === '/menu') {
      const heroFood = allFoods[0];
      seoTitle = `সকল খাবারের মেন্যু (${allFoods.length}+ আইটেম) | PenguFood`;
      seoDesc =
        'PenguFood-এ দেখুন বিরিয়ানি, কাচ্চি, বার্গার, পিৎজা ও ফাস্টফুডের সম্পূর্ণ মেন্যু এবং অর্ডার করুন দ্রুত হোম ডেলিভারিতে।';
      if (heroFood) {
        seoImage = resolveStoreOgImage(
          heroFood.image_url,
          `/api/og-media/food/${encodeURIComponent(heroFood.id)}`
        );
      }
    }

    document.title = seoTitle;

    const upsertMetaTag = (
      attrName: 'name' | 'property',
      attrValue: string,
      content: string
    ) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    upsertMetaTag('name', 'description', seoDesc);
    upsertMetaTag('name', 'keywords', seoKeywords);

    upsertMetaTag('property', 'og:type', ogType);
    upsertMetaTag('property', 'og:site_name', 'PenguFood');
    upsertMetaTag('property', 'og:title', seoTitle);
    upsertMetaTag('property', 'og:description', seoDesc);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', seoImage);
    upsertMetaTag('property', 'og:image:secure_url', seoImage);
    upsertMetaTag('property', 'og:image:alt', seoImageAlt);

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', seoTitle);
    upsertMetaTag('name', 'twitter:description', seoDesc);
    upsertMetaTag('name', 'twitter:image', seoImage);
    upsertMetaTag('name', 'twitter:image:alt', seoImageAlt);

    let canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    const existingRouteJsonLd = document.getElementById('pengufood-route-jsonld');
    if (routeJsonLd) {
      const scriptEl =
        existingRouteJsonLd ||
        (() => {
          const s = document.createElement('script');
          s.id = 'pengufood-route-jsonld';
          s.type = 'application/ld+json';
          document.head.appendChild(s);
          return s;
        })();
      scriptEl.textContent = JSON.stringify(routeJsonLd);
    } else if (existingRouteJsonLd) {
      existingRouteJsonLd.remove();
    }
  }, [pathname, searchStr, seoTick]);

  // Determine Customer Route Content
  const renderCustomerRoute = () => {
    if (pathname === '/') {
      return <HomePage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
    }

    if (pathname === '/categories' || pathname.startsWith('/categories/')) {
      const catIdFromPath = pathname.startsWith('/categories/')
        ? decodeURIComponent(pathname.replace('/categories/', '').trim())
        : undefined;
      const catIdParam =
        catIdFromPath || queryParams.get('id') || queryParams.get('category') || undefined;
      return (
        <CategoriesPage
          navigate={navigate}
          initialCategoryId={catIdParam}
          onSelectFood={(food) => setSelectedFood(food)}
        />
      );
    }

    if (pathname === '/popular') {
      return <PopularItemsPage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
    }

    if (pathname.startsWith('/restaurant/')) {
      const restId = pathname.replace('/restaurant/', '');
      return (
        <RestaurantStorePage
          restaurantId={restId}
          navigate={navigate}
          onSelectFood={(food) => setSelectedFood(food)}
        />
      );
    }

    if (pathname === '/menu') {
      const restaurantParam = queryParams.get('restaurant') || undefined;
      if (restaurantParam) {
        return (
          <RestaurantStorePage
            restaurantId={restaurantParam}
            navigate={navigate}
            onSelectFood={(food) => setSelectedFood(food)}
          />
        );
      }
      const categoryParam = queryParams.get('category') || undefined;
      const searchParam = queryParams.get('search') || undefined;
      return (
        <MenuPage
          navigate={navigate}
          initialCategoryId={categoryParam}
          initialSearch={searchParam}
          onSelectFood={(food) => setSelectedFood(food)}
          onFilterRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
        />
      );
    }

    if (pathname.startsWith('/food/')) {
      const foodId = pathname.replace('/food/', '');
      const food = Store.getFoodById(foodId);
      return (
        <>
          <HomePage navigate={navigate} onSelectFood={(f) => setSelectedFood(f)} />
          {food && <FoodModal food={food} onClose={() => navigate('/')} />}
        </>
      );
    }

    if (pathname === '/cart') {
      return <CartPage navigate={navigate} />;
    }

    if (pathname === '/checkout') {
      return <CheckoutPage navigate={navigate} />;
    }

    if (pathname === '/orders') {
      return <OrdersHistoryPage navigate={navigate} />;
    }

    if (pathname.startsWith('/orders/')) {
      const orderCodeOrId = pathname.replace('/orders/', '');
      return <OrderTrackingPage orderIdOrCode={orderCodeOrId} navigate={navigate} />;
    }

    if (
      pathname === '/profile' ||
      pathname === '/login' ||
      pathname === '/signup'
    ) {
      return <ProfilePage navigate={navigate} />;
    }

    // Default fallback to Customer Home
    return <HomePage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
  };

  return (
    <div className="min-h-screen flex flex-col text-[#202124]">
      <SplashScreen />
      <PhonePushNotificationBar role="customer" />
      <Navbar currentRoute={currentRoute} navigate={navigate} />
      <main className="flex-1">{renderCustomerRoute()}</main>
      <MobileBottomNav currentRoute={currentRoute} navigate={navigate} />

      {/* Quick Details Modal for food clicks */}
      <FoodModal food={selectedFood} onClose={() => setSelectedFood(null)} />

      {/* Floating WhatsApp Help Button */}
      <aside
        aria-label="WhatsApp Support"
        className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40"
      >
        <a
          href="https://wa.me/8801813097020?text=Hello%20PenguFood%20Mathbaria"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp 01813097020"
          className="flex items-center gap-2 px-3.5 py-2.5 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-200 transform hover:-translate-y-0.5 group focus:outline-hidden focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2"
        >
          <MessageCircle className="w-5 h-5 fill-white text-[#25D366] shrink-0" />
          <span className="hidden sm:inline text-xs font-bold tracking-tight">
            WhatsApp: <span className="font-mono">01813097020</span>
          </span>
        </a>
      </aside>

      {/* Floating Favorites Action Feedback Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-[#202124] text-white px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border border-slate-700/80 pointer-events-none">
          <Heart
            className={`w-4 h-4 shrink-0 ${
              toast.type === 'add' ? 'fill-rose-500 text-rose-500 animate-pulse' : 'text-slate-400'
            }`}
          />
          <span className="truncate max-w-xs">
            {toast.foodName ? <strong className="font-bold text-white">{toast.foodName}</strong> : null}{' '}
            {toast.message}
          </span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <AppContent />
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
