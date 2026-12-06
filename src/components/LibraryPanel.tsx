import { useMemo, useState } from 'react';
import { DeckId, ImportProgressState, Track } from '../types/dj';
import { formatTime } from '../utils/formatTime';

interface LibraryPanelProps {
  tracks: Track[];
  playedTrackIds: string[];
  importProgress: ImportProgressState;
  deckATrackId: string | null;
  deckBTrackId: string | null;
  isEmpty: boolean;
  onAssignTrack: (track: Track, deck: DeckId) => void;
  onMoveTrack: (trackId: string, direction: 'up' | 'down') => void;
  onResetQueueProgress: () => void;
  onAddLocalFilesClick: () => void;
  onRepairTrack: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
}

const DEFAULT_PENDING_WINDOW = 8;

export function LibraryPanel({
  tracks,
  playedTrackIds,
  importProgress,
  deckATrackId,
  deckBTrackId,
  isEmpty,
  onAssignTrack,
  onMoveTrack,
  onResetQueueProgress,
  onAddLocalFilesClick,
  onRepairTrack,
  onRemoveTrack,
}: LibraryPanelProps) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const playedSet = useMemo(() => new Set(playedTrackIds), [playedTrackIds]);

  const pendingTracks = useMemo(
    () => tracks.filter((t) => !playedSet.has(t.id)),
    [tracks, playedSet]
  );

  const playedTracks = useMemo(
    () => tracks.filter((t) => playedSet.has(t.id)),
    [tracks, playedSet]
  );

  const filteredSearchTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.bpm.toFixed(1).includes(q)
    );
  }, [tracks, query]);

  const isSearching = Boolean(query.trim());
  const visibleTracks = isSearching
    ? filteredSearchTracks
    : showAll
      ? [...pendingTracks, ...playedTracks]
      : pendingTracks.slice(0, DEFAULT_PENDING_WINDOW);

  const hasOverflowOrPlayed =
    pendingTracks.length > DEFAULT_PENDING_WINDOW || playedTracks.length > 0;

  return (
    <article className="bg-surface/95 backdrop-blur-sm border border-outline/70 rounded-lg p-gutter-md lg:p-gutter-xl console-card flex flex-col gap-gutter-md">
      <header className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <span
            className={`material-symbols-outlined text-[22px] ${
              isEmpty ? 'text-on-surface-muted' : 'text-primary'
            }`}
            aria-hidden="true"
          >
            library_music
          </span>
          <div className="flex items-baseline gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">Biblioteca / Cola</h2>
            {!isEmpty && tracks.length > 0 && !isSearching && (
              <span className="font-mono text-[11px] text-on-surface-muted tabular-nums whitespace-nowrap">
                {showAll
                  ? `Mostrando ${visibleTracks.length} de ${tracks.length} en cola`
                  : `Mostrando ${visibleTracks.length} de ${pendingTracks.length} en cola`}
              </span>
            )}
          </div>
        </div>

        {isEmpty ? (
          <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
            0 pistas disponibles
          </span>
        ) : (
          <div className="flex items-center gap-gutter-sm flex-1 justify-end">
            <div className="relative flex-1 max-w-xs">
              <span
                className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar título, artista o BPM..."
                aria-label="Buscar en biblioteca musical"
                className="w-full pl-9 pr-gutter-md py-gutter-xs rounded bg-surface-recessed border border-outline-subtle text-body-md text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>

            <button
              type="button"
              onClick={onAddLocalFilesClick}
              className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline hover:border-primary font-label text-body-sm transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                add
              </span>
              <span>Cargar MP3</span>
            </button>
          </div>
        )}
      </header>

      {/* Smooth Music Loading Progress Bar (Local MP3 & Google Drive) */}
      {importProgress.status !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-md border px-gutter-md py-gutter-sm console-well flex flex-col gap-1.5 transition-all duration-200 ${
            importProgress.status === 'complete'
              ? 'bg-success-container/35 border-success/70'
              : 'bg-surface-recessed border-deck-a/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs min-w-0">
              <span
                className={`material-symbols-outlined text-[17px] shrink-0 ${
                  importProgress.status === 'complete'
                    ? 'text-on-success-container'
                    : importProgress.source === 'drive'
                      ? 'text-deck-b'
                      : 'text-deck-a'
                }`}
                aria-hidden="true"
              >
                {importProgress.status === 'complete'
                  ? 'check_circle'
                  : importProgress.source === 'drive'
                    ? 'cloud_download'
                    : 'downloading'}
              </span>
              <span className="font-label text-body-sm font-medium text-on-surface truncate">
                {importProgress.status === 'complete'
                  ? `Carga completa · ${importProgress.total} ${
                      importProgress.total === 1 ? 'pista lista' : 'pistas listas'
                    }`
                  : `${
                      importProgress.source === 'drive'
                        ? 'Cargando pistas de Drive'
                        : 'Cargando pistas'
                    }: ${importProgress.processed} de ${importProgress.total} MP3…`}
              </span>
            </div>

            <span className="font-mono text-mono-sm font-bold text-on-surface tabular-nums shrink-0">
              {importProgress.total > 0
                ? `${Math.min(
                    100,
                    Math.round((importProgress.processed / importProgress.total) * 100)
                  )}%`
                : '0%'}
            </span>
          </div>

          <div
            className="w-full h-2 rounded-full bg-surface-elevated overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={
              importProgress.total > 0
                ? Math.min(100, Math.round((importProgress.processed / importProgress.total) * 100))
                : 0
            }
          >
            <div
              style={{
                width: `${
                  importProgress.total > 0
                    ? Math.max(
                        4,
                        Math.min(100, Math.round((importProgress.processed / importProgress.total) * 100))
                      )
                    : 0
                }%`,
              }}
              className={`h-full rounded-full transition-[width] duration-150 ${
                importProgress.status === 'complete'
                  ? 'bg-success'
                  : 'bg-gradient-to-r from-[#38BDF8] to-[#A78BFA]'
              }`}
            />
          </div>

          {importProgress.status === 'loading' && importProgress.currentFileName && (
            <span className="font-body text-[11px] text-on-surface-muted truncate">
              Analizando BPM y duración: {importProgress.currentFileName}
            </span>
          )}
        </div>
      )}

      {isEmpty ? (
        <div className="bg-surface-recessed border border-outline-subtle rounded-md p-gutter-xl console-well flex flex-col items-center justify-center text-center gap-gutter-sm">
          <span className="material-symbols-outlined text-[28px] text-on-surface-muted" aria-hidden="true">
            music_off
          </span>
          <p className="font-body text-body-md text-on-surface">Sin pistas en la biblioteca</p>
          <p className="font-body text-body-sm text-on-surface-muted">
            Conecta una carpeta de MP3 arriba para cargar y asignar canciones a Deck A o Deck B.
          </p>
        </div>
      ) : tracks.length === 0 ? (
        <div className="bg-surface-recessed border border-outline-subtle rounded-md p-gutter-xl console-well flex flex-col items-center justify-center text-center gap-gutter-md">
          <div className="flex flex-col items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-[28px] text-on-surface-muted" aria-hidden="true">
              queue_music
            </span>
            <p className="font-body text-body-md text-on-surface">
              Sin pistas cargadas en la cola
            </p>
            <p className="font-body text-body-sm text-on-surface-muted max-w-md text-pretty">
              Selecciona tus archivos MP3 locales para armar la cola, asignar a Deck A o Deck B y
              mezclar con tu configuración actual. Tus archivos nunca salen de tu equipo.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
            <button
              type="button"
              onClick={onAddLocalFilesClick}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-primary text-on-primary font-label font-medium text-body-sm hover:opacity-90 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                folder_open
              </span>
              <span>Cargar archivos MP3</span>
            </button>
          </div>
        </div>
      ) : isSearching && visibleTracks.length === 0 ? (
        <div className="bg-surface-recessed border border-outline-subtle rounded-md p-gutter-xl console-well flex flex-col items-center justify-center text-center gap-gutter-sm">
          <span className="material-symbols-outlined text-[28px] text-on-surface-muted" aria-hidden="true">
            search_off
          </span>
          <p className="font-body text-body-md text-on-surface">
            Sin resultados para «{query}»
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline font-label text-body-sm hover:border-primary"
          >
            Limpiar búsqueda
          </button>
        </div>
      ) : !isSearching && visibleTracks.length === 0 ? (
        <div className="bg-surface-recessed border border-outline-subtle rounded-md p-gutter-xl console-well flex flex-col items-center justify-center text-center gap-gutter-sm">
          <span className="material-symbols-outlined text-[28px] text-deck-a" aria-hidden="true">
            task_alt
          </span>
          <p className="font-body text-body-md text-on-surface">
            Cola completada ({tracks.length} {tracks.length === 1 ? 'pista reproducida' : 'pistas reproducidas'})
          </p>
          <p className="font-body text-body-sm text-on-surface-muted">
            Reinicia la cola para volver a poner tus pistas en fila o abre la lista completa.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-1">
            <button
              type="button"
              onClick={onResetQueueProgress}
              className="px-gutter-md py-gutter-xs rounded bg-primary text-on-primary font-label text-body-sm font-medium hover:opacity-90 transition"
            >
              Reiniciar cola
            </button>
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline hover:border-primary font-label text-body-sm transition"
            >
              Ver cola completa ({tracks.length})
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col divide-y divide-outline-subtle bg-surface-recessed border border-outline-subtle rounded-md console-well">
            {visibleTracks.map((track, rowIdx) => {
              const onA = deckATrackId === track.id;
              const onB = deckBTrackId === track.id;
              const isPlayed = playedSet.has(track.id);

              if (track.unavailable) {
                return (
                  <div
                    key={track.id}
                    className="px-gutter-md lg:px-gutter-lg py-gutter-md bg-error-container/20 flex flex-wrap items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <span className="font-title text-title-md text-on-surface/85 truncate">
                          {track.title}
                        </span>
                        <span
                          role="status"
                          className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-error-container text-on-error-container border border-error text-[11px] font-medium whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            error
                          </span>
                          <span>Pista no disponible</span>
                        </span>
                      </div>
                      <span className="font-body text-body-sm text-on-surface-muted truncate">
                        {track.artist} · Archivo no encontrado en la carpeta local
                      </span>
                    </div>

                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => onRepairTrack(track.id)}
                        className="px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline hover:border-primary font-label text-body-sm font-medium transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        Reconectar
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveTrack(track.id)}
                        className="px-gutter-md py-gutter-xs rounded bg-error-container text-on-error-container border border-error hover:opacity-90 font-label text-body-sm font-medium transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        Omitir
                      </button>
                    </div>
                  </div>
                );
              }

              const pendingIndex = pendingTracks.findIndex((t) => t.id === track.id);

              return (
                <div
                  key={track.id}
                  className={`px-gutter-md lg:px-gutter-lg py-gutter-sm lg:py-3 flex flex-wrap items-center justify-between gap-gutter-md hover:bg-surface/40 transition-colors duration-100 ${
                    isPlayed ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    {!isSearching && !isPlayed && (
                      <div className="flex flex-col items-center shrink-0">
                        <button
                          type="button"
                          disabled={pendingIndex <= 0}
                          onClick={() => onMoveTrack(track.id, 'up')}
                          aria-label={`Subir ${track.title} en la cola`}
                          className="text-on-surface-muted hover:text-on-surface disabled:opacity-25 disabled:cursor-not-allowed leading-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded"
                        >
                          <span className="material-symbols-outlined text-[14px]">keyboard_arrow_up</span>
                        </button>
                        <button
                          type="button"
                          disabled={pendingIndex < 0 || pendingIndex >= pendingTracks.length - 1}
                          onClick={() => onMoveTrack(track.id, 'down')}
                          aria-label={`Bajar ${track.title} en la cola`}
                          className="text-on-surface-muted hover:text-on-surface disabled:opacity-25 disabled:cursor-not-allowed leading-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded"
                        >
                          <span className="material-symbols-outlined text-[14px]">keyboard_arrow_down</span>
                        </button>
                      </div>
                    )}
                    {!isSearching && (
                      <span className="font-mono text-[11px] text-on-surface-muted tabular-nums w-5 text-right shrink-0">
                        {rowIdx + 1}.
                      </span>
                    )}
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-gutter-xs min-w-0">
                        <span className="font-title text-title-md text-on-surface truncate">
                          {track.title}
                        </span>
                        {isPlayed && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-elevated border border-outline-subtle font-body text-[10px] text-on-surface-muted shrink-0">
                            Ya mezclada
                          </span>
                        )}
                      </div>
                      <span className="font-body text-body-sm text-on-surface-muted truncate">
                        {track.artist} · {track.genre}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-md lg:gap-gutter-lg">
                    <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                      {track.bpm.toFixed(1)} BPM
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {formatTime(track.durationSec)}
                    </span>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => onAssignTrack(track, 'a')}
                        className={`px-gutter-md py-gutter-xs rounded border font-label text-body-sm font-medium transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          onA
                            ? 'bg-deck-a text-on-deck-a border-deck-a'
                            : 'bg-deck-a-container text-on-deck-a-container border-deck-a hover:opacity-90'
                        }`}
                      >
                        {onA ? 'En Deck A' : 'Asignar a A'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onAssignTrack(track, 'b')}
                        className={`px-gutter-md py-gutter-xs rounded border font-label text-body-sm font-medium transition duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          onB
                            ? 'bg-deck-b text-on-deck-b border-deck-b'
                            : 'bg-deck-b-container text-on-deck-b-container border-deck-b hover:opacity-90'
                        }`}
                      >
                        {onB ? 'En Deck B' : 'Asignar a B'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!isSearching && (hasOverflowOrPlayed || tracks.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
              <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
                {showAll
                  ? `Mostrando ${visibleTracks.length} de ${tracks.length} pistas en total`
                  : `Mostrando ${visibleTracks.length} de ${pendingTracks.length} ${
                      pendingTracks.length === 1 ? 'pista pendiente' : 'pistas pendientes'
                    }${playedTracks.length > 0 ? ` · ${playedTracks.length} reproducidas` : ''}`}
              </span>

              <div className="flex items-center gap-gutter-sm">
                {playedTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={onResetQueueProgress}
                    className="font-label text-[12px] text-on-surface-muted hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-gutter-xs"
                  >
                    Reiniciar cola
                  </button>
                )}
                {hasOverflowOrPlayed && (
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="px-gutter-sm py-1 rounded border border-outline-subtle bg-surface-elevated hover:border-primary font-label text-[12px] text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {showAll ? 'Ver 8 pendientes' : `Ver cola completa (${tracks.length})`}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}
