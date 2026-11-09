import React, { useEffect, useState } from 'react';
import { Bike, Phone, Lock, LogOut, CheckCircle2, Clock, MapPin, Navigation, DollarSign, Wallet, ShieldCheck, RefreshCw, Radio } from 'lucide-react';
import { Store, subscribeToStore } from '../../services/store';
import { Rider, Order } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { Logo } from '../../components/common/Logo';
import { RiderEarningsPage } from './RiderEarningsPage';

interface RiderPortalPageProps {
  navigate: (route: string) => void;
}

export const RiderPortalPage: React.FC<RiderPortalPageProps> = ({ navigate }) => {
  const { lang, formatPrice } = useLanguage();
  const [riders, setRiders] = useState<Rider[]>(() => Store.getRiders());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  
  const [currentRider, setCurrentRider] = useState<Rider | null>(() => {
    const savedId = localStorage.getItem('pengufood_rider_session');
    if (savedId) {
      return Store.getRiders().find((r) => r.id === savedId) || null;
    }
    return null;
  });

  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<'orders' | 'earnings' | 'earnings-report'>('orders');
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);

  // Helper to play notification sound & browser push notification
  const playNewOrderAlert = (orderCode: string) => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContext) {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15); // A5
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      }
    } catch {
      // ignore
    }

    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification('🚨 নতুন ডেলিভারি অর্ডার!', {
          body: `অর্ডার #${orderCode} আপনার জন্য অ্যাসাইন করা হয়েছে।`,
          icon: '/favicon.ico',
        });
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission();
      }
    }
  };

  const prevAssignedCountRef = React.useRef<number>(0);

  useEffect(() => {
    if (!currentRider) return;
    const assigned = orders.filter(
      (o) => o.assigned_rider_id === currentRider.id && o.status !== 'delivered' && o.status !== 'cancelled'
    );
    if (assigned.length > prevAssignedCountRef.current && prevAssignedCountRef.current >= 0) {
      const latest = assigned[assigned.length - 1];
      playNewOrderAlert(latest.order_code);
    }
    prevAssignedCountRef.current = assigned.length;
  }, [orders, currentRider?.id]);

  useEffect(() => {
    const refresh = () => {
      setRiders(Store.getRiders());
      setOrders(Store.getOrders());
      if (currentRider) {
        const fresh = Store.getRiders().find((r) => r.id === currentRider.id);
        if (fresh) setCurrentRider(fresh);
      }
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    return () => unsub();
  }, [currentRider?.id]);

  // Live Geolocation Tracking when online
  useEffect(() => {
    if (!currentRider || currentRider.status !== 'online') return;

    if ('geolocation' in navigator) {
      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          const updated: Rider = {
            ...currentRider,
            latitude: lat,
            longitude: lng,
            status: 'online',
          };
          Store.saveRider(updated);
          setCurrentRider(updated);

          // Persist coordinates to rider_locations table in Supabase
          fetch('/api/rider/location', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rider_id: currentRider.id,
              latitude: lat,
              longitude: lng,
              status: 'online',
            }),
          }).catch(() => {});
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
      );
      return () => navigator.geolocation.clearWatch(watchId);
    }
  }, [currentRider?.status, currentRider?.id]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const cleanPhone = phoneInput.trim().replace(/[-\s]/g, '').slice(-11);
    const pass = passwordInput.trim();

    if (!cleanPhone) {
      setLoginError(lang === 'bn' ? 'আপনার মোবাইল নম্বর লিখুন।' : 'Enter your mobile number.');
      return;
    }

    const found = riders.find((r) => r.phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone);
    if (!found) {
      setLoginError(lang === 'bn' ? 'এই নম্বরে কোনো রাইডার অ্যাকাউন্ট পাওয়া যায়নি।' : 'No rider account found with this number.');
      return;
    }

    if (found.password && pass && found.password !== pass) {
      setLoginError(lang === 'bn' ? 'ভুল পাসওয়ার্ড!' : 'Incorrect password!');
      return;
    }

    setCurrentRider(found);
    localStorage.setItem('pengufood_rider_session', found.id);
  };

  const handleLogout = () => {
    setCurrentRider(null);
    localStorage.removeItem('pengufood_rider_session');
  };

  const handleToggleStatus = () => {
    if (!currentRider) return;
    const nextStatus = currentRider.status === 'online' ? 'offline' : 'online';
    const updated: Rider = { ...currentRider, status: nextStatus };
    Store.saveRider(updated);
    setCurrentRider(updated);
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: Order['status']) => {
    Store.updateOrderStatus(orderId, nextStatus);
    setOrders(Store.getOrders());
  };

  if (!currentRider) {
    return (
      <div className="min-h-screen bg-[#202124] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <Logo size="lg" variant="light" onClick={() => navigate('/')} />
          <h2 className="mt-4 text-2xl font-extrabold text-white">
            {lang === 'bn' ? 'রাইডার ডেলিভারি পোর্টাল' : 'Rider Delivery Portal'}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            {lang === 'bn' ? 'PenguFood ডেলিভারি পার্টনার লগইন' : 'PenguFood Delivery Partner Login'}
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-neutral-700/50 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-xs font-bold text-slate-700">
              <Bike className="w-4 h-4 text-[#FF6B1A]" />
              <span>{lang === 'bn' ? 'রাইডার এক্সেস' : 'Rider Sign In'}</span>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'} *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="01813097020"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold transition-all shadow-md cursor-pointer"
              >
                {lang === 'bn' ? 'রাইডার ড্যাশবোর্ডে প্রবেশ করুন' : 'Enter Rider Dashboard'}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 text-center">
              <button
                onClick={() => navigate('/')}
                className="text-xs text-slate-500 hover:text-[#FF6B1A] font-semibold transition-colors cursor-pointer"
              >
                ← {lang === 'bn' ? 'কাস্টমার ওয়েবসাইটে ফিরে যান' : 'Back to Customer Website'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const assignedOrders = orders.filter(
    (o) => o.assigned_rider_id === currentRider.id && o.status !== 'delivered' && o.status !== 'cancelled'
  );
  const completedOrders = orders.filter(
    (o) => o.assigned_rider_id === currentRider.id && o.status === 'delivered'
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Header */}
      <header className="bg-[#202124] text-white px-4 sm:px-6 py-3.5 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center font-bold">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-extrabold">{currentRider.name_bn || currentRider.name}</h1>
            <p className="text-[11px] text-neutral-400 font-mono">{currentRider.phone} • {currentRider.vehicle_type === 'bike' ? 'মোটরসাইকেল' : 'সাইকেল'}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleToggleStatus}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              currentRider.status === 'online'
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-neutral-700 text-neutral-300'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${currentRider.status === 'online' ? 'bg-white animate-pulse' : 'bg-neutral-400'}`} />
            <span>{currentRider.status === 'online' ? 'অনলাইন (Online)' : 'অফলাইন (Offline)'}</span>
          </button>

          <button
            onClick={handleLogout}
            className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition-colors cursor-pointer"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-4">
        {/* Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">মোট ডেলিভারি</span>
            <span className="text-xl font-extrabold text-slate-900 font-mono mt-0.5 block">
              {currentRider.total_deliveries || completedOrders.length} টি
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">মোট আয় (Earnings)</span>
            <span className="text-xl font-extrabold text-emerald-600 font-mono mt-0.5 block">
              {formatPrice(currentRider.total_earnings || 0)}
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">ক্যাশ কালেকশন (COD)</span>
            <span className="text-xl font-extrabold text-[#FF6B1A] font-mono mt-0.5 block">
              {formatPrice(currentRider.cod_collected || 0)}
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">পার ডেলিভারি ফি</span>
            <span className="text-xl font-extrabold text-slate-800 font-mono mt-0.5 block">
              {formatPrice(currentRider.per_delivery_fee || 35)}
            </span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 gap-6">
          <button
            onClick={() => setActiveTab('orders')}
            className={`pb-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'orders' ? 'border-[#FF6B1A] text-[#FF6B1A]' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            অ্যাসাইনড অর্ডার ({assignedOrders.length})
          </button>
          <button
            onClick={() => setActiveTab('earnings')}
            className={`pb-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'earnings' ? 'border-[#FF6B1A] text-[#FF6B1A]' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            ডেলিভারি হিস্ট্রি ({completedOrders.length})
          </button>
          <button
            onClick={() => setActiveTab('earnings-report')}
            className={`pb-3 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'earnings-report' ? 'border-[#FF6B1A] text-[#FF6B1A]' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            আয় ও টিপস রিপোর্ট (Earnings & Tips)
          </button>
        </div>

        {/* Tab 3: Earnings & Tips Report */}
        {activeTab === 'earnings-report' && (
          <RiderEarningsPage rider={currentRider} orders={orders} />
        )}

        {/* Tab 1: Assigned Orders */}
        {activeTab === 'orders' && (
          <div className="space-y-3">
            {assignedOrders.map((order) => (
              <div key={order.id} className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-mono font-bold text-[#FF6B1A]">অর্ডার #{order.order_code}</span>
                    <span className="text-[11px] text-slate-500 block">{new Date(order.created_at).toLocaleTimeString()}</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-extrabold">
                    {order.status === 'confirmed' ? 'কনফার্মড' : order.status === 'preparing' ? 'প্রস্তুত হচ্ছে' : order.status === 'out_for_delivery' ? 'ডেলিভারিতে روانہ' : order.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">রেস্তোরাঁ</span>
                    <p className="font-bold text-slate-900">{order.restaurant_name || 'Restaurant'}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">কাস্টমার</span>
                    <p className="font-bold text-slate-900">{order.customer_name} ({order.customer_phone})</p>
                    <p className="text-slate-600 mb-1.5">{order.delivery_address}</p>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.delivery_address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>গুগল ম্যাপস নেভিগেশন (Navigate)</span>
                    </a>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500 block">মোট বিল (COD):</span>
                    <span className="text-sm font-extrabold font-mono text-slate-900">{formatPrice(order.total_amount)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {order.status !== 'out_for_delivery' && (
                      <button
                        onClick={() => handleUpdateOrderStatus(order.id, 'out_for_delivery')}
                        className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        পিকআপ করা হয়েছে (Picked Up)
                      </button>
                    )}
                    <button
                      onClick={() => handleUpdateOrderStatus(order.id, 'delivered')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors cursor-pointer"
                    >
                      ডেলিভারি সম্পন্ন (Delivered)
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {assignedOrders.length === 0 && (
              <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 p-8 space-y-2">
                <Bike className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-sm font-bold text-slate-700">কোনো নতুন অ্যাসাইনড অর্ডার নেই</h3>
                <p className="text-xs text-slate-400">অ্যাডমিন যখনই আপনাকে কোনো অর্ডার অ্যাসাইন করবেন, এখানে দেখতে পাবেন।</p>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Earnings & History */}
        {activeTab === 'earnings' && (
          <div className="space-y-3">
            {completedOrders.map((order) => (
              <div key={order.id} className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-800">অর্ডার #{order.order_code}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">সম্পন্ন</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{order.restaurant_name || 'Restaurant'} → {order.customer_name}</p>
                </div>

                <div className="text-right">
                  <span className="text-xs font-extrabold text-emerald-600 font-mono block">+{formatPrice(order.rider_payment || currentRider.per_delivery_fee || 35)}</span>
                  <span className="text-[10px] text-slate-400">{new Date(order.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            ))}

            {completedOrders.length === 0 && (
              <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 p-8 space-y-2">
                <Clock className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-sm font-bold text-slate-700">কোনো ডেলিভারি হিস্ট্রি নেই</h3>
                <p className="text-xs text-slate-400">সম্পন্ন হওয়া ডেলিভারিগুলো এখানে তালিকাভুক্ত হবে।</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
