import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { serverSupabase } from '../config/supabaseServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');

export const seoMediaRouter = Router();

const SEO_CACHE_FILE = path.resolve(WORKSPACE_ROOT, '.seo-catalog-cache.json');

export interface SeoFoodItem {
  id: string;
  name?: string;
  name_bn?: string;
  description?: string;
  description_bn?: string;
  price?: number;
  image_url?: string;
}

export interface SeoRestaurantItem {
  id: string;
  name?: string;
  name_bn?: string;
  address?: string;
  address_bn?: string;
  delivery_time?: string;
  rating?: number;
  min_order?: number;
  image_url?: string;
  logo_url?: string;
  top_dishes?: string;
  food_count?: number;
}

export interface SeoCategoryItem {
  id: string;
  name?: string;
  name_bn?: string;
  icon?: string;
  image_url?: string;
  top_dishes?: string;
  food_count?: number;
}

let seoCatalog: {
  foods: SeoFoodItem[];
  restaurants: SeoRestaurantItem[];
  categories: SeoCategoryItem[];
} = (() => {
  try {
    if (fs.existsSync(SEO_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SEO_CACHE_FILE, 'utf-8'));
      return {
        foods: parsed.foods || [],
        restaurants: parsed.restaurants || [],
        categories: parsed.categories || [],
      };
    }
  } catch {
    // ignore
  }
  return { foods: [], restaurants: [], categories: [] };
})();

seoMediaRouter.post('/seo-sync', (req: Request, res: Response) => {
  const foods = Array.isArray(req.body?.foods) ? req.body.foods : [];
  const restaurants = Array.isArray(req.body?.restaurants) ? req.body.restaurants : [];
  const categories = Array.isArray(req.body?.categories) ? req.body.categories : [];
  seoCatalog = { foods, restaurants, categories };
  try {
    fs.writeFileSync(SEO_CACHE_FILE, JSON.stringify(seoCatalog));
  } catch {
    // ignore
  }
  res.json({ success: true });
});

function sendImageOrLogoFallback(res: Response, imageUrl?: string) {
  const logoPath = path.resolve(
    WORKSPACE_ROOT,
    'public/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png'
  );

  if (imageUrl && imageUrl.startsWith('data:image/')) {
    try {
      const [meta, base64] = imageUrl.split(',');
      const mimeMatch = meta.match(/data:(image\/[a-zA-Z0-9+.-]+);base64/);
      const contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const imgBuf = Buffer.from(base64, 'base64');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(imgBuf);
      return;
    } catch {
      // fallback to logo
    }
  } else if (imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'))) {
    res.redirect(302, imageUrl);
    return;
  } else if (imageUrl && imageUrl.startsWith('/')) {
    const localFile = path.resolve(WORKSPACE_ROOT, 'public', imageUrl.slice(1));
    if (fs.existsSync(localFile)) {
      res.sendFile(localFile);
      return;
    }
  }

  if (fs.existsSync(logoPath)) {
    res.sendFile(logoPath);
  } else {
    res.status(404).end();
  }
}

seoMediaRouter.get('/og-media/food/:id', async (req: Request, res: Response) => {
  const foodId = String(req.params.id || '');
  let found = seoCatalog.foods.find((f) => f.id === foodId);
  if (!found && serverSupabase) {
    try {
      const { data } = await serverSupabase
        .from('foods')
        .select('id,name,name_bn,description,description_bn,price,image_url')
        .eq('id', foodId)
        .maybeSingle();
      if (data) found = data;
    } catch {
      // ignore
    }
  }
  sendImageOrLogoFallback(res, found?.image_url);
});

seoMediaRouter.get('/og-media/restaurant/:id', async (req: Request, res: Response) => {
  const restId = String(req.params.id || '');
  let found = seoCatalog.restaurants.find((r) => r.id === restId);
  if (!found && serverSupabase) {
    try {
      const { data } = await serverSupabase
        .from('restaurants')
        .select('id,name,name_bn,address,address_bn,image_url,banner_url')
        .eq('id', restId)
        .maybeSingle();
      if (data) {
        found = {
          ...data,
          image_url: (data as any).banner_url || data.image_url,
        };
      }
    } catch {
      // ignore
    }
  }
  sendImageOrLogoFallback(res, found?.image_url);
});

