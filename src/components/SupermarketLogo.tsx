import React from 'react';

interface SupermarketLogoProps {
  storeName: string;
  size?: 'sm' | 'md' | 'lg';
}

export const SupermarketLogo: React.FC<SupermarketLogoProps> = ({
  storeName,
  size = 'md',
}) => {
  const key = storeName.trim().toLowerCase();
  const dims =
    size === 'sm'
      ? 'h-8 w-12 text-[10px]'
      : size === 'lg'
        ? 'h-12 w-20 text-sm'
        : 'h-10 w-16 text-xs';

  // Aldi
  if (key.includes('aldi')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#00205B] border border-[#00B5E2] flex flex-col items-center justify-center px-1.5 shadow-xs select-none overflow-hidden relative`}
        aria-label="Aldi logo"
      >
        <div className="flex items-center gap-0.5 mb-0.5">
          <span className="w-1.5 h-2.5 rounded-xs bg-[#00B5E2]" />
          <span className="w-1.5 h-2.5 rounded-xs bg-[#F7941D]" />
          <span className="w-1.5 h-2.5 rounded-xs bg-[#E31837]" />
        </div>
        <span className="font-black tracking-widest text-white leading-none text-[10px]">
          ALDI
        </span>
      </div>
    );
  }

  // Lidl
  if (key.includes('lidl')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#0050AA] border border-[#003E85] flex items-center justify-center shadow-xs select-none`}
        aria-label="Lidl logo"
      >
        <div className="w-7 h-7 rounded-full bg-[#FFF000] border-2 border-[#E60A14] flex items-center justify-center">
          <span className="font-black text-[#0050AA] text-[10px] tracking-tight leading-none">
            Lidl
          </span>
        </div>
      </div>
    );
  }

  // Asda
  if (key.includes('asda')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#68A51C] border border-[#518414] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Asda logo"
      >
        <span className="font-black tracking-wider text-white leading-none text-[12px]">
          ASDA
        </span>
        <span className="w-8 h-0.5 bg-white/90 rounded-full mt-0.5" />
      </div>
    );
  }

  // Tesco
  if (key.includes('tesco')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-white border border-slate-300 flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Tesco logo"
      >
        <span className="font-black tracking-tight text-[#00539F] leading-none text-[11px]">
          TESCO
        </span>
        <div className="flex items-center gap-0.5 mt-0.5">
          <span className="w-1.5 h-1 bg-[#EE1C2E] -skew-x-12" />
          <span className="w-1.5 h-1 bg-[#EE1C2E] -skew-x-12" />
          <span className="w-1.5 h-1 bg-[#EE1C2E] -skew-x-12" />
          <span className="w-1.5 h-1 bg-[#EE1C2E] -skew-x-12" />
          <span className="w-1.5 h-1 bg-[#EE1C2E] -skew-x-12" />
        </div>
      </div>
    );
  }

  // Morrisons
  if (key.includes('morrison')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#004D2A] border border-[#00381E] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Morrisons logo"
      >
        <span className="font-black text-[#FFC20E] leading-none text-[13px]">M</span>
        <span className="font-bold text-white leading-none text-[7.5px] tracking-tight mt-0.5">
          Morrisons
        </span>
      </div>
    );
  }

  // Sainsbury's
  if (key.includes('sainsbury')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#F06C00] border border-[#CC5B00] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Sainsbury's logo"
      >
        <span className="font-extrabold tracking-tight text-white leading-none text-[9px] text-center">
          Sainsbury&apos;s
        </span>
      </div>
    );
  }

  // Waitrose
  if (key.includes('waitrose')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#5C8A28] border border-[#49701D] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Waitrose logo"
      >
        <span className="font-extrabold tracking-tight text-white leading-none text-[9.5px]">
          Waitrose
        </span>
      </div>
    );
  }

  // Co-op
  if (key.includes('co-op') || key.includes('coop')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#00B1E7] border border-[#008FBA] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Co-op logo"
      >
        <span className="font-black text-white leading-none text-[11px]">co-op</span>
      </div>
    );
  }

  // Iceland
  if (key.includes('iceland')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#D71920] border border-[#AD1117] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Iceland logo"
      >
        <span className="font-black text-white leading-none text-[10px]">Iceland</span>
      </div>
    );
  }

  // M&S
  if (key.includes('m&s') || key.includes('marks')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-slate-950 border border-slate-700 flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="M&S Food logo"
      >
        <span className="font-black tracking-wider text-white leading-none text-[11px]">
          M&amp;S
        </span>
      </div>
    );
  }

  // Generic supermarket badge fallback
  const initials = storeName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`${dims} shrink-0 rounded-lg bg-slate-800 border border-slate-700 flex flex-col items-center justify-center px-1 shadow-xs select-none`}
      aria-label={`${storeName} logo`}
    >
      <span className="font-black text-amber-300 leading-none text-[12px]">
        {initials || 'ST'}
      </span>
    </div>
  );
};
