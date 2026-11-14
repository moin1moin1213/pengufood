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
      className={`fixed inset-0 z-50 bg-gradient-to-b from-[#E64900] via-[#F25C05] to-[#FF7629] flex flex-col items-center justify-center p-6 text-center select-none cursor-pointer transition-all duration-400 ${
        fading ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Central PenguFood Mascot */}
      <div className="relative flex items-center justify-center mb-6">
        <div className="absolute -inset-6 bg-white/15 rounded-full blur-2xl" />
        <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-full bg-white/15 backdrop-blur-xs p-3 shadow-[0_20px_45px_-12px_rgba(0,0,0,0.28)] border border-white/25 flex items-center justify-center animate-[bounce_3s_ease-in-out_infinite]">
          <img
            src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
            alt="PenguFood Mascot"
            className="w-full h-full object-contain rounded-full drop-shadow-md select-none pointer-events-none"
          />
        </div>
      </div>

      {/* Brand Wordmark & Tagline */}
      <div className="relative z-10 space-y-2 max-w-xs sm:max-w-sm">
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white drop-shadow-xs">
          PenguFood
        </h1>

        <p className="text-sm sm:text-base font-bold italic text-white/95 tracking-wide">
          Family Time, Food Time...
        </p>

        <div className="w-24 h-0.5 bg-white/45 rounded-full mx-auto mt-1" />
      </div>

      {/* 3 Minimal White Sync Dots */}
      <div className="relative z-10 mt-10 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-white animate-bounce [animation-duration:1s]" />
        <span className="w-2.5 h-2.5 rounded-full bg-white/75 animate-bounce [animation-duration:1s] [animation-delay:0.2s]" />
        <span className="w-2.5 h-2.5 rounded-full bg-white/50 animate-bounce [animation-duration:1s] [animation-delay:0.4s]" />
      </div>
    </div>
  );
};
