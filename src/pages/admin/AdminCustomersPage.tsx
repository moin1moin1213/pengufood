import { Calendar, Eye, MapPin, Package, Phone, Search, User, X } from 'lucide-react';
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

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('admin.customers')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Registered diner contacts, delivery addresses, and total purchase history
          </p>
        </div>
        <div className="text-xs font-mono text-slate-400">
          Total: {customers.length} customers
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone number or delivery location..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
          />
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {filteredCustomers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider text-[11px] border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4 font-bold">Customer Name</th>
                  <th className="py-3 px-4 font-bold">Mobile Phone</th>
                  <th className="py-3 px-4 font-bold">Delivery Area</th>
                  <th className="py-3 px-4 font-bold">Orders Placed</th>
                  <th className="py-3 px-4 font-bold">Total Spent</th>
                  <th className="py-3 px-4 font-bold text-right">Order History</th>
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
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold font-mono ${
                              isUnreceivedFlagged
                                ? 'bg-red-100 text-red-600'
                                : 'bg-orange-100 text-[#FF6B1A]'
                            }`}
                          >
                            {cust.full_name.charAt(0)}
                          </div>
                          <div>
                            <span
                              className={`font-extrabold block ${
                                isUnreceivedFlagged ? 'text-red-600' : 'text-slate-800'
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

                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        {cust.phone}
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 max-w-44 truncate">
                        {cust.delivery_area || cust.address || 'Mathbaria'}
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                        {custOrders.length}
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 tabular-nums">
                        {formatPrice(totalSpent)}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => setViewingCustomer(cust)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#FF6B1A] hover:text-white text-slate-700 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View History</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center text-slate-400">No customers found.</div>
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

            <div className="pt-2 text-right">
              <button
                onClick={() => setViewingCustomer(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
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
