import { useMemo } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, YAxis } from 'recharts';
import { DeckId } from '../types/dj';

interface DeckSpectrumProps {
  deckId: DeckId;
  bins: number[];
  isActive: boolean;
  audioRunning: boolean;
  prefersReducedMotion: boolean;
  masterSegments: number;
}

const BAND_LABELS = [
  '60Hz',
  '90Hz',
  '130Hz',
  '190Hz',
  '280Hz',
  '420Hz',
  '620Hz',
  '900Hz',
  '1.3k',
  '1.9k',
  '2.8k',
  '4.1k',
  '6.0k',
  '8.5k',
  '12k',
  '16k',
];

export function DeckSpectrum({
  deckId,
  bins,
  isActive,
  audioRunning,
  prefersReducedMotion,
  masterSegments,
}: DeckSpectrumProps) {
  const isA = deckId === 'a';
  const liveActive = isActive && audioRunning && !prefersReducedMotion;

  const chartData = useMemo(
    () =>
      bins.map((value, idx) => ({
        band: BAND_LABELS[idx] ?? `${idx + 1}`,
        level: liveActive ? Math.max(4, value) : 4,
        raw: liveActive ? value : 0,
      })),
    [bins, liveActive]
  );

  const statusText = !isActive
    ? 'En pausa'
    : prefersReducedMotion
      ? 'Movimiento reducido'
      : audioRunning
        ? 'En vivo · Sync Master'
        : 'En espera de audio';

  return (
    <div
      role="region"
      aria-label={`Espectro de frecuencia de ${isA ? 'Deck A' : 'Deck B'}: ${statusText}`}
      className="relative z-10 bg-surface-recessed/88 border border-outline-subtle rounded-md px-gutter-md py-gutter-sm console-well flex flex-col gap-1.5"
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`material-symbols-outlined text-[15px] ${
              liveActive
                ? isA
                  ? 'text-deck-a'
                  : 'text-deck-b'
                : 'text-on-surface-muted/70'
            }`}
            aria-hidden="true"
          >
            graphic_eq
          </span>
          <span className="font-label text-body-sm font-medium text-on-surface-muted truncate">
            Espectro de frecuencia
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              liveActive
                ? masterSegments >= 8
                  ? 'bg-error'
                  : isA
                    ? 'bg-deck-a'
                    : 'bg-deck-b'
                : 'bg-on-surface-muted/40'
            }`}
            aria-hidden="true"
          />
          <span
            className={`font-mono text-[11px] tabular-nums ${
              liveActive
                ? isA
                  ? 'text-deck-a'
                  : 'text-deck-b'
                : 'text-on-surface-muted'
            }`}
          >
            {statusText}
          </span>
        </div>
      </div>

      {/* Recharts real-time Frequency Spectrum BarChart */}
      <div className="h-[52px] w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" minWidth={120} minHeight={48}>
          <BarChart
            data={chartData}
            margin={{ top: 2, right: 0, bottom: 0, left: 0 }}
            barCategoryGap="18%"
          >
            <YAxis hide domain={[0, 100]} />
            <Bar
              dataKey="level"
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
              maxBarSize={12}
            >
              {chartData.map((entry, idx) => {
                if (!liveActive) {
                  return <Cell key={idx} fill="#2C3248" fillOpacity={0.55} />;
                }
                const isPeak = entry.raw >= 82;
                const fill = isA
                  ? isPeak
                    ? '#7DD3FC'
                    : '#38BDF8'
                  : isPeak
                    ? '#C4B5FD'
                    : '#A78BFA';
                const opacity = Math.max(0.38, Math.min(1, 0.35 + (entry.raw / 100) * 0.65));
                return <Cell key={idx} fill={fill} fillOpacity={opacity} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div
        className="flex items-center justify-between text-[10px] font-mono text-on-surface-muted/80 tabular-nums leading-none"
        aria-hidden="true"
      >
        <span>60 Hz</span>
        <span>1 kHz</span>
        <span>16 kHz</span>
      </div>
    </div>
  );
}
