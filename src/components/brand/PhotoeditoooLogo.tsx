import React from 'react';

/** The "Pe" mark: white on black, drawn as shapes so it needs no font. Same as public/favicon.svg and the app icons. */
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
      <path fill="#080808" d="M0 0h32v32H0z" />
      <path fill="#ffffff" transform="scale(1.053)" d="M7.5 21.94V9.96H11.99Q13.82 9.96 14.86 10.97Q15.91 11.97 15.91 13.74Q15.91 15.42 14.86 16.41Q13.82 17.4 11.99 17.4H9.79V21.94ZM9.79 15.4H11.87Q12.69 15.4 13.16 14.96Q13.64 14.52 13.64 13.74Q13.64 12.87 13.18 12.41Q12.72 11.94 11.87 11.94H9.79ZM20.87 22.04Q19.72 22.04 18.87 21.6Q18.03 21.16 17.56 20.26Q17.09 19.36 17.09 17.97V16.87Q17.09 14.84 18.08 13.82Q19.08 12.81 20.81 12.81Q22.52 12.81 23.51 13.83Q24.5 14.86 24.5 16.87V18.08H19.23V18.31Q19.23 19.33 19.68 19.76Q20.13 20.19 20.96 20.19Q21.6 20.19 21.97 19.92Q22.35 19.64 22.36 19.16L22.38 19.11H24.43V19.19Q24.43 20.06 24 20.69Q23.57 21.33 22.77 21.69Q21.97 22.04 20.87 22.04ZM19.23 16.6H22.35V16.36Q22.35 15.5 21.97 15.08Q21.58 14.65 20.81 14.65Q20.04 14.65 19.64 15.09Q19.23 15.53 19.23 16.55Z" />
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
