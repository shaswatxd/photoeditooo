import React from 'react';

export const PhotoeditoooIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 18,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
    >
      {/* Dark rounded icon container */}
      <rect width="32" height="32" rx="7" fill="#15171c" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="6.5" stroke="#2c303c" />

      {/* Outer lens ring with aperture ticks */}
      <circle cx="16" cy="16" r="9" stroke="#3b82f6" strokeWidth="2.2" />
      <circle cx="16" cy="16" r="4.2" fill="#3b82f6" />

      {/* Precision lens crosshair tick marks */}
      <line x1="16" y1="3.5" x2="16" y2="5.5" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="16" y1="26.5" x2="16" y2="28.5" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="3.5" y1="16" x2="5.5" y2="16" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="26.5" y1="16" x2="28.5" y2="16" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
};

export const PhotoeditoooLogo: React.FC<{ className?: string; showText?: boolean }> = ({
  className = '',
  showText = true,
}) => {
  return (
    <div className={`flex items-center space-x-2 select-none shrink-0 ${className}`}>
      <PhotoeditoooIcon size={18} />
      {showText && (
        <span className="font-semibold text-pea-bright text-xs tracking-tight whitespace-nowrap hidden sm:inline">
          photoeditooo
        </span>
      )}
    </div>
  );
};
