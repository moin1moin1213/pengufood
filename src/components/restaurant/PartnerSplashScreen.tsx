import React, { useEffect, useState } from 'react';

interface PartnerSplashScreenProps {
  onDone?: () => void;
}

export const PartnerSplashScreen: React.FC<PartnerSplashScreenProps> = ({ onDone }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('pengufood_partner_splash_seen') !== 'true';
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, 1300);
    const hideTimer = setTimeout(() => {
      sessionStorage.setItem('pengufood_partner_splash_seen', 'true');
      setVisible(false);
      onDone?.();
    }, 1650);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [visible, onDone]);

  if (!visible) return null;

  const dismissNow = () => {
    sessionStorage.setItem('pengufood_partner_splash_seen', 'true');
    setVisible(false);
    onDone?.();
  };

  return (
    <div
      onClick={dismissNow}
      className={`fixed inset-0 z-50 bg-white flex flex-col items-center justify-center p-6 text-center select-none cursor-pointer overflow-hidden transition-all duration-400 ${
        fading ? 'opacity-0 scale-98 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Top-Left Orange Wave Corner with Food Doodle Accent */}
      <svg
        viewBox="0 0 320 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute top-0 left-0 w-60 sm:w-80 h-auto"
        aria-hidden="true"
      >
        <path
          d="M0 0H245C208 64 176 92 122 118C68 144 40 190 0 248V0Z"
          fill="#FF6B1A"
        />
        {/* Subtle White Food Doodles inside Orange Corner */}
        <g stroke="white" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M44 46L90 30L64 82Z" />
          <circle cx="58" cy="52" r="4" />
          <circle cx="72" cy="48" r="3" />
          <path d="M126 36C126 24 148 24 148 36H126Z" />
          <rect x="124" y="38" width="26" height="5" rx="2.5" />
          <path d="M126 45H148C148 51 143 54 137 54C131 54 126 51 126 45Z" />
        </g>
      </svg>

      {/* Subtle Line-Art Food Doodles on Top-Right & Mid-Canvas */}
      <svg
        viewBox="0 0 180 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute top-6 right-4 w-32 sm:w-44 h-auto opacity-45"
        aria-hidden="true"
      >
        <g stroke="#F1C2A6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M62 66C62 50 96 50 96 66H62Z" />
          <rect x="60" y="68" width="38" height="6" rx="3" />
          <path d="M62 76H96C96 84 88 88 79 88C70 88 62 84 62 76Z" />
          <circle cx="122" cy="118" r="20" />
          <path d="M110 118H134" />
          <path d="M122 106V130" />
        </g>
      </svg>

      {/* Bottom-Right Orange Curved Wave */}
      <svg
        viewBox="0 0 360 150"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute bottom-0 right-0 w-full max-w-md h-auto"
        aria-hidden="true"
      >
        <path
          d="M360 150H0C62 146 138 140 212 104C276 74 322 40 360 0V150Z"
          fill="#FF6B1A"
        />
      </svg>

      {/* Central Mascot */}
      <div className="relative z-10 flex flex-col items-center max-w-xs sm:max-w-sm">
        <div className="relative w-36 h-36 sm:w-44 sm:h-44 mb-5 flex items-center justify-center">
          <div className="absolute inset-2 rounded-full bg-orange-100/80 blur-xl" />
          <div className="relative w-full h-full rounded-full bg-white p-2 shadow-[0_18px_40px_-14px_rgba(255,107,26,0.28)] border-2 border-orange-100 flex items-center justify-center">
            <img
              src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
              alt="PenguFood Partner Mascot"
              className="w-full h-full object-contain rounded-full select-none pointer-events-none"
            />
          </div>
        </div>

        {/* Brand Wordmark */}
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
          <span className="text-[#202124]">Pengu</span>
          <span className="text-[#FF6B1A]">Food</span>
        </h1>

        <p className="text-base sm:text-lg font-extrabold text-[#202124] mt-1.5">
          Restaurant Partner
        </p>

        <p className="text-sm text-slate-600 font-semibold mt-4 max-w-[230px] leading-snug">
          Grow Your Restaurant with PenguFood
        </p>

        {/* 4 Bottom Dots Indicator */}
        <div className="mt-8 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B1A]" />
          <span className="w-2 h-2 rounded-full bg-[#F7C5A8]" />
          <span className="w-2 h-2 rounded-full bg-[#F7C5A8]" />
          <span className="w-2 h-2 rounded-full bg-[#F7C5A8]" />
        </div>
      </div>
    </div>
  );
};
