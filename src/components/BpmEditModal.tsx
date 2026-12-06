import { useState } from 'react';
import { DeckId } from '../types/dj';

interface BpmEditModalProps {
  deckId: DeckId;
  trackTitle: string;
  currentBpm: number;
  onSave: (deck: DeckId, newBpm: number) => void;
  onClose: () => void;
}

export function BpmEditModal({
  deckId,
  trackTitle,
  currentBpm,
  onSave,
  onClose,
}: BpmEditModalProps) {
  const [bpmValue, setBpmValue] = useState(currentBpm.toFixed(1));
  const isA = deckId === 'a';

  const adjust = (delta: number) => {
    const parsed = parseFloat(bpmValue) || currentBpm;
    const clamped = Math.max(60, Math.min(180, parsed + delta));
    setBpmValue(clamped.toFixed(1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(bpmValue);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(60, Math.min(180, parsed));
      onSave(deckId, Number(clamped.toFixed(1)));
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 px-gutter-lg"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bpm-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-surface border border-outline rounded-lg p-gutter-xl console-card flex flex-col gap-gutter-lg"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm">
            <span
              className={`px-gutter-sm py-gutter-xs rounded font-headline text-body-sm font-bold ${
                isA
                  ? 'bg-deck-a-container text-on-deck-a-container'
                  : 'bg-deck-b-container text-on-deck-b-container'
              }`}
            >
              {isA ? 'DECK A' : 'DECK B'}
            </span>
            <h2 id="bpm-modal-title" className="font-headline text-headline-md text-on-surface">
              Editar BPM
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor de BPM"
            className="p-gutter-xs rounded text-on-surface-muted hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <p className="font-body text-body-sm text-on-surface-muted truncate">{trackTitle}</p>

        <div className="bg-surface-recessed border border-outline-subtle rounded-md p-gutter-lg flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => adjust(-0.5)}
            className="px-gutter-md py-gutter-sm rounded bg-surface-elevated border border-outline text-on-surface font-mono text-mono-md hover:border-primary"
          >
            -0.5
          </button>

          <input
            type="number"
            step="0.1"
            min="60"
            max="180"
            value={bpmValue}
            onChange={(e) => setBpmValue(e.target.value)}
            aria-label="Valor de BPM"
            className="w-24 text-center bg-transparent border-b border-outline text-on-surface font-mono text-mono-lg tabular-nums focus:outline-none focus:border-primary"
          />

          <button
            type="button"
            onClick={() => adjust(0.5)}
            className="px-gutter-md py-gutter-sm rounded bg-surface-elevated border border-outline text-on-surface font-mono text-mono-md hover:border-primary"
          >
            +0.5
          </button>
        </div>

        <div className="flex items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded bg-surface-elevated text-on-surface border border-outline font-label text-body-md hover:border-primary"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label font-bold text-body-md hover:opacity-90"
          >
            Aplicar BPM
          </button>
        </div>
      </form>
    </div>
  );
}
