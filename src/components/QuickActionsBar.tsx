import { KeyboardEvent, PointerEvent, useEffect, useRef, useState } from 'react';
import { FxState, HoldablePadId, PadDurationScale, PadId } from '../types/dj';

interface QuickActionsBarProps {
  fx: FxState;
  padDurationScale: PadDurationScale;
  onPadDurationScaleChange: (scale: PadDurationScale) => void;
  onToggleFx: (key: keyof FxState) => void;
  onTriggerPad: (pad: PadId, options?: { hold?: boolean }) => void;
  onReleaseHoldPad: (pad: HoldablePadId) => void;
}

interface PadDefinition {
  id: PadId;
  label: string;
  icon: string;
  accent: 'cyan' | 'violet' | 'amber';
  feedbackMs: number;
  holdable?: boolean;
}

const DURATION_SCALES: { value: PadDurationScale; label: string; title: string }[] = [
  { value: 1, label: '1x', title: 'Duración normal en Riser, Impact y Sweep' },
  { value: 1.5, label: '1.5x', title: 'Duración media extendida en Riser, Impact y Sweep' },
  { value: 2, label: '2x', title: 'Duración larga en Riser, Impact y Sweep' },
];

const DJ_PADS: PadDefinition[] = [
  { id: 'riser', label: 'Riser', icon: 'trending_up', accent: 'cyan', feedbackMs: 1400, holdable: true },
  { id: 'impact', label: 'Impact', icon: 'bolt', accent: 'violet', feedbackMs: 650, holdable: true },
  { id: 'sweep', label: 'Sweep', icon: 'air', accent: 'amber', feedbackMs: 1000, holdable: true },
  { id: 'buildRoll', label: 'Build Roll', icon: 'fast_forward', accent: 'cyan', feedbackMs: 1100 },
  { id: 'echoShot', label: 'Echo Shot', icon: 'podcasts', accent: 'violet', feedbackMs: 700 },
  { id: 'infinityId', label: 'Infinity ID', icon: 'all_inclusive', accent: 'cyan', feedbackMs: 1050 },
  { id: 'laserZap', label: 'Laser Zap', icon: 'flash_on', accent: 'amber', feedbackMs: 380 },
  { id: 'vinylBrake', label: 'Vinyl Brake', icon: 'album', accent: 'violet', feedbackMs: 1050 },
  { id: 'bassDrop', label: 'Bass Drop', icon: 'vibration', accent: 'cyan', feedbackMs: 700 },
  {
    id: 'voiceEcho',
    label: 'Infinity DJ (Voz Eco)',
    icon: 'record_voice_over',
    accent: 'violet',
    feedbackMs: 1350,
  },
];

function isHoldablePad(id: PadId): id is HoldablePadId {
  return id === 'riser' || id === 'impact' || id === 'sweep';
}

