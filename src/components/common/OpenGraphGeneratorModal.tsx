import {
  Check,
  Copy,
  Download,
  Eye,
  Flame,
  Globe,
  Layers,
  MessageCircle,
  Palette,
  Phone,
  RefreshCw,
  Share2,
  Sparkles,
  Store as StoreIcon,
  Truck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';
import { Food, Restaurant } from '../../types';

interface OpenGraphGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRestaurantId?: string;
  initialFoodId?: string;
}

type ThemePreset = 'dark_luxe' | 'feast_orange' | 'midnight_emerald' | 'crimson_festive';

interface ThemeConfig {
  id: ThemePreset;
  name: string;
  nameBn: string;
  bgGradStart: string;
  bgGradMid: string;
  bgGradEnd: string;
  accent: string;
  accentSecondary: string;
  glowColor: string;
  textColor: string;
  cardBg: string;
  cardBorder: string;
}

const THEMES: Record<ThemePreset, ThemeConfig> = {
  dark_luxe: {
    id: 'dark_luxe',
    name: 'Pengu Dark Luxe',
    nameBn: 'ডার্ক লাক্স',
    bgGradStart: '#0B0F17',
    bgGradMid: '#131B2E',
    bgGradEnd: '#090D15',
    accent: '#FF6B1A',
    accentSecondary: '#FFA133',
    glowColor: 'rgba(255, 107, 26, 0.35)',
    textColor: '#FFFFFF',
    cardBg: '#1E293B',
    cardBorder: '#334155',
  },
  feast_orange: {
    id: 'feast_orange',
    name: 'Warm Feast Orange',
    nameBn: 'অরেঞ্জ ফিস্ট',
    bgGradStart: '#7C2D12',
    bgGradMid: '#C2410C',
    bgGradEnd: '#9A3412',
    accent: '#FFFFFF',
    accentSecondary: '#FEF08A',
    glowColor: 'rgba(254, 240, 138, 0.3)',
    textColor: '#FFFFFF',
    cardBg: 'rgba(255, 255, 255, 0.15)',
    cardBorder: 'rgba(255, 255, 255, 0.3)',
  },
  midnight_emerald: {
    id: 'midnight_emerald',
    name: 'Midnight Emerald',
    nameBn: 'এমারেল্ড গ্রিন',
    bgGradStart: '#022C22',
    bgGradMid: '#064E3B',
    bgGradEnd: '#022C22',
    accent: '#34D399',
    accentSecondary: '#FCD34D',
    glowColor: 'rgba(52, 211, 153, 0.3)',
    textColor: '#FFFFFF',
    cardBg: '#064E3B',
    cardBorder: '#047857',
  },
  crimson_festive: {
    id: 'crimson_festive',
    name: 'Festive Crimson',
    nameBn: 'ক্রিমসন ফেস্ট',
    bgGradStart: '#450A0A',
    bgGradMid: '#7F1D1D',
    bgGradEnd: '#300808',
    accent: '#F87171',
    accentSecondary: '#FDE047',
    glowColor: 'rgba(248, 113, 113, 0.3)',
    textColor: '#FFFFFF',
    cardBg: '#7F1D1D',
    cardBorder: '#991B1B',
  },
};

