import { useEffect, useRef, useState } from 'react';
import { djAudioEngine } from '../audio/djAudioEngine';
import { DeckId } from '../types/dj';

interface DeckSpectrogramProps {
  deckId: DeckId;
  trackId: string | null;
  isActive: boolean;
  audioRunning: boolean;
  prefersReducedMotion: boolean;
}

const CANVAS_WIDTH = 320;
const CANVAS_HEIGHT = 60;
const FREQ_ROWS = 48;
const SCROLL_STEP_PX = 2;
const FRAME_INTERVAL_MS = 34; // ~29fps smooth waterfall (~5.4s visible history)
const BG_HEX = '#10131D';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(c1: Rgb, c2: Rgb, t: number): Rgb {
  return {
    r: lerp(c1.r, c2.r, t),
    g: lerp(c1.g, c2.g, t),
    b: lerp(c1.b, c2.b, t),
  };
}

// Color anchors tuned to INFINITY DJ dark aesthetic (#10131D):
// Graves (bottom): Crimson -> Warm Orange -> Luminous Amber-Gold
// Medios (middle): Deep Ocean -> Deck Cyan (#38BDF8) -> Bright Ice Cyan
// Agudos (top):    Deep Indigo -> Deck Violet (#A78BFA) -> Crisp Lavender-White
const BASE_BG: Rgb = { r: 16, g: 19, b: 29 };

const LOW_MID: Rgb = { r: 234, g: 88, b: 12 }; // #EA580C
const LOW_HOT: Rgb = { r: 251, g: 191, b: 36 }; // #FBBF24

const MID_MID: Rgb = { r: 14, g: 165, b: 233 }; // #0EA5E9
const MID_HOT: Rgb = { r: 125, g: 211, b: 252 }; // #7DD3FC

const HIGH_MID: Rgb = { r: 139, g: 92, b: 246 }; // #8B5CF6
const HIGH_HOT: Rgb = { r: 233, g: 213, b: 255 }; // #E9D5FF

/**
 * Smoothly blends vertical frequency zone (0 = Graves, 0.5 = Medios, 1 = Agudos)
 * with real-time FFT intensity (0..1) into an RGB color.
 */
function sampleSpectrogramColor(freqNorm: number, intensity: number): string {
  const clamped = Math.max(0, Math.min(1, intensity));
  if (clamped < 0.04) {
    return BG_HEX;
  }

  // Perceptual curve so quiet harmonics remain visible while kicks/transients bloom
  const shaped = Math.pow(clamped, 0.85);

  // Smooth vertical gradient across Graves -> Medios -> Agudos
  let bandMid: Rgb;
  let bandHot: Rgb;
  if (freqNorm < 0.45) {
    const t = Math.max(0, Math.min(1, (freqNorm - 0.24) / 0.21));
    bandMid = lerpRgb(LOW_MID, MID_MID, t);
    bandHot = lerpRgb(LOW_HOT, MID_HOT, t);
  } else {
    const t = Math.max(0, Math.min(1, (freqNorm - 0.56) / 0.22));
    bandMid = lerpRgb(MID_MID, HIGH_MID, t);
    bandHot = lerpRgb(MID_HOT, HIGH_HOT, t);
  }

  let rgb: Rgb;
  if (shaped < 0.62) {
    const t = shaped / 0.62;
    rgb = lerpRgb(BASE_BG, bandMid, t);
  } else {
    const t = (shaped - 0.62) / 0.38;
    rgb = lerpRgb(bandMid, bandHot, t);
  }

  return `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`;
}

