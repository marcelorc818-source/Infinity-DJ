import {
  AutomixQueueConfig,
  DeckId,
  Track,
  TransitionDurationSec,
} from '../types/dj';
import { formatTime } from '../utils/formatTime';

interface AutomixQuickPanelProps {
  queueConfig: AutomixQueueConfig;
  transitionDurationSec: TransitionDurationSec;
  tracks: Track[];
  deckATrackId: string | null;
  deckBTrackId: string | null;
  nextQueuedTrack: Track | null;
  nextQueuedContext: string;
  isEmpty: boolean;
  onToggleQueueConfig: (key: keyof AutomixQueueConfig) => void;
  onTransitionDurationChange: (sec: TransitionDurationSec) => void;
  onAssignTrack: (track: Track, deck: DeckId) => void;
}

const TRANSITION_OPTIONS: TransitionDurationSec[] = [4, 8, 12];

export function AutomixQuickPanel({
  queueConfig,
  transitionDurationSec,
  tracks,
  deckATrackId,
  deckBTrackId,
  nextQueuedTrack,
  nextQueuedContext,
  isEmpty,
  onToggleQueueConfig,
  onTransitionDurationChange,
  onAssignTrack,
}: AutomixQuickPanelProps) {
  const playableCount = tracks.filter((t) => !t.unavailable).length;
  const onA = nextQueuedTrack ? deckATrackId === nextQueuedTrack.id : false;
  const onB = nextQueuedTrack ? deckBTrackId === nextQueuedTrack.id : false;

  return (
    <section
      aria-label="Control rápido de Cola y Automix"
      className="bg-surface/95 backdrop-blur-sm border border-outline/70 rounded-lg p-gutter-md lg:p-gutter-lg console-card flex flex-col gap-gutter-sm"
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span
            className="material-symbols-outlined text-[20px] text-deck-a shrink-0"
            aria-hidden="true"
          >
            queue_music
          </span>
          <h3 className="font-headline text-title-md text-on-surface truncate">
            Cola / Automix rápido
          </h3>
        </div>
        <span className="font-mono text-[11px] text-on-surface-muted tabular-nums whitespace-nowrap">
          {playableCount} {playableCount === 1 ? 'pista' : 'pistas'}
        </span>
      </header>

      {/* Queue Mode Toggles: Auto-cola, Aleatorio, Repetir */}
      <div className="grid grid-cols-3 gap-gutter-xs">
        <button
          type="button"
          aria-pressed={queueConfig.autoAdvance}
          onClick={() => onToggleQueueConfig('autoAdvance')}
          className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded border font-label text-body-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            queueConfig.autoAdvance
              ? 'bg-deck-a-container text-on-deck-a-container border-deck-a/80'
              : 'bg-surface-recessed text-on-surface-muted border-outline-subtle hover:text-on-surface hover:border-outline'
          }`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            queue_play_next
          </span>
          <span>Auto-cola</span>
        </button>

        <button
          type="button"
          aria-pressed={queueConfig.shuffle}
          onClick={() => onToggleQueueConfig('shuffle')}
          className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded border font-label text-body-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            queueConfig.shuffle
              ? 'bg-deck-b-container text-on-deck-b-container border-deck-b/80'
              : 'bg-surface-recessed text-on-surface-muted border-outline-subtle hover:text-on-surface hover:border-outline'
          }`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            shuffle
          </span>
          <span>Aleatorio</span>
        </button>

        <button
          type="button"
          aria-pressed={queueConfig.repeatQueue}
          onClick={() => onToggleQueueConfig('repeatQueue')}
          className={`inline-flex items-center justify-center gap-1 px-2 py-2 rounded border font-label text-body-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            queueConfig.repeatQueue
              ? 'bg-deck-a-container text-on-deck-a-container border-deck-a/80'
              : 'bg-surface-recessed text-on-surface-muted border-outline-subtle hover:text-on-surface hover:border-outline'
          }`}
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            repeat
          </span>
          <span>Repetir</span>
        </button>
      </div>

      {/* Quick Transition Duration Selector (4s / 8s / 12s) */}
      <div className="flex items-center justify-between gap-gutter-sm pt-1">
        <span className="font-label text-body-sm text-on-surface-muted">
          Duración de transición
        </span>
        <div
          role="group"
          aria-label="Duración rápida de transición Automix"
          className="inline-flex items-center rounded border border-outline-subtle bg-surface-recessed p-0.5"
        >
          {TRANSITION_OPTIONS.map((sec) => {
            const active = transitionDurationSec === sec;
            return (
              <button
                key={sec}
                type="button"
                aria-pressed={active}
                onClick={() => onTransitionDurationChange(sec)}
                className={`px-2.5 py-1 rounded-[3px] font-mono text-[11px] tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'bg-deck-a text-on-deck-a font-bold'
                    : 'text-on-surface-muted hover:text-on-surface'
                }`}
              >
                {sec}s
              </button>
            );
          })}
        </div>
      </div>

      {/* Next Track in Queue Preview */}
      <div className="bg-surface-recessed border border-outline-subtle rounded-md px-gutter-md py-gutter-sm console-well flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-gutter-xs">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-muted">
            {nextQueuedContext}
          </span>
          {nextQueuedTrack && (
            <span className="font-mono text-[11px] text-on-surface-muted tabular-nums">
              {nextQueuedTrack.bpm.toFixed(1)} BPM · {formatTime(nextQueuedTrack.durationSec)}
            </span>
          )}
        </div>

        {isEmpty || !nextQueuedTrack ? (
          <p className="font-body text-body-sm text-on-surface-muted">
            Sin pista siguiente preparada. Carga MP3 en Biblioteca / Cola para programar la mezcla.
          </p>
        ) : (
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="min-w-0 flex flex-col">
              <span className="font-title text-body-md font-medium text-on-surface truncate">
                {nextQueuedTrack.title}
              </span>
              <span className="font-body text-[12px] text-on-surface-muted truncate">
                {nextQueuedTrack.artist}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onAssignTrack(nextQueuedTrack, 'a')}
                title="Cargar en Deck A"
                className={`px-2 py-1 rounded border font-label text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  onA
                    ? 'bg-deck-a text-on-deck-a border-deck-a'
                    : 'bg-deck-a-container/70 text-on-deck-a-container border-deck-a/70 hover:border-deck-a'
                }`}
              >
                Deck A
              </button>
              <button
                type="button"
                onClick={() => onAssignTrack(nextQueuedTrack, 'b')}
                title="Cargar en Deck B"
                className={`px-2 py-1 rounded border font-label text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  onB
                    ? 'bg-deck-b text-on-deck-b border-deck-b'
                    : 'bg-deck-b-container/70 text-on-deck-b-container border-deck-b/70 hover:border-deck-b'
                }`}
              >
                Deck B
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
