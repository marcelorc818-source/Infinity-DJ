interface NoFolderViewProps {
  onSelectFolderClick: () => void;
}

export function NoFolderView({ onSelectFolderClick }: NoFolderViewProps) {
  return (
    <main className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
      {/* Empty Deck A */}
      <section
        aria-label="Deck A vacío"
        className="lg:col-span-3 bg-surface border border-outline-subtle rounded-lg p-gutter-xl shadow-lg flex flex-col justify-between gap-gutter-lg opacity-75"
      >
        <div className="flex flex-col gap-gutter-xs">
          <span className="self-start px-gutter-sm py-gutter-xs rounded bg-deck-a-container text-on-deck-a-container font-headline text-body-sm font-bold">
            DECK A
          </span>
          <h2 className="font-headline text-headline-md text-on-surface-muted mt-gutter-xs">
            Sin pista
          </h2>
          <p className="font-mono text-mono-md text-on-surface-muted tabular-nums">---.- BPM</p>
        </div>
        <div className="grid grid-cols-3 gap-gutter-sm">
          <button
            type="button"
            disabled
            className="py-gutter-md rounded bg-surface-recessed text-on-surface-muted border border-outline-subtle font-label text-body-sm cursor-not-allowed"
          >
            Play
          </button>
          <button
            type="button"
            disabled
            className="py-gutter-md rounded bg-surface-recessed text-on-surface-muted border border-outline-subtle font-label text-body-sm cursor-not-allowed"
          >
            CUE
          </button>
          <button
            type="button"
            disabled
            className="py-gutter-md rounded bg-surface-recessed text-on-surface-muted border border-outline-subtle font-label text-body-sm cursor-not-allowed"
          >
            SYNC
          </button>
        </div>
      </section>

      {/* Prominent center prompt card */}
      <section
        aria-label="Carpeta sin conectar"
        className="lg:col-span-6 bg-surface border border-outline rounded-lg p-gutter-xl shadow-lg console-card flex flex-col items-center justify-center text-center gap-gutter-lg"
      >
        <div className="w-16 h-16 rounded-full bg-surface-recessed border border-outline flex items-center justify-center">
          <span className="material-symbols-outlined text-[32px] text-primary" aria-hidden="true">
            folder_open
          </span>
        </div>

        <div className="flex flex-col gap-gutter-sm max-w-md">
          <span
            role="status"
            className="self-center inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-warning-container text-on-warning-container border border-warning"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              info
            </span>
            <span className="font-body text-body-sm font-medium">
              Carpeta sin conectar · 0 pistas
            </span>
          </span>
          <h1 className="font-headline text-headline-lg text-on-surface text-balance">
            Conecta tu carpeta de música MP3
          </h1>
          <p className="font-body text-body-md text-on-surface-muted text-pretty">
            Selecciona tus archivos de audio locales para analizar el BPM, dibujar las formas de
            onda y comenzar a mezclar al instante. Tus archivos nunca salen de tu equipo.
          </p>
        </div>

        <div className="flex flex-col items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onSelectFolderClick}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-primary text-on-primary font-label font-medium shadow-md console-btn-3d hover:opacity-90 active:scale-95 transition duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              create_new_folder
            </span>
            <span className="font-label text-label-lg">Seleccionar archivos MP3</span>
          </button>
        </div>
      </section>

      {/* Empty Deck B */}
      <section
        aria-label="Deck B vacío"
        className="lg:col-span-3 bg-surface border border-outline-subtle rounded-lg p-gutter-xl shadow-lg flex flex-col justify-between gap-gutter-lg opacity-75"
      >
        <div className="flex flex-col gap-gutter-xs">
          <span className="self-start px-gutter-sm py-gutter-xs rounded bg-deck-b-container text-on-deck-b-container font-headline text-body-sm font-bold">
            DECK B
          </span>
          <h2 className="font-headline text-headline-md text-on-surface-muted mt-gutter-xs">
            Sin pista
          </h2>
          <p className="font-mono text-mono-md text-on-surface-muted tabular-nums">---.- BPM</p>
        </div>
        <div className="grid grid-cols-3 gap-gutter-sm">
          <button
            type="button"
            disabled
            className="py-gutter-md rounded bg-surface-recessed text-on-surface-muted border border-outline-subtle font-label text-body-sm cursor-not-allowed"
          >
            Play
          </button>
          <button
            type="button"
            disabled
            className="py-gutter-md rounded bg-surface-recessed text-on-surface-muted border border-outline-subtle font-label text-body-sm cursor-not-allowed"
          >
            CUE
          </button>
          <button
            type="button"
            disabled
            className="py-gutter-md rounded bg-surface-recessed text-on-surface-muted border border-outline-subtle font-label text-body-sm cursor-not-allowed"
          >
            SYNC
          </button>
        </div>
      </section>
    </main>
  );
}
