import { Calendar, Eye, MapPin, Package, Phone, Search, Trash2, User, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Order, Profile } from '../../types';

export const AdminCustomersPage: React.FC = () => {
  const { lang, t, formatPrice, getStatusText } = useLanguage();
  const [profiles, setProfiles] = useState<Profile[]>(() => Store.getProfiles());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [search, setSearch] = useState('');
  const [viewingCustomer, setViewingCustomer] = useState<Profile | null>(null);

  useEffect(() => {
    setProfiles(Store.getProfiles());
    setOrders(Store.getOrders());
    const unsub = subscribeToStore(() => {
      setProfiles(Store.getProfiles());
      setOrders(Store.getOrders());
    });
    return () => unsub();
  }, []);
  const customers = profiles.filter((p) => p.role === 'customer');

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const q = search.trim().toLowerCase();
      return (
        !q ||
        c.full_name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.address && c.address.toLowerCase().includes(q))
      );
    });
  }, [customers, search]);

  const customerOrders: Order[] = useMemo(() => {
    if (!viewingCustomer) return [];
    return orders.filter(
      (o) => o.customer_id === viewingCustomer.id || o.customer_phone === viewingCustomer.phone
    );
  }, [orders, viewingCustomer]);

  const handleDeleteCustomer = (cust: Profile) => {
    Store.deleteProfile(cust.id);
    setProfiles(Store.getProfiles());
    if (viewingCustomer?.id === cust.id) {
      setViewingCustomer(null);
    }
  };

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
            {lang === 'bn' ? 'কাস্টমার ম্যানেজমেন্ট' : 'Customers Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'নিবন্ধিত গ্রাহকদের তালিকা, অর্ডার সংখ্যা ও মোট খরচ'
              : 'Registered customer contacts, delivery areas, and order history'}
          </p>
        </div>
        <span className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold font-mono text-slate-700 tabular-nums">
          Total: {customers.length}
        </span>
      </div>

      {/* Main White Card with Search + Table (Screen 9 Style) */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100">
          <div className="relative max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-[#F6F7FB] text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A] transition-colors"
            />
          </div>
        </div>

        {filteredCustomers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead className="bg-[#F8F9FB] text-slate-500 font-semibold text-xs border-b border-slate-100">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">Name</th>
                  <th className="py-3.5 px-4 font-semibold">Phone</th>
                  <th className="py-3.5 px-4 font-semibold">Area</th>
                  <th className="py-3.5 px-4 font-semibold text-center">Total Orders</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Total Spent</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map((cust) => {
                  const custOrders = orders.filter(
                    (o) => o.customer_id === cust.id || o.customer_phone === cust.phone
                  );
                  const totalSpent = custOrders
                    .filter((o) => o.status !== 'cancelled')
                    .reduce((sum, o) => sum + o.total_amount, 0);
                  const unreceivedCount = Store.getCustomerUnreceivedCount(cust.phone, cust.id);
                  const isUnreceivedFlagged = unreceivedCount > 0;

                  return (
                    <tr
                      key={cust.id}
                      className={`transition-colors ${
                        isUnreceivedFlagged
                          ? 'bg-red-50/50 hover:bg-red-50/85'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                              isUnreceivedFlagged
                                ? 'bg-red-100 text-red-600'
                                : 'bg-orange-100 text-[#FF6B1A]'
                            }`}
                          >
                            {cust.full_name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span
                              className={`font-bold block ${
                                isUnreceivedFlagged ? 'text-red-600' : 'text-[#1E2026]'
                              }`}
                            >
                              {cust.full_name}
                            </span>
                            {isUnreceivedFlagged && (
                              <span className="text-[10px] font-bold text-red-600">
                                অর্ডার রিসিভ করেনি ({unreceivedCount} বার)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                        {cust.phone}
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 max-w-44 truncate">
                        {cust.delivery_area || cust.address || 'Mathbaria'}
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-[#1E2026] text-center tabular-nums">
                        {custOrders.length}
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-[#1E2026] text-right tabular-nums">
                        {formatPrice(totalSpent)}
                      </td>

                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setViewingCustomer(cust)}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 hover:text-white text-blue-600 text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(cust)}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition-colors cursor-pointer"
                            title="কাস্টমার প্রোফাইল মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center text-slate-400 text-sm">No customers found.</div>
        )}
      </div>

      {/* History Modal */}
      {viewingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3
                  className={`text-base font-extrabold ${
                    Store.getCustomerUnreceivedCount(
                      viewingCustomer.phone,
                      viewingCustomer.id
                    ) > 0
                      ? 'text-red-600'
                      : 'text-slate-900'
                  }`}
                >
                  {viewingCustomer.full_name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">{viewingCustomer.phone}</p>
              </div>
              <button
                onClick={() => setViewingCustomer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {Store.getCustomerUnreceivedCount(viewingCustomer.phone, viewingCustomer.id) > 0 && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-red-700">
                  সতর্কতা: পূর্বে{' '}
                  {Store.getCustomerUnreceivedCount(viewingCustomer.phone, viewingCustomer.id)}টি
                  অর্ডার রিসিভ করেনি (পরবর্তী অর্ডারে রাইডার Accept বন্ধ থাকবে)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    Store.clearCustomerUnreceivedFlag(
                      viewingCustomer.phone,
                      viewingCustomer.id
                    );
                    setProfiles(Store.getProfiles());
                    setOrders(Store.getOrders());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px] cursor-pointer"
                >
                  ফ্ল্যাগ রিসেট করুন
                </button>
              </div>
            )}

            <div className="space-y-3">
              <span className="text-xs font-bold text-slate-700 block">Past Orders ({customerOrders.length})</span>
              {customerOrders.length > 0 ? (
                <div className="space-y-2">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3 bg-slate-50 border border-slate-100 rounded-xl space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900">{ord.order_code}</span>
                        <span className="font-semibold px-2 py-0.5 rounded text-[10px] bg-slate-200 text-slate-700">
                          {getStatusText(ord.status)}
                        </span>
                      </div>
                      <p className="text-slate-600 line-clamp-1">
                        {ord.items.map((i) => `${i.quantity}x ${i.food_name}`).join(', ')}
                      </p>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 text-[11px] text-slate-500">
                        <span>{new Date(ord.created_at).toLocaleDateString()}</span>
                        <span className="font-bold text-slate-900 font-mono">
                          {formatPrice(ord.total_amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  No previous orders placed by this customer yet.
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleDeleteCustomer(viewingCustomer)}
                className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>কাস্টমার মুছুন (Delete)</span>
              </button>
              <button
                onClick={() => setViewingCustomer(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
