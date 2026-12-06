interface ResetSessionModalProps {
  onConfirm: () => void;
  onClose: () => void;
}

export function ResetSessionModal({ onConfirm, onClose }: ResetSessionModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 backdrop-blur-xs px-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-session-title"
      aria-describedby="reset-session-desc"
    >
      <div className="w-full max-w-md bg-surface border border-outline rounded-lg p-gutter-xl console-card flex flex-col gap-gutter-lg">
        <div className="flex items-start justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-10 h-10 rounded-md bg-surface-recessed border border-outline flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px] text-warning" aria-hidden="true">
                restart_alt
              </span>
            </div>
            <div>
              <h2
                id="reset-session-title"
                className="font-headline text-headline-md text-on-surface"
              >
                Limpiar música cargada
              </h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                Vacía decks, cola y marcas conservando tus ajustes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar confirmación"
            className="p-gutter-xs rounded text-on-surface-muted hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div id="reset-session-desc" className="flex flex-col gap-gutter-sm">
          <p className="font-body text-body-md text-on-surface text-pretty">
            Se retirarán las pistas de Deck A y Deck B, se vaciará la biblioteca y cola de canciones
            en memoria y se borrarán las marcas puestas en esas pistas.
          </p>
          <p className="font-body text-body-sm text-on-surface-muted text-pretty">
            Se conservarán intactos los modos y estilos seleccionados, la configuración de Cola /
            Automix, la fuente de música conectada y tus ajustes de Pitch, ecualización y mezcla.
          </p>
        </div>

        {/* Explicit safety reassurance notice */}
        <div
          role="note"
          className="bg-success-container/45 border border-success/70 rounded-md p-gutter-md flex items-start gap-gutter-sm"
        >
          <span
            className="material-symbols-outlined text-[20px] text-on-success-container shrink-0 mt-0.5"
            aria-hidden="true"
          >
            verified_user
          </span>
          <p className="font-body text-body-sm text-on-success-container text-pretty">
            <strong className="font-semibold">Tus archivos reales no corren riesgo:</strong> esta
            acción solo limpia la música cargada en memoria y <strong>no borra ni modifica</strong>{' '}
            ningún archivo de tu computadora ni de Google Drive.
          </p>
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded bg-surface-elevated text-on-surface border border-outline font-label text-body-md hover:border-primary transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-warning text-on-warning font-label font-bold text-body-md hover:opacity-90 active:scale-95 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              cleaning_services
            </span>
            <span>Sí, limpiar música</span>
          </button>
        </div>
      </div>
    </div>
  );
}