export function DeckSpectrogram({
  deckId,
  trackId,
  isActive,
  audioRunning,
  prefersReducedMotion,
}: DeckSpectrogramProps) {
  const isA = deckId === 'a';
  const [expanded, setExpanded] = useState(true);
  const [hasHistory, setHasHistory] = useState(false);
  const [bandLevels, setBandLevels] = useState<{ low: number; mid: number; high: number }>({
    low: 0,
    mid: 0,
    high: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveActive = expanded && isActive && audioRunning && !prefersReducedMotion;

  // Clear spectrogram canvas whenever the loaded track changes or is unloaded
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = BG_HEX;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasHistory(false);
    setBandLevels({ low: 0, mid: 0, high: 0 });
  }, [trackId, expanded]);

  // Reset band energy readouts when deck stops or motion is reduced
  useEffect(() => {
    if (!liveActive) {
      setBandLevels({ low: 0, mid: 0, high: 0 });
    }
  }, [liveActive]);

  // Real-time scrolling waterfall loop (zero React re-renders per frame; band badges throttled)
  useEffect(() => {
    if (!liveActive) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    let rafId: number | null = null;
    let lastDrawTime = 0;
    let lastBadgeUpdate = 0;
    let markedHistory = false;

    const rowHeight = canvas.height / FREQ_ROWS;

    const renderFrame = (now: number) => {
      if (now - lastDrawTime >= FRAME_INTERVAL_MS) {
        lastDrawTime = now;
        const { bins, bands, active } = djAudioEngine.getDeckSpectrogramData(deckId, FREQ_ROWS);

        if (active) {
          // Shift waterfall left by SCROLL_STEP_PX
          ctx.drawImage(
            canvas,
            SCROLL_STEP_PX,
            0,
            canvas.width - SCROLL_STEP_PX,
            canvas.height,
            0,
            0,
            canvas.width - SCROLL_STEP_PX,
            canvas.height
          );

          // Draw newest vertical frequency slice on the right edge (Graves at bottom -> Agudos at top)
          const sliceX = canvas.width - SCROLL_STEP_PX;
          for (let r = 0; r < FREQ_ROWS; r++) {
            const freqNorm = r / Math.max(1, FREQ_ROWS - 1);
            const intensity = bins[r];
            const y = canvas.height - (r + 1) * rowHeight;
            ctx.fillStyle = sampleSpectrogramColor(freqNorm, intensity);
            ctx.fillRect(sliceX, Math.floor(y), SCROLL_STEP_PX, Math.ceil(rowHeight) + 1);
          }

          if (!markedHistory) {
            markedHistory = true;
            setHasHistory(true);
          }

          if (now - lastBadgeUpdate >= 150) {
            lastBadgeUpdate = now;
            setBandLevels(bands);
          }
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [liveActive, deckId]);

  const statusLabel = !trackId
    ? 'Sin pista'
    : !isActive
      ? 'En pausa'
      : prefersReducedMotion
        ? 'Movimiento reducido'
        : audioRunning
          ? 'En vivo'
          : 'Listo';

  return (
    <div
      role="region"
      aria-label={`Espectrograma en vivo de ${isA ? 'Deck A' : 'Deck B'}: ${statusLabel}`}
      className="bg-surface-recessed/90 border border-outline-subtle/90 rounded-md px-2 py-1.5 console-well flex flex-col gap-1.5"
    >
      {/* Compact Header: Title + 3-Band Gradient Legend + Collapse Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              liveActive
                ? isA
                  ? 'bg-deck-a shadow-[0_0_6px_rgba(56,189,248,0.85)]'
                  : 'bg-deck-b shadow-[0_0_6px_rgba(167,139,250,0.85)]'
                : 'bg-on-surface-muted/40'
            }`}
            aria-hidden="true"
          />
          <span className="font-label text-[11px] font-medium text-on-surface-muted truncate">
            Espectrograma en vivo
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* 3-Band Frequency Gradient Legend (Graves / Medios / Agudos) */}
          <div
            className="flex items-center gap-2 text-[10px] font-mono text-on-surface-muted tabular-nums"
            aria-label="Leyenda de bandas de frecuencia"
          >
            <span className="inline-flex items-center gap-1" title="Frecuencias graves (40 Hz – 250 Hz)">
              <span
                className="w-2.5 h-1.5 rounded-full bg-gradient-to-r from-[#EA580C] to-[#FBBF24] transition-opacity duration-150"
                style={{ opacity: liveActive ? Math.max(0.45, bandLevels.low / 100) : 0.75 }}
                aria-hidden="true"
              />
              <span>G</span>
            </span>
            <span className="inline-flex items-center gap-1" title="Frecuencias medias (250 Hz – 2.5 kHz)">
              <span
                className="w-2.5 h-1.5 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#7DD3FC] transition-opacity duration-150"
                style={{ opacity: liveActive ? Math.max(0.45, bandLevels.mid / 100) : 0.75 }}
                aria-hidden="true"
              />
              <span>M</span>
            </span>
            <span className="inline-flex items-center gap-1" title="Frecuencias altas (2.5 kHz – 16 kHz)">
              <span
                className="w-2.5 h-1.5 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#E9D5FF] transition-opacity duration-150"
                style={{ opacity: liveActive ? Math.max(0.45, bandLevels.high / 100) : 0.75 }}
                aria-hidden="true"
              />
              <span>A</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            title={expanded ? 'Ocultar espectrograma en vivo' : 'Mostrar espectrograma en vivo'}
            className="px-1.5 py-0.5 rounded border border-outline-subtle bg-surface-elevated/80 text-[10px] font-label text-on-surface-muted hover:text-on-surface hover:border-outline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {expanded ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
      </div>

      {/* Scrolling Multi-Band Gradient Spectrogram Canvas */}
      {expanded && (
        <div className="relative h-[60px] w-full rounded overflow-hidden border border-outline-subtle/80 bg-[#10131D]">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            aria-hidden="true"
            className={`block w-full h-full transition-opacity duration-300 ${
              liveActive ? 'opacity-100' : hasHistory ? 'opacity-65' : 'opacity-40'
            }`}
          />

          {/* Subtle horizontal band separator lines (Agudos / Medios / Graves) */}
          <div
            className="pointer-events-none absolute inset-x-0 top-1/3 border-t border-dashed border-white/[0.08]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-2/3 border-t border-dashed border-white/[0.08]"
            aria-hidden="true"
          />

          {/* Left frequency-zone axis labels */}
          <div
            className="pointer-events-none absolute inset-y-0 left-1.5 flex flex-col justify-between py-0.5 text-[9px] font-mono leading-none select-none"
            aria-hidden="true"
          >
            <span className="text-[#C4B5FD]/85 drop-shadow-[0_1px_2px_rgba(16,19,29,0.95)]">
              Agudos
            </span>
            <span className="text-[#7DD3FC]/85 drop-shadow-[0_1px_2px_rgba(16,19,29,0.95)]">
              Medios
            </span>
            <span className="text-[#FDBA74]/85 drop-shadow-[0_1px_2px_rgba(16,19,29,0.95)]">
              Graves
            </span>
          </div>

          {/* Right-edge live intensity strip gradient accent */}
          <div
            className={`pointer-events-none absolute inset-y-0 right-0 w-[2px] transition-opacity duration-200 ${
              liveActive ? 'opacity-90' : 'opacity-25'
            } bg-gradient-to-t from-[#F97316] via-[#38BDF8] to-[#A78BFA]`}
            aria-hidden="true"
          />

          {/* Subtle center prompt when idle with no spectrogram history yet */}
          {!liveActive && !hasHistory && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-14">
              <span className="font-body text-[11px] text-on-surface-muted/80 text-center truncate">
                {prefersReducedMotion
                  ? 'Espectrograma pausado (movimiento reducido)'
                  : 'Pulsa Play para ver graves, medios y agudos en vivo'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