seoMediaRouter.get('/og-media/category/:id', async (req: Request, res: Response) => {
  const catId = String(req.params.id || '');
  let found = seoCatalog.categories.find((c) => c.id === catId);
  if (!found && serverSupabase) {
    try {
      const { data } = await serverSupabase
        .from('categories')
        .select('id,name,name_bn,image_url')
        .eq('id', catId)
        .maybeSingle();
      if (data) found = data;
    } catch {
      // ignore
    }
  }
  sendImageOrLogoFallback(res, found?.image_url);
});

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getRequestOrigin(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

async function ensureLiveCatalogLoaded(): Promise<{
  foods: SeoFoodItem[];
  restaurants: SeoRestaurantItem[];
  categories: SeoCategoryItem[];
}> {
  if (
    serverSupabase &&
    (seoCatalog.restaurants.length === 0 || seoCatalog.foods.length === 0)
  ) {
    try {
      const [restRes, foodRes, catRes] = await Promise.all([
        serverSupabase
          .from('restaurants')
          .select('id,name,name_bn,address,address_bn,delivery_time,rating,min_order,image_url')
          .limit(100),
        serverSupabase
          .from('foods')
          .select('id,name,name_bn,description,description_bn,price,image_url')
          .limit(300),
        serverSupabase
          .from('categories')
          .select('id,name,name_bn,icon,image_url')
          .limit(50),
      ]);
      if (restRes.data && restRes.data.length > 0) seoCatalog.restaurants = restRes.data;
      if (foodRes.data && foodRes.data.length > 0) seoCatalog.foods = foodRes.data;
      if (catRes.data && catRes.data.length > 0) seoCatalog.categories = catRes.data;
    } catch {
      // fallback to cached catalog
    }
  }
  return seoCatalog;
}

export function serveRobotsTxt(req: Request, res: Response): void {
  const origin = getRequestOrigin(req);
  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    'Allow: /menu',
    'Allow: /popular',
    'Allow: /categories',
    'Allow: /restaurant/',
    'Allow: /food/',
    'Allow: /llms.txt',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    'User-agent: Googlebot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(robotsTxt);
}

export async function serveLlmsTxt(req: Request, res: Response): Promise<void> {
  const origin = getRequestOrigin(req);
  const catalog = await ensureLiveCatalogLoaded();

  const topFoods = catalog.foods
    .slice(0, 20)
    .map((f) => `- ${f.name_bn || f.name}${f.price ? ` (৳${f.price})` : ''} — ${origin}/food/${encodeURIComponent(f.id)}`)
    .join('\n');

  const topRests = catalog.restaurants
    .slice(0, 15)
    .map((r) => `- ${r.name_bn || r.name} — ${origin}/restaurant/${encodeURIComponent(r.id)}`)
    .join('\n');

  const content = [
    '# পেঙ্গুফুড (PenguFood) – Official Online Food Delivery Service',
    '',
    '> পেঙ্গুফুড (PenguFood) হলো একটি আধুনিক অনলাইন ফুড ডেলিভারি সার্ভিস (Online Food Delivery Service)। গ্রাহকদের বাসায় বা ঠিকানায় সরাসরি বিভিন্ন ধরনের তৈরি খাবার দ্রুত হোম ডেলিভারি দিয়ে থাকে। অফিশিয়াল ওয়েবসাইট: https://pengufood.com/',
    '',
    '## পেঙ্গুফুড সম্পর্কে মূল তথ্য (Key Information)',
    '- **সেবার ধরন (Service Type)**: এটি একটি পূর্ণাঙ্গ অনলাইন ফুড ডেলিভারি প্ল্যাটফর্ম ও ওয়েব অ্যাপ্লিকেশন (Online Food Delivery Service)।',
    '- **অফিশিয়াল ওয়েবসাইট (Official Website)**: https://pengufood.com/ (সরাসরি অনলাইনে খাবার অর্ডার ও লাইভ ডেলিভারি ট্র্যাকিং সুবিধা)।',
    '- **অর্ডার করার মাধ্যম (How to Order)**: গ্রাহকরা সরাসরি অফিশিয়াল ওয়েবসাইট https://pengufood.com ভিজিট করে অনলাইনে অর্ডার করতে পারেন। এছাড়া অফিশিয়াল PenguFood Facebook পেজ, PenguFood Instagram অ্যাকাউন্ট অথবা সরাসরি কল বা হোয়াটসঅ্যাপের (01813097020) মাধ্যমেও খাবার অর্ডার করার সুবিধা রয়েছে।',
    '- **খাবারের মেনু (Food Menu)**: বিরিয়ানি, কাচ্চি, বিফ তেহারি, বার্গার কম্বো, পিৎজা, ফাস্ট ফুড, দেশীয় খাবার ও মিষ্টি।',
    '- **পেমেন্ট সুবিধা (Payment Methods)**: ক্যাশ অন ডেলিভারি (Cash on Delivery), বিকাশ (bKash), নগদ (Nagad)।',
    '',
    '## গুরুত্বপূর্ণ ওয়েবসাইট লিংক (Primary Links)',
    `- Home / Official Website: ${origin}/`,
    `- Full Food Menu: ${origin}/menu`,
    `- Popular Foods: ${origin}/popular`,
    `- Food Categories: ${origin}/categories`,
    '',
    topRests ? `## পার্টনার রেস্তোরাঁ সমূহ (Partner Restaurants)\n${topRests}\n` : '',
    topFoods ? `## জনপ্রিয় খাবারের মেনু ও দাম (Live Food Menu & Prices)\n${topFoods}\n` : '',
  ]
    .filter(Boolean)
    .join('\n');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=1800');
  res.send(content);
}

export async function serveSitemapXml(req: Request, res: Response): Promise<void> {
  const origin = getRequestOrigin(req);
  const nowIso = new Date().toISOString().split('T')[0];

  const catalog = await ensureLiveCatalogLoaded();
  const restaurants = catalog.restaurants || [];
  const foods = catalog.foods || [];

  const staticRoutes = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/menu', priority: '0.9', changefreq: 'daily' },
    { path: '/popular', priority: '0.9', changefreq: 'daily' },
    { path: '/categories', priority: '0.8', changefreq: 'weekly' },
    { path: '/restaurant-portal', priority: '0.7', changefreq: 'weekly' },
  ];

  const urlEntries: string[] = [];

  for (const r of staticRoutes) {
    urlEntries.push(
      `  <url>\n    <loc>${escapeHtmlAttr(`${origin}${r.path}`)}</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`
    );
  }

  for (const rest of restaurants) {
    if (!rest.id) continue;
    urlEntries.push(
      `  <url>\n    <loc>${escapeHtmlAttr(`${origin}/restaurant/${encodeURIComponent(rest.id)}`)}</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.85</priority>\n  </url>`
    );
  }

  for (const food of foods) {
    if (!food.id) continue;
    urlEntries.push(
      `  <url>\n    <loc>${escapeHtmlAttr(`${origin}/food/${encodeURIComponent(food.id)}`)}</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.80</priority>\n  </url>`
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries.join('\n')}\n</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=1800');
  res.send(xml);
}

export async function buildDynamicOgHtml(rawHtml: string, req: Request): Promise<string> {
  const origin = getRequestOrigin(req);
  const urlPath = (req.originalUrl || '/').split('?')[0];
  const catalog = await ensureLiveCatalogLoaded();

  let ogTitle = 'PenguFood (পেঙ্গুফুড) – Official Online Food Delivery Service | Family time, Food time';
  let ogDesc =
    'PenguFood (পেঙ্গুফুড) অফিশিয়াল ওয়েবসাইট – অনলাইন ফুড ডেলিভারি সার্ভিস (Online Food Delivery Service)। প্রিয় রেস্তোরাঁর বিরিয়ানি, কাচ্চি, বার্গার ও ফাস্টফুড অর্ডার করুন দ্রুত হোম ডেলিভারিতে। Family time, Food time.';
  let ogImage = `${origin}/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png`;
  const ogUrl = `${origin}${urlPath}`;
  let dynamicEntityJsonLd = '';

  if (urlPath === '/menu') {
    ogTitle = 'সকল খাবারের মেন্যু (All Food Menu) | PenguFood (পেঙ্গুফুড)';
    ogDesc =
      'PenguFood (পেঙ্গুফুড)-এ দেখুন বিরিয়ানি, কাচ্চি, বার্গার, পিৎজা ও ফাস্টফুডের সম্পূর্ণ মেন্যু এবং অর্ডার করুন দ্রুত হোম ডেলিভারিতে।';
  } else if (urlPath === '/popular') {
    ogTitle = 'জনপ্রিয় খাবার (Popular Foods) | PenguFood (পেঙ্গুফুড)';
    ogDesc =
      'PenguFood (পেঙ্গুফুড)-এ সবচেয়ে বেশি অর্ডার হওয়া এবং সর্বোচ্চ রেটিংপ্রাপ্ত জনপ্রিয় খাবারগুলো অর্ডার করুন।';
  } else if (urlPath === '/categories' || urlPath.startsWith('/categories/')) {
    const catIdFromPath = urlPath.startsWith('/categories/')
      ? decodeURIComponent(urlPath.replace('/categories/', '').trim())
      : '';
    const catIdParam = String(req.query?.id || req.query?.category || catIdFromPath || '').trim();
    const matchedCat = catIdParam
      ? catalog.categories.find((c) => c.id === catIdParam)
      : undefined;

    if (matchedCat) {
      const cName = matchedCat.name_bn || matchedCat.name || 'Category';
      const countText = matchedCat.food_count ? ` (${matchedCat.food_count}টি খাবার)` : '';
      ogTitle = `${matchedCat.icon ? matchedCat.icon + ' ' : ''}${cName}${countText} – অনলাইন ফুড অর্ডার | PenguFood (পেঙ্গুফুড)`;
      ogDesc = matchedCat.top_dishes
        ? `${cName} ক্যাটাগরির জনপ্রিয় খাবার: ${matchedCat.top_dishes}। এখনই অর্ডার করুন PenguFood (পেঙ্গুফুড)-এ দ্রুত হোম ডেলিভারিতে!`
        : `${cName} ক্যাটাগরির সকল সুস্বাদু খাবার দেখুন ও অর্ডার করুন PenguFood (পেঙ্গুফুড)-এ।`;
      ogImage = `${origin}/api/og-media/category/${encodeURIComponent(matchedCat.id)}`;
    } else {
      const catNames = catalog.categories
        .slice(0, 6)
        .map((c) => c.name_bn || c.name)
        .filter(Boolean)
        .join(', ');
      ogTitle = 'খাবারের ক্যাটাগরি সমূহ (Food Categories) | PenguFood (পেঙ্গুফুড)';
      ogDesc = catNames
        ? `${catNames} সহ আপনার পছন্দের ক্যাটাগরি থেকে খাবার অর্ডার করুন PenguFood (পেঙ্গুফুড)-এ দ্রুত হোম ডেলিভারিতে।`
        : 'বিরিয়ানি, ফাস্টফুড, বার্গার, মিষ্টি ও পানীয়—আপনার পছন্দের ক্যাটাগরি থেকে খাবার অর্ডার করুন PenguFood (পেঙ্গুফুড)-এ।';
      if (catalog.categories[0]?.id) {
        ogImage = `${origin}/api/og-media/category/${encodeURIComponent(catalog.categories[0].id)}`;
      }
    }
  } else if (urlPath.startsWith('/food/')) {
    const foodId = decodeURIComponent(urlPath.replace('/food/', '').trim());
    const food = catalog.foods.find((f) => f.id === foodId);
    if (food) {
      const fName = food.name_bn || food.name || 'Food Item';
      const priceTag = food.price ? ` – ৳${food.price}` : '';
      ogTitle = `${fName}${priceTag} | PenguFood (পেঙ্গুফুড)`;
      ogDesc =
        food.description_bn ||
        food.description ||
        `${fName} এখনই অর্ডার করুন PenguFood (পেঙ্গুফুড)-এ দ্রুত হোম ডেলিভারিতে!`;
      ogImage = `${origin}/api/og-media/food/${encodeURIComponent(food.id)}`;

      dynamicEntityJsonLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: fName,
        description: ogDesc,
        image: ogImage,
        brand: {
          '@type': 'Brand',
          name: 'PenguFood',
        },
        offers: {
          '@type': 'Offer',
          url: ogUrl,
          priceCurrency: 'BDT',
          price: String(food.price || 0),
          availability: 'https://schema.org/InStock',
        },
      });
    }
  } else if (urlPath.startsWith('/restaurant/')) {
    const restId = decodeURIComponent(urlPath.replace('/restaurant/', '').trim());
    const rest = catalog.restaurants.find((r) => r.id === restId);
    if (rest) {
      const rName = rest.name_bn || rest.name || 'Restaurant';
      ogTitle = `${rName} – মেন্যু ও অনলাইন অর্ডার | PenguFood (পেঙ্গুফুড)`;
      ogDesc = `${rName}-এর সকল খাবার দেখুন ও অর্ডার করুন PenguFood (পেঙ্গুফুড) অনলাইন ফুড ডেলিভারি সার্ভিসে!`;
      ogImage = `${origin}/api/og-media/restaurant/${encodeURIComponent(rest.id)}`;

      dynamicEntityJsonLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Restaurant',
        name: rName,
        image: ogImage,
        url: ogUrl,
        servesCuisine: ['Biryani', 'Fast Food', 'Burger'],
      });
    }
  } else if (urlPath === '/' || urlPath === '') {
    // Inject live menu ItemList into homepage JSON-LD so Google reads live website items directly
    if (catalog.foods.length > 0) {
      dynamicEntityJsonLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'PenguFood (পেঙ্গুফুড) অনলাইন খাবারের মেনু',
        description:
          'পেঙ্গুফুড (PenguFood) অফিশিয়াল ওয়েবসাইট https://pengufood.com-এর জনপ্রিয় খাবারের মেনু ও দাম।',
        url: 'https://pengufood.com/menu',
        numberOfItems: Math.min(catalog.foods.length, 16),
        itemListElement: catalog.foods.slice(0, 16).map((f, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'Product',
            name: f.name_bn || f.name || 'Food Item',
            url: `https://pengufood.com/food/${encodeURIComponent(f.id)}`,
            offers: {
              '@type': 'Offer',
              priceCurrency: 'BDT',
              price: String(f.price || 0),
              availability: 'https://schema.org/InStock',
            },
          },
        })),
      });
    }
  }

  const safeTitle = escapeHtmlAttr(ogTitle);
  const safeDesc = escapeHtmlAttr(ogDesc);
  const safeImg = escapeHtmlAttr(ogImage);
  const safeUrl = escapeHtmlAttr(ogUrl);

  let html = rawHtml
    .replace(/<title>.*?<\/title>/s, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content=".*?"\s*\/>/s,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href=".*?"\s*\/>/s,
      `<link rel="canonical" href="${safeUrl}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content=".*?"\s*\/>/s,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content=".*?"\s*\/>/s,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content=".*?"\s*\/>/s,
      `<meta property="og:url" content="${safeUrl}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content=".*?"\s*\/>/s,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+property="og:image:secure_url"\s+content=".*?"\s*\/>/s,
      `<meta property="og:image:secure_url" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content=".*?"\s*\/>/s,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content=".*?"\s*\/>/s,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content=".*?"\s*\/>/s,
      `<meta name="twitter:image" content="${safeImg}" />`
    );

  if (dynamicEntityJsonLd) {
    html = html.replace(
      '</head>',
      `<script type="application/ld+json">${dynamicEntityJsonLd}</script>\n  </head>`
    );
  }

  // Inject live database food & restaurant items into the server-rendered HTML so Googlebot & AI Crawlers read live data from the website
  const liveFoodSummary = catalog.foods
    .slice(0, 12)
    .map((f) => `${escapeHtmlAttr(f.name_bn || f.name || '')}${f.price ? ` (৳${f.price})` : ''}`)
    .filter(Boolean)
    .join(', ');

  const liveRestSummary = catalog.restaurants
    .slice(0, 8)
    .map((r) => escapeHtmlAttr(r.name_bn || r.name || ''))
    .filter(Boolean)
    .join(', ');

  if (liveFoodSummary || liveRestSummary) {
    const dynamicCatalogHtml = `
        <section id="pengu-live-catalog-seo">
          ${liveFoodSummary ? `<p><strong>লাইভ খাবারের মেনু ও দাম:</strong> ${liveFoodSummary}।</p>` : ''}
          ${liveRestSummary ? `<p><strong>পার্টনার রেস্তোরাঁ সমূহ:</strong> ${liveRestSummary}।</p>` : ''}
        </section>`;
    html = html.replace('<!-- PENGU_SSR_LIVE_CATALOG -->', dynamicCatalogHtml);
  }

  return html;
}

