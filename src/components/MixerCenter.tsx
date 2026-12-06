import { useState } from 'react';
import {
  AutomixQueueConfig,
  AutoMixStyle,
  DeckId,
  DeckState,
  DjMode,
  Track,
  TransitionDurationSec,
} from '../types/dj';
import { formatTime } from '../utils/formatTime';

interface MixerCenterProps {
  mode: DjMode;
  autoMixStyle: AutoMixStyle;
  transitionDurationSec: TransitionDurationSec;
  onAutoMixStyleChange: (style: AutoMixStyle) => void;
  onTransitionDurationChange: (sec: TransitionDurationSec) => void;
  isMixingNow: boolean;
  mixProgress: number;
  mixPhaseLabel: string;
  hasLoadedTracks: boolean;
  autoMixPaused: boolean;
  anyDeckPlaying: boolean;
  onMixNow: () => void;
  onToggleAutoMixPause: () => void;
  onSkipToNext: () => void;
  crossfader: number;
  onCrossfaderChange: (value: number) => void;
  masterVolume: number;
  onMasterVolumeChange: (value: number) => void;
  autoDjCountdown: number;
  autoDjProgress: number;
  nextDeck: DeckState;
  onSwitchToLibre: () => void;
  onSwitchToAuto: () => void;
  queueTracks: Track[];
  playedTrackIds: string[];
  deckATrackId: string | null;
  deckBTrackId: string | null;
  queueConfig: AutomixQueueConfig;
  onToggleQueueConfig: (key: keyof AutomixQueueConfig) => void;
  onMoveQueueTrack: (trackId: string, direction: 'up' | 'down') => void;
  onAssignTrack: (track: Track, deck: DeckId) => void;
  onResetQueueProgress: () => void;
  onAddLocalFilesClick: () => void;
}

const STYLE_OPTIONS: { id: AutoMixStyle; label: string; detail: string }[] = [
  {
    id: 'inteligente',
    label: 'Inteligente',
    detail: 'Rampa progresiva con intercambio suave de graves',
  },
  {
    id: 'suave',
    label: 'Suave',
    detail: 'Fundido largo y progresivo con cruce de graves extendido',
  },
  {
    id: 'metal',
    label: 'Metal',
    detail: 'Cruce enérgico con caída de graves y entrada firme',
  },
];

const DURATION_OPTIONS: TransitionDurationSec[] = [4, 8, 12];
const DEFAULT_QUEUE_WINDOW = 8;

