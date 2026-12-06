import { useState } from 'react';
import { AutoMixStyle, DjMode, TransitionDurationSec } from '../types/dj';
import { formatTime } from '../utils/formatTime';

interface DjMasterPanelProps {
  mode: DjMode;
  autoMixStyle: AutoMixStyle;
  transitionDurationSec: TransitionDurationSec;
  isMixingNow: boolean;
  isEmpty: boolean;
  hasLoadedMusic: boolean;
  bpmA: number;
  bpmB: number;
  autoDjCountdown: number;
  nextDeckLabel: string;
}

export function DjMasterPanel({
  mode,
  autoMixStyle,
  transitionDurationSec,
  isMixingNow,
  isEmpty,
  hasLoadedMusic,
  bpmA,
  bpmB,
  autoDjCountdown,
  nextDeckLabel,
}: DjMasterPanelProps) {
  const [minimized, setMinimized] = useState(false);

  const getTipContent = () => {
    if (isEmpty) {
      return {
        badge: 'Primer paso',
        text: '¡Bienvenido a INFINITY DJ! Pulsa «Seleccionar carpeta de MP3» para preparar tus primeras dos pistas y activar Auto-Mix al instante.',
      };
    }

    if (!hasLoadedMusic) {
      return {
        badge: 'Listo para nueva música',
        text: 'Decks y cola vacíos en memoria. Tu fuente conectada, modo, estilo y ecualización se conservan intactos; carga nuevos MP3 en Biblioteca / Cola para continuar.',
      };
    }

    if (isMixingNow) {
      return {
        badge: `Transición activa · ${transitionDurationSec} s`,
        text: `Aplicando rampa progresiva de ${transitionDurationSec} segundos con intercambio suave de graves hacia ${nextDeckLabel}. Observa cómo bajan los graves salientes mientras entran los nuevos.`,
      };
    }

    if (mode === 'auto') {
      if (autoMixStyle === 'metal') {
        return {
          badge: `Auto-Mix · Estilo Metal (${transitionDurationSec} s)`,
          text: `Perfil Infinite Wrecking listo: en ${formatTime(autoDjCountdown)} haré una transición firme de ${transitionDurationSec} s con cruce limpio de graves hacia ${nextDeckLabel}.`,
        };
      }
      if (autoMixStyle === 'suave') {
        return {
          badge: `Auto-Mix · Transición Suave (${transitionDurationSec} s)`,
          text: `Fundido progresivo de ${transitionDurationSec} s preparado hacia ${nextDeckLabel} en ${formatTime(autoDjCountdown)}. Puedes sumar Eco/Reverb para envolver aún más el cambio.`,
        };
      }
      const sameBpm = Math.abs(bpmA - bpmB) < 0.2;
      return {
        badge: `Consejo activo · Inteligente (${transitionDurationSec} s)`,
        text: sameBpm
          ? `Ambas pistas comparten ${bpmA.toFixed(1)} BPM. En ${formatTime(autoDjCountdown)} iniciaré una rampa suave de ${transitionDurationSec} s con cruce de graves hacia ${nextDeckLabel}.`
          : `Deck A (${bpmA.toFixed(1)} BPM) y Deck B (${bpmB.toFixed(1)} BPM) se sincronizarán en ${formatTime(autoDjCountdown)} con transición de ${transitionDurationSec} s hacia ${nextDeckLabel}.`,
      };
    }

    if (mode === 'cola') {
      return {
        badge: 'Consejo activo · Cola / Automix',
        text: 'Ordena tus pistas con las flechas de la cola y elige Auto-cola, Aleatorio o Repetir. Cuando acabe una mezcla automática, la siguiente canción se preparará sola.',
      };
    }

    return {
      badge: 'Consejo activo · Control Manual',
      text: 'Control total de cabina: ajusta Pitch (%), Loop 4T y Graves/Medios/Agudos en cada deck, o pulsa «Mezclar Ahora» para ejecutar una rampa progresiva automática.',
    };
  };

  const tip = getTipContent();

  return (
    <aside
      aria-label="Asistente DJ Master"
      className="bg-surface/95 backdrop-blur-sm border border-outline/70 rounded-lg p-gutter-md lg:p-gutter-xl console-card flex flex-col gap-gutter-md"
    >
      <header className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-[22px] text-deck-b" aria-hidden="true">
            assistant
          </span>
          <h2 className="font-headline text-title-md lg:text-headline-md text-on-surface">
            DJ Master
          </h2>
        </div>

        <button
          type="button"
          aria-expanded={!minimized}
          onClick={() => setMinimized((prev) => !prev)}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline-subtle hover:border-primary font-label text-body-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {minimized ? 'expand_more' : 'expand_less'}
          </span>
          <span>{minimized ? 'Mostrar' : 'Minimizar'}</span>
        </button>
      </header>

      {!minimized && (
        <div className="flex flex-col gap-gutter-md">
          <div className="bg-surface-recessed border border-outline-subtle rounded-md p-gutter-lg console-well flex flex-col gap-gutter-sm">
            <span className="inline-flex items-center self-start gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-deck-a-container text-on-deck-a-container font-body text-body-sm font-medium">
              {tip.badge}
            </span>
            <p className="font-body text-body-sm lg:text-body-md text-on-surface text-pretty">
              {tip.text}
            </p>
          </div>

          {!isEmpty && (
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-on-success-container mt-0.5"
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Usa el control de <strong className="text-on-surface">Graves</strong> o{' '}
                  <strong className="text-on-surface">Filtro</strong> para evitar choques de bombo
                  durante la mezcla.
                </p>
              </div>
              <div className="flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-deck-b mt-0.5"
                  aria-hidden="true"
                >
                  keyboard
                </span>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Atajos: <strong className="text-on-surface">Espacio</strong> para Play/Pausa y{' '}
                  <strong className="text-on-surface">flechas</strong> sobre la onda para saltar 5 s.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
