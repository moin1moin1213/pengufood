import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  Minus,
  Plus,
  Share2,
  Star,
  Store as StoreIcon,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { shareFoodItem } from '../../services/share';
import { Store } from '../../services/store';
import { Food } from '../../types';

interface FoodModalProps {
  food: Food | null;
  onClose: () => void;
}

export const FoodModal: React.FC<FoodModalProps> = ({ food, onClose }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { addToCart, getItemQuantity } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [quantity, setQuantity] = useState(1);
  const [portionLabel, setPortionLabel] = useState('১ জন');
  const [specialNote, setSpecialNote] = useState('');
  const [justAdded, setJustAdded] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [failedIndices, setFailedIndices] = useState<Record<number, boolean>>({});
  const [copiedShare, setCopiedShare] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(false);

  useEffect(() => {
    setIsDescExpanded(false);
    setQuantity(1);
    setActiveImageIndex(0);
    setFailedIndices({});
  }, [food?.id]);

  if (!food) return null;

  const galleryImages = (
    Array.isArray(food.images) && food.images.length > 0
      ? food.images.filter(Boolean)
      : food.image_url
      ? [food.image_url]
      : []
  ).slice(0, 4);

  const safeIndex = activeImageIndex < galleryImages.length ? activeImageIndex : 0;
  const activeImageUrl = galleryImages[safeIndex] || '';

  const currentCartQty = getItemQuantity(food.id);
  const restaurant = Store.getRestaurantById(food.restaurant_id);
  const displayName = lang === 'bn' ? food.name_bn : food.name;
  const displayDesc = lang === 'bn' ? food.description_bn : food.description;

  const isFav = isFavorite(food.id);

  const effectiveDiscount =
    food.discount_percent && food.discount_percent > 0
      ? food.discount_percent
      : restaurant?.discount_percent && restaurant.discount_percent > 0
      ? restaurant.discount_percent
      : 0;

  const basePrice =
    food.original_price && food.original_price > food.price
      ? food.original_price
      : effectiveDiscount > 0 && !food.original_price
      ? Math.round(food.price / (1 - effectiveDiscount / 100))
      : food.price;

  const displayPrice =
    effectiveDiscount > 0 && basePrice > food.price
      ? food.price
      : effectiveDiscount > 0
      ? Math.max(1, Math.round((basePrice * (100 - effectiveDiscount)) / 100))
      : food.price;

  const originalPrice =
    effectiveDiscount > 0 && basePrice > displayPrice ? basePrice : food.original_price || 0;

  const handleShare = async () => {
    const res = await shareFoodItem(food, lang);
    if (res === 'copied' || res === 'shared') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  const handleSelectPortion = (qty: number, label: string) => {
    setQuantity(qty);
    setPortionLabel(label);
  };

  const handleAdd = () => {
    addToCart(food, quantity, portionLabel, specialNote.trim() || undefined);
    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
      onClose();
    }, 650);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        className="relative w-full sm:max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Food Image Gallery Hero (Screen #8) */}
        <div className="relative h-64 sm:h-72 w-full bg-slate-100 shrink-0 select-none">
          {/* Top Floating Circular Controls */}
          <div className="absolute top-3.5 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                className={`w-9 h-9 rounded-full flex items-center justify-center shadow-md transition-all cursor-pointer ${
                  copiedShare
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/90 hover:bg-white text-slate-700 hover:text-[#FF6B1A]'
                }`}
                title={lang === 'bn' ? 'খাবারটি শেয়ার করুন' : 'Share this food'}
                aria-label="Share food"
              >
                {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => toggleFavorite(food.id)}
                className={`w-9 h-9 rounded-full flex items-center justify-center shadow-md transition-all cursor-pointer ${
                  isFav
                    ? 'bg-white text-rose-500 scale-105'
                    : 'bg-white/90 hover:bg-white text-slate-700 hover:text-rose-500'
                }`}
                title={isFav ? 'পছন্দের তালিকা থেকে সরান' : 'পছন্দের তালিকায় রাখুন'}
                aria-label="Toggle favorite"
              >
                <Heart
                  className={`w-4 h-4 transition-transform ${
                    isFav ? 'fill-rose-500 text-rose-500 scale-110' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-[#FF6B1A] hover:bg-[#e55a0d] text-white shadow-md flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>

          {!failedIndices[safeIndex] && activeImageUrl ? (
            <img
              src={activeImageUrl}
              alt={`${displayName} - ${safeIndex + 1}`}
              referrerPolicy="no-referrer"
              onError={() => setFailedIndices((prev) => ({ ...prev, [safeIndex]: true }))}
              className="w-full h-full object-cover transition-all duration-300"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100 text-[#FF6B1A]">
              <Utensils className="w-12 h-12 mb-2 opacity-80" />
              <span className="text-sm font-semibold text-slate-800">{displayName}</span>
            </div>
          )}

          {food.is_popular && (
            <span className="absolute bottom-8 left-4 text-[11px] font-bold text-white bg-[#FF6B1A] px-3 py-1 rounded-full shadow-sm">
              {t('food.popular')}
            </span>
          )}

          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveImageIndex(
                    (safeIndex - 1 + galleryImages.length) % galleryImages.length
                  )
                }
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveImageIndex((safeIndex + 1) % galleryImages.length)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
                aria-label="Next image"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className="absolute bottom-8 right-3 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/50 backdrop-blur-xs">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`relative w-7 h-7 rounded-full overflow-hidden border-2 transition-all cursor-pointer ${
                      idx === safeIndex
                        ? 'border-[#FF6B1A] scale-110'
                        : 'border-white/50 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${displayName} thumb ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Overlapping Rounded-Top Content Sheet (Screen #8) */}
        <div className="relative z-10 -mt-5 bg-white rounded-t-[28px] p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#202124] leading-snug">
              {displayName}
            </h2>

            <div className="mt-1 flex items-center gap-3 text-xs font-bold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-[#FF6B1A] text-[#FF6B1A]" />
                <span className="text-slate-800">{restaurant?.rating || 4.7}</span>
                <span className="text-slate-400 font-medium">
                  ({restaurant?.review_count || '1.2k+'})
                </span>
              </span>
              {food.preparation_time && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>{food.preparation_time}</span>
                </span>
              )}
            </div>

            <div className="mt-2.5 flex items-center flex-wrap gap-2.5">
              <span className="text-2xl font-black text-[#FF6B1A] font-mono tabular-nums">
                {formatPrice(displayPrice)}
              </span>
              {originalPrice > displayPrice && (
                <span className="text-sm font-bold text-slate-400 line-through font-mono tabular-nums">
                  {formatPrice(originalPrice)}
                </span>
              )}
              {effectiveDiscount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-xs font-black font-mono">
                  {effectiveDiscount}% OFF
                </span>
              )}
            </div>
          </div>

          <div className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {displayDesc && displayDesc.length > 85 && !isDescExpanded ? (
              <p>
                {displayDesc.slice(0, 85).trimEnd()}...{' '}
                <button
                  type="button"
                  onClick={() => setIsDescExpanded(true)}
                  className="font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'আরও দেখুন' : 'more'}
                </button>
              </p>
            ) : (
              <p>
                {displayDesc}
                {displayDesc && displayDesc.length > 85 && (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={() => setIsDescExpanded(false)}
                      className="font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'সংক্ষেপে' : 'less'}
                    </button>
                  </>
                )}
              </p>
            )}
          </div>

          {restaurant && (
            <div className="p-3 bg-[#FAFAFC] rounded-2xl flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                <StoreIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-extrabold text-slate-900 truncate">
                  {lang === 'bn' ? restaurant.name_bn : restaurant.name}
                </h4>
                <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {lang === 'bn' ? restaurant.address_bn : restaurant.address}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Portion / Quantity Selection */}
          <div className="space-y-2 pt-1">
            <label className="block text-xs font-extrabold text-slate-800">
              {lang === 'bn' ? 'পরিমাণ নির্বাচন করুন' : 'Select Portion'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { qty: 1, labelBn: '১ জন', labelEn: '1 Person' },
                { qty: 2, labelBn: '২ জন', labelEn: '2 Persons' },
                { qty: 4, labelBn: '৪ জন (ফ্যামিলি)', labelEn: '4 Persons' },
              ].map((opt) => {
                const isSelected = quantity === opt.qty;
                return (
                  <button
                    key={opt.qty}
                    type="button"
                    onClick={() =>
                      handleSelectPortion(opt.qty, lang === 'bn' ? opt.labelBn : opt.labelEn)
                    }
                    className={`py-2 px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFF0E6] text-[#FF6B1A] ring-1.5 ring-[#FF6B1A]'
                        : 'bg-[#FAFAFC] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? opt.labelBn : opt.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Special Instructions Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800">
              {lang === 'bn'
                ? 'বিশেষ নির্দেশনা (ঐচ্ছিক)'
                : 'Special Instructions (Optional)'}
            </label>
            <input
              type="text"
              value={specialNote}
              onChange={(e) => setSpecialNote(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: কম ঝাল, বেশি আলু, গরম পরিবেশন...'
                  : 'e.g. Less spicy, extra sauce...'
              }
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAFAFC] text-xs text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
            />
          </div>

          {currentCartQty > 0 && (
            <div className="px-3.5 py-2 rounded-2xl bg-[#FFF0E6] text-xs font-bold text-[#FF6B1A]">
              {lang === 'bn'
                ? `ইতিমধ্যে কার্টে ${currentCartQty} টি যোগ করা হয়েছে`
                : `Currently ${currentCartQty} in your cart`}
            </div>
          )}
        </div>

        {/* Bottom Action Bar (Screen #8) */}
        <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 bg-[#FAFAFC] px-2.5 py-1.5 rounded-full">
            <button
              type="button"
              onClick={() => setQuantity(Math.max(1, quantity - 1))}
              className="w-7 h-7 rounded-full bg-white text-slate-700 hover:text-[#FF6B1A] flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
              aria-label="Decrease"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-sm font-extrabold font-mono min-w-5 text-center text-[#202124]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity(quantity + 1)}
              className="w-7 h-7 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
              aria-label="Increase"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAdd}
            disabled={!food.is_available || justAdded}
            className={`flex-1 py-3.5 px-5 rounded-full text-sm font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              justAdded
                ? 'bg-emerald-600 text-white'
                : food.is_available
                ? 'bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-98 text-white shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)]'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>{t('food.added')}</span>
              </>
            ) : food.is_available ? (
              <>
                <span>{lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}</span>
                <span className="font-mono tabular-nums opacity-95">
                  · {formatPrice(food.price * quantity)}
                </span>
              </>
            ) : (
              <span>{t('food.out_of_stock')}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
