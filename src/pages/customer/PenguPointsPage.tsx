import {
  ArrowLeft,
  Award,
  Check,
  ChevronRight,
  Gift,
  History,
  Info,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { PointsTransaction, Reward } from '../../types';

interface PenguPointsPageProps {
  navigate: (route: string) => void;
}

export const PenguPointsPage: React.FC<PenguPointsPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { currentUser, updateCurrentUser } = useAuth();
  const [, setTick] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F7F7F9] flex flex-col items-center justify-center p-4 text-center pb-24">
        <div className="w-20 h-20 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center mb-4">
          <Trophy className="w-10 h-10" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-900">
          {lang === 'bn' ? 'লগইন করা প্রয়োজন' : 'Login Required'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          {lang === 'bn'
            ? 'পেঙ্গুপয়েন্টস ও রিওয়ার্ডস দেখতে অনুগ্রহ করে আপনার অ্যাকাউন্টে লগইন করুন।'
            : 'Please log in to view and manage your PenguPoints & Rewards.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="mt-6 px-6 py-3 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold shadow-md cursor-pointer"
        >
          {lang === 'bn' ? 'প্রোফাইলে যান' : 'Go to Profile'}
        </button>
      </div>
    );
  }

  const userPoints = currentUser.points ?? 650;
  const transactions: PointsTransaction[] = Store.getPointsTransactions(currentUser.id);
  const rewards: Reward[] = Store.getRewards();
  const earningRules = Store.getPointsEarningRules();

  // Compute total earned & redeemed
  const totalEarned = transactions
    .filter((tx) => tx.points > 0)
    .reduce((sum, tx) => sum + tx.points, 0);
  const totalRedeemed = Math.abs(
    transactions
      .filter((tx) => tx.points < 0 && tx.type === 'redemption')
      .reduce((sum, tx) => sum + tx.points, 0)
  );

  // Next reward milestone calculation
  const sortedRewards = [...rewards].sort((a, b) => a.required_points - b.required_points);
  const nextReward = sortedRewards.find((r) => r.required_points > userPoints) || sortedRewards[sortedRewards.length - 1];
  const nextMilestone = nextReward ? nextReward.required_points : 1000;
  const pointsNeeded = Math.max(0, nextMilestone - userPoints);
  const progressPercent = Math.min(100, Math.round((userPoints / nextMilestone) * 100));

  const handleRedeemReward = (rew: Reward) => {
    if (userPoints < rew.required_points) {
      alert(
        lang === 'bn'
          ? `পর্যাপ্ত পেঙ্গুপয়েন্টস নেই! এই রিওয়ার্ড পেতে আরও ${rew.required_points - userPoints} পয়েন্ট প্রয়োজন।`
          : `Not enough PenguPoints! You need ${rew.required_points - userPoints} more points.`
      );
      return;
    }

    const newPoints = userPoints - rew.required_points;
    const couponCode = `PENGU-${rew.discount_amount}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newRedemption = {
      id: `red-${Date.now()}`,
      customer_id: currentUser.id,
      customer_phone: currentUser.phone,
      reward_id: rew.id,
      coupon_code: couponCode,
      status: 'unused' as const,
      created_at: new Date().toISOString(),
    };

    // Save promotion code to store
    Store.savePromotion({
      id: `promo-${Date.now()}`,
      code: couponCode,
      title: rew.title_en,
      title_bn: rew.title_bn,
      discount_type: 'fixed',
      discount_value: rew.discount_amount,
      min_order: rew.min_order,
      is_active: true,
      created_at: new Date().toISOString(),
    });

    // Record transaction
    const data = (Store as any)._getLocalData ? (Store as any)._getLocalData() : null;
    if (data) {
      data.reward_redemptions = data.reward_redemptions || [];
      data.reward_redemptions.unshift(newRedemption);
      data.points_transactions = data.points_transactions || [];
      data.points_transactions.unshift({
        id: `tx-${Date.now()}-red`,
        customer_id: currentUser.id,
        customer_phone: currentUser.phone,
        type: 'redemption',
        points: -rew.required_points,
        description: `Redeemed ${rew.title_en} (${couponCode})`,
        description_bn: `রিডিম করেছেন: ${rew.title_bn} (${couponCode})`,
        created_at: new Date().toISOString(),
      });
      (Store as any)._saveLocalData(data);
    }

    updateCurrentUser({
      points: newPoints,
      claimed_vouchers: [
        ...(currentUser.claimed_vouchers || []),
        {
          id: newRedemption.id,
          code: couponCode,
          titleBn: rew.title_bn,
          titleEn: rew.title_en,
          discountType: 'fixed',
          discountValue: rew.discount_amount,
          minOrder: rew.min_order,
          claimedAt: newRedemption.created_at,
          used: false,
        },
      ],
    });

    alert(
      lang === 'bn'
        ? `অভিনন্দন! সফলভাবে রিডিম হয়েছে। আপনার কুপন কোড: ${couponCode}`
        : `Congratulations! Successfully redeemed. Your coupon code: ${couponCode}`
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Top Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {lang === 'bn' ? 'পেঙ্গুপয়েন্টস ও লয়্যালটি রিওয়ার্ডস' : 'PenguPoints & Loyalty Rewards'}
            </h1>
            <p className="text-xs text-slate-500">
              {lang === 'bn' ? 'পয়েন্ট জমিয়ে ডিসকাউন্ট ও ফ্রি ভাউচার নিন' : 'Earn points & redeem exclusive discount vouchers'}
            </p>
          </div>
        </div>

        {/* 1. Points Overview Card */}
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 p-6 rounded-3xl text-white shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-200" />
              <span className="text-xs font-extrabold tracking-wider uppercase bg-white/20 px-3 py-1 rounded-full">
                {lang === 'bn' ? 'অ্যাভেইলেবল ব্যালেন্স' : 'Available Balance'}
              </span>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/90 text-white text-xs font-bold">
              ● {lang === 'bn' ? 'অ্যাক্টিভ মেম্বার' : 'Active Status'}
            </span>
          </div>

          <div>
            <h2 className="text-4xl sm:text-5xl font-black tracking-tight font-mono">{userPoints}</h2>
            <p className="text-xs sm:text-sm font-bold text-amber-100 mt-1">
              {lang === 'bn' ? 'পেঙ্গুপয়েন্টস উপলব্ধ' : 'PenguPoints Available'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/25 text-xs text-amber-50">
            <div>
              <span className="block text-amber-200 text-[10px] uppercase font-bold">{lang === 'bn' ? 'মোট অর্জিত' : 'Total Earned'}</span>
              <span className="text-base font-black font-mono">+{totalEarned || userPoints}</span>
            </div>
            <div>
              <span className="block text-amber-200 text-[10px] uppercase font-bold">{lang === 'bn' ? 'মোট রিডিমড' : 'Total Redeemed'}</span>
              <span className="text-base font-black font-mono">-{totalRedeemed}</span>
            </div>
          </div>
        </div>

        {/* 2. Next Reward Milestone & Progress */}
        <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF6B1A]" />
              <span className="text-xs font-extrabold text-slate-900">
                {lang === 'bn' ? 'পরবর্তী রিওয়ার্ড টার্গেট' : 'Next Reward Milestone'}
              </span>
            </div>
            <span className="text-xs font-extrabold text-[#FF6B1A] font-mono">
              {nextReward ? (lang === 'bn' ? nextReward.title_bn : nextReward.title_en) : ''}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="w-full h-3 rounded-full bg-orange-100 overflow-hidden">
              <div
                className="h-full bg-[#FF6B1A] rounded-full transition-all duration-700"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>{userPoints} / {nextMilestone} pts</span>
              <span className="text-[#FF6B1A]">
                {lang === 'bn' ? `${pointsNeeded} পয়েন্ট বাকি` : `${pointsNeeded} pts left`}
              </span>
            </div>
          </div>
        </div>

        {/* 3. How to Earn Points */}
        <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#FF6B1A]" />
            <span>{lang === 'bn' ? 'কিভাবে পেঙ্গুপয়েন্টস অর্জন করবেন' : 'How to Earn PenguPoints'}</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-orange-50 border border-orange-100 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center font-black shrink-0">
                ৳
              </div>
              <div>
                <h4 className="font-extrabold text-slate-900">{lang === 'bn' ? 'খাবার অর্ডার' : 'Food Purchases'}</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {lang === 'bn' ? `প্রতি ১০ টাকায় ${earningRules.points_per_10_bdt || 1} পয়েন্ট (ডেলিভারি চার্জ বাদ দিয়ে)` : `${earningRules.points_per_10_bdt || 1} pt per ৳10 spent (excluding delivery)`}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-100 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black shrink-0">
                ★
              </div>
              <div>
                <h4 className="font-extrabold text-slate-900">{lang === 'bn' ? 'পণ্য রিভিউ' : 'Verified Reviews'}</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {lang === 'bn' ? `প্রতিটি ডেলিভারি পণ্যের রিভিওতে +${earningRules.review_bonus || 5} পয়েন্ট` : `+${earningRules.review_bonus || 5} points for each verified review`}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-black shrink-0">
                🎉
              </div>
              <div>
                <h4 className="font-extrabold text-slate-900">{lang === 'bn' ? 'প্রথম অর্ডার বোনাস' : 'First Order Bonus'}</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {lang === 'bn' ? `প্রথম সফল ডেলিভারিতে ইনস্ট্যান্ট +${earningRules.first_order_bonus || 20} পয়েন্ট` : `Instant +${earningRules.first_order_bonus || 20} points on your first delivered order`}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-purple-50 border border-purple-100 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-purple-500 text-white flex items-center justify-center font-black shrink-0">
                🤝
              </div>
              <div>
                <h4 className="font-extrabold text-slate-900">{lang === 'bn' ? 'রেফারেল বোনাস' : 'Referral Bonus'}</h4>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {lang === 'bn' ? `বন্ধুর প্রথম অর্ডারে +${earningRules.referral_bonus || 20} পয়েন্ট` : `+${earningRules.referral_bonus || 20} points when a referred friend orders`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Rewards Catalog */}
        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 px-1">
            {lang === 'bn' ? 'রিওয়ার্ডস ক্যাটালগ ও রিডেম্পশন' : 'Rewards Catalog & Redemption'}
          </h3>

          <div className="space-y-3">
            {rewards.map((rew) => {
              const canClaim = userPoints >= rew.required_points;
              return (
                <div key={rew.id} className="bg-white p-4 sm:p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Gift className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {lang === 'bn' ? rew.title_bn : rew.title_en}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {lang === 'bn' ? `সর্বনিম্ন অর্ডার: ৳${rew.min_order}` : `Min order: ৳${rew.min_order}`}
                      </p>
                      <span className="inline-block mt-1.5 text-xs font-extrabold font-mono text-[#FF6B1A] bg-orange-50 px-2.5 py-0.5 rounded-full">
                        {rew.required_points} {lang === 'bn' ? 'পয়েন্ট' : 'Points'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canClaim}
                    onClick={() => handleRedeemReward(rew)}
                    className={`px-4 py-2.5 rounded-full text-xs font-extrabold transition-all shrink-0 cursor-pointer ${
                      canClaim
                        ? 'bg-[#FF6B1A] hover:bg-[#E85B0D] text-white shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)]'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {lang === 'bn' ? 'রিডিম করুন' : 'Claim'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 5. Recent Point History */}
        <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-700" />
            <span>{lang === 'bn' ? 'সাম্প্রতিক পয়েন্ট ট্রানজ্যাকশন হিস্ট্রি' : 'Recent Point Transaction History'}</span>
          </h3>

          {transactions.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              {lang === 'bn' ? 'কোনো পয়েন্ট ট্রানজ্যাকশন নেই।' : 'No point transactions yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {transactions.map((tx) => {
                const isEarned = tx.points > 0;
                return (
                  <div key={tx.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900">
                        {lang === 'bn' ? tx.description_bn || tx.description : tx.description}
                      </h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(tx.created_at).toLocaleDateString()} • {tx.order_code ? `Order: ${tx.order_code}` : tx.type.toUpperCase()}
                      </p>
                    </div>
                    <span className={`text-xs font-black font-mono px-2.5 py-1 rounded-full ${
                      isEarned ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {isEarned ? `+${tx.points}` : tx.points} pts
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
