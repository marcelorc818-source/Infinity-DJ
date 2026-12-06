import { DeckId } from '../types/dj';

interface DeckTurntableBackdropProps {
  deckId: DeckId;
  isPlaying: boolean;
}

// Precompute 36 strobe dots around the machined DJ platter rim
const STROBE_ANGLES = Array.from({ length: 36 }, (_, i) => (i * 360) / 36);

export function DeckTurntableBackdrop({ deckId, isPlaying }: DeckTurntableBackdropProps) {
  const isA = deckId === 'a';
  const accent = isA ? '#38BDF8' : '#A78BFA';
  const accentBright = isA ? '#E0F2FE' : '#F3E8FF';
  const accentDeep = isA ? '#0284C7' : '#6D28D9';
  const idPrefix = isA ? 'djttA' : 'djttB';

  const cx = 148;
  const cy = 148;

  return (
    <div
      className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden rounded-lg"
      aria-hidden="true"
    >
      {/* Subtle pro DJ turntable integrated in the interior deck background */}
      <div
        className={`absolute -right-8 top-1/2 -translate-y-1/2 w-[310px] h-[270px] lg:w-[340px] lg:h-[296px] transition-opacity duration-300 ${
          isPlaying ? 'opacity-[0.20]' : 'opacity-[0.14]'
        }`}
        style={{
          maskImage: 'radial-gradient(ellipse 68% 66% at 54% 50%, black 48%, transparent 94%)',
          WebkitMaskImage: 'radial-gradient(ellipse 68% 66% at 54% 50%, black 48%, transparent 94%)',
        }}
      >
        <svg
          viewBox="0 0 340 296"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
        >
          <defs>
            {/* Dark technical brushed chassis */}
            <linearGradient id={`${idPrefix}-chassis`} x1="20" y1="12" x2="320" y2="284" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2A3046" stopOpacity="0.85" />
              <stop offset="45%" stopColor="#171B2B" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0D101B" stopOpacity="0.98" />
            </linearGradient>

            {/* Machined aluminum/dark-metal DJ platter rim */}
            <linearGradient id={`${idPrefix}-platterRim`} x1="36" y1="36" x2="260" y2="260" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={accentBright} stopOpacity="0.9" />
              <stop offset="30%" stopColor="#94A3B8" stopOpacity="0.7" />
              <stop offset="68%" stopColor="#1E293B" stopOpacity="0.95" />
              <stop offset="100%" stopColor={accent} stopOpacity="0.85" />
            </linearGradient>

            {/* Direct-drive vinyl & slipmat surface */}
            <radialGradient id={`${idPrefix}-vinyl`} cx="46%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#334155" stopOpacity="0.6" />
              <stop offset="48%" stopColor="#151928" stopOpacity="0.96" />
              <stop offset="86%" stopColor="#0A0D16" stopOpacity="0.98" />
              <stop offset="100%" stopColor={accentDeep} stopOpacity="0.6" />
            </radialGradient>

            {/* Center spindle / timecode hub */}
            <linearGradient id={`${idPrefix}-hub`} x1="116" y1="116" x2="180" y2="180" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={accentBright} />
              <stop offset="48%" stopColor={accent} />
              <stop offset="100%" stopColor={accentDeep} />
            </linearGradient>

            {/* Metallic S-shaped DJ tonearm chrome */}
            <linearGradient id={`${idPrefix}-arm`} x1="274" y1="48" x2="210" y2="226" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="35%" stopColor="#CBD5E1" />
              <stop offset="70%" stopColor="#64748B" />
              <stop offset="100%" stopColor={accentBright} />
            </linearGradient>

            {/* Subtle 3D specular glaze across platter */}
            <linearGradient id={`${idPrefix}-glaze`} x1="48" y1="48" x2="248" y2="248" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
              <stop offset="44%" stopColor="#FFFFFF" stopOpacity="0.02" />
              <stop offset="62%" stopColor={accent} stopOpacity="0.12" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {/* TECHNICAL DARK DJ CHASSIS BODY */}
          <rect
            x="16"
            y="14"
            width="308"
            height="268"
            rx="16"
            fill={`url(#${idPrefix}-chassis)`}
            stroke={accent}
            strokeOpacity="0.28"
            strokeWidth="1.4"
          />
          {/* Inner machined panel line */}
          <rect
            x="23"
            y="21"
            width="294"
            height="254"
            rx="12"
            fill="none"
            stroke="#94A3B8"
            strokeOpacity="0.14"
            strokeWidth="1"
          />

          {/* Pro DJ Chassis Details: Start/Stop pad + 33/45 buttons (bottom-left) */}
          <rect
            x="30"
            y="224"
            width="34"
            height="28"
            rx="4"
            fill="#111522"
            stroke={accent}
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <line x1="38" y1="238" x2="56" y2="238" stroke={accent} strokeOpacity="0.65" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="30" y="257" width="14" height="7" rx="2" fill="#171B2B" stroke="#64748B" strokeOpacity="0.5" strokeWidth="1" />
          <rect x="48" y="257" width="14" height="7" rx="2" fill="#171B2B" stroke="#64748B" strokeOpacity="0.5" strokeWidth="1" />

          {/* Strobe Target Light Housing (angled at platter lower-left) */}
          <g transform="translate(70 242) rotate(-32)">
            <rect x="0" y="0" width="18" height="10" rx="3" fill="#141827" stroke="#94A3B8" strokeOpacity="0.55" strokeWidth="1.1" />
            <circle cx="14" cy="5" r="2.2" fill={accent} />
          </g>

          {/* Pro DJ Tempo / Pitch Fader Rail (right edge) */}
          <g>
            <rect
              x="294"
              y="146"
              width="14"
              height="108"
              rx="4"
              fill="#0E121E"
              stroke="#475569"
              strokeOpacity="0.5"
              strokeWidth="1"
            />
            <line x1="301" y1="156" x2="301" y2="244" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
            {/* Pitch ticks */}
            {[-4, -2, 0, 2, 4].map((tick, idx) => (
              <line
                key={idx}
                x1="291"
                y1={200 + tick * 10}
                x2={tick === 0 ? '286' : '289'}
                y2={200 + tick * 10}
                stroke={tick === 0 ? accent : '#64748B'}
                strokeOpacity={tick === 0 ? '0.9' : '0.45'}
                strokeWidth={tick === 0 ? '1.6' : '1'}
              />
            ))}
            {/* Pitch fader cap */}
            <rect
              x="293"
              y="191"
              width="16"
              height="18"
              rx="2.5"
              fill="#202435"
              stroke={accent}
              strokeOpacity="0.8"
              strokeWidth="1.2"
            />
            <line x1="295" y1="200" x2="307" y2="200" stroke={accentBright} strokeWidth="1.4" />
          </g>

          {/* PLATTER WELL & 3D DROP SHADOW */}
          <circle cx={cx + 2} cy={cy + 5} r="115" fill="#06080E" fillOpacity="0.8" />
          <circle
            cx={cx}
            cy={cy}
            r="114"
            fill="#0D111C"
            stroke={`url(#${idPrefix}-platterRim)`}
            strokeWidth="3.2"
          />

          {/* ROTATING PRO DJ PLATTER (Strobe Rim + Vinyl Grooves + High-Visibility Spin Marker) */}
          <g
            className="turntable-disc-spin"
            style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
          >
            {/* Beveled aluminum strobe skirt */}
            <circle cx={cx} cy={cy} r="110" fill="#151A2B" stroke="#334155" strokeWidth="1" />

            {/* Authentic Technics-style dual-row strobe dots around outer platter edge */}
            {STROBE_ANGLES.map((angle, idx) => {
              const rad = (angle * Math.PI) / 180;
              const xOuter = cx + Math.cos(rad) * 106.2;
              const yOuter = cy + Math.sin(rad) * 106.2;
              const xInner = cx + Math.cos(rad) * 101.6;
              const yInner = cy + Math.sin(rad) * 101.6;
              return (
                <g key={angle}>
                  <circle
                    cx={xOuter}
                    cy={yOuter}
                    r={idx % 2 === 0 ? 1.7 : 1.2}
                    fill={idx % 3 === 0 ? accentBright : accent}
                    fillOpacity={idx % 2 === 0 ? '0.92' : '0.62'}
                  />
                  {idx % 2 === 0 && (
                    <circle
                      cx={xInner}
                      cy={yInner}
                      r="1.05"
                      fill="#CBD5E1"
                      fillOpacity="0.55"
                    />
                  )}
                </g>
              );
            })}

            {/* Inner vinyl disc surface */}
            <circle cx={cx} cy={cy} r="96" fill={`url(#${idPrefix}-vinyl)`} stroke={accent} strokeOpacity="0.4" strokeWidth="1.2" />

            {/* Fine DJ control-vinyl grooves */}
            <circle cx={cx} cy={cy} r="87" fill="none" stroke="#94A3B8" strokeOpacity="0.30" strokeWidth="1" />
            <circle cx={cx} cy={cy} r="78" fill="none" stroke={accent} strokeOpacity="0.26" strokeWidth="1" />
            <circle cx={cx} cy={cy} r="69" fill="none" stroke="#94A3B8" strokeOpacity="0.26" strokeWidth="0.9" />
            <circle cx={cx} cy={cy} r="60" fill="none" stroke={accent} strokeOpacity="0.32" strokeWidth="1.1" />
            <circle cx={cx} cy={cy} r="51" fill="none" stroke="#94A3B8" strokeOpacity="0.24" strokeWidth="0.9" />

            {/* High-visibility DJ Cue / Timecode Spin Marker Line (hub -> outer edge) */}
            <line
              x1={cx}
              y1={cy - 12}
              x2={cx}
              y2={cy - 93}
              stroke={accentBright}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {/* Secondary short reference mark at 180 deg */}
            <line
              x1={cx}
              y1={cy + 36}
              x2={cx}
              y2={cy + 58}
              stroke={accent}
              strokeOpacity="0.65"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Luminous rotation arc */}
            <path
              d={`M${cx} ${cy - 88} A88 88 0 0 1 ${cx + 68} ${cy - 56}`}
              stroke={accent}
              strokeOpacity="0.65"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Center label + DJ spindle hub */}
            <circle
              cx={cx}
              cy={cy}
              r="33"
              fill="#141827"
              stroke={`url(#${idPrefix}-hub)`}
              strokeWidth="3.2"
            />
            <circle
              cx={cx}
              cy={cy}
              r="22"
              fill="none"
              stroke={accentBright}
              strokeOpacity="0.45"
              strokeWidth="1.2"
              strokeDasharray="10 6"
            />
            {/* Inner hub cue notch aligned with main spin marker */}
            <line
              x1={cx}
              y1={cy - 11}
              x2={cx}
              y2={cy - 29}
              stroke={accentBright}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="7.5" fill={`url(#${idPrefix}-hub)`} />
            <circle cx={cx} cy={cy} r="2.6" fill="#0B0E17" />
          </g>

          {/* Stationary 3D specular highlight over the rotating platter */}
          <circle cx={cx} cy={cy} r="96" fill={`url(#${idPrefix}-glaze)`} />

          {/* PRO DJ S-SHAPED METALLIC TONEARM & CARTRIDGE POINTING TO OUTER PLATTER EDGE */}
          <g>
            {/* Circular height-adjust gimbal base */}
            <circle
              cx="275"
              cy="66"
              r="24"
              fill="#121625"
              stroke={`url(#${idPrefix}-platterRim)`}
              strokeWidth="2.2"
            />
            <circle
              cx="275"
              cy="66"
              r="16"
              fill="#1A2033"
              stroke="#64748B"
              strokeOpacity="0.6"
              strokeWidth="1.2"
            />
            {/* Anti-skate dial */}
            <circle cx="295" cy="84" r="6" fill="#171B2B" stroke={accent} strokeOpacity="0.65" strokeWidth="1.2" />

            {/* Counterweight cylinder behind pivot */}
            <g transform="translate(279 44) rotate(12)">
              <rect
                x="-8"
                y="-14"
                width="16"
                height="20"
                rx="3"
                fill="#1E2438"
                stroke="#94A3B8"
                strokeOpacity="0.75"
                strokeWidth="1.4"
              />
              <line x1="-8" y1="-4" x2="8" y2="-4" stroke={accent} strokeOpacity="0.7" strokeWidth="1.4" />
            </g>

            {/* Gimbal pivot ring */}
            <circle cx="275" cy="66" r="8.5" fill="#202435" stroke={accent} strokeWidth="1.6" />
            <circle cx="275" cy="66" r="3" fill={accentBright} />

            {/* S-shaped brushed metallic DJ tonearm tube curving toward outer edge of platter */}
            <path
              d="M274 74 C274 114, 286 144, 270 176 C258 200, 240 208, 224 214"
              stroke="#070910"
              strokeOpacity="0.65"
              strokeWidth="7.5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M274 74 C274 114, 286 144, 270 176 C258 200, 240 208, 224 214"
              stroke={`url(#${idPrefix}-arm)`}
              strokeWidth="4.6"
              strokeLinecap="round"
              fill="none"
            />

            {/* Locking collar + DJ Headshell & Angled Stylus/Cartridge resting on outer vinyl groove */}
            <g transform="translate(222 214) rotate(22)">
              {/* Headshell collar */}
              <rect x="-4" y="-3.5" width="7" height="7" rx="1.5" fill="#94A3B8" />
              {/* Sleek DJ cartridge / Concorde body pointing inward to outer rim */}
              <path
                d="M-4 -4 L-26 -5 L-34 -1.5 L-34 1.5 L-26 5 L-4 4 Z"
                fill="#161B2C"
                stroke={accent}
                strokeWidth="1.5"
              />
              {/* Finger lift */}
              <path d="M-12 -5 L-18 -11 L-24 -10" stroke="#CBD5E1" strokeWidth="1.3" strokeLinecap="round" fill="none" />
              {/* Stylus tip glow touching the outer groove */}
              <circle cx="-33" cy="0" r="2.2" fill={accentBright} />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
