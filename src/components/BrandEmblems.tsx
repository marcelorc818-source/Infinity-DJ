export function InfinityDjLogo3D({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative rounded-md bg-surface-recessed border border-outline/80 console-well flex items-center justify-center shrink-0 overflow-hidden ${
        compact ? 'w-11 h-10' : 'w-[58px] h-12'
      }`}
      aria-hidden="true"
    >
      {/* Subtle dual-tone studio rim sheen inside logo casing */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          background:
            'radial-gradient(circle at 26% 50%, rgba(56, 189, 248, 0.28), transparent 55%), radial-gradient(circle at 74% 50%, rgba(167, 139, 250, 0.28), transparent 55%)',
        }}
      />
      <svg
        className={compact ? 'w-[36px] h-[22px] relative z-10' : 'w-[48px] h-[30px] relative z-10'}
        viewBox="0 0 64 38"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Volumetric glass & polished metal cyan half */}
          <linearGradient id="infCyanGlass" x1="4" y1="6" x2="34" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="28%" stopColor="#38BDF8" />
            <stop offset="68%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>

          {/* Volumetric glass & polished metal violet half */}
          <linearGradient id="infVioletGlass" x1="30" y1="6" x2="60" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C4B5FD" />
            <stop offset="35%" stopColor="#A78BFA" />
            <stop offset="72%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#EDE9FE" />
          </linearGradient>

          {/* Polished metallic chrome rim */}
          <linearGradient id="infChromeRim" x1="6" y1="6" x2="58" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="28%" stopColor="#BAE6FD" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="75%" stopColor="#DDD6FE" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.82" />
          </linearGradient>

          {/* Center waveform gradient */}
          <linearGradient id="infWaveGrad" x1="25" y1="19" x2="39" y2="19" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>

          <filter id="infSoftShadow" x="-15%" y="-20%" width="130%" height="150%">
            <feDropShadow dx="0" dy="2.2" stdDeviation="1.8" floodColor="#05070D" floodOpacity="0.85" />
          </filter>
        </defs>

        {/* Recessed twin platter groove discs integrated inside the two infinity loops */}
        <circle cx="17.5" cy="19" r="7.4" fill="#10131D" fillOpacity="0.65" stroke="#38BDF8" strokeOpacity="0.32" strokeWidth="0.9" />
        <circle cx="17.5" cy="19" r="4.6" stroke="#7DD3FC" strokeOpacity="0.45" strokeWidth="0.7" strokeDasharray="3 2" />
        <circle cx="17.5" cy="19" r="1.7" fill="#38BDF8" />

        <circle cx="46.5" cy="19" r="7.4" fill="#10131D" fillOpacity="0.65" stroke="#A78BFA" strokeOpacity="0.32" strokeWidth="0.9" />
        <circle cx="46.5" cy="19" r="4.6" stroke="#DDD6FE" strokeOpacity="0.45" strokeWidth="0.7" strokeDasharray="3 2" />
        <circle cx="46.5" cy="19" r="1.7" fill="#A78BFA" />

        {/* Deep 3D sculptural under-ribbon */}
        <path
          d="M17.5 30.2C10.5 30.2 5.2 25.3 5.2 19C5.2 12.7 10.5 7.8 17.5 7.8C24.8 7.8 28.8 14 32 19C35.2 24 39.2 30.2 46.5 30.2C53.5 30.2 58.8 25.3 58.8 19C58.8 12.7 53.5 7.8 46.5 7.8C39.2 7.8 35.2 14 32 19"
          stroke="#0A0D16"
          strokeWidth="6.8"
          strokeLinecap="round"
        />

        {/* Main volumetric cyan loop (Deck A) */}
        <path
          d="M32 19C28.8 14 24.8 7.8 17.5 7.8C10.5 7.8 5.2 12.7 5.2 19C5.2 25.3 10.5 30.2 17.5 30.2C24.8 30.2 28.8 24 32 19Z"
          stroke="url(#infCyanGlass)"
          strokeWidth="5.1"
          strokeLinecap="round"
          filter="url(#infSoftShadow)"
        />

        {/* Main volumetric violet loop (Deck B) */}
        <path
          d="M32 19C35.2 24 39.2 30.2 46.5 30.2C53.5 30.2 58.8 25.3 58.8 19C58.8 12.7 53.5 7.8 46.5 7.8C39.2 7.8 35.2 14 32 19Z"
          stroke="url(#infVioletGlass)"
          strokeWidth="5.1"
          strokeLinecap="round"
          filter="url(#infSoftShadow)"
        />

        {/* Crystalline upper specular reflection arc */}
        <path
          d="M17.5 8.5C11.4 8.5 6.8 12.3 6.2 17.2M46.5 8.5C52.6 8.5 57.2 12.3 57.8 17.2"
          stroke="url(#infChromeRim)"
          strokeWidth="1.45"
          strokeLinecap="round"
        />

        {/* Center woven glass bridge with subtle integrated equalizer soundwave */}
        <path
          d="M27.6 19V15.8M30.5 22.8V15.2M33.5 21.8V16.2M36.4 20.6V17.4"
          stroke="url(#infWaveGrad)"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

interface InfiniteWreckingSealProps {
  variant?: 'header' | 'footer';
  highlightMetal?: boolean;
}

export function InfiniteWreckingSeal({
  variant = 'header',
  highlightMetal = false,
}: InfiniteWreckingSealProps) {
  const isHeader = variant === 'header';

  return (
    <div
      className={`inline-flex items-center gap-gutter-xs rounded border select-none transition-colors duration-150 ${
        isHeader ? 'px-2 py-0.5' : 'px-2.5 py-1'
      } ${
        highlightMetal
          ? 'bg-[#1D202E] border-[#8A94A8]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_0_12px_rgba(167,139,250,0.22)]'
          : 'bg-[#161926] border-[#4B5268]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
      }`}
      title="Sello de ingeniería sonora Infinite Wrecking"
    >
      {/* Distressed 3D metallic industrial emblem */}
      <svg
        width={isHeader ? '16' : '20'}
        height={isHeader ? '13' : '16'}
        viewBox="0 0 24 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="wreckMetal" x1="2" y1="2" x2="22" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2E8F0" />
            <stop offset="35%" stopColor="#94A3B8" />
            <stop offset="65%" stopColor="#475569" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
        </defs>
        {/* Angular brushed steel shield/W emblem */}
        <path
          d="M2.5 4.5L6.5 16L10.5 7.5L13.5 16L17.5 7.5L21.5 4.5"
          stroke="url(#wreckMetal)"
          strokeWidth="2.4"
          strokeLinecap="square"
          strokeLinejoin="bevel"
        />
        {/* Subtle industrial tech-grunge fracture slash */}
        <path
          d="M4 12.2L20 7.6"
          stroke="#10131D"
          strokeWidth="1.2"
          strokeDasharray="3 1.5"
        />
        <path
          d="M10.5 3.5H13.5"
          stroke={highlightMetal ? '#A78BFA' : '#38BDF8'}
          strokeWidth="1.4"
          strokeLinecap="square"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`font-headline font-bold tracking-[0.12em] uppercase bg-clip-text text-transparent ${
            isHeader ? 'text-[9.5px]' : 'text-[10.5px]'
          }`}
          style={{
            backgroundImage: highlightMetal
              ? 'linear-gradient(180deg, #F8FAFC 0%, #CBD5E1 48%, #A78BFA 100%)'
              : 'linear-gradient(180deg, #E2E8F0 0%, #94A3B8 55%, #64748B 100%)',
          }}
        >
          INFINITE WRECKING
        </span>
      </div>
    </div>
  );
}
