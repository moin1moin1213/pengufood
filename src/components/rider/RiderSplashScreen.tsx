import React, { useEffect, useState } from 'react';
import riderScooterMascot from '../../assets/images/rider_penguin_scooter_1794727520194.jpg';

interface RiderSplashScreenProps {
  onDone?: () => void;
}

export const RiderSplashScreen: React.FC<RiderSplashScreenProps> = ({ onDone }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('pengufood_rider_splash_seen') !== 'true';
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, 1350);
    const hideTimer = setTimeout(() => {
      sessionStorage.setItem('pengufood_rider_splash_seen', 'true');
      setVisible(false);
      onDone?.();
    }, 1700);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [visible, onDone]);

  if (!visible) return null;

  const dismissNow = () => {
    sessionStorage.setItem('pengufood_rider_splash_seen', 'true');
    setVisible(false);
    onDone?.();
  };

  return (
    <div
      onClick={dismissNow}
      className={`fixed inset-0 z-50 bg-white flex flex-col items-center justify-between py-12 px-6 text-center select-none cursor-pointer overflow-hidden transition-all duration-400 ${
        fading ? 'opacity-0 scale-[0.98] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Top-Left & Top-Right Orange Wave Curves */}
      <svg
        viewBox="0 0 360 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute top-0 left-0 w-72 sm:w-96 h-auto"
        aria-hidden="true"
      >
        <path
          d="M0 0H265C218 42 152 46 92 78C45 104 18 118 0 120V0Z"
          fill="#FF6B1A"
        />
      </svg>

      <svg
        viewBox="0 0 220 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute top-0 right-0 w-44 sm:w-64 h-auto"
        aria-hidden="true"
      >
        <path
          d="M220 0H52C104 28 148 36 184 68C204 86 214 98 220 110V0Z"
          fill="#FF6B1A"
        />
      </svg>

      {/* Bottom Orange Wave */}
      <svg
        viewBox="0 0 400 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-24 sm:h-28"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 44C96 86 226 106 400 22V110H0V44Z"
          fill="#FF6B1A"
        />
      </svg>

      {/* Top Brand Header */}
      <div className="relative z-10 pt-8 sm:pt-10">
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
          <span className="text-[#1E2026]">Pengu</span>
          <span className="text-[#FF6B1A]">Food</span>
        </h1>
        <p className="mt-1.5 text-sm sm:text-base font-semibold italic text-[#1E2026]/80">
          Deliver Happiness...
        </p>
      </div>

      {/* Central Penguin on Scooter Mascot */}
      <div className="relative z-10 w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center my-2">
        <div className="absolute inset-4 rounded-full bg-orange-100/70 blur-2xl" />
        <img
          src={riderScooterMascot}
          alt="PenguFood Rider Mascot"
          className="relative w-full h-full object-contain rounded-3xl select-none pointer-events-none"
        />
      </div>

      {/* Bottom Rider Partner Caption & Stepper Dots */}
      <div className="relative z-10 pb-8 sm:pb-10 flex flex-col items-center">
        <p className="text-lg sm:text-xl font-extrabold text-[#1E2026]">
          Rider Partner
        </p>
        <p className="text-xs sm:text-sm font-medium text-slate-600 mt-1">
          Join the PenguFood Family
        </p>

        <div className="mt-5 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B1A]" />
          <span className="w-2 h-2 rounded-full bg-[#F7C5A8]" />
          <span className="w-2 h-2 rounded-full bg-[#F7C5A8]" />
          <span className="w-2 h-2 rounded-full bg-[#F7C5A8]" />
        </div>
      </div>
    </div>
  );
};
