import React from 'react';

/**
 * Clean geometric monogram icon ("Pe") modeled after classic desktop
 * imaging workstations (crisp at 16px favicon through 48px splash sizes).
 */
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
      aria-hidden="true"
    >
      <rect x="1" y="1" width="30" height="30" rx="6" fill="#0d1b2a" stroke="#3b82f6" strokeWidth="2" />
      <text
        x="16"
        y="21.5"
        textAnchor="middle"
        fill="#60a5fa"
        fontFamily="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
        fontWeight="700"
        fontSize="15.5"
        letterSpacing="-0.5"
      >
        Pe
      </text>
    </svg>
  );
};

export const PhotoEditoooIcon = PhotoeditoooIcon;

export const PhotoeditoooLogo: React.FC<{
  className?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({ className = '', showText = true, size = 'md' }) => {
  const iconSize = size === 'xl' ? 34 : size === 'lg' ? 26 : size === 'md' ? 20 : 18;
  const textSize =
    size === 'xl'
      ? 'text-xl sm:text-2xl'
      : size === 'lg'
      ? 'text-base sm:text-lg'
      : size === 'md'
      ? 'text-sm'
      : 'text-xs';

  return (
    <div className={`flex items-center space-x-2 select-none shrink-0 ${className}`}>
      <PhotoeditoooIcon size={iconSize} />
      {showText && (
        <span className={`font-semibold tracking-tight text-pea-bright whitespace-nowrap ${textSize}`}>
          PhotoEditooo
        </span>
      )}
    </div>
  );
};

export const PhotoEditoooLogo = PhotoeditoooLogo;
