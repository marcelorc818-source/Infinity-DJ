import { MouseEvent, useState } from 'react';
import { DeckEq, DeckId, DeckState, WaveformMarker } from '../types/dj';
import { formatRemaining, formatTime } from '../utils/formatTime';
import { DeckSpectrogram } from './DeckSpectrogram';
import { DeckSpectrum } from './DeckSpectrum';
import { DeckTurntableBackdrop } from './DeckTurntableBackdrop';

interface DeckCardProps {
  deck: DeckState;
  otherDeckBpm: number | null;
  isOnAir: boolean;
  isBassSwapActive?: boolean;
  spectrumBins: number[];
  audioRunning: boolean;
  prefersReducedMotion: boolean;
  masterSegments: number;
  onTogglePlay: (deck: DeckId) => void;
  onCue: (deck: DeckId) => void;
  onTriggerHotCue: (deck: DeckId, slot: 0 | 1 | 2) => void;
  onClearHotCue: (deck: DeckId, slot: 0 | 1 | 2) => void;
  onSync: (deck: DeckId) => void;
  onToggleLoop: (deck: DeckId) => void;
  onToggleKeyLock: (deck: DeckId) => void;
  onBeatJump: (deck: DeckId, beats: number) => void;
  onPitchChange: (deck: DeckId, pitchPercent: number) => void;
  onResetPitch: (deck: DeckId) => void;
  onSeek: (deck: DeckId, newTimeSec: number) => void;
  onEqChange: (deck: DeckId, band: keyof DeckEq, valueDb: number) => void;
  onResetEq: (deck: DeckId) => void;
  onToggleShowMarkers: (deck: DeckId) => void;
  onToggleMarkerAtPlayhead: (deck: DeckId) => void;
  onOpenBpmEditor: (deck: DeckId) => void;
  onRecoverUnavailableTrack: (deck: DeckId) => void;
}

const EQ_BANDS: { key: keyof DeckEq; label: string }[] = [
  { key: 'low', label: 'Graves' },
  { key: 'mid', label: 'Medios' },
  { key: 'high', label: 'Agudos' },
];

function formatDb(val: number): string {
  const rounded = Math.round(val);
  if (rounded === 0) return '0 dB';
  return rounded > 0 ? `+${rounded} dB` : `${rounded} dB`;
}

