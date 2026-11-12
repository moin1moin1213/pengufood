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
      className={`fixed inset-0 z-50 bg-gradient-to-b from-orange-50 via-white to-orange-50 flex flex-col items-center justify-center p-6 text-center select-none cursor-pointer transition-all duration-400 ${
        fading ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Decorative Floating Food Emojis */}
      <div className="relative flex items-center justify-center mb-6">
        {/* Soft Ambient Radial Glow */}
        <div className="absolute -inset-10 bg-gradient-to-tr from-[#FF6B1A]/25 via-amber-400/20 to-orange-500/20 rounded-full blur-2xl animate-pulse" />

        {/* Outer Rotating Glowing Dashed Ring */}
        <div className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border-2 border-dashed border-[#FF6B1A]/40 animate-[spin_12s_linear_infinite]" />

        {/* Orbiting Food Particles */}
        <div className="absolute -top-3 -right-2 text-xl sm:text-2xl animate-bounce [animation-duration:2.5s]">
          🍔
        </div>
        <div className="absolute -bottom-2 -left-2 text-xl sm:text-2xl animate-bounce [animation-duration:2.8s] [animation-delay:0.3s]">
          🍕
        </div>
        <div className="absolute -top-1 -left-3 text-lg sm:text-xl animate-bounce [animation-duration:2.2s] [animation-delay:0.6s]">
          🍗
        </div>
        <div className="absolute -bottom-3 -right-1 text-lg sm:text-xl animate-bounce [animation-duration:3s] [animation-delay:0.4s]">
          🥤
        </div>

        {/* Central Mascot Badge with Smooth Levitation */}
        <div className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-white p-2.5 shadow-2xl shadow-orange-500/25 border-4 border-[#FF6B1A]/20 flex items-center justify-center transform animate-[bounce_3s_ease-in-out_infinite]">
          <img
            src="/icon-192.png"
            alt="PenguFood Logo"
            className="w-full h-full object-contain rounded-full drop-shadow-md select-none pointer-events-none"
          />

          {/* Cooking Steam SVG Waves */}
          <div className="absolute -top-4 flex items-center gap-1 opacity-80">
            <span className="w-1.5 h-3 bg-[#FF6B1A]/70 rounded-full animate-[ping_1.8s_ease-in-out_infinite]" />
            <span className="w-1.5 h-4 bg-amber-500/70 rounded-full animate-[ping_1.8s_ease-in-out_infinite] [animation-delay:0.3s]" />
            <span className="w-1.5 h-3 bg-[#FF6B1A]/70 rounded-full animate-[ping_1.8s_ease-in-out_infinite] [animation-delay:0.6s]" />
          </div>
        </div>
      </div>

      {/* Typography */}
      <div className="relative z-10 space-y-1.5 max-w-xs sm:max-w-sm">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 flex items-center justify-center gap-1">
          <span>Pengu</span>
          <span className="text-[#FF6B1A] drop-shadow-xs">Food</span>
        </h1>

        <p className="text-xs sm:text-sm font-extrabold text-[#FF6B1A] tracking-wider uppercase">
          Family time, Food time
        </p>

        <p className="text-xs text-slate-500 font-medium">
          মঠবাড়িয়া, পিরোজপুরের এক নম্বর অনলাইন ফুড ডেলিভারি
        </p>
      </div>

      {/* Smooth Shimmering Liquid Progress Bar */}
      <div className="relative z-10 mt-6 w-44 sm:w-52 h-2 bg-orange-100 rounded-full overflow-hidden p-0.5 shadow-inner">
        <div className="h-full bg-gradient-to-r from-[#FF6B1A] via-amber-400 to-[#FF6B1A] rounded-full animate-pulse w-full shadow-xs" />
      </div>

      {/* 3 Bouncing Sync Dots */}
      <div className="relative z-10 mt-3 flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-[#FF6B1A] animate-bounce [animation-duration:1s]" />
        <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce [animation-duration:1s] [animation-delay:0.2s]" />
        <span className="w-2 h-2 rounded-full bg-orange-600 animate-bounce [animation-duration:1s] [animation-delay:0.4s]" />
      </div>
    </div>
  );
};
