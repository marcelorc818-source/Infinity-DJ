import { useEffect, useRef, useState } from 'react';
import { AutoMixStyle, DjMode, MusicSource } from '../types/dj';
import { InfiniteWreckingSeal, InfinityDjLogo3D } from './BrandEmblems';

interface HeaderBarProps {
  mode: DjMode;
  autoMixStyle: AutoMixStyle;
  onModeChange: (mode: DjMode) => void;
  onAutoMixStyleChange: (style: AutoMixStyle) => void;
  musicSource: MusicSource;
  trackCount: number;
  onSelectSource: (source: MusicSource) => void;
  onConnectFolderClick: () => void;
  onDisconnectFolder: () => void;
  onRequestClearAll: () => void;
  masterDb: number;
  meterSegments: number;
}

const STYLE_LABELS: { id: AutoMixStyle; label: string; shortLabel: string }[] = [
  { id: 'inteligente', label: 'Inteligente', shortLabel: 'Inteligente' },
  { id: 'suave', label: 'Transición Suave', shortLabel: 'Suave' },
  { id: 'metal', label: 'Estilo Metal', shortLabel: 'Metal' },
];

export function HeaderBar({
  mode,
  autoMixStyle,
  onModeChange,
  onAutoMixStyleChange,
  musicSource,
  trackCount,
  onSelectSource,
  onConnectFolderClick,
  onDisconnectFolder,
  onRequestClearAll,
  masterDb,
  meterSegments,
}: HeaderBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const isDisconnected = musicSource === 'none';
  const isAutoMixOn = mode === 'auto';
  const isMetalActive = isAutoMixOn && autoMixStyle === 'metal';

  const globalStatusText = isDisconnected
    ? 'Sin carpeta conectada'
    : musicSource === 'drive'
      ? 'Drive listo'
      : 'Consola MP3 local';

  return (
    <header className="bg-surface/95 backdrop-blur-md border border-outline/70 rounded-lg px-gutter-md py-gutter-md lg:px-gutter-lg console-card flex flex-col xl:flex-row xl:items-center xl:justify-between gap-gutter-md">
      {/* ZONA IZQUIERDA: Logo 3D INFINITY DJ + Submarca Infinite Wrecking + Estado global */}
      <div className="flex items-center justify-between gap-gutter-sm shrink-0">
        <div className="flex items-center gap-gutter-md">
          <InfinityDjLogo3D compact={false} />
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="font-headline text-headline-md text-on-surface tracking-tight whitespace-nowrap">
                INFINITY DJ
              </span>
              <InfiniteWreckingSeal variant="header" highlightMetal={isMetalActive} />
            </div>
            <div className="flex items-center gap-gutter-xs text-body-sm text-on-surface-muted">
              <span>{globalStatusText}</span>
              <span aria-hidden="true">·</span>
              <span className="text-on-surface-muted">
                {mode === 'auto'
                  ? 'Auto-Mix activo'
                  : mode === 'cola'
                    ? 'Cola / Automix'
                    : 'Control manual'}
              </span>
            </div>
          </div>
        </div>

        {/* Mobile compact status badge */}
        <span
          role="status"
          className={`xl:hidden inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full border ${
            isDisconnected
              ? 'bg-error-container text-on-error-container border-error'
              : musicSource === 'drive'
                ? 'bg-deck-b-container text-on-deck-b-container border-deck-b'
                : 'bg-success-container text-on-success-container border-success'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            {isDisconnected ? 'folder_off' : musicSource === 'drive' ? 'cloud_done' : 'check_circle'}
          </span>
          <span className="font-body text-body-sm tabular-nums whitespace-nowrap">
            {isDisconnected ? '0 MP3' : `${trackCount} MP3`}
          </span>
        </span>
      </div>

      {/* ZONA CENTRO: Interruptor grande y luminoso de AUTO-MIX + Estilos + Academia/Manual */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-gutter-sm bg-surface-recessed/90 p-1.5 rounded-md border border-outline-subtle console-well">
        {/* Primary Luminous AUTO-MIX Toggle Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={isAutoMixOn}
          onClick={() => onModeChange(isAutoMixOn ? 'libre' : 'auto')}
          className={`inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded font-headline font-bold text-label-lg transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            isAutoMixOn
              ? isMetalActive
                ? 'bg-deck-b text-on-deck-b automix-luminous-metal'
                : 'bg-primary text-on-primary automix-luminous'
              : 'bg-surface-elevated text-on-surface border border-outline hover:border-primary'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isAutoMixOn
                ? isMetalActive
                  ? 'bg-on-deck-b auto-dj-dot'
                  : 'bg-on-primary auto-dj-dot'
                : 'bg-on-surface-muted/50'
            }`}
            aria-hidden="true"
          />
          <span className="tracking-wide">AUTO-MIX</span>
          <span className="text-body-sm font-label font-medium opacity-90">
            {isAutoMixOn ? 'ON' : 'OFF'}
          </span>
        </button>

        {/* Auto-Mix Style Selector: Inteligente | Transición Suave | Estilo Metal */}
        <div
          role="radiogroup"
          aria-label="Estilo de Auto-Mix"
          className="grid grid-cols-3 sm:inline-flex items-center gap-1"
        >
          {STYLE_LABELS.map((item) => {
            const selected = isAutoMixOn && autoMixStyle === item.id;
            const isMetalBtn = item.id === 'metal';
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  onAutoMixStyleChange(item.id);
                  if (!isAutoMixOn) onModeChange('auto');
                }}
                className={`px-gutter-sm lg:px-gutter-md py-gutter-xs rounded text-body-sm font-label font-medium transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  selected
                    ? isMetalBtn
                      ? 'bg-deck-b-container text-on-deck-b-container border border-deck-b'
                      : 'bg-deck-a-container text-on-deck-a-container border border-deck-a'
                    : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated/70 border border-transparent'
                }`}
              >
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Divider + Quick Cola / Automix & Manual toggle */}
        <div className="hidden sm:block w-px h-6 bg-outline-subtle" aria-hidden="true" />
        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1">
          <button
            type="button"
            aria-pressed={mode === 'cola'}
            onClick={() => onModeChange(mode === 'cola' ? 'auto' : 'cola')}
            className={`inline-flex items-center justify-center gap-1 px-gutter-sm py-gutter-xs rounded text-body-sm font-label font-medium transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              mode === 'cola'
                ? 'bg-deck-a-container text-on-deck-a-container border border-deck-a'
                : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated/70 border border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              queue_music
            </span>
            <span>Cola / Automix</span>
          </button>

          <button
            type="button"
            aria-pressed={mode === 'libre'}
            onClick={() => onModeChange(mode === 'libre' ? 'auto' : 'libre')}
            className={`inline-flex items-center justify-center gap-1 px-gutter-sm py-gutter-xs rounded text-body-sm font-label font-medium transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              mode === 'libre'
                ? 'bg-deck-b-container text-on-deck-b-container border border-deck-b'
                : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated/70 border border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              tune
            </span>
            <span>Manual</span>
          </button>
        </div>
      </div>

      {/* ZONA DERECHA: Selector de fuente de música + Estado de conexión + Vúmetro LED Maestro */}
      <div className="flex flex-wrap items-center justify-between xl:justify-end gap-gutter-sm shrink-0">
        {isDisconnected ? (
          <button
            type="button"
            onClick={onConnectFolderClick}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label font-bold text-body-sm lg:text-label-lg console-btn-3d hover:opacity-90 active:scale-95 transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              folder_open
            </span>
            <span>Conectar carpeta</span>
          </button>
        ) : (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-xs rounded bg-surface-elevated text-on-surface border border-outline hover:border-primary active:scale-[0.99] transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  musicSource === 'drive' ? 'text-deck-b' : 'text-deck-a'
                }`}
                aria-hidden="true"
              >
                {musicSource === 'drive' ? 'cloud_done' : 'folder_open'}
              </span>
              <div className="flex flex-col items-start text-left leading-tight">
                <span className="font-label text-body-sm font-medium text-on-surface">
                  {musicSource === 'drive' ? 'Google Drive' : 'Carpeta Local (MP3)'}
                </span>
                <span
                  className={`font-body text-[11px] tabular-nums ${
                    musicSource === 'drive'
                      ? 'text-on-deck-b-container'
                      : 'text-on-success-container'
                  }`}
                >
                  {musicSource === 'drive'
                    ? `Drive listo · ${trackCount} MP3`
                    : `Carpeta conectada - ${trackCount} MP3`}
                </span>
              </div>
              <span
                className="material-symbols-outlined text-[18px] text-on-surface-muted"
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Elegir fuente de música"
                className="absolute left-0 xl:left-auto xl:right-0 mt-gutter-xs w-72 bg-surface border border-outline rounded-md console-card p-gutter-xs z-40 flex flex-col gap-gutter-xs"
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={musicSource === 'local'}
                  onClick={() => {
                    onSelectSource('local');
                    setMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-surface-recessed text-on-surface border hover:bg-surface-elevated transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    musicSource === 'local' ? 'border-deck-a' : 'border-outline-subtle'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-[18px] text-deck-a" aria-hidden="true">
                      folder_open
                    </span>
                    <div className="flex flex-col items-start">
                      <span className="font-label text-body-md text-on-surface font-medium">
                        Carpeta Local (MP3)
                      </span>
                      <span className="font-body text-body-sm text-on-success-container">
                        Conectada · {trackCount} MP3
                      </span>
                    </div>
                  </div>
                  {musicSource === 'local' && (
                    <span className="material-symbols-outlined text-[18px] text-deck-a" aria-hidden="true">
                      check
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={musicSource === 'drive'}
                  onClick={() => {
                    onSelectSource('drive');
                    setMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-surface-recessed text-on-surface border hover:border-deck-b hover:bg-surface-elevated transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    musicSource === 'drive' ? 'border-deck-b' : 'border-outline-subtle'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-[18px] text-deck-b" aria-hidden="true">
                      cloud_done
                    </span>
                    <div className="flex flex-col items-start">
                      <span className="font-label text-body-md text-on-surface font-medium">
                        Google Drive
                      </span>
                      <span className="font-body text-body-sm text-on-deck-b-container">
                        Drive listo · Sincronización local
                      </span>
                    </div>
                  </div>
                  {musicSource === 'drive' && (
                    <span className="material-symbols-outlined text-[18px] text-deck-b" aria-hidden="true">
                      check
                    </span>
                  )}
                </button>

                <div className="border-t border-outline-subtle my-gutter-xs" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onConnectFolderClick();
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded text-left text-on-surface hover:bg-surface-elevated transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
                    create_new_folder
                  </span>
                  <span className="font-label text-body-sm">Seleccionar archivos MP3…</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDisconnectFolder();
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded text-left text-on-surface-muted hover:text-on-error-container hover:bg-surface-elevated transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    folder_off
                  </span>
                  <span className="font-label text-body-sm">Desconectar carpeta</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Clear Loaded Music Button: Limpiar todo */}
        <button
          type="button"
          onClick={onRequestClearAll}
          title="Limpiar pistas cargadas, cola y marcas conservando tus modos y ajustes"
          className="inline-flex items-center justify-center gap-1.5 px-gutter-sm lg:px-gutter-md py-gutter-sm rounded bg-surface-elevated text-on-surface-muted hover:text-on-surface border border-outline hover:border-warning/80 active:scale-95 transition duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="material-symbols-outlined text-[17px] text-warning" aria-hidden="true">
            cleaning_services
          </span>
          <span className="font-label text-body-sm font-medium">Limpiar todo</span>
        </button>

        {/* Medidor maestro compacto con vúmetro LED limpio */}
        <div
          className="flex items-center gap-gutter-sm bg-surface-recessed border border-outline-subtle rounded px-gutter-sm py-gutter-xs console-well"
          aria-label="Medidor de volumen maestro"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-[11px] text-on-surface-muted uppercase tracking-wider">
                Master
              </span>
              <span
                className={`font-mono text-mono-sm tabular-nums ${
                  isDisconnected
                    ? 'text-on-surface-muted'
                    : meterSegments >= 8
                      ? 'text-on-error-container'
                      : 'text-on-success-container'
                }`}
              >
                {isDisconnected
                  ? '-- dB · Espera'
                  : meterSegments >= 8
                    ? `${masterDb.toFixed(1)} dB · Pico`
                    : `${masterDb.toFixed(1)} dB · Óptimo`}
              </span>
            </div>
            <div className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: 10 }).map((_, idx) => {
                const threshold = Math.round((meterSegments / 8) * 10);
                const active = !isDisconnected && idx < threshold;
                const barColor =
                  idx >= 9
                    ? 'bg-error shadow-[0_0_6px_rgba(239,68,68,0.65)]'
                    : idx >= 7
                      ? 'bg-warning shadow-[0_0_5px_rgba(245,158,11,0.5)]'
                      : 'bg-success shadow-[0_0_5px_rgba(34,197,94,0.45)]';
                return (
                  <span
                    key={idx}
                    className={`w-2.5 h-2 rounded-[3px] transition-colors duration-75 ${
                      active ? barColor : 'bg-surface-elevated'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
