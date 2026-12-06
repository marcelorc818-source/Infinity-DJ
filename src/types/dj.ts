export type DjMode = 'auto' | 'cola' | 'libre';

export type AutoMixStyle = 'inteligente' | 'suave' | 'metal';

export type TransitionDurationSec = 4 | 8 | 12;

export type MusicSource = 'local' | 'drive' | 'none';

export type DeckId = 'a' | 'b';

export type PadId =
  | 'riser'
  | 'impact'
  | 'sweep'
  | 'buildRoll'
  | 'echoShot'
  | 'infinityId'
  | 'laserZap'
  | 'vinylBrake'
  | 'bassDrop'
  | 'voiceEcho';

export type HoldablePadId = 'riser' | 'impact' | 'sweep';

export type PadDurationScale = 1 | 1.5 | 2;

export type BpmConfidence = 'exact' | 'estimated' | 'manual';

export interface AutomixQueueConfig {
  autoAdvance: boolean;
  shuffle: boolean;
  repeatQueue: boolean;
}

export interface DeckEq {
  low: number;  // -18 to +6 dB (Graves)
  mid: number;  // -18 to +6 dB (Medios)
  high: number; // -18 to +6 dB (Agudos)
}

export type MarkerSource = 'auto' | 'manual';

export interface WaveformMarker {
  id: string;
  timeSec: number;
  source: MarkerSource;
  label: string;
  reason?: 'caída de energía' | 'cambio de nivel' | 'manual';
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  genre: string;
  bpm: number;
  bpmConfidence: BpmConfidence;
  durationSec: number;
  waveform: number[];
  rootNoteHz: number;
  grooveStyle: 'deep-house' | 'nu-disco' | 'house' | 'latin-electro' | 'melodic-tech';
  objectUrl?: string;
  isLocalFile?: boolean;
  unavailable?: boolean;
  autoMarkers?: WaveformMarker[];
}

export interface DeckState {
  id: DeckId;
  track: Track | null;
  isPlaying: boolean;
  currentTimeSec: number;
  cuePointSec: number;
  hotCues: [number | null, number | null, number | null];
  bpm: number;
  pitchPercent: number; // -12 to +12 (%)
  keyLock: boolean;
  bpmConfidence: BpmConfidence;
  isSynced: boolean;
  loopActive: boolean;
  loopStartSec: number;
  eq: DeckEq;
  markers: WaveformMarker[];
  showMarkers: boolean;
}

export interface FxState {
  filter: boolean;
  reverb: boolean;
  loop: boolean;
}

export interface SessionHistoryEntry {
  id: string;
  track: Track;
  deckId: DeckId;
  playedAtLabel: string;
  action: 'reproducida' | 'mezclada';
}

export interface ImportProgressState {
  status: 'idle' | 'loading' | 'complete';
  source: 'local' | 'drive';
  processed: number;
  total: number;
  currentFileName?: string;
}
