import { Food, Language, Restaurant } from '../types';
import { Store } from './store';

/**
 * Syncs minimal public SEO metadata (id, name, description, price, image_url)
 * of active foods and restaurants to the Express backend so social crawlers
 * (Facebook, Messenger, WhatsApp, Telegram) receive the exact food/restaurant
 * photo and title in OpenGraph meta tags.
 */
export async function syncCatalogForSocialPreview(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const allFoods = Store.getFoods();
    const foods = allFoods.map((f) => ({
      id: f.id,
      name: f.name,
      name_bn: f.name_bn,
      description: f.description,
      description_bn: f.description_bn,
      price: f.price,
      image_url: f.image_url,
      restaurant_id: f.restaurant_id,
      category_id: f.category_id,
    }));

    const restaurants = Store.getRestaurants().map((r) => {
      const restFoods = allFoods.filter((f) => f.restaurant_id === r.id && f.is_available);
      const topDishes = restFoods
        .slice(0, 3)
        .map((f) => f.name_bn || f.name)
        .join(', ');
      return {
        id: r.id,
        name: r.name,
        name_bn: r.name_bn,
        address: r.address,
        address_bn: r.address_bn,
        delivery_time: r.delivery_time,
        rating: r.rating,
        min_order: r.min_order,
        image_url:
          r.banner_url ||
          r.card_design?.offer_banner_url ||
          r.image_url ||
          restFoods[0]?.image_url,
        logo_url: r.image_url,
        top_dishes: topDishes,
        food_count: restFoods.length,
      };
    });

    const categories = Store.getCategories()
      .filter((c) => c.is_active)
      .map((c) => {
        const catFoods = allFoods.filter((f) => f.category_id === c.id && f.is_available);
        const topDishes = catFoods
          .slice(0, 4)
          .map((f) => f.name_bn || f.name)
          .join(', ');
        return {
          id: c.id,
          name: c.name,
          name_bn: c.name_bn,
          icon: c.icon,
          image_url: c.image_url || catFoods[0]?.image_url || allFoods[0]?.image_url,
          top_dishes: topDishes,
          food_count: catFoods.length,
        };
      });

    await fetch('/api/seo-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ foods, restaurants, categories }),
    });
  } catch {
    // Non-blocking sync
  }
}

export async function shareFoodItem(
  food: Food,
  lang: Language,
  onCopied?: (msg: string) => void
): Promise<'shared' | 'copied'> {
  if (typeof window === 'undefined') return 'copied';

  // Ensure server has latest food image & title for OpenGraph preview
  await syncCatalogForSocialPreview();

  const origin = window.location.origin;
  const shareUrl = `${origin}/food/${encodeURIComponent(food.id)}`;
  const foodTitle = lang === 'bn' ? food.name_bn || food.name : food.name || food.name_bn;
  const shareTitle = `${foodTitle} – ৳${food.price} | PenguFood`;
  const shareText =
    lang === 'bn'
      ? `${foodTitle} (৳${food.price}) এখনই অর্ডার করুন PenguFood-এ!`
      : `Order ${foodTitle} (৳${food.price}) on PenguFood!`;

  // Copy to clipboard first so user always has the link
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
    }
  } catch {
    // ignore clipboard permission error
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl,
      });
      return 'shared';
    } catch {
      // User cancelled native share sheet or unsupported in iframe; fallback to copied message
    }
  }

  if (onCopied) {
    onCopied(
      lang === 'bn'
        ? `"${foodTitle}" এর লিঙ্ক কপি হয়েছে!`
        : `Link copied for "${foodTitle}"!`
    );
  }
  return 'copied';
}

export async function shareRestaurantItem(
  restaurant: Restaurant,
  lang: Language,
  onCopied?: (msg: string) => void
): Promise<'shared' | 'copied'> {
  if (typeof window === 'undefined') return 'copied';

  // Ensure server has latest restaurant image & title for OpenGraph preview
  await syncCatalogForSocialPreview();

  const origin = window.location.origin;
  const shareUrl = `${origin}/restaurant/${encodeURIComponent(restaurant.id)}`;
  const restTitle =
    lang === 'bn' ? restaurant.name_bn || restaurant.name : restaurant.name || restaurant.name_bn;
  const shareTitle = `${restTitle} | PenguFood`;
  const shareText =
    lang === 'bn'
      ? `${restTitle}-এর সকল খাবার দেখুন ও অর্ডার করুন PenguFood-এ!`
      : `Check out ${restTitle} menu and order on PenguFood!`;

  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
    }
  } catch {
    // ignore
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl,
      });
      return 'shared';
    } catch {
      // fallback to copied toast
    }
  }

  if (onCopied) {
    onCopied(
      lang === 'bn'
        ? `"${restTitle}" রেস্তোরাঁর লিঙ্ক কপি হয়েছে!`
        : `Link copied for "${restTitle}"!`
    );
  }
  return 'copied';
}
