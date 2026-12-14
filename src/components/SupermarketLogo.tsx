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

  // Woolworths (AU / NZ)
  if (key.includes('woolworth')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#125430] border border-[#178841] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Woolworths logo"
      >
        <span className="font-black text-[#95D600] leading-none text-[13px]">W</span>
        <span className="font-bold text-white leading-none text-[7px] tracking-tight mt-0.5 truncate max-w-full">
          Woolworths
        </span>
      </div>
    );
  }

  // Coles (AU)
  if (key.includes('coles')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#E01A22] border border-[#B51218] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Coles logo"
      >
        <span className="font-black tracking-tight text-white leading-none text-[13px]">
          coles
        </span>
      </div>
    );
  }

  // Harris Farm Markets (Sydney / NSW)
  if (key.includes('harris farm')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#1E4620] border border-[#2D6A31] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Harris Farm Markets logo"
      >
        <span className="font-black text-[#B7E15A] leading-none text-[8px] uppercase tracking-wider">
          Harris
        </span>
        <span className="font-bold text-white leading-none text-[8px] mt-0.5">Farm</span>
      </div>
    );
  }

  // IGA
  if (key === 'iga' || key.startsWith('iga ')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#D31125] border border-[#9E0B1A] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="IGA logo"
      >
        <span className="font-black tracking-widest text-white leading-none text-[13px]">IGA</span>
      </div>
    );
  }

  // PAK'nSAVE (NZ)
  if (key.includes('pak') && key.includes('save')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#FFD100] border border-[#D4AD00] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="PAK'nSAVE logo"
      >
        <span className="font-black tracking-tight text-slate-950 leading-none text-[8.5px]">
          PAK&apos;nSAVE
        </span>
      </div>
    );
  }

  // Trader Joe's (US)
  if (key.includes('trader joe')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#B81D24] border border-[#8E151A] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Trader Joe's logo"
      >
        <span className="font-extrabold text-amber-100 leading-none text-[8px]">TRADER</span>
        <span className="font-black text-white leading-none text-[9px]">JOE&apos;S</span>
      </div>
    );
  }

  // Whole Foods Market (US)
  if (key.includes('whole foods')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#00674B] border border-[#004D38] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Whole Foods Market logo"
      >
        <span className="font-black text-white leading-none text-[8px] tracking-wider">WHOLE</span>
        <span className="font-bold text-emerald-200 leading-none text-[8px]">FOODS</span>
      </div>
    );
  }

  // Walmart (US / CA)
  if (key.includes('walmart')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#0071CE] border border-[#0058A3] flex flex-col items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Walmart logo"
      >
        <span className="font-black text-[#FFC220] leading-none text-[11px]">✶</span>
        <span className="font-bold text-white leading-none text-[8.5px]">Walmart</span>
      </div>
    );
  }

  // Kroger / Ralphs (US)
  if (key.includes('kroger') || key.includes('ralphs')) {
    return (
      <div
        className={`${dims} shrink-0 rounded-lg bg-[#0E4A97] border border-[#0A3773] flex items-center justify-center px-1 shadow-xs select-none`}
        aria-label="Kroger logo"
      >
        <span className="font-black italic text-white leading-none text-[10px]">Kroger</span>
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