export function DeckCard({
  deck,
  otherDeckBpm,
  isOnAir,
  isBassSwapActive = false,
  spectrumBins,
  audioRunning,
  prefersReducedMotion,
  masterSegments,
  onTogglePlay,
  onCue,
  onTriggerHotCue,
  onClearHotCue,
  onSync,
  onToggleLoop,
  onToggleKeyLock,
  onBeatJump,
  onPitchChange,
  onResetPitch,
  onSeek,
  onEqChange,
  onResetEq,
  onToggleShowMarkers,
  onToggleMarkerAtPlayhead,
  onOpenBpmEditor,
  onRecoverUnavailableTrack,
}: DeckCardProps) {
  const [hoveredMarker, setHoveredMarker] = useState<WaveformMarker | null>(null);

  const isA = deck.id === 'a';
  const track = deck.track;
  const isUnavailable = Boolean(track?.unavailable);

  const progress =
    track && track.durationSec > 0
      ? Math.max(0, Math.min(1, deck.currentTimeSec / track.durationSec))
      : 0;
  const progressPercent = Math.round(progress * 100);

  const eqModified =
    Math.abs(deck.eq.low) > 0.2 ||
    Math.abs(deck.eq.mid) > 0.2 ||
    Math.abs(deck.eq.high) > 0.2;

  const nearbyMarker = deck.markers.find(
    (m) => Math.abs(m.timeSec - deck.currentTimeSec) <= 4
  );
  const autoMarkerCount = deck.markers.filter((m) => m.source === 'auto').length;

  // Compact per-deck VU level (0..8 segments) driven by real deck FFT spectrum when playing
  const deckVuSegments = (() => {
    if (!deck.isPlaying || !track || isUnavailable) return 0;
    if (prefersReducedMotion || !audioRunning) return Math.min(6, Math.max(2, masterSegments - 1));
    if (spectrumBins.length === 0) return 0;
    let peak = 0;
    let sum = 0;
    for (let i = 0; i < spectrumBins.length; i++) {
      const v = spectrumBins[i] || 0;
      sum += v;
      if (v > peak) peak = v;
    }
    const avg = sum / spectrumBins.length;
    const blended = avg * 0.55 + peak * 0.45;
    return Math.max(1, Math.min(8, Math.round((blended / 92) * 8)));
  })();

  // Discreet BPM rhythm compatibility between Deck A and Deck B
  const rhythmCompat = (() => {
    if (!track || isUnavailable || otherDeckBpm === null || otherDeckBpm <= 0) return null;
    const directDiff = Math.abs(deck.bpm - otherDeckBpm);
    const halfDiff = Math.abs(deck.bpm - otherDeckBpm / 2);
    const doubleDiff = Math.abs(deck.bpm - otherDeckBpm * 2);
    const diff = Math.min(directDiff, halfDiff, doubleDiff);
    if (diff <= 1.5) {
      return {
        label: 'Ritmo exacto',
        cls: 'bg-success-container/70 text-on-success-container border-success/60',
      };
    }
    if (diff <= 5.0) {
      return {
        label: `Ritmo compatible (±${diff.toFixed(1)})`,
        cls: isA
          ? 'bg-deck-a-container/65 text-on-deck-a-container border-deck-a/60'
          : 'bg-deck-b-container/65 text-on-deck-b-container border-deck-b/60',
      };
    }
    return {
      label: `Ajustar ritmo (±${diff.toFixed(1)})`,
      cls: 'bg-warning-container/65 text-on-warning-container border-warning/60',
    };
  })();

  const handleWaveformClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!track || isUnavailable) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(deck.id, ratio * track.durationSec);
  };

  const confidenceMeta =
    deck.bpmConfidence === 'exact'
      ? {
          label: 'Exacto',
          icon: 'verified',
          cls: 'bg-success-container text-on-success-container border-success',
        }
      : deck.bpmConfidence === 'manual'
        ? {
            label: 'Manual',
            icon: 'tune',
            cls: isA
              ? 'bg-deck-a-container text-on-deck-a-container border-deck-a'
              : 'bg-deck-b-container text-on-deck-b-container border-deck-b',
          }
        : {
            label: 'Estimado',
            icon: 'auto_fix_high',
            cls: 'bg-warning-container text-on-warning-container border-warning',
          };

  return (
    <section
      aria-label={isA ? 'Deck A' : 'Deck B'}
      className={`relative overflow-hidden bg-surface/95 backdrop-blur-sm border rounded-lg p-gutter-md lg:p-gutter-lg flex flex-col justify-between gap-gutter-md ${
        isA
          ? 'border-deck-a/30 console-card-deck-a'
          : 'border-deck-b/30 console-card-deck-b'
      }`}
    >
      {/* Subtle pro DJ turntable interior background (rotates smoothly while playing) */}
      <DeckTurntableBackdrop
        deckId={deck.id}
        isPlaying={Boolean(deck.isPlaying && track && !isUnavailable)}
      />

      {/* Top Deck Bar: Deck ID + Status + Elapsed/Remaining + Waveform + Markers */}
      <div className="relative z-10 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span
              className={`px-gutter-sm py-0.5 lg:py-gutter-xs rounded font-headline text-body-sm font-bold ${
                isA ? 'bg-deck-a text-on-deck-a' : 'bg-deck-b text-on-deck-b'
              }`}
            >
              {isA ? 'DECK A' : 'DECK B'}
            </span>

            <span
              role="status"
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full border ${
                !track
                  ? 'bg-surface-elevated text-on-surface-muted border-outline-subtle'
                  : isUnavailable
                    ? 'bg-error-container text-on-error-container border-error'
                    : deck.isPlaying
                      ? 'bg-success-container text-on-success-container border-success'
                      : isOnAir
                        ? 'bg-deck-a-container text-on-deck-a-container border-deck-a'
                        : 'bg-warning-container text-on-warning-container border-warning'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                {!track
                  ? 'music_off'
                  : isUnavailable
                    ? 'error'
                    : deck.isPlaying
                      ? 'graphic_eq'
                      : isOnAir
                        ? 'radio_button_checked'
                        : 'hourglass_top'}
              </span>
              <span className="font-body text-body-sm font-medium whitespace-nowrap">
                {!track
                  ? 'Sin pista'
                  : isUnavailable
                    ? 'Pista no disponible'
                    : deck.isPlaying
                      ? 'Al aire'
                      : isOnAir
                        ? 'Listo'
                        : 'En espera'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-mono-sm lg:text-mono-md tabular-nums shrink-0">
            {!track || isUnavailable ? (
              <span className="text-on-surface-muted">--:-- / --:--</span>
            ) : (
              <>
                <span className="text-on-surface">{formatTime(deck.currentTimeSec)}</span>
                <span className="text-on-surface-muted">/</span>
                <span className={isA ? 'text-deck-a' : 'text-deck-b'}>
                  {formatRemaining(deck.currentTimeSec, track.durationSec)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Colored Horizontal Waveform with Subtle Vertical Change Markers */}
        {isUnavailable ? (
          <div className="bg-error-container/35 border border-error/70 rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px] text-on-error-container" aria-hidden="true">
                broken_image
              </span>
              <span className="font-body text-body-sm text-on-error-container">
                No se pudo leer el archivo MP3 local.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRecoverUnavailableTrack(deck.id)}
              className="px-gutter-md py-gutter-xs rounded bg-error text-on-surface font-label text-body-sm font-medium hover:opacity-90 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cargar siguiente pista
            </button>
          </div>
        ) : !track ? (
          <div className="h-14 lg:h-16 bg-surface-recessed border border-outline-subtle rounded-md console-well flex items-center justify-center">
            <div className="w-full h-px bg-outline mx-gutter-lg" />
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label={`Forma de onda de ${isA ? 'Deck A' : 'Deck B'} al ${progressPercent} por ciento`}
              aria-valuemin={0}
              aria-valuemax={Math.round(track.durationSec)}
              aria-valuenow={Math.round(deck.currentTimeSec)}
              onClick={handleWaveformClick}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  onSeek(deck.id, Math.min(track.durationSec, deck.currentTimeSec + 5));
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  onSeek(deck.id, Math.max(0, deck.currentTimeSec - 5));
                }
              }}
              className="relative h-14 lg:h-[64px] bg-surface-recessed border border-outline-subtle rounded-md console-well overflow-hidden flex items-center px-gutter-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="absolute inset-x-0 top-1/2 h-px bg-outline/30 pointer-events-none" aria-hidden="true" />

              {/* Waveform Bars */}
              <div className="relative z-10 flex-1 flex items-center justify-between gap-[3px] h-10 lg:h-11">
                {track.waveform.map((amp, i) => {
                  const barPos = (i + 0.5) / track.waveform.length;
                  const isPlayed = barPos <= progress;
                  const heightPx = Math.round(amp * 42);
                  const mobileHeightPx = Math.round(amp * 30);
                  return (
                    <span
                      key={i}
                      style={{
                        height: `clamp(${mobileHeightPx}px, 3vw, ${heightPx}px)`,
                      }}
                      className={`flex-1 max-w-[6px] rounded-full transition-opacity duration-150 ${
                        isA ? 'bg-deck-a' : 'bg-deck-b'
                      } ${
                        progress > 0 && !isPlayed
                          ? 'opacity-35'
                          : isPlayed
                            ? 'opacity-100'
                            : 'opacity-85'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Subtle Vertical Change / Cue Markers */}
              {deck.showMarkers &&
                deck.markers.map((marker) => {
                  const leftPct = Math.max(
                    2,
                    Math.min(98, (marker.timeSec / Math.max(1, track.durationSec)) * 100)
                  );
                  const isManual = marker.source === 'manual';
                  const isHovered = hoveredMarker?.id === marker.id;
                  return (
                    <button
                      key={marker.id}
                      type="button"
                      style={{ left: `${leftPct}%` }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSeek(deck.id, marker.timeSec);
                      }}
                      onMouseEnter={() => setHoveredMarker(marker)}
                      onMouseLeave={() =>
                        setHoveredMarker((curr) => (curr?.id === marker.id ? null : curr))
                      }
                      onFocus={() => setHoveredMarker(marker)}
                      onBlur={() =>
                        setHoveredMarker((curr) => (curr?.id === marker.id ? null : curr))
                      }
                      title={
                        isManual
                          ? `Marca manual · ${formatTime(marker.timeSec)}`
                          : `Posible cambio (estimado: ${marker.reason ?? 'nivel'}) · ${formatTime(marker.timeSec)}`
                      }
                      aria-label={
                        isManual
                          ? `Ir a marca manual en ${formatTime(marker.timeSec)}`
                          : `Ir a posible cambio estimado en ${formatTime(marker.timeSec)}`
                      }
                      className="group absolute top-0 bottom-0 z-[15] -translate-x-1/2 w-3 flex flex-col items-center focus-visible:outline-none"
                    >
                      {/* Top subtle marker tick */}
                      <span
                        className={`mt-0.5 w-1.5 h-1.5 rounded-full transition-transform duration-150 ${
                          isManual
                            ? 'bg-on-surface/85'
                            : 'bg-warning/75'
                        } ${isHovered ? 'scale-125' : ''}`}
                      />
                      {/* Subtle vertical hairline */}
                      <span
                        className={`flex-1 w-0 transition-opacity duration-150 ${
                          isManual
                            ? 'border-l border-on-surface/65'
                            : 'border-l border-dashed border-warning/55'
                        } ${isHovered ? 'opacity-100' : 'opacity-75 group-hover:opacity-100'}`}
                      />
                    </button>
                  );
                })}

              {/* Saved Hot Cue pins (1, 2, 3) on Waveform */}
              {deck.hotCues.map((cueSec, idx) => {
                if (cueSec === null) return null;
                const leftPct = Math.max(
                  2,
                  Math.min(98, (cueSec / Math.max(1, track.durationSec)) * 100)
                );
                return (
                  <button
                    key={`hc-pin-${idx}`}
                    type="button"
                    style={{ left: `${leftPct}%` }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTriggerHotCue(deck.id, idx as 0 | 1 | 2);
                    }}
                    title={`Cue ${idx + 1} · ${formatTime(cueSec)}`}
                    aria-label={`Saltar a Cue ${idx + 1} en ${formatTime(cueSec)}`}
                    className="absolute top-0 bottom-0 z-[18] -translate-x-1/2 w-3.5 flex flex-col items-center focus-visible:outline-none"
                  >
                    <span
                      className={`px-1 rounded-b text-[9px] font-mono font-bold leading-tight ${
                        isA ? 'bg-deck-a text-on-deck-a' : 'bg-deck-b text-on-deck-b'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span
                      className={`flex-1 w-[1.5px] ${
                        isA ? 'bg-deck-a/80' : 'bg-deck-b/80'
                      }`}
                    />
                  </button>
                );
              })}

              {/* Playhead */}
              <div
                style={{
                  left: progress <= 0.01 ? '10px' : `${Math.min(98, progress * 100)}%`,
                }}
                className="absolute top-0 bottom-0 z-20 w-0.5 bg-on-surface shadow-[0_0_8px_rgba(248,250,252,0.85)] transition-[left] duration-100 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            {/* Clean, Low-Saturation Marker Control Strip */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs px-0.5 text-[11px]">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <button
                  type="button"
                  aria-pressed={deck.showMarkers}
                  onClick={() => onToggleShowMarkers(deck.id)}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    deck.showMarkers
                      ? 'bg-surface-recessed text-on-surface border-outline'
                      : 'bg-transparent text-on-surface-muted border-outline-subtle hover:text-on-surface'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      deck.showMarkers ? 'bg-warning/80' : 'bg-on-surface-muted/40'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Marcas ({deck.markers.length})</span>
                </button>

                <span className="font-body text-on-surface-muted truncate">
                  {hoveredMarker ? (
                    hoveredMarker.source === 'manual' ? (
                      <>
                        Marca · <span className="font-mono text-on-surface tabular-nums">{formatTime(hoveredMarker.timeSec)}</span>
                      </>
                    ) : (
                      <>
                        Posible cambio (estimado) ·{' '}
                        <span className="font-mono text-on-surface tabular-nums">
                          {formatTime(hoveredMarker.timeSec)}
                        </span>
                      </>
                    )
                  ) : deck.showMarkers ? (
                    autoMarkerCount > 0 ? (
                      'Posible cambio / Marca · auto estimadas'
                    ) : (
                      'Marcas manuales activas'
                    )
                  ) : (
                    'Marcas ocultas'
                  )}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onToggleMarkerAtPlayhead(deck.id)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  nearbyMarker
                    ? 'bg-surface-elevated text-on-warning-container border-warning/60 hover:border-warning'
                    : 'bg-surface-recessed text-on-surface-muted border-outline-subtle hover:text-on-surface hover:border-outline'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  {nearbyMarker ? 'bookmark_remove' : 'bookmark_add'}
                </span>
                <span>{nearbyMarker ? 'Quitar marca' : '+ Marca'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Espectrograma en vivo bajo la forma de onda (Graves / Medios / Agudos en degradado) */}
        <div className="mt-1.5">
          <DeckSpectrogram
            deckId={deck.id}
            trackId={track && !isUnavailable ? track.id : null}
            isActive={Boolean(deck.isPlaying && track && !isUnavailable)}
            audioRunning={audioRunning}
            prefersReducedMotion={prefersReducedMotion}
          />
        </div>
      </div>

      {/* Track Title, Artist & Compact Per-Deck VU Level Meter */}
      <div className="relative z-10 flex items-center justify-between gap-gutter-sm">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h2 className="font-headline text-title-md lg:text-headline-lg text-on-surface truncate">
            {track ? track.title : 'Sin pista'}
          </h2>
          <p className="font-body text-body-sm lg:text-body-md text-on-surface-muted truncate">
            {track ? `${track.artist} · ${track.genre}` : 'Asigna una pista desde la biblioteca'}
          </p>
        </div>

        {/* Compact Deck Level Indicator (Vúmetro por deck) */}
        <div
          aria-label={`Nivel de señal de ${isA ? 'Deck A' : 'Deck B'}`}
          className="shrink-0 flex flex-col items-end gap-1 bg-surface-recessed/88 border border-outline-subtle rounded px-2 py-1 console-well"
        >
          <span className="font-mono text-[9px] uppercase tracking-wider text-on-surface-muted leading-none">
            Nivel {isA ? 'A' : 'B'}
          </span>
          <div className="flex items-center gap-[3px]" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, idx) => {
              const active = idx < deckVuSegments;
              const segCls =
                idx >= 7
                  ? 'bg-error shadow-[0_0_5px_rgba(239,68,68,0.65)]'
                  : idx >= 5
                    ? 'bg-warning shadow-[0_0_5px_rgba(245,158,11,0.5)]'
                    : isA
                      ? 'bg-deck-a shadow-[0_0_5px_rgba(56,189,248,0.55)]'
                      : 'bg-deck-b shadow-[0_0_5px_rgba(167,139,250,0.55)]';
              return (
                <span
                  key={idx}
                  className={`w-1.5 h-2.5 rounded-[2px] transition-colors duration-75 ${
                    active ? segCls : 'bg-surface-elevated'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Tempo + Rhythm Compatibility + Pitch (%) Control with Key Lock & 0% Reset */}
      <div className="relative z-10 bg-surface-recessed/88 border border-outline-subtle rounded-md px-gutter-md py-gutter-sm console-well flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <span className="font-body text-body-sm text-on-surface-muted">Tempo</span>
              {rhythmCompat && (
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded border font-body text-[10px] leading-none whitespace-nowrap ${rhythmCompat.cls}`}
                >
                  {rhythmCompat.label}
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-gutter-xs">
              <span className="font-mono text-mono-lg text-on-surface tabular-nums">
                {track && !isUnavailable ? deck.bpm.toFixed(1) : '---.-'}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-muted">BPM</span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <span
              role="status"
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full border ${
                !track
                  ? 'bg-surface-elevated text-on-surface-muted border-outline-subtle'
                  : confidenceMeta.cls
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                {!track ? 'hourglass_empty' : confidenceMeta.icon}
              </span>
              <span className="font-body text-body-sm font-medium whitespace-nowrap">
                {!track ? 'Sin BPM' : `BPM ${confidenceMeta.label}`}
              </span>
            </span>

            <button
              type="button"
              disabled={!track || isUnavailable}
              onClick={() => onOpenBpmEditor(deck.id)}
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded bg-surface-elevated text-on-surface border border-outline-subtle transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40 disabled:cursor-not-allowed ${
                isA ? 'hover:border-deck-a' : 'hover:border-deck-b'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                edit
              </span>
              <span className="font-body text-body-sm whitespace-nowrap">Editar BPM</span>
            </button>
          </div>
        </div>

        {/* Pitch / Tempo (%) Slider + Key Lock + Reset 0% */}
        <div className="pt-gutter-xs border-t border-outline-subtle/70 flex flex-col gap-1">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <label
                htmlFor={`pitch-${deck.id}`}
                className="font-label text-[11px] font-medium text-on-surface-muted"
              >
                Pitch / Tempo
              </label>
              <button
                type="button"
                aria-pressed={deck.keyLock}
                disabled={isUnavailable}
                onClick={() => onToggleKeyLock(deck.id)}
                title={
                  deck.keyLock
                    ? 'Key Lock activo: mantiene el tono al cambiar velocidad'
                    : 'Key Lock desactivado: el tono varía con la velocidad (estilo vinilo)'
                }
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-label text-[10px] leading-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-35 disabled:cursor-not-allowed ${
                  deck.keyLock
                    ? isA
                      ? 'bg-deck-a-container text-on-deck-a-container border-deck-a/80'
                      : 'bg-deck-b-container text-on-deck-b-container border-deck-b/80'
                    : 'bg-surface-elevated text-on-surface-muted border-outline-subtle hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  {deck.keyLock ? 'lock' : 'lock_open'}
                </span>
                <span>Key Lock</span>
              </button>
            </div>
            <div className="flex items-center gap-gutter-xs">
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  Math.abs(deck.pitchPercent) >= 0.05
                    ? isA
                      ? 'text-deck-a font-medium'
                      : 'text-deck-b font-medium'
                    : 'text-on-surface-muted'
                }`}
              >
                {deck.pitchPercent > 0
                  ? `+${deck.pitchPercent.toFixed(1)}%`
                  : `${deck.pitchPercent.toFixed(1)}%`}
              </span>
              <button
                type="button"
                disabled={Math.abs(deck.pitchPercent) < 0.05 || isUnavailable}
                onClick={() => onResetPitch(deck.id)}
                title="Restablecer pitch a 0%"
                className={`px-1.5 py-0.5 rounded border font-mono text-[10px] leading-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-35 disabled:cursor-not-allowed ${
                  isA
                    ? 'bg-surface-elevated text-on-surface border-outline hover:border-deck-a'
                    : 'bg-surface-elevated text-on-surface border-outline hover:border-deck-b'
                }`}
              >
                0%
              </button>
            </div>
          </div>
          <input
            id={`pitch-${deck.id}`}
            type="range"
            min={-12}
            max={12}
            step={0.5}
            disabled={isUnavailable}
            value={deck.pitchPercent}
            onChange={(e) => onPitchChange(deck.id, Number(e.target.value))}
            aria-label={`Pitch de ${isA ? 'Deck A' : 'Deck B'} en porcentaje`}
            className={`eq-slider ${
              isA ? 'eq-slider-a' : 'eq-slider-b'
            } w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-40 disabled:cursor-not-allowed`}
          />
          <div
            className="flex items-center justify-between text-[10px] font-mono text-on-surface-muted/75 tabular-nums leading-none"
            aria-hidden="true"
          >
            <span>-12%</span>
            <span>0%</span>
            <span>+12%</span>
          </div>
        </div>
      </div>

      {/* Real-time Frequency Spectrum (Recharts) in the central deck zone */}
      <DeckSpectrum
        deckId={deck.id}
        bins={spectrumBins}
        isActive={Boolean(deck.isPlaying && track && !isUnavailable)}
        audioRunning={audioRunning}
        prefersReducedMotion={prefersReducedMotion}
        masterSegments={masterSegments}
      />

      {/* Compact 3-Band EQ per Deck (Graves / Medios / Agudos) */}
      <div
        aria-label={`Ecualización de 3 bandas de ${isA ? 'Deck A' : 'Deck B'}`}
        className="relative z-10 bg-surface-recessed/88 border border-outline-subtle rounded-md px-gutter-md py-gutter-sm console-well flex flex-col gap-gutter-sm"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="font-label text-body-sm font-medium text-on-surface-muted">
              Ecualización 3 bandas
            </span>
            {isBassSwapActive && (
              <span
                className={`font-body text-[11px] font-medium ${
                  isA ? 'text-deck-a' : 'text-deck-b'
                }`}
              >
                · Cruce graves
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!eqModified || isUnavailable}
            onClick={() => onResetEq(deck.id)}
            className="font-label text-[11px] text-on-surface-muted hover:text-on-surface disabled:opacity-35 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1"
          >
            Restablecer
          </button>
        </div>

        <div className="grid grid-cols-3 gap-gutter-md">
          {EQ_BANDS.map(({ key, label }) => {
            const val = deck.eq[key];
            const isLowSwapping = key === 'low' && isBassSwapActive;
            return (
              <div key={key} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor={`eq-${deck.id}-${key}`}
                    className={`font-label text-[11px] ${
                      isLowSwapping
                        ? isA
                          ? 'text-deck-a font-medium'
                          : 'text-deck-b font-medium'
                        : 'text-on-surface-muted'
                    }`}
                  >
                    {label}
                  </label>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      Math.round(val) !== 0
                        ? isA
                          ? 'text-deck-a'
                          : 'text-deck-b'
                        : 'text-on-surface-muted'
                    }`}
                  >
                    {formatDb(val)}
                  </span>
                </div>
                <input
                  id={`eq-${deck.id}-${key}`}
                  type="range"
                  min={-18}
                  max={6}
                  step={1}
                  disabled={isUnavailable}
                  value={Math.round(val)}
                  onChange={(e) => onEqChange(deck.id, key, Number(e.target.value))}
                  className={`eq-slider ${
                    isA ? 'eq-slider-a' : 'eq-slider-b'
                  } w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded disabled:opacity-40 disabled:cursor-not-allowed`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Hot Cues (Cue 1 / Cue 2 / Cue 3) + Beat Jump Strip */}
      <div className="relative z-10 flex flex-col gap-1.5">
        <div
          aria-label={`Hot Cues de ${isA ? 'Deck A' : 'Deck B'}`}
          className="bg-surface-recessed/88 border border-outline-subtle rounded-md px-gutter-sm py-1.5 console-well flex items-center justify-between gap-gutter-sm"
        >
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`material-symbols-outlined text-[15px] ${
                isA ? 'text-deck-a' : 'text-deck-b'
              }`}
              aria-hidden="true"
            >
              bookmark
            </span>
            <span className="font-label text-[11px] font-medium text-on-surface-muted whitespace-nowrap">
              Hot Cues
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 flex-1 max-w-[240px]">
            {([0, 1, 2] as const).map((slot) => {
              const savedSec = deck.hotCues[slot];
              const isSaved = savedSec !== null;
              return (
                <div key={slot} className="relative flex items-center">
                  <button
                    type="button"
                    disabled={!track || isUnavailable}
                    onClick={() => onTriggerHotCue(deck.id, slot)}
                    onContextMenu={(e) => {
                      if (!isSaved) return;
                      e.preventDefault();
                      onClearHotCue(deck.id, slot);
                    }}
                    title={
                      isSaved
                        ? `Cue ${slot + 1} (${formatTime(savedSec)}) · Clic para saltar, clic derecho para borrar`
                        : `Guardar Cue ${slot + 1} en la posición actual`
                    }
                    className={`w-full h-7 px-1.5 rounded border font-label text-[11px] font-medium active:scale-95 transition duration-150 flex items-center justify-center gap-1 truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-35 disabled:cursor-not-allowed ${
                      isSaved
                        ? isA
                          ? 'bg-deck-a-container text-on-deck-a-container border-deck-a pr-4'
                          : 'bg-deck-b-container text-on-deck-b-container border-deck-b pr-4'
                        : `bg-surface-elevated text-on-surface-muted border-outline-subtle hover:text-on-surface ${
                            isA ? 'hover:border-deck-a' : 'hover:border-deck-b'
                          }`
                    }`}
                  >
                    <span className="whitespace-nowrap">Cue {slot + 1}</span>
                    {isSaved && (
                      <span className="hidden xl:inline font-mono text-[9px] opacity-85 tabular-nums">
                        {formatTime(savedSec)}
                      </span>
                    )}
                  </button>
                  {isSaved && !isUnavailable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClearHotCue(deck.id, slot);
                      }}
                      aria-label={`Borrar Cue ${slot + 1}`}
                      title={`Borrar Cue ${slot + 1}`}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded flex items-center justify-center text-[11px] opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Compact Beat Jump Strip (-8T / -4T / +4T / +8T) */}
        <div
          aria-label={`Beat Jump de ${isA ? 'Deck A' : 'Deck B'}`}
          className="bg-surface-recessed/88 border border-outline-subtle rounded-md px-gutter-sm py-1.5 console-well flex items-center justify-between gap-gutter-sm"
        >
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`material-symbols-outlined text-[15px] ${
              isA ? 'text-deck-a' : 'text-deck-b'
            }`}
            aria-hidden="true"
          >
            fast_forward
          </span>
          <span className="font-label text-[11px] font-medium text-on-surface-muted whitespace-nowrap">
            Beat Jump
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 flex-1 max-w-[230px]">
          {[
            { beats: -8, label: '-8T' },
            { beats: -4, label: '-4T' },
            { beats: 4, label: '+4T' },
            { beats: 8, label: '+8T' },
          ].map(({ beats, label }) => (
            <button
              key={label}
              type="button"
              disabled={!track || isUnavailable}
              onClick={() => onBeatJump(deck.id, beats)}
              title={`Saltar ${beats > 0 ? `+${beats}` : beats} tiempos`}
              className={`h-7 rounded border bg-surface-elevated text-on-surface border-outline-subtle font-mono text-[11px] tabular-nums active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-35 disabled:cursor-not-allowed ${
                isA
                  ? 'hover:border-deck-a hover:text-deck-a'
                  : 'hover:border-deck-b hover:text-deck-b'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        </div>
      </div>

      {/* Booth Transport Controls: Play/Pause, CUE, SYNC, Loop 4T */}
      <div className="relative z-10 grid grid-cols-4 gap-gutter-xs lg:gap-gutter-sm">
        <button
          type="button"
          disabled={!track || isUnavailable}
          onClick={() => onTogglePlay(deck.id)}
          className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-md px-gutter-xs rounded-md font-label font-bold console-btn-3d hover:opacity-90 active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-40 disabled:cursor-not-allowed ${
            isA ? 'bg-deck-a text-on-deck-a' : 'bg-deck-b text-on-deck-b'
          }`}
        >
          <span className="material-symbols-outlined text-[22px] lg:text-[24px]" aria-hidden="true">
            {deck.isPlaying ? 'pause' : 'play_arrow'}
          </span>
          <span className="font-label text-body-sm whitespace-nowrap">
            {deck.isPlaying ? 'Pausa' : 'Play'}
          </span>
        </button>

        <button
          type="button"
          disabled={!track || isUnavailable}
          onClick={() => onCue(deck.id)}
          className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-md px-gutter-xs rounded-md bg-surface-elevated text-on-surface border border-outline font-label font-medium active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-40 disabled:cursor-not-allowed ${
            isA ? 'hover:border-deck-a' : 'hover:border-deck-b'
          }`}
        >
          <span className="material-symbols-outlined text-[20px] lg:text-[22px]" aria-hidden="true">
            flag
          </span>
          <span className="font-label text-body-sm">CUE</span>
        </button>

        <button
          type="button"
          disabled={!track || isUnavailable}
          aria-pressed={deck.isSynced}
          onClick={() => onSync(deck.id)}
          className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-md px-gutter-xs rounded-md font-label font-medium active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-40 disabled:cursor-not-allowed ${
            deck.isSynced
              ? isA
                ? 'bg-deck-a-container text-on-deck-a-container border border-deck-a'
                : 'bg-deck-b-container text-on-deck-b-container border border-deck-b'
              : `bg-surface-elevated text-on-surface border border-outline ${
                  isA ? 'hover:border-deck-a' : 'hover:border-deck-b'
                }`
          }`}
        >
          <span className="material-symbols-outlined text-[20px] lg:text-[22px]" aria-hidden="true">
            sync
          </span>
          <span className="font-label text-body-sm">SYNC</span>
        </button>

        <button
          type="button"
          disabled={!track || isUnavailable}
          aria-pressed={deck.loopActive}
          onClick={() => onToggleLoop(deck.id)}
          className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-md px-gutter-xs rounded-md font-label font-medium active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-40 disabled:cursor-not-allowed ${
            deck.loopActive
              ? isA
                ? 'bg-deck-a text-on-deck-a border border-deck-a automix-luminous'
                : 'bg-deck-b text-on-deck-b border border-deck-b automix-luminous-metal'
              : `bg-surface-elevated text-on-surface border border-outline ${
                  isA ? 'hover:border-deck-a' : 'hover:border-deck-b'
                }`
          }`}
        >
          <span className="material-symbols-outlined text-[20px] lg:text-[22px]" aria-hidden="true">
            repeat
          </span>
          <span className="font-label text-body-sm whitespace-nowrap">Loop 4T</span>
        </button>
      </div>
    </section>
  );
}
