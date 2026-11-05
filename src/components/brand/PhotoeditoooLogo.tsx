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
      <defs>
        {/* Background Obsidian Glass Gradient */}
        <linearGradient id="peBg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e222d" />
          <stop offset="100%" stopColor="#0c0e14" />
        </linearGradient>

        {/* Micro-Border Precision Stroke */}
        <linearGradient id="peBorder" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.6" />
          <stop offset="50%" stopColor="#6366f1" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
        </linearGradient>

        {/* Primary Vector 'P' / Pen Facet (Cyan to Royal Blue to Indigo) */}
        <linearGradient id="peGrad1" x1="8" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>

        {/* Secondary Layered Aperture Facet (Magenta to Violet) */}
        <linearGradient id="peGrad2" x1="26" y1="7" x2="6" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ec4899" />
          <stop offset="60%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>

        {/* Soft Radial Ambient Core Glow */}
        <radialGradient id="peGlow" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 1. Base Squircle Container */}
      <rect width="32" height="32" rx="7.5" fill="url(#peBg)" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7" stroke="url(#peBorder)" strokeWidth="1" />

      {/* 2. Ambient Core Glow */}
      <circle cx="16" cy="15" r="10" fill="url(#peGlow)" />

      {/* 3. Layered Prism Diamond (Layer Raster Geometry) */}
      <path
        d="M16 6.5L25 15.5L16 24.5L7 15.5Z"
        stroke="url(#peGrad2)"
        strokeWidth="2"
        strokeLinejoin="round"
        opacity="0.85"
      />

      {/* 4. Stylized Dimensional 'P' Vector Ribbon (Precision & Vector Tools) */}
      <path
        d="M10.5 24V9C10.5 7.6 11.6 6.5 13 6.5H18C21 6.5 23.5 8.8 23.5 11.8C23.5 14.8 21 17.1 18 17.1H11"
        stroke="url(#peGrad1)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 5. Specular Focal Core Jewel (Creative Aperture Focus) */}
      <circle cx="16.5" cy="11.8" r="1.6" fill="#ffffff" />
      <circle cx="16.5" cy="11.8" r="3" stroke="#38bdf8" strokeWidth="0.8" opacity="0.8" />
    </svg>
  );
};

export const PhotoEditoooIcon = PhotoeditoooIcon;

export const PhotoeditoooLogo: React.FC<{
  className?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({
  className = '',
  showText = true,
  size = 'md',
}) => {
  const iconSize = size === 'xl' ? 36 : size === 'lg' ? 28 : size === 'md' ? 22 : 18;
  const textSize =
    size === 'xl'
      ? 'text-2xl sm:text-3xl'
      : size === 'lg'
      ? 'text-lg sm:text-xl'
      : size === 'md'
      ? 'text-sm'
      : 'text-xs';

  return (
    <div className={`flex items-center space-x-2.5 select-none shrink-0 ${className}`}>
      <PhotoeditoooIcon size={iconSize} />
      {showText && (
        <span className={`font-black tracking-tight whitespace-nowrap flex items-center ${textSize}`}>
          <span className="text-pea-bright font-extrabold">Photo</span>
          <span className="text-sky-400 font-bold">Editooo</span>
        </span>
      )}
    </div>
  );
};

export const PhotoEditoooLogo = PhotoeditoooLogo;
