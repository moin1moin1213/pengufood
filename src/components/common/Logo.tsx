import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'full' | 'icon-only' | 'light';
  showTagline?: boolean;
  className?: string;
  onClick?: () => void;
  onFourClicks?: () => void;
}

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  variant = 'full',
  showTagline = false,
  className = '',
  onClick,
  onFourClicks,
}) => {
  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
  };

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  const clickCountRef = React.useRef(0);
  const lastClickRef = React.useRef(0);

  const handleClick = () => {
    const now = Date.now();
    if (now - lastClickRef.current < 900) {
      clickCountRef.current += 1;
    } else {
      clickCountRef.current = 1;
    }
    lastClickRef.current = now;

    // Inside Admin Panel: 4 clicks on Logo unlocks Super Admin Settings!
    if (onFourClicks) {
      if (clickCountRef.current >= 4) {
        clickCountRef.current = 0;
        onFourClicks();
      }
      return;
    }

    // Customer site: 3 clicks on Logo opens Admin Login/Portal
    if (clickCountRef.current >= 3) {
      clickCountRef.current = 0;
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/admin');
        window.dispatchEvent(new PopStateEvent('popstate'));
        return;
      }
    }

    if (onClick) {
      onClick();
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer select-none group shrink-0 ${className}`}
    >
      <div className="relative shrink-0 flex items-center justify-center">
        <img
          src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
          alt="PenguFood Logo Mascot"
          className={`${iconSizes[size]} object-contain drop-shadow-sm group-hover:scale-105 transition-transform duration-200`}
          onError={(e) => {
            // Fallback to square logo
            (e.target as HTMLImageElement).src = '/assets/aistudio/20261025_154748_5f8d8822.png';
          }}
        />
      </div>

      {variant !== 'icon-only' && (
        <div className="flex flex-col tracking-tight font-extrabold whitespace-nowrap leading-tight shrink-0">
          <div className="flex items-center">
            <span
              className={`${textSizes[size]} ${
                variant === 'light' ? 'text-white' : 'text-[#202124]'
              }`}
            >
              Pengu
            </span>
            <span className={`${textSizes[size]} text-[#FF6B1A]`}>Food</span>
          </div>
          {showTagline && (
            <span className="text-[9px] sm:text-[10px] font-bold text-orange-600/90 tracking-tight leading-none mt-0.5">
              Family time, Food time
            </span>
          )}
        </div>
      )}
    </div>
  );
};