export function MixerCenter({
  mode,
  autoMixStyle,
  transitionDurationSec,
  onAutoMixStyleChange,
  onTransitionDurationChange,
  isMixingNow,
  mixProgress,
  mixPhaseLabel,
  hasLoadedTracks,
  autoMixPaused,
  anyDeckPlaying,
  onMixNow,
  onToggleAutoMixPause,
  onSkipToNext,
  crossfader,
  onCrossfaderChange,
  masterVolume,
  onMasterVolumeChange,
  autoDjCountdown,
  autoDjProgress,
  nextDeck,
  onSwitchToLibre,
  onSwitchToAuto,
  queueTracks,
  playedTrackIds,
  deckATrackId,
  deckBTrackId,
  queueConfig,
  onToggleQueueConfig,
  onMoveQueueTrack,
  onAssignTrack,
  onResetQueueProgress,
  onAddLocalFilesClick,
}: MixerCenterProps) {
  const [showFullQueue, setShowFullQueue] = useState(false);

  const nextTrack = nextDeck.track;
  const nextTitle = nextTrack?.title ?? null;
  const nextBpm = nextDeck.bpm.toFixed(1).replace('.0', '');
  const isNextDeckB = nextDeck.id === 'b';
  // Keep central "Mezclar ahora" vibrantly active whenever tracks are loaded
  const canMixNow = hasLoadedTracks && !isMixingNow;

  const liveAutoMixPhase = isMixingNow
    ? mixPhaseLabel
    : !hasLoadedTracks
      ? 'En espera · Sin pistas cargadas'
      : autoMixPaused
        ? 'Auto-Mix en pausa'
        : !anyDeckPlaying
          ? 'Listo · Pulsa Play o Mezclar ahora'
          : autoDjCountdown <= 5
            ? `Preparando entrada · ${isNextDeckB ? 'Deck B' : 'Deck A'}`
            : 'En reproducción';

  const activeStyle =
    STYLE_OPTIONS.find((s) => s.id === autoMixStyle) ?? STYLE_OPTIONS[0];

  const ratioA = Math.round(100 - crossfader);
  const ratioB = Math.round(crossfader);

  const playedSet = new Set(playedTrackIds);
  const pendingQueueTracks = queueTracks.filter((t) => !playedSet.has(t.id));
  const playedQueueTracks = queueTracks.filter((t) => playedSet.has(t.id));
  const displayedQueueTracks = showFullQueue
    ? [...pendingQueueTracks, ...playedQueueTracks]
    : pendingQueueTracks.slice(0, DEFAULT_QUEUE_WINDOW);
  const hasOverflowOrPlayed =
    pendingQueueTracks.length > DEFAULT_QUEUE_WINDOW || playedQueueTracks.length > 0;

  return (
    <section
      aria-label="Mezclador central"
      className="bg-surface/95 backdrop-blur-sm border border-outline/70 rounded-lg p-gutter-md lg:p-gutter-lg console-card flex flex-col justify-between gap-gutter-md"
    >
      {/* Top Status Well: Auto-Mix / Cola / Manual */}
      {mode === 'auto' && (
        <div className="bg-surface-recessed border border-outline rounded-md p-gutter-md console-well flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full border ${
                isMixingNow
                  ? 'bg-success-container text-on-success-container border-success'
                  : autoMixStyle === 'metal'
                    ? 'bg-deck-b-container text-on-deck-b-container border-deck-b'
                    : 'bg-warning-container text-on-warning-container border-warning'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full auto-dj-dot ${
                  isMixingNow
                    ? 'bg-success'
                    : autoMixStyle === 'metal'
                      ? 'bg-deck-b'
                      : 'bg-warning'
                }`}
                aria-hidden="true"
              />
              <span className="font-body text-body-sm font-medium whitespace-nowrap">
                {isMixingNow
                  ? `Mezclando (${transitionDurationSec} s)`
                  : `Auto-Mix · ${activeStyle.label}`}
              </span>
            </span>

            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              {isMixingNow
                ? `${Math.round(mixProgress)}%`
                : nextTitle
                  ? formatTime(autoDjCountdown)
                  : '--:--'}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-xs">
              <p className="font-body text-body-md text-on-surface font-medium truncate">
                {liveAutoMixPhase}
              </p>
              {hasLoadedTracks && !isMixingNow && (
                <span className="font-mono text-[11px] text-primary tabular-nums whitespace-nowrap shrink-0">
                  {autoMixPaused ? 'Pausado' : `Próx: ${formatTime(autoDjCountdown)}`}
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-on-surface-muted">
              {nextTitle ? (
                <>
                  Siguiente:{' '}
                  <span className={isNextDeckB ? 'text-deck-b font-medium' : 'text-deck-a font-medium'}>
                    {nextTitle}
                  </span>{' '}
                  ({nextBpm} BPM) · {activeStyle.detail}
                </>
              ) : (
                <>Carga tus archivos MP3 en Biblioteca / Cola para mezclar con estilo {activeStyle.label}.</>
              )}
            </p>

            <div
              className="w-full h-2 bg-surface-elevated rounded-full overflow-hidden mt-gutter-xs"
              role="progressbar"
              aria-valuenow={Math.round(isMixingNow ? mixProgress : autoDjProgress)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={
                isMixingNow
                  ? 'Progreso de la transición suave en curso'
                  : 'Progreso hacia la próxima mezcla automática'
              }
            >
              <div
                style={{
                  width: `${Math.max(4, Math.min(100, isMixingNow ? mixProgress : autoDjProgress))}%`,
                }}
                className={`h-full rounded-full transition-[width] duration-150 ${
                  isMixingNow
                    ? 'bg-success'
                    : autoMixPaused
                      ? 'bg-warning/70'
                      : autoMixStyle === 'metal'
                        ? 'bg-deck-b'
                        : 'bg-primary'
                }`}
              />
            </div>
          </div>

          {/* Quick Auto-Mix Controls: Pausar/Reanudar Auto-Mix & Saltar a siguiente */}
          <div className="grid grid-cols-2 gap-gutter-xs">
            <button
              type="button"
              aria-pressed={autoMixPaused}
              disabled={!hasLoadedTracks}
              onClick={onToggleAutoMixPause}
              className={`inline-flex items-center justify-center gap-1 px-gutter-sm py-2 rounded border font-label text-body-sm font-medium active:scale-95 transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40 disabled:cursor-not-allowed ${
                autoMixPaused
                  ? 'bg-warning-container text-on-warning-container border-warning'
                  : 'bg-surface-elevated text-on-surface border-outline hover:border-deck-a'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {autoMixPaused ? 'play_circle' : 'pause_circle'}
              </span>
              <span>{autoMixPaused ? 'Reanudar Auto-Mix' : 'Pausar Auto-Mix'}</span>
            </button>

            <button
              type="button"
              disabled={!hasLoadedTracks || isMixingNow}
              onClick={onSkipToNext}
              className="inline-flex items-center justify-center gap-1 px-gutter-sm py-2 rounded bg-surface-elevated text-on-surface border border-outline hover:border-deck-b font-label text-body-sm font-medium active:scale-95 transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[16px] text-deck-b" aria-hidden="true">
                skip_next
              </span>
              <span>Saltar a siguiente</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onSwitchToLibre}
            className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-surface/60 text-on-surface-muted hover:text-on-surface border border-outline-subtle hover:border-primary font-label text-[12px] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              pan_tool
            </span>
            <span>Tomar control manual</span>
          </button>
        </div>
      )}

      {mode === 'cola' && (
        <div className="bg-surface-recessed border border-deck-a/50 rounded-md p-gutter-md console-well flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-deck-a-container text-on-deck-a-container border border-deck-a">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                queue_music
              </span>
              <span className="font-body text-body-sm font-medium">Cola / Automix</span>
            </span>
            <span className="font-mono text-[11px] text-deck-a tabular-nums">
              {showFullQueue
                ? `Mostrando ${displayedQueueTracks.length} de ${queueTracks.length} en cola`
                : `Mostrando ${displayedQueueTracks.length} de ${pendingQueueTracks.length} en cola`}
            </span>
          </div>

          {/* Automix Queue Behavior Toggles */}
          <div className="grid grid-cols-3 gap-1" role="group" aria-label="Comportamiento de Cola Automix">
            <button
              type="button"
              aria-pressed={queueConfig.autoAdvance}
              onClick={() => onToggleQueueConfig('autoAdvance')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded border text-[11px] font-label transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                queueConfig.autoAdvance
                  ? 'bg-deck-a-container text-on-deck-a-container border-deck-a font-medium'
                  : 'bg-surface-elevated text-on-surface-muted border-outline-subtle hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                playlist_play
              </span>
              <span>Auto-cola</span>
            </button>
            <button
              type="button"
              aria-pressed={queueConfig.shuffle}
              onClick={() => onToggleQueueConfig('shuffle')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded border text-[11px] font-label transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                queueConfig.shuffle
                  ? 'bg-deck-b-container text-on-deck-b-container border-deck-b font-medium'
                  : 'bg-surface-elevated text-on-surface-muted border-outline-subtle hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                shuffle
              </span>
              <span>Aleatorio</span>
            </button>
            <button
              type="button"
              aria-pressed={queueConfig.repeatQueue}
              onClick={() => onToggleQueueConfig('repeatQueue')}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded border text-[11px] font-label transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                queueConfig.repeatQueue
                  ? 'bg-success-container text-on-success-container border-success font-medium'
                  : 'bg-surface-elevated text-on-surface-muted border-outline-subtle hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                repeat
              </span>
              <span>Repetir</span>
            </button>
          </div>

          {queueTracks.length === 0 ? (
            <div className="bg-surface/60 border border-outline-subtle rounded px-gutter-md py-gutter-sm flex flex-col items-center text-center gap-gutter-xs">
              <p className="font-body text-body-sm text-on-surface-muted">
                Aún no hay pistas en cola. Carga tus MP3 locales para ordenar y mezclar automáticamente.
              </p>
              <button
                type="button"
                onClick={onAddLocalFilesClick}
                className="inline-flex items-center gap-1 px-gutter-md py-1 rounded bg-primary text-on-primary font-label font-medium text-[12px] hover:opacity-90 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  folder_open
                </span>
                <span>Cargar MP3</span>
              </button>
            </div>
          ) : displayedQueueTracks.length === 0 ? (
            <div className="bg-surface/60 border border-outline-subtle rounded px-gutter-md py-gutter-sm flex flex-col items-center text-center gap-gutter-xs">
              <p className="font-body text-body-sm text-on-surface-muted">
                Todas las pistas de la cola ya fueron reproducidas ({queueTracks.length}).
              </p>
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={onResetQueueProgress}
                  className="px-gutter-sm py-1 rounded bg-primary text-on-primary font-label text-[11px] font-medium hover:opacity-90 transition"
                >
                  Reiniciar cola
                </button>
                <button
                  type="button"
                  onClick={() => setShowFullQueue(true)}
                  className="px-gutter-sm py-1 rounded bg-surface-elevated text-on-surface border border-outline font-label text-[11px] hover:border-primary transition"
                >
                  Ver todas ({queueTracks.length})
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <ul className="flex flex-col divide-y divide-outline-subtle/70 bg-surface/55 border border-outline-subtle rounded max-h-[212px] overflow-y-auto">
                {displayedQueueTracks.map((track, idx) => {
                  const onA = deckATrackId === track.id;
                  const onB = deckBTrackId === track.id;
                  const isPlayed = playedSet.has(track.id);
                  const pendingIdx = pendingQueueTracks.findIndex((t) => t.id === track.id);

                  return (
                    <li
                      key={track.id}
                      className={`px-gutter-sm py-1.5 flex items-center justify-between gap-gutter-xs ${
                        isPlayed ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[11px] text-on-surface-muted tabular-nums w-4 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-body text-[12px] text-on-surface truncate">
                          {track.title}
                        </span>
                        {isPlayed && (
                          <span className="px-1 py-0.5 rounded bg-surface-elevated text-on-surface-muted font-body text-[9px] shrink-0">
                            Mezclada
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {!isPlayed && (
                          <>
                            <button
                              type="button"
                              disabled={pendingIdx <= 0}
                              onClick={() => onMoveQueueTrack(track.id, 'up')}
                              aria-label={`Subir ${track.title} en la cola`}
                              className="p-0.5 rounded text-on-surface-muted hover:text-on-surface disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                            >
                              <span className="material-symbols-outlined text-[14px]">arrow_upward</span>
                            </button>
                            <button
                              type="button"
                              disabled={pendingIdx < 0 || pendingIdx >= pendingQueueTracks.length - 1}
                              onClick={() => onMoveQueueTrack(track.id, 'down')}
                              aria-label={`Bajar ${track.title} en la cola`}
                              className="p-0.5 rounded text-on-surface-muted hover:text-on-surface disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                            >
                              <span className="material-symbols-outlined text-[14px]">arrow_downward</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onAssignTrack(track, 'a')}
                          title="Asignar a Deck A"
                          className={`ml-0.5 px-1.5 py-0.5 rounded border font-mono text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
                            onA
                              ? 'bg-deck-a text-on-deck-a border-deck-a'
                              : 'bg-deck-a-container/70 text-on-deck-a-container border-deck-a/70 hover:bg-deck-a hover:text-on-deck-a'
                          }`}
                        >
                          A
                        </button>
                        <button
                          type="button"
                          onClick={() => onAssignTrack(track, 'b')}
                          title="Asignar a Deck B"
                          className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
                            onB
                              ? 'bg-deck-b text-on-deck-b border-deck-b'
                              : 'bg-deck-b-container/70 text-on-deck-b-container border-deck-b/70 hover:bg-deck-b hover:text-on-deck-b'
                          }`}
                        >
                          B
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {hasOverflowOrPlayed && (
                <div className="flex items-center justify-between gap-gutter-xs px-0.5">
                  <span className="font-mono text-[10px] text-on-surface-muted tabular-nums">
                    {pendingQueueTracks.length} pendientes · {playedQueueTracks.length} mezcladas
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowFullQueue((prev) => !prev)}
                    className="font-label text-[11px] text-deck-a hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded px-1"
                  >
                    {showFullQueue ? 'Ver 8 pendientes' : `Ver cola completa (${queueTracks.length})`}
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onSwitchToAuto}
            className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-1.5 rounded bg-surface-elevated text-on-surface border border-outline hover:border-deck-a font-label font-medium text-body-sm active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[16px] text-deck-a" aria-hidden="true">
              play_circle
            </span>
            <span>Activar Auto-Mix con esta cola</span>
          </button>
        </div>
      )}

      {mode === 'libre' && (
        <div className="bg-surface-recessed border border-outline rounded-md p-gutter-md console-well flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-deck-b-container text-on-deck-b-container border border-deck-b">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                tune
              </span>
              <span className="font-body text-body-sm font-medium">
                {isMixingNow ? `Mezclando (${transitionDurationSec} s)` : 'Control manual activo'}
              </span>
            </span>
            <span className="font-mono text-mono-sm text-on-surface tabular-nums">
              {ratioA}% A / {ratioB}% B
            </span>
          </div>

          <p className="font-body text-body-sm text-on-surface-muted">
            {isMixingNow
              ? mixPhaseLabel
              : 'AUTO-MIX en pausa. Ajusta el EQ de 3 bandas, crossfader y loops libremente.'}
          </p>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              onClick={() => onCrossfaderChange(50)}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline font-label text-body-sm hover:border-primary transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Centrar 50 / 50
            </button>
            <button
              type="button"
              onClick={onSwitchToAuto}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded bg-primary text-on-primary font-label font-medium text-body-sm hover:opacity-90 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Reactivar Auto-Mix
            </button>
          </div>
        </div>
      )}

      {/* Transition Style & Duration Selector (4s / 8s / 12s) + Prominent Center "Mezclar ahora" Button */}
      <div className="bg-surface-recessed border border-outline-subtle rounded-md px-gutter-md py-gutter-sm console-well flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-label text-body-sm font-medium text-on-surface-muted">
            Transición y cruce de graves
          </span>
          <div
            role="radiogroup"
            aria-label="Duración de la transición"
            className="inline-flex items-center gap-1"
          >
            {DURATION_OPTIONS.map((sec) => {
              const active = transitionDurationSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onTransitionDurationChange(sec)}
                  className={`px-2 py-0.5 rounded font-mono text-[11px] tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-primary text-on-primary font-bold'
                      : 'bg-surface-elevated text-on-surface-muted hover:text-on-surface border border-outline-subtle'
                  }`}
                >
                  {sec}s
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Estilo de transición"
          className="grid grid-cols-3 gap-1"
        >
          {STYLE_OPTIONS.map((opt) => {
            const active = autoMixStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onAutoMixStyleChange(opt.id)}
                className={`py-1 px-2 rounded font-label text-body-sm transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? opt.id === 'metal'
                      ? 'bg-deck-b-container text-on-deck-b-container border border-deck-b font-medium'
                      : 'bg-deck-a-container text-on-deck-a-container border border-deck-a font-medium'
                    : 'bg-surface-elevated/70 text-on-surface-muted hover:text-on-surface border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Unique Prominent Center Console "Mezclar ahora" Action Button */}
        <button
          type="button"
          disabled={!hasLoadedTracks && !isMixingNow}
          onClick={onMixNow}
          className={`mt-0.5 w-full inline-flex items-center justify-between gap-gutter-sm px-gutter-md py-3 rounded-md font-label font-bold text-label-lg transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
            isMixingNow
              ? 'bg-success text-[#0B0F1A] shadow-[0_0_22px_rgba(34,197,94,0.45)] cursor-default'
              : canMixNow
                ? isNextDeckB
                  ? 'bg-gradient-to-r from-[#38BDF8] to-[#A78BFA] text-[#0B0F1A] shadow-[0_0_24px_rgba(56,189,248,0.4)] hover:brightness-110 active:scale-[0.98]'
                  : 'bg-gradient-to-r from-[#A78BFA] to-[#38BDF8] text-[#0B0F1A] shadow-[0_0_24px_rgba(167,139,250,0.4)] hover:brightness-110 active:scale-[0.98]'
                : 'bg-surface-elevated text-on-surface-muted border border-deck-a/35 opacity-70 cursor-not-allowed'
          }`}
        >
          <span className="inline-flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
              swap_horiz
            </span>
            <span>
              {isMixingNow ? `Mezclando… ${Math.round(mixProgress)}%` : 'Mezclar ahora'}
            </span>
          </span>

          <span className="font-mono text-[11px] font-semibold opacity-95 tabular-nums whitespace-nowrap">
            {hasLoadedTracks
              ? `→ ${isNextDeckB ? 'Deck B' : 'Deck A'} · ${transitionDurationSec}s`
              : `${transitionDurationSec}s`}
          </span>
        </button>
      </div>

      {/* Horizontal Fluid Crossfader */}
      <div className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between">
          <span className="font-label text-body-sm lg:text-label-lg text-deck-a font-bold">
            DECK A
          </span>
          <span className="font-body text-body-sm text-on-surface-muted">Crossfader</span>
          <span className="font-label text-body-sm lg:text-label-lg text-deck-b font-bold">
            DECK B
          </span>
        </div>
        <div className="bg-surface-recessed border border-outline-subtle rounded-md px-gutter-md py-gutter-md console-well flex flex-col gap-gutter-xs">
          <input
            id="crossfader"
            type="range"
            min={0}
            max={100}
            value={crossfader}
            onChange={(e) => onCrossfaderChange(Number(e.target.value))}
            aria-label="Crossfader entre Deck A y Deck B"
            className="dj-slider dj-slider-crossfader w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          />
          <div
            className="flex items-center justify-between text-on-surface-muted font-mono text-mono-sm tabular-nums pt-gutter-xs"
            aria-hidden="true"
          >
            <span>100% A</span>
            <span>50 / 50</span>
            <span>100% B</span>
          </div>
        </div>
      </div>

      {/* Master Volume Control */}
      <div className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between">
          <label
            htmlFor="master-volume"
            className="font-body text-body-sm lg:text-body-md text-on-surface font-medium"
          >
            Volumen maestro
          </label>
          <span className="font-mono text-mono-sm lg:text-mono-md text-on-surface tabular-nums">
            {masterVolume}%
          </span>
        </div>
        <input
          id="master-volume"
          type="range"
          min={0}
          max={100}
          value={masterVolume}
          onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
          className="dj-slider dj-slider-compact w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        />
      </div>
    </section>
  );
}
