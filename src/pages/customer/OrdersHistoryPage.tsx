import { ArrowRight, Clock, Package, ShoppingBag } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Order } from '../../types';

interface OrdersHistoryPageProps {
  navigate: (route: string) => void;
}

export const OrdersHistoryPage: React.FC<OrdersHistoryPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice, getStatusText } = useLanguage();
  const { currentUser } = useAuth();
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());

  useEffect(() => {
    setOrders(Store.getOrders());
    const unsub = subscribeToStore(() => {
      setOrders(Store.getOrders());
    });
    return () => unsub();
  }, []);

  // Filter orders by phone or customer id if user is logged in, or show recent device orders
  const customerOrders = orders.filter((o) => {
    if (!currentUser) return true; // show all local device orders
    return (
      o.customer_id === currentUser.id ||
      o.customer_phone === currentUser.phone ||
      currentUser.role === 'admin'
    );
  });

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
              {t('order.history_title')}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'bn'
                ? 'আপনার সকল অর্ডারের তালিকা ও লাইভ ট্র্যাকিং'
                : 'View order history and track live status'}
            </p>
          </div>
          <button
            onClick={() => navigate('/menu')}
            className="px-3.5 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-semibold shadow-2xs flex items-center gap-1.5"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{t('cart.browse_food')}</span>
          </button>
        </div>

        {customerOrders.length > 0 ? (
          <div className="space-y-4">
            {customerOrders.map((order) => {
              const statusColors: Record<string, string> = {
                pending: 'bg-amber-50 text-amber-700 border-amber-200',
                confirmed: 'bg-blue-50 text-blue-700 border-blue-200',
                preparing: 'bg-orange-50 text-orange-700 border-orange-200',
                ready: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                out_for_delivery: 'bg-purple-50 text-purple-700 border-purple-200',
                delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                cancelled: 'bg-red-50 text-red-700 border-red-200',
              };

              const badgeClass = statusColors[order.status] || 'bg-slate-100 text-slate-700';

              return (
                <div
                  key={order.id}
                  onClick={() => navigate(`/orders/${order.order_code}`)}
                  className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all cursor-pointer space-y-3 group"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-[#202124] group-hover:text-[#FF6B1A] transition-colors font-mono">
                        {order.order_code}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs text-slate-500 flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {new Date(order.created_at).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        {new Date(order.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass}`}>
                      {getStatusText(order.status)}
                    </div>
                  </div>

                  {/* Items summary */}
                  <div className="text-xs text-slate-600 line-clamp-1">
                    {order.items
                      .map((i) => `${i.quantity}× ${lang === 'bn' ? i.food_name_bn : i.food_name}`)
                      .join(', ')}
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <div className="text-slate-500">
                      <span>{order.delivery_area}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-base font-bold text-[#202124] font-mono tabular-nums">
                        {formatPrice(order.total_amount)}
                      </span>
                      <div className="text-[#FF6B1A] flex items-center gap-1 font-semibold group-hover:translate-x-0.5 transition-transform">
                        <span>{lang === 'bn' ? 'ট্র্যাক করুন' : 'Track'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
            <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-700">{t('order.no_orders')}</h3>
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'bn'
                ? 'পছন্দের খাবার অর্ডার করুন এবং সহজে লাইভ ট্র্যাক করুন।'
                : 'Browse our menu and place your first order today.'}
            </p>
            <button
              onClick={() => navigate('/menu')}
              className="mt-4 px-4 py-2 bg-[#FF6B1A] text-white text-xs font-semibold rounded-lg hover:bg-[#E85B0D] transition-colors"
            >
              {t('cart.browse_food')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
