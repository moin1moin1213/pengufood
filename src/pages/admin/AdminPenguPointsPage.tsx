import {
  Award,
  CheckCircle2,
  DollarSign,
  Edit3,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { PointsEarningRule, PointsTransaction, Reward } from '../../types';

interface AdminPenguPointsPageProps {
  navigate: (route: string) => void;
}

export const AdminPenguPointsPage: React.FC<AdminPenguPointsPageProps> = () => {
  const { lang, formatPrice } = useLanguage();
  const [, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'rules' | 'customers' | 'rewards'>('dashboard');

  // Customer search & adjustment state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [adjustDelta, setAdjustDelta] = useState<number>(50);
  const [adjustReason, setAdjustReason] = useState('');

  // Reward CRUD state
  const [editingReward, setEditingReward] = useState<Reward | null>(null);
  const [newReqPoints, setNewReqPoints] = useState<number>(500);
  const [newDiscount, setNewDiscount] = useState<number>(50);
  const [newMinOrder, setNewMinOrder] = useState<number>(300);
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newTitleBn, setNewTitleBn] = useState('');

  // Earning rules state
  const earningRules = Store.getPointsEarningRules();
  const [rulesForm, setRulesForm] = useState<PointsEarningRule>(earningRules);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDeleteRewardId, setConfirmDeleteRewardId] = useState<string | null>(null);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    const unsub = subscribeToStore(() => setTick((prev) => prev + 1));
    return () => unsub();
  }, []);

  const profiles = Store.getProfiles().filter((p) => p.role === 'customer');
  const transactions: PointsTransaction[] = Store.getPointsTransactions();
  const allRewards = Store.getAllRewards();

  // Compute dashboard metrics
  const totalIssued = transactions.filter((t) => t.points > 0).reduce((sum, t) => sum + t.points, 0);
  const totalRedeemed = Math.abs(
    transactions.filter((t) => t.points < 0 && t.type === 'redemption').reduce((sum, t) => sum + t.points, 0)
  );
  const totalActivePoints = profiles.reduce((sum, p) => sum + (p.points ?? 0), 0);
  const totalLiabilityAmount = allRewards.reduce((sum, r) => sum + (r.is_active ? r.discount_amount : 0), 0);

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    Store.savePointsEarningRules(rulesForm);
    showFeedback(
      'success',
      lang === 'bn' ? 'পয়েন্ট অর্জনের নিয়ম সফলভাবে আপডেট হয়েছে!' : 'Earning rules updated successfully!'
    );
  };

  const handleCustomerAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) {
      showFeedback('error', lang === 'bn' ? 'দয়া করে একজন গ্রাহক নির্বাচন করুন' : 'Please select a customer');
      return;
    }
    if (!adjustReason.trim()) {
      showFeedback(
        'error',
        lang === 'bn' ? 'সমন্বয়ের কারণ (Reason) বাধ্যতামূলক' : 'Mandatory reason required for adjustments'
      );
      return;
    }
    const res = Store.adminAdjustCustomerPoints(selectedCustomerId, adjustDelta, adjustReason);
    showFeedback(res.success ? 'success' : 'error', res.message);
    if (res.success) {
      setAdjustReason('');
      setSelectedCustomerId(null);
    }
  };

  const handleSaveReward = (e: React.FormEvent) => {
    e.preventDefault();
    const rew: Reward = {
      id: editingReward?.id || `rew-${Date.now()}`,
      required_points: Number(newReqPoints),
      discount_amount: Number(newDiscount),
      min_order: Number(newMinOrder),
      title_en: newTitleEn || `৳${newDiscount} Discount Voucher`,
      title_bn: newTitleBn || `৳${newDiscount} ডিসকাউন্ট কুপন`,
      is_active: true,
      created_at: editingReward?.created_at || new Date().toISOString(),
    };
    Store.saveReward(rew);
    setEditingReward(null);
    setNewTitleEn('');
    setNewTitleBn('');
    showFeedback(
      'success',
      lang === 'bn' ? 'রিওয়ার্ড সফলভাবে সংরক্ষিত হয়েছে!' : 'Reward saved successfully!'
    );
  };

  const filteredCustomers = profiles.filter(
    (p) =>
      p.full_name?.toLowerCase().includes(customerSearch.toLowerCase()) ||
      p.phone?.includes(customerSearch)
  );

  return (
    <div className="space-y-6 pb-16">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-extrabold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900">
            {lang === 'bn' ? 'পেঙ্গুপয়েন্টস ও লয়্যালটি ম্যানেজমেন্ট' : 'PenguPoints & Loyalty Management'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn' ? 'পয়েন্ট অর্জনের নিয়ম, কাস্টমার ব্যালেন্স ও রিওয়ার্ড ক্যাটালগ নিয়ন্ত্রণ করুন' : 'Manage earning rules, customer point balances and reward catalog'}
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex bg-slate-100 p-1 rounded-2xl gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'dashboard' ? 'bg-white text-[#FF6B1A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'rules' ? 'bg-white text-[#FF6B1A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'অর্জনের নিয়ম' : 'Earning Rules'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'customers' ? 'bg-white text-[#FF6B1A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'গ্রাহক পয়েন্ট' : 'Customer Points'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rewards')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'rewards' ? 'bg-white text-[#FF6B1A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'রিওয়ার্ড ক্যাটালগ' : 'Reward Catalog'}
          </button>
        </div>
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] border border-slate-100 space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center font-bold">
                <Trophy className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-500">{lang === 'bn' ? 'মোট ইস্যুকৃত পয়েন্ট' : 'Total Points Issued'}</span>
              <h3 className="text-2xl font-black font-mono text-slate-900">{totalIssued}</h3>
            </div>

            <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] border border-slate-100 space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                <Users className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-500">{lang === 'bn' ? 'সক্রিয় গ্রাহক পয়েন্ট' : 'Active Customer Points'}</span>
              <h3 className="text-2xl font-black font-mono text-slate-900">{totalActivePoints}</h3>
            </div>

            <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] border border-slate-100 space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center font-bold">
                <Award className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-500">{lang === 'bn' ? 'মোট রিডিমড পয়েন্ট' : 'Total Points Redeemed'}</span>
              <h3 className="text-2xl font-black font-mono text-slate-900">{totalRedeemed}</h3>
            </div>

            <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] border border-slate-100 space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center font-bold">
                <DollarSign className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-500">{lang === 'bn' ? 'রিওয়ার্ড লায়াবিলিটি' : 'Reward Liability'}</span>
              <h3 className="text-2xl font-black font-mono text-slate-900">{formatPrice(totalLiabilityAmount)}</h3>
            </div>
          </div>

          {/* Recent Audit / Transactions */}
          <div className="bg-white p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">
              {lang === 'bn' ? 'সিস্টেম লয়ালটি ট্রানজ্যাকশন ও অডিট লগ' : 'System Loyalty Transactions & Audit Logs'}
            </h3>
            <div className="space-y-2">
              {transactions.slice(0, 10).map((tx) => (
                <div key={tx.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-extrabold text-slate-900 block">{tx.description}</span>
                    <span className="text-[10px] text-slate-400">Phone: {tx.customer_phone} • {new Date(tx.created_at).toLocaleString()}</span>
                  </div>
                  <span className={`font-mono font-black px-2.5 py-1 rounded-full ${
                    tx.points > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                  }`}>
                    {tx.points > 0 ? `+${tx.points}` : tx.points} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EARNING RULES MANAGEMENT */}
      {activeTab === 'rules' && (
        <form onSubmit={handleSaveRules} className="bg-white p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] max-w-xl space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900">
            {lang === 'bn' ? 'পয়েন্ট অর্জনের নিয়ম কনফিগারেশন' : 'Configure Point Earning Rules'}
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn'
                  ? 'সর্বনিম্ন অর্ডার অ্যামাউন্ট (৳) — এর কম হলে টোকেন পাবে না'
                  : 'Minimum Order Amount (৳) to Earn Tokens'}
              </label>
              <input
                type="number"
                min="0"
                value={rulesForm.min_order_amount ?? 150}
                onChange={(e) =>
                  setRulesForm({ ...rulesForm, min_order_amount: Number(e.target.value) })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn'
                  ? 'প্রতি কত টাকায় ১টি টোকেন (BDT per 1 Token — যেমন ৳১৫ হলে ১৫০৳-এ ১০ টোকেন, ২০০৳-এ ১৩ টোকেন)'
                  : 'BDT Spent per 1 Token (e.g. 15 => ৳150 = 10 tokens, ৳200 = 13 tokens)'}
              </label>
              <input
                type="number"
                min="1"
                value={rulesForm.bdt_per_token ?? 15}
                onChange={(e) =>
                  setRulesForm({ ...rulesForm, bdt_per_token: Number(e.target.value) })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn'
                  ? 'প্রতি ১০ টোকেনের মূল্য (৳) — যেমন ৳২ হলে ১০০ টোকেন = ৳২০'
                  : 'Value per 10 Tokens (৳) — e.g. 2 => 10 tokens = ৳2, 100 tokens = ৳20'}
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={rulesForm.bdt_per_10_tokens ?? 2}
                onChange={(e) =>
                  setRulesForm({ ...rulesForm, bdt_per_10_tokens: Number(e.target.value) })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            {/* Live Token Calculation Preview */}
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1 text-[11px] font-bold text-amber-900">
              <div>
                {lang === 'bn' ? 'লাইভ হিসাব প্রিভিউ:' : 'Live Calculation Preview:'}
              </div>
              <div className="font-mono text-slate-700">
                ৳{Math.max(0, (rulesForm.min_order_amount ?? 150) - 10)} →{' '}
                {Store.calculateEarnedTokens(
                  Math.max(0, (rulesForm.min_order_amount ?? 150) - 10),
                  rulesForm
                )}{' '}
                tokens • ৳150 → {Store.calculateEarnedTokens(150, rulesForm)} tokens • ৳200 →{' '}
                {Store.calculateEarnedTokens(200, rulesForm)} tokens • ৳500 →{' '}
                {Store.calculateEarnedTokens(500, rulesForm)} tokens
              </div>
              <div className="font-mono text-emerald-700">
                10 tokens = ৳{Store.calculateTokenDiscount(10, rulesForm)} • 100 tokens = ৳
                {Store.calculateTokenDiscount(100, rulesForm)}
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'পণ্য রিভিউ বোনাস (Review Bonus)' : 'Verified Review Bonus Points'}
              </label>
              <input
                type="number"
                min="0"
                value={rulesForm.review_bonus}
                onChange={(e) => setRulesForm({ ...rulesForm, review_bonus: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'প্রথম অর্ডার বোনাস (First Order Bonus)' : 'First Order Bonus Points'}
              </label>
              <input
                type="number"
                min="0"
                value={rulesForm.first_order_bonus}
                onChange={(e) => setRulesForm({ ...rulesForm, first_order_bonus: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'রেফারেল বোনাস (Referral Bonus)' : 'Referral Bonus Points'}
              </label>
              <input
                type="number"
                min="0"
                value={rulesForm.referral_bonus}
                onChange={(e) => setRulesForm({ ...rulesForm, referral_bonus: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {lang === 'bn'
                  ? 'রেফারেল বোনাসের ন্যূনতম ১ম অর্ডার (৳)'
                  : 'Referral Min 1st Order Amount (৳)'}
              </label>
              <input
                type="number"
                min="0"
                value={rulesForm.referral_min_order_amount ?? 300}
                onChange={(e) =>
                  setRulesForm({
                    ...rulesForm,
                    referral_min_order_amount: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {lang === 'bn'
                  ? `রেফারকৃত অ্যাকাউন্ট থেকে ১ম অর্ডার কমপক্ষে ৳${rulesForm.referral_min_order_amount ?? 300} হলেই রেফারকারী বোনাস টোকেন পাবেন।`
                  : `Referrer earns bonus tokens only when the referred account's 1st delivered order is at least ৳${rulesForm.referral_min_order_amount ?? 300}.`}
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="is_enabled"
                checked={rulesForm.is_enabled}
                onChange={(e) => setRulesForm({ ...rulesForm, is_enabled: e.target.checked })}
                className="w-4 h-4 text-[#FF6B1A] rounded"
              />
              <label htmlFor="is_enabled" className="font-bold text-slate-800">
                {lang === 'bn' ? 'লয়্যালটি সিস্টেম সক্রিয় রাখুন' : 'Enable Loyalty Points System'}
              </label>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-md cursor-pointer transition-colors"
          >
            {lang === 'bn' ? 'নিয়ম সেভ করুন' : 'Save Rules'}
          </button>
        </form>
      )}

      {/* TAB 3: CUSTOMER POINTS MANAGEMENT */}
      {activeTab === 'customers' && (
        <div className="space-y-4">
          <div className="bg-white p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  placeholder={lang === 'bn' ? 'গ্রাহকের নাম বা মোবাইল নম্বর দিয়ে খুঁজুন...' : 'Search customer by name or phone...'}
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="pb-3 font-bold">{lang === 'bn' ? 'গ্রাহক' : 'Customer'}</th>
                    <th className="pb-3 font-bold">{lang === 'bn' ? 'মোবাইল' : 'Phone'}</th>
                    <th className="pb-3 font-bold">{lang === 'bn' ? 'পয়েন্ট ব্যালেন্স' : 'Points Balance'}</th>
                    <th className="pb-3 font-bold text-right">{lang === 'bn' ? 'অ্যাকশন' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((cust) => (
                    <tr key={cust.id} className="hover:bg-slate-50">
                      <td className="py-3 font-extrabold text-slate-900">{cust.full_name}</td>
                      <td className="py-3 font-mono text-slate-600">{cust.phone}</td>
                      <td className="py-3 font-mono font-black text-[#FF6B1A]">{cust.points ?? 0} pts</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerId(cust.id)}
                          className="px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] font-extrabold transition-colors cursor-pointer"
                        >
                          {lang === 'bn' ? 'পয়েন্ট সমন্বয়' : 'Adjust Points'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Manual Adjustment Modal */}
          {selectedCustomerId && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <form onSubmit={handleCustomerAdjust} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                <h3 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn' ? 'ম্যানুয়াল পয়েন্ট সমন্বয় (Manual Adjustment)' : 'Manual Point Adjustment'}
                </h3>
                <p className="text-xs text-slate-500">
                  {profiles.find((p) => p.id === selectedCustomerId)?.full_name} ({profiles.find((p) => p.id === selectedCustomerId)?.phone})
                </p>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'পয়েন্ট পরিবর্তন (+ বা -)' : 'Points Delta (+ or -)'}
                    </label>
                    <input
                      type="number"
                      value={adjustDelta}
                      onChange={(e) => setAdjustDelta(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'সমন্বয়ের বাধ্যতামূলক কারণ (Reason) *' : 'Mandatory Reason *'}
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder={lang === 'bn' ? 'যেমন: বিশেষ কম্পেনসেশন বা রিফান্ড বোনাস' : 'e.g., Special compensation or refund bonus'}
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerId(null)}
                    className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-md cursor-pointer"
                  >
                    {lang === 'bn' ? 'নিশ্চিত করুন' : 'Confirm'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: REWARD CATALOG MANAGEMENT */}
      {activeTab === 'rewards' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-extrabold text-slate-900">
              {lang === 'bn' ? 'রিওয়ার্ড ক্যাটালগ ও ডিসকাউন্ট ভাউচার' : 'Reward Catalog & Discount Vouchers'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingReward({
                  id: `rew-${Date.now()}`,
                  required_points: 500,
                  discount_amount: 50,
                  min_order: 300,
                  title_en: '৳50 Discount Voucher',
                  title_bn: '৳৫০ ডিসকাউন্ট কুপন',
                  is_active: true,
                  created_at: new Date().toISOString(),
                });
                setNewReqPoints(500);
                setNewDiscount(50);
                setNewMinOrder(300);
                setNewTitleEn('৳50 Discount Voucher');
                setNewTitleBn('৳৫০ ডিসকাউন্ট কুপন');
              }}
              className="px-4 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold shadow-md inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'নতুন রিওয়ার্ড যোগ করুন' : 'Add New Reward'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {allRewards.map((rew) => (
              <div key={rew.id} className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] border border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-black text-[#FF6B1A] bg-orange-50 px-3 py-1 rounded-full">
                    {rew.required_points} Points
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${rew.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {rew.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">{lang === 'bn' ? rew.title_bn : rew.title_en}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">Discount: {formatPrice(rew.discount_amount)} • Min Order: {formatPrice(rew.min_order)}</p>
                </div>
                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReward(rew);
                      setNewReqPoints(rew.required_points);
                      setNewDiscount(rew.discount_amount);
                      setNewMinOrder(rew.min_order);
                      setNewTitleEn(rew.title_en);
                      setNewTitleBn(rew.title_bn);
                    }}
                    className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer"
                  >
                    Edit
                  </button>
                  {confirmDeleteRewardId === rew.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          Store.deleteReward(rew.id);
                          setConfirmDeleteRewardId(null);
                          showFeedback(
                            'success',
                            lang === 'bn' ? 'রিওয়ার্ড মুছে ফেলা হয়েছে।' : 'Reward deleted.'
                          );
                        }}
                        className="px-2.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? 'নিশ্চিত' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRewardId(null)}
                        className="px-2 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                      >
                        {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteRewardId(rew.id)}
                      className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Reward Edit Modal */}
          {editingReward && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
              <form onSubmit={handleSaveReward} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                <h3 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn' ? 'রিওয়ার্ড কনফিগারেশন' : 'Reward Configuration'}
                </h3>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{lang === 'bn' ? 'প্রয়োজনীয় পয়েন্ট' : 'Required Points'}</label>
                    <input
                      type="number"
                      value={newReqPoints}
                      onChange={(e) => setNewReqPoints(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{lang === 'bn' ? 'ডিসকাউন্ট পরিমাণ (৳)' : 'Discount Amount (BDT)'}</label>
                    <input
                      type="number"
                      value={newDiscount}
                      onChange={(e) => setNewDiscount(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{lang === 'bn' ? 'সর্বনিম্ন অর্ডার (৳)' : 'Minimum Order (BDT)'}</label>
                    <input
                      type="number"
                      value={newMinOrder}
                      onChange={(e) => setNewMinOrder(Number(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Title (English)</label>
                    <input
                      type="text"
                      value={newTitleEn}
                      onChange={(e) => setNewTitleEn(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">শিরোনাম (বাংলা)</label>
                    <input
                      type="text"
                      value={newTitleBn}
                      onChange={(e) => setNewTitleBn(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingReward(null)}
                    className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-md cursor-pointer"
                  >
                    {lang === 'bn' ? 'সেভ করুন' : 'Save Reward'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
