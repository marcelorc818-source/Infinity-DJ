import { DeckId, SessionHistoryEntry, Track } from '../types/dj';
import { formatTime } from '../utils/formatTime';

interface SessionHistoryPanelProps {
  entries: SessionHistoryEntry[];
  deckATrackId: string | null;
  deckBTrackId: string | null;
  onAssignTrack: (track: Track, deck: DeckId) => void;
  onClearHistory: () => void;
}

export function SessionHistoryPanel({
  entries,
  deckATrackId,
  deckBTrackId,
  onAssignTrack,
  onClearHistory,
}: SessionHistoryPanelProps) {
  return (
    <section
      aria-label="Historial reciente de sesión"
      className="bg-surface/95 backdrop-blur-sm border border-outline/70 rounded-lg p-gutter-md lg:p-gutter-lg console-card flex flex-col gap-gutter-sm"
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span
            className="material-symbols-outlined text-[20px] text-deck-b shrink-0"
            aria-hidden="true"
          >
            history
          </span>
          <h3 className="font-headline text-title-md text-on-surface truncate">
            Historial reciente
          </h3>
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <span className="font-mono text-[11px] text-on-surface-muted tabular-nums">
            {entries.length} {entries.length === 1 ? 'pista' : 'pistas'}
          </span>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="font-label text-[11px] text-on-surface-muted hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1"
            >
              Vaciar
            </button>
          )}
        </div>
      </header>

      {/* Recent Played / Mixed Tracks List */}
      {entries.length === 0 ? (
        <div className="bg-surface-recessed border border-outline-subtle rounded-md px-gutter-md py-gutter-md console-well flex items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-[20px] text-on-surface-muted/70 shrink-0"
            aria-hidden="true"
          >
            album
          </span>
          <div className="min-w-0">
            <p className="font-body text-body-sm text-on-surface">
              Sin historial en esta sesión
            </p>
            <p className="font-body text-[12px] text-on-surface-muted">
              Las pistas reproducidas o mezcladas aparecerán aquí para recargarlas en un clic.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-outline-subtle bg-surface-recessed border border-outline-subtle rounded-md console-well">
          {entries.slice(0, 5).map((entry) => {
            const onA = deckATrackId === entry.track.id;
            const onB = deckBTrackId === entry.track.id;
            const isFromA = entry.deckId === 'a';

            return (
              <div
                key={entry.id}
                className="px-gutter-md py-2 flex items-center justify-between gap-gutter-sm hover:bg-surface/40 transition-colors duration-100"
              >
                <div className="min-w-0 flex flex-col">
                  <span className="font-title text-body-sm font-medium text-on-surface truncate">
                    {entry.track.title}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-on-surface-muted tabular-nums">
                    <span className={isFromA ? 'text-deck-a' : 'text-deck-b'}>
                      {isFromA ? 'A' : 'B'}
                    </span>
                    <span>·</span>
                    <span className="font-body capitalize">{entry.action}</span>
                    <span>·</span>
                    <span>{entry.playedAtLabel}</span>
                    <span className="hidden sm:inline">·</span>
                    <span className="hidden sm:inline">
                      {formatTime(entry.track.durationSec)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAssignTrack(entry.track, 'a')}
                    aria-label={`Cargar ${entry.track.title} en Deck A`}
                    title="Cargar en Deck A"
                    className={`px-2 py-1 rounded border font-label text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      onA
                        ? 'bg-deck-a text-on-deck-a border-deck-a'
                        : 'bg-surface-elevated text-on-surface border-outline-subtle hover:border-deck-a hover:text-deck-a'
                    }`}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={() => onAssignTrack(entry.track, 'b')}
                    aria-label={`Cargar ${entry.track.title} en Deck B`}
                    title="Cargar en Deck B"
                    className={`px-2 py-1 rounded border font-label text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      onB
                        ? 'bg-deck-b text-on-deck-b border-deck-b'
                        : 'bg-surface-elevated text-on-surface border-outline-subtle hover:border-deck-b hover:text-deck-b'
                    }`}
                  >
                    B
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
