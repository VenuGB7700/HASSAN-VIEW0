import React, { useState } from 'react';

interface BrandLogoProps {
  src?: string;
  size?: number;
  className?: string;
}

const DEFAULT_LOGO = '/assets/aistudio/WhatsApp_Image__9dff829a.jpeg';

export const BrandLogo: React.FC<BrandLogoProps> = ({
  src = DEFAULT_LOGO,
  size = 44,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-full border border-[#C9A227]/60 bg-white ${className}`}
    >
      {!failed ? (
        <img
          src={src || DEFAULT_LOGO}
          alt="HASSAN VIEW Logo"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover scale-[1.06]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#121216] font-display text-sm font-bold text-[#E5C158]">
          HV
        </div>
      )}
    </div>
  );
};
