import { Check, Copy, Download, Printer, Sliders, X } from 'lucide-react';
import React, { useState } from 'react';
import { Order, Restaurant } from '../../types';
import { generatePosPlainText, printPosReceipt } from '../../utils/posPrint';

interface PosReceiptModalProps {
  order: Order | null;
  restaurant?: Restaurant | null;
  onClose: () => void;
}

export const PosReceiptModal: React.FC<PosReceiptModalProps> = ({
  order,
  restaurant,
  onClose,
}) => {
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>('80mm');
  const [copied, setCopied] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  if (!order) return null;

  const restName =
    restaurant?.name_bn ||
    restaurant?.name ||
    order.restaurant_name ||
    order.items[0]?.restaurant_name ||
    'PenguFood Restaurant';

  const orderDate = new Date(order.created_at).toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const orderTime = new Date(order.created_at).toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const handlePrint = async () => {
    setIsPrinting(true);
    await printPosReceipt(order, restaurant, { paperWidth });
    setTimeout(() => setIsPrinting(false), 800);
  };

  const handleCopy = () => {
    const text = generatePosPlainText(order, restaurant);
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const itemsSubtotal = order.items.reduce(
    (acc, it) => acc + it.unit_price * it.quantity,
    0
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl border border-slate-700 flex flex-col max-h-[92vh] overflow-hidden text-white">
        {/* Modal Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF6B1A]/20 border border-[#FF6B1A]/40 flex items-center justify-center text-[#FF6B1A]">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base leading-tight">
                POS থার্মাল রসিদ (Print Slip)
              </h3>
              <p className="text-xs text-slate-400">
                অর্ডার #{order.order_code || order.id.slice(-6).toUpperCase()}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Paper Size Selector */}
        <div className="px-4 py-2.5 bg-slate-800/60 border-b border-slate-700/60 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#FF6B1A]" />
            পেপার সাইজ:
          </span>
          <div className="flex items-center gap-1.5 bg-slate-900/80 p-0.5 rounded-xl border border-slate-700">
            <button
              type="button"
              onClick={() => setPaperWidth('80mm')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                paperWidth === '80mm'
                  ? 'bg-[#FF6B1A] text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              80mm (Standard)
            </button>
            <button
              type="button"
              onClick={() => setPaperWidth('58mm')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                paperWidth === '58mm'
                  ? 'bg-[#FF6B1A] text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              58mm (Mini)
            </button>
          </div>
        </div>

        {/* Realistic Thermal Receipt Scroll View */}
        <div className="flex-1 overflow-y-auto p-4 flex justify-center bg-slate-950/80">
          <div
            style={{ width: paperWidth === '58mm' ? '230px' : '290px' }}
            className="bg-white text-black p-4 font-mono text-xs shadow-xl rounded-t-sm transition-all border-t-4 border-dashed border-slate-300 select-text leading-tight"
          >
            {/* Brand Header */}
            <div className="text-center space-y-0.5">
              <p className="text-[10px] tracking-widest font-black uppercase text-slate-600">
                *** PENGUFOOD PARTNER ***
              </p>
              <h4 className="text-sm font-black tracking-tight">{restName}</h4>
              {restaurant?.address && (
                <p className="text-[10px] text-slate-700">{restaurant.address}</p>
              )}
              {(restaurant?.account_phone || restaurant?.alternative_phone) && (
                <p className="text-[10px] text-slate-700">
                  মোবাইল: {restaurant.account_phone || restaurant.alternative_phone}
                </p>
              )}
            </div>

            {/* Token Badge */}
            <div className="my-2.5 py-1.5 border-2 border-black text-center">
              <p className="text-[9px] font-black uppercase tracking-wider">
                KITCHEN TOKEN / কিচেন টোকেন
              </p>
              <p className="text-xl font-black tracking-wide">
                #{order.order_code || order.id.slice(-6).toUpperCase()}
              </p>
              <p className="text-[9px] font-bold">হোম ডেলিভারি (HOME DELIVERY)</p>
            </div>

            {/* Timestamp & Meta */}
            <div className="text-[10px] space-y-0.5 text-slate-800">
              <p>তারিখ: {orderDate} • {orderTime}</p>
              <p>স্ট্যাটাস: {order.status.toUpperCase()}</p>
              {order.distance_km && <p>দূরত্ব: {order.distance_km} কিমি</p>}
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            {/* Customer Details */}
            <div className="text-[11px] space-y-0.5">
              <p className="font-black">গ্রাহক: {order.customer_name}</p>
              <p>মোবাইল: <span className="font-black">{order.customer_phone}</span></p>
              <p className="text-[10px]">
                ঠিকানা: {order.delivery_area ? `${order.delivery_area}, ` : ''}{order.delivery_address}
              </p>
              {order.special_instructions && (
                <p className="text-[10px] font-sans italic bg-slate-100 p-1 mt-1 border border-slate-200">
                  নোট: &ldquo;{order.special_instructions}&rdquo;
                </p>
              )}
            </div>

            {order.assigned_rider_name && (
              <>
                <div className="my-1.5 border-t border-dashed border-black" />
                <div className="text-[10px]">
                  <span className="font-bold">রাইডার: </span>
                  {order.assigned_rider_name}
                  {order.assigned_rider_phone ? ` (${order.assigned_rider_phone})` : ''}
                </div>
              </>
            )}

            <div className="my-2 border-t-2 border-black" />

            {/* Items Table */}
            <div className="space-y-1.5">
              <div className="flex justify-between font-black text-[10px] pb-1 border-b border-black">
                <span>খাবার</span>
                <span>পরিমাণ</span>
                <span className="text-right">মূল্য</span>
              </div>

              {order.items.map((item, idx) => (
                <div key={idx} className="space-y-0.5 text-[11px]">
                  <div className="flex justify-between items-start gap-1">
                    <span className="font-bold flex-1">
                      {item.food_name_bn || item.food_name}
                    </span>
                    <span className="font-black px-1.5">{item.quantity}</span>
                    <span className="font-bold text-right shrink-0">
                      ৳{item.unit_price * item.quantity}
                    </span>
                  </div>
                  {item.portion_size && (
                    <p className="text-[9px] text-slate-600 pl-2">সাইজ: {item.portion_size}</p>
                  )}
                  {item.special_note && (
                    <p className="text-[9px] text-amber-900 pl-2 italic">
                      নোট: &ldquo;{item.special_note}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            {/* Financial Summary */}
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>সাবটোটাল:</span>
                <span className="font-bold">৳{itemsSubtotal}</span>
              </div>
              {order.delivery_charge !== undefined && (
                <div className="flex justify-between">
                  <span>ডেলিভারি চার্জ:</span>
                  <span>৳{order.delivery_charge}</span>
                </div>
              )}
              {order.discount_amount ? (
                <div className="flex justify-between">
                  <span>ডিসকাউন্ট:</span>
                  <span>-৳{order.discount_amount}</span>
                </div>
              ) : null}

              <div className="flex justify-between font-black text-sm pt-1.5 pb-1 border-t border-b border-dashed border-black">
                <span>মোট বিল:</span>
                <span>৳{order.total_amount}</span>
              </div>
              <div className="flex justify-between text-[10px] pt-0.5">
                <span>পেমেন্ট:</span>
                <span className="font-bold">
                  {order.payment_method === 'cod' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'অনলাইন পেইড'}
                </span>
              </div>
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            {/* Footer */}
            <div className="text-center text-[9px] space-y-0.5 pt-1 text-slate-700">
              <p className="font-bold">* খাবার দ্রুত ও গরম প্রস্তুত রাখুন *</p>
              <p>PenguFood Helpline: 01813097020</p>
              <p className="text-[8px] pt-1">*** THANK YOU ***</p>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400">কপি হয়েছে!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>টেক্সট কপি (Bluetooth)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={isPrinting}
            className="flex-1 px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>{isPrinting ? 'প্রিন্ট হচ্ছে...' : '১-ক্লিকে প্রিন্ট করুন (Print)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
