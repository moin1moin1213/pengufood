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
import React, { useState } from 'react';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Buttons: Share, Favorite & Close */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className={`h-9 px-3 rounded-full flex items-center gap-1.5 shadow-md transition-all cursor-pointer text-xs font-bold ${
              copiedShare
                ? 'bg-emerald-600 text-white'
                : 'bg-white/95 hover:bg-white text-slate-700 hover:text-[#FF6B1A]'
            }`}
            title={lang === 'bn' ? 'খাবারটি শেয়ার করুন' : 'Share this food'}
            aria-label="Share food"
          >
            {copiedShare ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'লিংক কপি হয়েছে' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>{lang === 'bn' ? 'শেয়ার' : 'Share'}</span>
              </>
            )}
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
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Food Image Gallery (Up to 4 Images) */}
        <div className="relative h-60 sm:h-68 w-full bg-slate-100 shrink-0 select-none">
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
            <span className="absolute top-4 left-4 text-xs font-semibold text-white bg-[#FF6B1A] px-2.5 py-1 rounded shadow-sm">
              {t('food.popular')}
            </span>
          )}

          {/* Prev/Next Navigation & Thumbnails when multiple images exist */}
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

              {/* Thumbnail strip at bottom of image */}
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/55 backdrop-blur-xs">
                {galleryImages.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    className={`relative w-10 h-10 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                      idx === safeIndex
                        ? 'border-[#FF6B1A] scale-105 shadow-sm'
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

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div>
            {restaurant && (
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-orange-100/80 text-[#FF6B1A] flex items-center justify-center shrink-0">
                    <StoreIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-slate-900 leading-tight truncate">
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

                {food.preparation_time && (
                  <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1 shrink-0 font-mono">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {food.preparation_time}
                  </span>
                )}
              </div>
            )}

            <div className="flex items-start justify-between gap-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#202124]">{displayName}</h2>
              <span className="flex items-center gap-1 text-xs font-bold text-slate-700 bg-amber-50 px-2 py-0.5 rounded shrink-0">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{restaurant?.rating || 4.8}</span>
              </span>
            </div>

            <div className="mt-1 text-xl font-extrabold text-[#FF6B1A] font-mono tabular-nums">
              {formatPrice(food.price)}
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{displayDesc}</p>

          {/* Portion / Quantity Selection (১ জন / ২ জন / ৪ জন) */}
          <div className="space-y-2 pt-1">
            <label className="block text-xs font-bold text-slate-800">
              {lang === 'bn' ? 'পরিমাণ নির্বাচন করুন:' : 'Select Portion / Quantity:'}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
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
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#FF6B1A] bg-orange-50/80 text-[#FF6B1A] shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? opt.labelBn : opt.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Special Instructions Input (বিশেষ নির্দেশনা) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800">
              {lang === 'bn'
                ? 'বিশেষ নির্দেশনা (ঐচ্ছিক):'
                : 'Special Instructions (Optional):'}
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
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          {currentCartQty > 0 && (
            <div className="p-2.5 rounded-lg bg-orange-50 border border-orange-100 text-xs text-orange-800">
              {lang === 'bn'
                ? `ইতিমধ্যে কার্টে ${currentCartQty} টি যোগ করা হয়েছে`
                : `Currently ${currentCartQty} in your cart`}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-4">
          {/* Quantity Stepper */}
          <div className="flex items-center gap-2 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-xs">
            <button
              onClick={() => setQuantity(Math.max(1, quantity - 1))}
              className="w-7 h-7 rounded text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Decrease"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-base font-bold font-mono min-w-6 text-center">{quantity}</span>
            <button
              onClick={() => setQuantity(quantity + 1)}
              className="w-7 h-7 rounded text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Increase"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Add to Cart Button */}
          <button
            onClick={handleAdd}
            disabled={!food.is_available || justAdded}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer ${
              justAdded
                ? 'bg-emerald-600 text-white'
                : food.is_available
                ? 'bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-98 text-white'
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
                <span>Add to Cart • </span>
                <span className="font-mono tabular-nums">
                  {formatPrice(food.price * quantity)}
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
