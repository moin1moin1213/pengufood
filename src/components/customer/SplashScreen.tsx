import React, { useEffect, useState } from 'react';

export const SplashScreen: React.FC = () => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('pengufood_splash_seen') !== 'true';
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, 1300);
    const hideTimer = setTimeout(() => {
      sessionStorage.setItem('pengufood_splash_seen', 'true');
      setVisible(false);
    }, 1650);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  const dismissNow = () => {
    sessionStorage.setItem('pengufood_splash_seen', 'true');
    setVisible(false);
  };

  return (
    <div
      onClick={dismissNow}
      className={`fixed inset-0 z-50 bg-gradient-to-b from-orange-50 via-white to-orange-50 flex flex-col items-center justify-center p-6 text-center select-none cursor-pointer transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative mb-4">
        <div className="absolute -inset-4 bg-[#FF6B1A]/15 rounded-full blur-2xl animate-pulse" />
        <img
          src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
          alt="PenguFood Mascot"
          className="relative w-32 h-32 sm:w-40 sm:h-40 object-contain drop-shadow-xl"
        />
      </div>

      <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#202124]">
        Pengu<span className="text-[#FF6B1A]">Food</span>
      </h1>
      <p className="text-sm sm:text-base font-extrabold text-[#FF6B1A] mt-1 tracking-wide">
        Family time, Food time
      </p>
      <p className="text-xs text-slate-500 mt-2 max-w-xs">
        মঠবাড়িয়া, পিরোজপুরের দ্রুততম অনলাইন ফুড ডেলিভারি সার্ভিস
      </p>

      <div className="mt-6 w-36 h-1.5 bg-orange-100 rounded-full overflow-hidden">
        <div className="h-full bg-[#FF6B1A] rounded-full animate-pulse w-full" />
      </div>
    </div>
  );
};
