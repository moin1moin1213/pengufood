import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { serverSupabase } from '../config/supabaseServer';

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
  image_url?: string;
}

let seoCatalog: { foods: SeoFoodItem[]; restaurants: SeoRestaurantItem[] } = (() => {
  try {
    if (fs.existsSync(SEO_CACHE_FILE)) {
      return JSON.parse(fs.readFileSync(SEO_CACHE_FILE, 'utf-8'));
    }
  } catch {
    // ignore
  }
  return { foods: [], restaurants: [] };
})();

seoMediaRouter.post('/seo-sync', (req: Request, res: Response) => {
  const foods = Array.isArray(req.body?.foods) ? req.body.foods : [];
  const restaurants = Array.isArray(req.body?.restaurants) ? req.body.restaurants : [];
  seoCatalog = { foods, restaurants };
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
        .select('id,name,name_bn,address,address_bn,image_url')
        .eq('id', restId)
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

export async function buildDynamicOgHtml(rawHtml: string, req: Request): Promise<string> {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const origin = `${proto}://${host}`;
  const urlPath = (req.originalUrl || '/').split('?')[0];

  let ogTitle = 'PenguFood – Family time, Food time';
  let ogDesc =
    'Family time, Food time – Order your favorite delicious food online with fast doorstep delivery.';
  let ogImage = `${origin}/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png`;
  const ogUrl = `${origin}${urlPath}`;

  if (urlPath.startsWith('/food/')) {
    const foodId = decodeURIComponent(urlPath.replace('/food/', '').trim());
    let food = seoCatalog.foods.find((f) => f.id === foodId);
    if (!food && serverSupabase) {
      try {
        const { data } = await serverSupabase
          .from('foods')
          .select('id,name,name_bn,description,description_bn,price,image_url')
          .eq('id', foodId)
          .maybeSingle();
        if (data) food = data;
      } catch {
        // ignore
      }
    }
    if (food) {
      const fName = food.name_bn || food.name || 'Food Item';
      const priceTag = food.price ? ` – ৳${food.price}` : '';
      ogTitle = `${fName}${priceTag} | PenguFood`;
      ogDesc =
        food.description_bn ||
        food.description ||
        `${fName} এখনই অর্ডার করুন PenguFood-এ!`;
      ogImage = `${origin}/api/og-media/food/${encodeURIComponent(food.id)}`;
    }
  } else if (urlPath.startsWith('/restaurant/')) {
    const restId = decodeURIComponent(urlPath.replace('/restaurant/', '').trim());
    let rest = seoCatalog.restaurants.find((r) => r.id === restId);
    if (!rest && serverSupabase) {
      try {
        const { data } = await serverSupabase
          .from('restaurants')
          .select('id,name,name_bn,address,address_bn,image_url')
          .eq('id', restId)
          .maybeSingle();
        if (data) rest = data;
      } catch {
        // ignore
      }
    }
    if (rest) {
      const rName = rest.name_bn || rest.name || 'Restaurant';
      ogTitle = `${rName} | PenguFood`;
      ogDesc =
        rest.address_bn ||
        rest.address ||
        `${rName}-এর সকল খাবার দেখুন ও অর্ডার করুন PenguFood-এ!`;
      ogImage = `${origin}/api/og-media/restaurant/${encodeURIComponent(rest.id)}`;
    }
  }

  const safeTitle = escapeHtmlAttr(ogTitle);
  const safeDesc = escapeHtmlAttr(ogDesc);
  const safeImg = escapeHtmlAttr(ogImage);
  const safeUrl = escapeHtmlAttr(ogUrl);

  return rawHtml
    .replace(/<title>.*?<\/title>/s, `<title>${safeTitle}</title>`)
    .replace(
      /<meta property="og:title" content=".*?" \/>/,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content=".*?"\s*\/>/s,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta property="og:url" content=".*?" \/>/,
      `<meta property="og:url" content="${safeUrl}" />`
    )
    .replace(
      /<meta property="og:image" content=".*?" \/>/,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta property="og:image:secure_url" content=".*?" \/>/,
      `<meta property="og:image:secure_url" content="${safeImg}" />`
    )
    .replace(
      /<meta name="twitter:title" content=".*?" \/>/,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta name="twitter:image" content=".*?" \/>/,
      `<meta name="twitter:image" content="${safeImg}" />`
    );
}