export const OpenGraphGeneratorModal: React.FC<OpenGraphGeneratorModalProps> = ({
  isOpen,
  onClose,
  initialRestaurantId,
  initialFoodId,
}) => {
  const { lang, t, formatPrice } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Data sources
  const restaurants = Store.getRestaurants().filter((r) => r.is_active);
  const foods = Store.getFoods().filter((f) => f.is_available);

  // Generator configuration states
  const [theme, setTheme] = useState<ThemePreset>('dark_luxe');
  const [headline, setHeadline] = useState('পেঙ্গুফুড মঠবাড়িয়া');
  const [headlineEn, setHeadlineEn] = useState('PenguFood – Family time, Food time');
  const [subtitle, setSubtitle] = useState('মঠবাড়িয়ার যেকোনো প্রান্তে দ্রুততম খাবার ডেলিভারি');
  const [badgeText, setBadgeText] = useState('Family time, Food time');
  const [hotline, setHotline] = useState('01813097020');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(initialRestaurantId || '');
  const [selectedFoodId, setSelectedFoodId] = useState<string>(initialFoodId || '');
  const [areaNotice, setAreaNotice] = useState('সদর বাজার • বন্দর রোড • হাসপাতাল মোড় • মিরুখালী');

  // Preview tab: 'canvas' | 'facebook' | 'whatsapp' | 'twitter'
  const [previewTab, setPreviewTab] = useState<'canvas' | 'facebook' | 'whatsapp' | 'twitter'>('canvas');
  const [copied, setCopied] = useState(false);
  const [generatedDataUrl, setGeneratedDataUrl] = useState<string>('');

  // Auto populate if restaurant selected
  useEffect(() => {
    if (selectedRestaurantId) {
      const rest = restaurants.find((r) => r.id === selectedRestaurantId);
      if (rest) {
        setHeadline(rest.name_bn);
        setHeadlineEn(rest.name);
        setSubtitle(`${rest.address_bn} থেকে গরম গরম খাবার হোম ডেলিভারি!`);
        setBadgeText('⭐ ' + rest.rating + ' রেটিং • ' + rest.delivery_time);
      }
    }
  }, [selectedRestaurantId]);

  // Auto populate if food selected
  useEffect(() => {
    if (selectedFoodId) {
      const food = foods.find((f) => f.id === selectedFoodId);
      if (food) {
        setHeadline(food.name_bn);
        setHeadlineEn(food.name);
        setSubtitle(`${food.price} টাকায় এখনই অর্ডার করুন মঠবাড়িয়ায়!`);
        setBadgeText('🔥 স্পেশাল খাবার • ৳' + food.price);
      }
    }
  }, [selectedFoodId]);

  // Draw 1200x630 High-Resolution Social Card onto HTML5 Canvas
  const drawCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 1200;
    const height = 630;
    canvas.width = width;
    canvas.height = height;

    const currentTheme = THEMES[theme];

    // 1. Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, currentTheme.bgGradStart);
    bgGrad.addColorStop(0.5, currentTheme.bgGradMid);
    bgGrad.addColorStop(1, currentTheme.bgGradEnd);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Radial Ambient Glow (Top Right)
    const glowTopRight = ctx.createRadialGradient(1000, 100, 20, 1000, 100, 500);
    glowTopRight.addColorStop(0, currentTheme.glowColor);
    glowTopRight.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowTopRight;
    ctx.fillRect(0, 0, width, height);

    // 3. Radial Ambient Glow (Bottom Left)
    const glowBottomLeft = ctx.createRadialGradient(250, 500, 20, 250, 500, 450);
    glowBottomLeft.addColorStop(0, 'rgba(255, 161, 51, 0.15)');
    glowBottomLeft.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowBottomLeft;
    ctx.fillRect(0, 0, width, height);

    // 4. Subtle Architectural Grid pattern
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 100; x < width; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 100; y < height; y += 150) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // 5. Left Side: Brand & Content
    // Badge Pill
    const badgeX = 80;
    const badgeY = 70;
    const badgeWidth = 320;
    const badgeHeight = 42;

    ctx.fillStyle = 'rgba(255, 107, 26, 0.18)';
    ctx.strokeStyle = '#FF6B1A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, 21);
    ctx.fill();
    ctx.stroke();

    // Badge Dot
    ctx.fillStyle = '#FF6B1A';
    ctx.beginPath();
    ctx.arc(badgeX + 22, badgeY + 21, 6, 0, Math.PI * 2);
    ctx.fill();

    // Badge Text
    ctx.fillStyle = '#FFA133';
    ctx.font = 'bold 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(badgeText.toUpperCase(), badgeX + 38, badgeY + 26);

    // PenguFood Logo Box + Text
    const logoY = 145;
    ctx.fillStyle = '#FF6B1A';
    ctx.beginPath();
    ctx.roundRect(badgeX, logoY, 60, 60, 18);
    ctx.fill();

    // Penguin Icon inside logo box
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(badgeX + 30, logoY + 25, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(badgeX + 30, logoY + 42, 16, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(badgeX + 26, logoY + 24, 2, 0, Math.PI * 2);
    ctx.arc(badgeX + 34, logoY + 24, 2, 0, Math.PI * 2);
    ctx.fill();

    // English Brand
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 48px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Pengu', badgeX + 76, logoY + 46);
    ctx.fillStyle = '#FF6B1A';
    ctx.fillText('Food', badgeX + 226, logoY + 46);

    // Bengali Main Headline
    ctx.fillStyle = currentTheme.textColor;
    ctx.font = 'bold 44px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText(headline, badgeX, 275);

    // Bengali Subtitle
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 24px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText(subtitle, badgeX, 325);

    // Features Pills
    const featY = 370;
    // Feature 1
    ctx.fillStyle = currentTheme.cardBg;
    ctx.strokeStyle = currentTheme.cardBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(badgeX, featY, 240, 52, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FF6B1A';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('⚡ 25–45 Mins Delivery', badgeX + 20, featY + 32);

    // Feature 2
    ctx.beginPath();
    ctx.roundRect(badgeX + 255, featY, 230, 52, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#10B981';
    ctx.fillText('✓ Cash on Delivery', badgeX + 275, featY + 32);

    // Hotline Bottom Bar
    const contactY = 460;
    ctx.fillStyle = 'rgba(255, 107, 26, 0.12)';
    ctx.strokeStyle = 'rgba(255, 107, 26, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(badgeX, contactY, 520, 64, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Hotline & WhatsApp:', badgeX + 24, contactY + 38);

    ctx.fillStyle = '#FFA133';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.fillText(hotline, badgeX + 200, contactY + 40);

    ctx.fillStyle = '#64748B';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('| Mathbaria, BD', badgeX + 390, contactY + 38);

    // 6. Right Side: Card Display Mockup
    const rightCardX = 690;
    const rightCardY = 75;
    const rightCardW = 430;
    const rightCardH = 480;

    // Outer Shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 16;

    ctx.fillStyle = currentTheme.cardBg;
    ctx.strokeStyle = currentTheme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rightCardX, rightCardY, rightCardW, rightCardH, 28);
    ctx.fill();
    ctx.stroke();

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Header inside right card
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.roundRect(rightCardX, rightCardY, rightCardW, 85, [28, 28, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#FF6B1A';
    ctx.beginPath();
    ctx.arc(rightCardX + 38, rightCardY + 42, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('✓', rightCardX + 32, rightCardY + 48);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 18px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('মঠবাড়িয়া অনলাইন ফুড হাব', rightCardX + 68, rightCardY + 38);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '13px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText(areaNotice, rightCardX + 68, rightCardY + 62);

    // Food Showcase Items inside card
    const item1Y = rightCardY + 110;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.strokeStyle = currentTheme.cardBorder;
    ctx.beginPath();
    ctx.roundRect(rightCardX + 24, item1Y, rightCardW - 48, 100, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 107, 26, 0.2)';
    ctx.beginPath();
    ctx.roundRect(rightCardX + 38, item1Y + 15, 70, 70, 14);
    ctx.fill();

    ctx.font = '32px system-ui';
    ctx.fillText('🍗', rightCardX + 56, item1Y + 60);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('চিকেন দম বিরিয়ানি', rightCardX + 124, item1Y + 42);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '13px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('ধানসিঁড়ি রেস্তোরাঁ ও বিরিয়ানি হাউজ', rightCardX + 124, item1Y + 65);

    ctx.fillStyle = '#FFA133';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText('৳ ১৮০', rightCardX + 124, item1Y + 92);

    // Food Item 2
    const item2Y = rightCardY + 225;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.strokeStyle = currentTheme.cardBorder;
    ctx.beginPath();
    ctx.roundRect(rightCardX + 24, item2Y, rightCardW - 48, 100, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
    ctx.beginPath();
    ctx.roundRect(rightCardX + 38, item2Y + 15, 70, 70, 14);
    ctx.fill();

    ctx.font = '32px system-ui';
    ctx.fillText('🍔', rightCardX + 56, item2Y + 60);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('বিফ চিজি স্পেশাল বার্গার', rightCardX + 124, item2Y + 42);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '13px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('ক্যাফে ড্রিম অ্যান্ড ফাস্টফুড', rightCardX + 124, item2Y + 65);

    ctx.fillStyle = '#FFA133';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText('৳ ১৬০', rightCardX + 124, item2Y + 92);

    // Live Dispatcher Tracking Footer
    const trackY = rightCardY + 340;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.8)';
    ctx.strokeStyle = currentTheme.cardBorder;
    ctx.beginPath();
    ctx.roundRect(rightCardX + 24, trackY, rightCardW - 48, 115, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 14px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('লাইভ ডেলিভারি ট্র্যাকিং', rightCardX + 44, trackY + 30);

    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('● On The Way (১৫ মিনিট)', rightCardX + 245, trackY + 30);

    // Progress Bar
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(rightCardX + 44, trackY + 48, 290, 6, 3);
    ctx.fill();

    ctx.fillStyle = '#FF6B1A';
    ctx.beginPath();
    ctx.roundRect(rightCardX + 44, trackY + 48, 210, 6, 3);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(rightCardX + 254, trackY + 51, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF6B1A';
    ctx.beginPath();
    ctx.arc(rightCardX + 254, trackY + 51, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '12px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('মঠবাড়িয়া সদর বাজার → আপনার ঠিকানা', rightCardX + 44, trackY + 80);

    ctx.fillStyle = '#64748B';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('Hotline: 01813097020 | ক্যাশ অন ডেলিভারি', rightCardX + 44, trackY + 98);

    // Save Data URL
    try {
      setGeneratedDataUrl(canvas.toDataURL('image/png'));
    } catch {
      // ignore
    }
  };

  // Re-draw whenever inputs change
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        drawCard();
      }, 50);
    }
  }, [isOpen, theme, headline, subtitle, badgeText, hotline, areaNotice]);

  // Download High-Res 1200x630 PNG
  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `pengufood-og-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Copy Image to Clipboard
  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': blob,
          }),
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } catch {
      // Fallback: copy link
      navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Mobile Native Web Share
  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (navigator.share) {
      try {
        if (canvas) {
          canvas.toBlob(async (blob) => {
            if (blob) {
              const file = new File([blob], 'pengufood-share.png', { type: 'image/png' });
              await navigator.share({
                title: headlineEn,
                text: `${headline} - ${subtitle}. Hotline: ${hotline}`,
                url: window.location.origin,
                files: [file],
              });
              return;
            }
          });
        }
      } catch {
        // Fallback share text
        navigator.share({
          title: headlineEn,
          text: `${headline} - ${subtitle}. Hotline: ${hotline}`,
          url: window.location.origin,
        });
      }
    } else {
      handleCopyImage();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-5xl w-full p-5 sm:p-8 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shadow-xs">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                Dynamic Open Graph & Social Card Generator
              </h2>
              <p className="text-xs text-slate-500">
                মঠবাড়িয়ার জন্য ফেসবুক, হোয়াটসঅ্যাপ ও এক্স/টুইটার শেয়ারিং কার্ড জেনারেটর
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Preview Tabs: Canvas / Facebook / WhatsApp / Twitter */}
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2 overflow-x-auto text-xs font-bold">
          <button
            type="button"
            onClick={() => setPreviewTab('canvas')}
            className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'canvas'
                ? 'bg-[#FF6B1A] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>1200×630 Canvas Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewTab('facebook')}
            className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'facebook'
                ? 'bg-[#1877F2] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Facebook Share Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewTab('whatsapp')}
            className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'whatsapp'
                ? 'bg-[#25D366] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setPreviewTab('twitter')}
            className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'twitter'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Twitter/X Card</span>
          </button>
        </div>

        {/* Visual Preview Screen */}
        <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex items-center justify-center min-h-[220px]">
          {previewTab === 'canvas' && (
            <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700 shadow-2xl">
              <canvas
                ref={canvasRef}
                className="w-full h-auto block aspect-[1200/630] object-cover"
              />
            </div>
          )}

          {/* Facebook Simulation Preview */}
          {previewTab === 'facebook' && (
            <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl overflow-hidden border border-slate-300 text-left font-sans text-xs">
              <div className="p-3.5 flex items-center gap-2.5 border-b border-slate-100">
                <div className="w-9 h-9 rounded-full bg-[#FF6B1A] flex items-center justify-center text-white font-bold">
                  P
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">PenguFood Mathbaria</h4>
                  <p className="text-[11px] text-slate-400">Just now • 🌐 Public</p>
                </div>
              </div>
              <p className="px-3.5 py-2 text-slate-800 text-xs">
                মঠবাড়িয়ায় ঘরে বসেই গরম গরম খাবার অর্ডার করুন! ক্যাশ অন ডেলিভারি ও দ্রুততম ডেলিভারি 🛵📞 {hotline}
              </p>
              <div className="border-t border-b border-slate-200">
                {generatedDataUrl ? (
                  <img src={generatedDataUrl} alt="Preview" className="w-full aspect-[1200/630] object-cover" />
                ) : (
                  <div className="w-full aspect-[1200/630] bg-slate-900 flex items-center justify-center text-slate-400">
                    Generating Card...
                  </div>
                )}
              </div>
              <div className="p-3 bg-slate-50 border-t border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  PENGUFOOD.MATHBARIA
                </span>
                <h5 className="font-bold text-slate-900 text-sm truncate mt-0.5">{headline}</h5>
                <p className="text-slate-500 text-xs line-clamp-1 mt-0.5">{subtitle}</p>
              </div>
            </div>
          )}

          {/* WhatsApp Simulation Preview */}
          {previewTab === 'whatsapp' && (
            <div className="w-full max-w-md bg-[#0C151D] p-4 rounded-2xl shadow-2xl">
              <div className="bg-[#1F2C34] rounded-2xl overflow-hidden max-w-sm ml-auto border border-slate-700/80 shadow-lg text-white text-xs">
                {generatedDataUrl && (
                  <img src={generatedDataUrl} alt="Preview" className="w-full aspect-[1200/630] object-cover" />
                )}
                <div className="p-3 bg-[#1F2C34] space-y-1">
                  <h5 className="font-bold text-slate-100 text-sm leading-tight">{headline}</h5>
                  <p className="text-slate-400 text-xs line-clamp-2">{subtitle}</p>
                  <p className="text-[10px] text-emerald-400 font-mono mt-1">
                    https://pengufood-mathbaria.web.app
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Twitter / X Summary Large Image Card Preview */}
          {previewTab === 'twitter' && (
            <div className="w-full max-w-md bg-black p-4 rounded-2xl border border-neutral-800 text-white font-sans text-xs">
              <div className="rounded-2xl border border-neutral-800 overflow-hidden bg-neutral-900/90 shadow-xl">
                {generatedDataUrl && (
                  <img src={generatedDataUrl} alt="Preview" className="w-full aspect-[1200/630] object-cover" />
                )}
                <div className="p-3.5 space-y-1">
                  <span className="text-[11px] text-neutral-500">pengufood-mathbaria.web.app</span>
                  <h5 className="font-bold text-neutral-100 text-sm truncate">{headline}</h5>
                  <p className="text-neutral-400 text-xs line-clamp-1">{subtitle}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Controls & Customization Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          {/* Theme Preset Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>কালার থিম সিলেক্ট করুন / Theme Preset</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(THEMES) as ThemePreset[]).map((tKey) => {
                const tItem = THEMES[tKey];
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => setTheme(tKey)}
                    className={`p-2 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                      theme === tKey
                        ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A] shadow-xs'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: tItem.accent }}
                      />
                      <span>{tItem.nameBn}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Restaurant Picker */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>নির্দিষ্ট রেস্তোরাঁ দিয়ে কার্ড তৈরি (ঐচ্ছিক)</span>
            </label>
            <select
              value={selectedRestaurantId}
              onChange={(e) => {
                setSelectedRestaurantId(e.target.value);
                setSelectedFoodId('');
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A] cursor-pointer"
            >
              <option value="">সাধারণ ব্র্যান্ড কার্ড (PenguFood General)</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name_bn} ({r.name})
                </option>
              ))}
            </select>
          </div>

          {/* Quick Food Picker */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <UtensilsCrossed className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>জনপ্রিয় খাবার দিয়ে কার্ড তৈরি (ঐচ্ছিক)</span>
            </label>
            <select
              value={selectedFoodId}
              onChange={(e) => setSelectedFoodId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A] cursor-pointer"
            >
              <option value="">খাবার সিলেক্ট করুন (ঐচ্ছিক)</option>
              {foods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name_bn} - ৳{f.price}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Headline */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              প্রধান শিরোনাম / Main Bengali Headline
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          {/* Custom Subtitle */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              সাবটাইটেল / Subtitle & Offer Message
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          {/* Badge Tag */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              হাইলাইট ব্যাজ / Highlight Badge Tag
            </label>
            <input
              type="text"
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 font-medium">
            Dimensions: <strong className="text-slate-800 font-mono">1200 × 630 px</strong> (Optimal Facebook, WhatsApp & Twitter standard)
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyImage}
              className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Image</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#FF6B1A]" />
              <span>Share Directly</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download 1200×630 PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