export function QuickActionsBar({
  fx,
  padDurationScale,
  onPadDurationScaleChange,
  onToggleFx,
  onTriggerPad,
  onReleaseHoldPad,
}: QuickActionsBarProps) {
  const [activePads, setActivePads] = useState<Partial<Record<PadId, boolean>>>({});
  const [heldPads, setHeldPads] = useState<Partial<Record<HoldablePadId, boolean>>>({});
  const timersRef = useRef<Partial<Record<PadId, number>>>({});
  const heldStartRef = useRef<Partial<Record<HoldablePadId, number>>>({});

  useEffect(() => {
    const releaseAllOnBlur = () => {
      (['riser', 'impact', 'sweep'] as HoldablePadId[]).forEach((padId) => {
        if (heldStartRef.current[padId] !== undefined) {
          delete heldStartRef.current[padId];
          setHeldPads((prev) => ({ ...prev, [padId]: false }));
          setActivePads((prev) => ({ ...prev, [padId]: false }));
          onReleaseHoldPad(padId);
        }
      });
    };
    window.addEventListener('blur', releaseAllOnBlur);
    return () => {
      window.removeEventListener('blur', releaseAllOnBlur);
      Object.values(timersRef.current).forEach((id) => {
        if (id !== undefined) window.clearTimeout(id);
      });
    };
  }, [onReleaseHoldPad]);

  const handleOneShotPadClick = (pad: PadDefinition) => {
    if (timersRef.current[pad.id] !== undefined) {
      window.clearTimeout(timersRef.current[pad.id]);
    }
    setActivePads((prev) => ({ ...prev, [pad.id]: true }));
    onTriggerPad(pad.id);
    timersRef.current[pad.id] = window.setTimeout(() => {
      setActivePads((prev) => ({ ...prev, [pad.id]: false }));
      delete timersRef.current[pad.id];
    }, pad.feedbackMs);
  };

  const startHoldPad = (pad: PadDefinition) => {
    if (!isHoldablePad(pad.id)) return;
    if (timersRef.current[pad.id] !== undefined) {
      window.clearTimeout(timersRef.current[pad.id]);
      delete timersRef.current[pad.id];
    }
    heldStartRef.current[pad.id] = performance.now();
    setHeldPads((prev) => ({ ...prev, [pad.id]: true }));
    setActivePads((prev) => ({ ...prev, [pad.id]: true }));
    onTriggerPad(pad.id, { hold: true });
  };

  const endHoldPad = (pad: PadDefinition) => {
    if (!isHoldablePad(pad.id)) return;
    const startedAt = heldStartRef.current[pad.id];
    if (startedAt === undefined) return;

    const heldMs = performance.now() - startedAt;
    delete heldStartRef.current[pad.id];
    setHeldPads((prev) => ({ ...prev, [pad.id]: false }));
    onReleaseHoldPad(pad.id);

    // On quick tap, keep glow scaled to the selected duration; on hold release, brief tail fade
    const remainGlowMs =
      heldMs < 260 ? Math.round(pad.feedbackMs * padDurationScale) : 340;
    if (timersRef.current[pad.id] !== undefined) {
      window.clearTimeout(timersRef.current[pad.id]);
    }
    timersRef.current[pad.id] = window.setTimeout(() => {
      setActivePads((prev) => ({ ...prev, [pad.id]: false }));
      delete timersRef.current[pad.id];
    }, remainGlowMs);
  };

  const handleHoldPointerDown = (e: PointerEvent<HTMLButtonElement>, pad: PadDefinition) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    startHoldPad(pad);
  };

  const handleHoldKeyDown = (e: KeyboardEvent<HTMLButtonElement>, pad: PadDefinition) => {
    if (e.repeat) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      startHoldPad(pad);
    }
  };

  const handleHoldKeyUp = (e: KeyboardEvent<HTMLButtonElement>, pad: PadDefinition) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      endHoldPad(pad);
    }
  };

  return (
    <section
      aria-label="Acciones rápidas y pads de cabina"
      className="bg-surface/95 backdrop-blur-sm border border-outline/70 rounded-lg px-gutter-md py-gutter-md lg:px-gutter-xl console-card flex flex-col gap-gutter-md"
    >
      {/* Row 1: Primary Booth FX Controls (Filtro, Eco/Reverb, Loop 4T) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm lg:gap-gutter-md">
        {/* 1. Filtro */}
        <button
          type="button"
          aria-pressed={fx.filter}
          onClick={() => onToggleFx('filter')}
          className={`inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-md rounded-md border font-label font-medium text-label-lg active:scale-95 transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            fx.filter
              ? 'bg-deck-a text-on-deck-a border-deck-a automix-luminous'
              : 'bg-surface-elevated text-on-surface border-outline hover:border-deck-a'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            equalizer
          </span>
          <span>Filtro</span>
        </button>

        {/* 2. Eco/Reverb */}
        <button
          type="button"
          aria-pressed={fx.reverb}
          onClick={() => onToggleFx('reverb')}
          className={`inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-md rounded-md border font-label font-medium text-label-lg active:scale-95 transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            fx.reverb
              ? 'bg-deck-b text-on-deck-b border-deck-b automix-luminous-metal'
              : 'bg-surface-elevated text-on-surface border-outline hover:border-deck-b'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            surround_sound
          </span>
          <span>Eco/Reverb</span>
        </button>

        {/* 3. Loop 4T */}
        <button
          type="button"
          aria-pressed={fx.loop}
          onClick={() => onToggleFx('loop')}
          className={`inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-md rounded-md border font-label font-medium text-label-lg active:scale-95 transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            fx.loop
              ? 'bg-primary text-on-primary border-primary automix-luminous'
              : 'bg-surface-elevated text-on-surface border-outline hover:border-primary'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            repeat
          </span>
          <span>Loop 4T</span>
        </button>
      </div>

      {/* Row 2 & 3: 10 DJ Performance Pads in a Clean 5x2 Grid + Compact FX Length Selector */}
      <div className="pt-gutter-sm border-t border-outline-subtle/70 flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="font-label text-body-sm font-medium text-on-surface-muted">
              Pads de Cabina · 10 efectos
            </span>
            <span className="hidden md:inline font-body text-[11px] text-on-surface-muted/75">
              · Mantén pulsado Riser, Impact o Sweep para alargar
            </span>
          </div>

          {/* Compact Duration Selector for Riser / Impact / Sweep */}
          <div className="flex items-center gap-gutter-xs">
            <span className="font-label text-[11px] text-on-surface-muted whitespace-nowrap">
              Duración FX:
            </span>
            <div
              role="group"
              aria-label="Duración de Riser, Impact y Sweep"
              className="inline-flex items-center rounded border border-outline-subtle bg-surface-recessed p-0.5"
            >
              {DURATION_SCALES.map((opt) => {
                const selected = padDurationScale === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={selected}
                    title={opt.title}
                    onClick={() => onPadDurationScaleChange(opt.value)}
                    className={`px-2 py-0.5 rounded-[3px] font-mono text-[11px] tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      selected
                        ? 'bg-deck-a text-on-deck-a font-bold'
                        : 'text-on-surface-muted hover:text-on-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-sm">
          {DJ_PADS.map((pad) => {
            const isActive = Boolean(activePads[pad.id]);
            const isHeld = isHoldablePad(pad.id) && Boolean(heldPads[pad.id]);

            const activeStyle =
              pad.accent === 'cyan'
                ? 'bg-deck-a text-on-deck-a border-deck-a automix-luminous scale-[0.97]'
                : pad.accent === 'violet'
                  ? 'bg-deck-b text-on-deck-b border-deck-b automix-luminous-metal scale-[0.97]'
                  : 'bg-warning text-on-warning border-warning shadow-[0_0_16px_rgba(245,158,11,0.4)] scale-[0.97]';

            const idleHoverStyle =
              pad.accent === 'cyan'
                ? 'hover:border-deck-a'
                : pad.accent === 'violet'
                  ? 'hover:border-deck-b'
                  : 'hover:border-warning';

            const iconColorStyle = isActive
              ? 'text-current'
              : pad.accent === 'cyan'
                ? 'text-deck-a'
                : pad.accent === 'violet'
                  ? 'text-deck-b'
                  : 'text-warning';

            const dotColorStyle = isActive
              ? 'bg-current opacity-95'
              : pad.accent === 'cyan'
                ? 'bg-deck-a/40'
                : pad.accent === 'violet'
                  ? 'bg-deck-b/40'
                  : 'bg-warning/40';

            return (
              <button
                key={pad.id}
                type="button"
                aria-pressed={isActive}
                title={
                  pad.holdable
                    ? `${pad.label} (${padDurationScale}x · clic o mantén pulsado para alargar)`
                    : pad.label
                }
                onClick={pad.holdable ? undefined : () => handleOneShotPadClick(pad)}
                onPointerDown={pad.holdable ? (e) => handleHoldPointerDown(e, pad) : undefined}
                onPointerUp={pad.holdable ? () => endHoldPad(pad) : undefined}
                onPointerCancel={pad.holdable ? () => endHoldPad(pad) : undefined}
                onKeyDown={pad.holdable ? (e) => handleHoldKeyDown(e, pad) : undefined}
                onKeyUp={pad.holdable ? (e) => handleHoldKeyUp(e, pad) : undefined}
                className={`relative select-none touch-none inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm lg:py-3 rounded-md border font-label font-medium text-body-sm active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isActive
                    ? activeStyle
                    : `bg-surface-recessed text-on-surface border-outline ${idleHoverStyle} console-well`
                }`}
              >
                <span
                  className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full transition-opacity duration-150 ${dotColorStyle} ${
                    isHeld ? 'animate-pulse' : ''
                  }`}
                  aria-hidden="true"
                />
                {pad.holdable && (
                  <span
                    className={`absolute bottom-1 right-1.5 font-mono text-[9px] leading-none tracking-tight ${
                      isActive ? 'opacity-85' : 'text-on-surface-muted/60'
                    }`}
                    aria-hidden="true"
                  >
                    {isHeld ? 'HOLD' : `${padDurationScale}x`}
                  </span>
                )}
                <span
                  className={`material-symbols-outlined text-[18px] shrink-0 ${iconColorStyle}`}
                  aria-hidden="true"
                >
                  {pad.icon}
                </span>
                <span className="truncate">{pad.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
