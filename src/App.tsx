import { useCallback, useEffect, useRef, useState } from 'react';
import { djAudioEngine } from './audio/djAudioEngine';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { AutomixQuickPanel } from './components/AutomixQuickPanel';
import { BpmEditModal } from './components/BpmEditModal';
import { DeckCard } from './components/DeckCard';
import { DjMasterPanel } from './components/DjMasterPanel';
import { HeaderBar } from './components/HeaderBar';
import { LibraryPanel } from './components/LibraryPanel';
import { MixerCenter } from './components/MixerCenter';
import { NoFolderView } from './components/NoFolderView';
import { QuickActionsBar } from './components/QuickActionsBar';
import { ResetSessionModal } from './components/ResetSessionModal';
import { SessionHistoryPanel } from './components/SessionHistoryPanel';
import {
  AutomixQueueConfig,
  AutoMixStyle,
  DeckEq,
  DeckId,
  DeckState,
  DjMode,
  FxState,
  HoldablePadId,
  ImportProgressState,
  MusicSource,
  PadDurationScale,
  PadId,
  SessionHistoryEntry,
  Track,
  TransitionDurationSec,
} from './types/dj';
import { detectMarkersFromWaveform } from './utils/waveformMarkers';

const DEFAULT_EQ: DeckEq = { low: 0, mid: 0, high: 0 };
const SPECTRUM_BAR_COUNT = 16;
const EMPTY_SPECTRUM: number[] = Array.from({ length: SPECTRUM_BAR_COUNT }, () => 0);

function createDeckState(id: DeckId, track: Track | null): DeckState {
  return {
    id,
    track,
    isPlaying: false,
    currentTimeSec: 0,
    cuePointSec: 0,
    hotCues: [null, null, null],
    bpm: track?.bpm ?? 124.0,
    pitchPercent: 0,
    keyLock: true,
    bpmConfidence: track?.bpmConfidence ?? 'estimated',
    isSynced: false,
    loopActive: false,
    loopStartSec: 0,
    eq: { ...DEFAULT_EQ },
    markers: track && !track.unavailable ? detectMarkersFromWaveform(track) : [],
    showMarkers: true,
  };
}

function smoothStep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export default function App() {
  const [mode, setMode] = useState<DjMode>('auto');
  const [autoMixStyle, setAutoMixStyle] = useState<AutoMixStyle>('inteligente');
  const [transitionDurationSec, setTransitionDurationSec] =
    useState<TransitionDurationSec>(8);
  const [musicSource, setMusicSource] = useState<MusicSource>('local');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [queueConfig, setQueueConfig] = useState<AutomixQueueConfig>({
    autoAdvance: true,
    shuffle: false,
    repeatQueue: true,
  });

  const [deckA, setDeckA] = useState<DeckState>(() => createDeckState('a', null));
  const [deckB, setDeckB] = useState<DeckState>(() => createDeckState('b', null));

  const [crossfader, setCrossfader] = useState<number>(20);
  const [masterVolume, setMasterVolume] = useState<number>(82);
  const [fx, setFx] = useState<FxState>({ filter: false, reverb: false, loop: false });
  const [padDurationScale, setPadDurationScale] = useState<PadDurationScale>(1);
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryEntry[]>([]);
  const [playedTrackIds, setPlayedTrackIds] = useState<string[]>([]);

  const [autoDjCountdown, setAutoDjCountdown] = useState<number>(18);
  const [autoMixPaused, setAutoMixPaused] = useState<boolean>(false);
  const [isMixingNow, setIsMixingNow] = useState<boolean>(false);
  const [mixProgress, setMixProgress] = useState<number>(0);
  const [mixPhaseLabel, setMixPhaseLabel] = useState<string>('');
  const [importProgress, setImportProgress] = useState<ImportProgressState>({
    status: 'idle',
    source: 'local',
    processed: 0,
    total: 0,
  });

  const [masterDb, setMasterDb] = useState<number>(-24.0);
  const [meterSegments, setMeterSegments] = useState<number>(0);
  const [spectrumA, setSpectrumA] = useState<number[]>(EMPTY_SPECTRUM);
  const [spectrumB, setSpectrumB] = useState<number[]>(EMPTY_SPECTRUM);
  const [audioRunning, setAudioRunning] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [editingBpmDeck, setEditingBpmDeck] = useState<DeckId | null>(null);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [resetNoticeVisible, setResetNoticeVisible] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioUnlockedRef = useRef<boolean>(false);
  const mixAnimRef = useRef<number | null>(null);
  const importHideTimerRef = useRef<number | null>(null);

  const isEmpty = musicSource === 'none';

  const recordSessionHistory = useCallback(
    (track: Track, deckId: DeckId, action: 'reproducida' | 'mezclada') => {
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      setSessionHistory((prev) => {
        if (prev[0] && prev[0].track.id === track.id && prev[0].deckId === deckId) {
          return [
            { ...prev[0], playedAtLabel: nowLabel, action },
            ...prev.slice(1),
          ];
        }
        const entry: SessionHistoryEntry = {
          id: `${track.id}-${deckId}-${Date.now()}`,
          track,
          deckId,
          playedAtLabel: nowLabel,
          action,
        };
        return [entry, ...prev].slice(0, 8);
      });

      // Advance dynamic pending queue: mark played/mixed track so upcoming tracks slide into the 8-track window
      setPlayedTrackIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.add(track.id);
        const playableIds = tracks.filter((t) => !t.unavailable).map((t) => t.id);
        const remaining = playableIds.filter((id) => !nextSet.has(id));
        if (remaining.length === 0 && queueConfig.repeatQueue && playableIds.length > 1) {
          // Wrap queue automatically when Repeat is active, keeping only the current track marked
          return [track.id];
        }
        return Array.from(nextSet);
      });
    },
    [tracks, queueConfig.repeatQueue]
  );

  const cancelActiveTransition = useCallback(() => {
    if (mixAnimRef.current) {
      cancelAnimationFrame(mixAnimRef.current);
      mixAnimRef.current = null;
    }
    setIsMixingNow(false);
    setMixProgress(0);
    setMixPhaseLabel('');
  }, []);

  const unlockAudioIfNeeded = useCallback(
    (targetA: DeckState, targetB: DeckState) => {
      if (audioUnlockedRef.current) return;
      audioUnlockedRef.current = true;
      djAudioEngine.setCrossfader(crossfader);
      djAudioEngine.setMasterVolume(masterVolume);
      djAudioEngine.setDeckEqAll('a', targetA.eq);
      djAudioEngine.setDeckEqAll('b', targetB.eq);
      djAudioEngine.setDeckKeyLock('a', targetA.keyLock);
      djAudioEngine.setDeckKeyLock('b', targetB.keyLock);
      if (targetA.isPlaying && targetA.track && !targetA.track.unavailable) {
        djAudioEngine.startDeck('a', targetA.track, targetA.bpm, targetA.currentTimeSec);
      }
      if (targetB.isPlaying && targetB.track && !targetB.track.unavailable) {
        djAudioEngine.startDeck('b', targetB.track, targetB.bpm, targetB.currentTimeSec);
      }
    },
    [crossfader, masterVolume]
  );

  const handleCrossfaderChange = useCallback(
    (value: number) => {
      if (isMixingNow) cancelActiveTransition();
      setCrossfader(value);
      djAudioEngine.setCrossfader(value);
    },
    [isMixingNow, cancelActiveTransition]
  );

  const handleMasterVolumeChange = useCallback((value: number) => {
    setMasterVolume(value);
    djAudioEngine.setMasterVolume(value);
  }, []);

  const handleEqChange = useCallback(
    (deckId: DeckId, band: keyof DeckEq, valueDb: number) => {
      const clamped = Math.max(-18, Math.min(6, valueDb));
      djAudioEngine.setDeckEq(deckId, band, clamped);
      if (deckId === 'a') {
        setDeckA((prev) => ({ ...prev, eq: { ...prev.eq, [band]: clamped } }));
      } else {
        setDeckB((prev) => ({ ...prev, eq: { ...prev.eq, [band]: clamped } }));
      }
    },
    []
  );

  const handleResetEq = useCallback((deckId: DeckId) => {
    djAudioEngine.setDeckEqAll(deckId, DEFAULT_EQ);
    if (deckId === 'a') {
      setDeckA((prev) => ({ ...prev, eq: { ...DEFAULT_EQ } }));
    } else {
      setDeckB((prev) => ({ ...prev, eq: { ...DEFAULT_EQ } }));
    }
  }, []);

  const handlePitchChange = useCallback((deckId: DeckId, pitchPercent: number) => {
    const clamped = Math.max(-12, Math.min(12, Math.round(pitchPercent * 2) / 2));
    const applyPitch = (prev: DeckState): DeckState => {
      const baseBpm = prev.track?.bpm ?? prev.bpm;
      const nextBpm = Number((baseBpm * (1 + clamped / 100)).toFixed(1));
      if (prev.track && !prev.track.unavailable) {
        djAudioEngine.setDeckBpm(deckId, nextBpm);
      }
      return { ...prev, pitchPercent: clamped, bpm: nextBpm, isSynced: false };
    };
    if (deckId === 'a') {
      setDeckA(applyPitch);
    } else {
      setDeckB(applyPitch);
    }
  }, []);

  const handleResetPitch = useCallback((deckId: DeckId) => {
    handlePitchChange(deckId, 0);
  }, [handlePitchChange]);

  const handleToggleKeyLock = useCallback((deckId: DeckId) => {
    const toggle = (prev: DeckState): DeckState => {
      const nextKeyLock = !prev.keyLock;
      djAudioEngine.setDeckKeyLock(deckId, nextKeyLock);
      return { ...prev, keyLock: nextKeyLock };
    };
    if (deckId === 'a') {
      setDeckA(toggle);
    } else {
      setDeckB(toggle);
    }
  }, []);

  const handleBeatJump = useCallback((deckId: DeckId, beats: number) => {
    const applyJump = (prev: DeckState): DeckState => {
      if (!prev.track || prev.track.unavailable) return prev;
      const beatSec = 60 / Math.max(60, prev.bpm);
      const deltaSec = beats * beatSec;
      const maxPos = Math.max(0, prev.track.durationSec - 0.5);
      const nextTime = Math.max(0, Math.min(maxPos, prev.currentTimeSec + deltaSec));
      djAudioEngine.seekDeck(deckId, nextTime);
      const nextLoopStart = prev.loopActive
        ? Math.max(0, Math.min(maxPos, prev.loopStartSec + deltaSec))
        : prev.loopStartSec;
      return { ...prev, currentTimeSec: nextTime, loopStartSec: nextLoopStart };
    };
    if (deckId === 'a') {
      setDeckA(applyJump);
    } else {
      setDeckB(applyJump);
    }
  }, []);

  const handleToggleQueueConfig = useCallback((key: keyof AutomixQueueConfig) => {
    setQueueConfig((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleToggleAutoMixPause = useCallback(() => {
    setAutoMixPaused((prev) => !prev);
  }, []);

  const handleTriggerHotCue = useCallback(
    (deckId: DeckId, slot: 0 | 1 | 2) => {
      if (isEmpty) return;
      audioUnlockedRef.current = true;
      const updateDeck = (prev: DeckState): DeckState => {
        if (!prev.track || prev.track.unavailable) return prev;
        const existing = prev.hotCues[slot];
        if (existing === null) {
          const nextHotCues: [number | null, number | null, number | null] = [...prev.hotCues];
          nextHotCues[slot] = Math.max(0, Math.min(prev.track.durationSec - 0.5, prev.currentTimeSec));
          return { ...prev, hotCues: nextHotCues };
        }
        djAudioEngine.seekDeck(deckId, existing);
        return { ...prev, currentTimeSec: existing };
      };
      if (deckId === 'a') {
        setDeckA(updateDeck);
      } else {
        setDeckB(updateDeck);
      }
    },
    [isEmpty]
  );

  const handleClearHotCue = useCallback((deckId: DeckId, slot: 0 | 1 | 2) => {
    const clearSlot = (prev: DeckState): DeckState => {
      if (prev.hotCues[slot] === null) return prev;
      const nextHotCues: [number | null, number | null, number | null] = [...prev.hotCues];
      nextHotCues[slot] = null;
      return { ...prev, hotCues: nextHotCues };
    };
    if (deckId === 'a') {
      setDeckA(clearSlot);
    } else {
      setDeckB(clearSlot);
    }
  }, []);

  const handleMoveTrackInQueue = useCallback(
    (trackId: string, direction: 'up' | 'down') => {
      const playedSet = new Set(playedTrackIds);
      setTracks((prev) => {
        const idx = prev.findIndex((t) => t.id === trackId);
        if (idx === -1) return prev;
        const step = direction === 'up' ? -1 : 1;
        let targetIdx = idx + step;
        // Skip already-played tracks so arrows visibly move the track by one slot in the pending queue
        while (
          targetIdx >= 0 &&
          targetIdx < prev.length &&
          playedSet.has(prev[targetIdx].id)
        ) {
          targetIdx += step;
        }
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        const next = [...prev];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        return next;
      });
    },
    [playedTrackIds]
  );

  const handleToggleShowMarkers = useCallback((deckId: DeckId) => {
    if (deckId === 'a') {
      setDeckA((prev) => ({ ...prev, showMarkers: !prev.showMarkers }));
    } else {
      setDeckB((prev) => ({ ...prev, showMarkers: !prev.showMarkers }));
    }
  }, []);

  const handleToggleMarkerAtPlayhead = useCallback((deckId: DeckId) => {
    const updateDeck = (prev: DeckState): DeckState => {
      if (!prev.track || prev.track.unavailable) return prev;
      const nearby = prev.markers.find(
        (m) => Math.abs(m.timeSec - prev.currentTimeSec) <= 4
      );
      if (nearby) {
        return {
          ...prev,
          markers: prev.markers.filter((m) => m.id !== nearby.id),
        };
      }
      const nextTime = Math.max(
        1,
        Math.min(Math.round(prev.track.durationSec - 1), Math.round(prev.currentTimeSec))
      );
      const nextMarker = {
        id: `manual-${Date.now()}-${nextTime}`,
        timeSec: nextTime,
        source: 'manual' as const,
        label: 'Marca',
        reason: 'manual' as const,
      };
      return {
        ...prev,
        showMarkers: true,
        markers: [...prev.markers, nextMarker].sort((a, b) => a.timeSec - b.timeSec),
      };
    };

    if (deckId === 'a') {
      setDeckA(updateDeck);
    } else {
      setDeckB(updateDeck);
    }
  }, []);

  // Multi-second progressive volume/crossfade ramp + smooth bass swap (intercambio de graves)
  const triggerMixTransition = useCallback(
    (overrideIncomingTrack?: Track) => {
      if (isEmpty || isMixingNow) return;

      const goingToB = crossfader <= 50;
      const outgoingId: DeckId = goingToB ? 'a' : 'b';
      const incomingId: DeckId = goingToB ? 'b' : 'a';
      const incomingDeck = goingToB ? deckB : deckA;
      const outgoingDeck = goingToB ? deckA : deckB;
      const outgoingLabel = outgoingId === 'a' ? 'Deck A' : 'Deck B';
      const incomingLabel = incomingId === 'a' ? 'Deck A' : 'Deck B';

      // Resolve incoming track: explicit override -> current incoming deck -> auto-pull next pending track from queue
      let resolvedIncomingTrack: Track | null =
        overrideIncomingTrack && !overrideIncomingTrack.unavailable
          ? overrideIncomingTrack
          : incomingDeck.track && !incomingDeck.track.unavailable
            ? incomingDeck.track
            : null;
      let needsLoadIntoIncoming = Boolean(
        overrideIncomingTrack &&
          !overrideIncomingTrack.unavailable &&
          overrideIncomingTrack.id !== incomingDeck.track?.id
      );

      if (!resolvedIncomingTrack) {
        const playedSet = new Set(playedTrackIds);
        const playableOther = tracks.filter(
          (tr) => !tr.unavailable && tr.id !== outgoingDeck.track?.id
        );
        const pendingOther = playableOther.filter((tr) => !playedSet.has(tr.id));
        const candidatePool =
          pendingOther.length > 0
            ? pendingOther
            : playableOther.length > 0
              ? playableOther
              : tracks.filter((tr) => !tr.unavailable);

        if (candidatePool.length > 0) {
          resolvedIncomingTrack = queueConfig.shuffle
            ? candidatePool[Math.floor(Math.random() * candidatePool.length)]
            : candidatePool[0];
          needsLoadIntoIncoming = true;
        }
      }

      if (!resolvedIncomingTrack) return;

      const incomingTrackToMix = resolvedIncomingTrack;
      audioUnlockedRef.current = true;

      if (needsLoadIntoIncoming) {
        djAudioEngine.loadTrack(incomingId, incomingTrackToMix);
      }

      const targetValue = goingToB ? 95 : 5;
      const startValue = crossfader;
      const outgoingStartLow = outgoingDeck.eq.low;
      const incomingTargetLow = 0;

      // Style-tuned low-end cut depth & duration shaping (always multi-second, never abrupt)
      const bassCutDb =
        autoMixStyle === 'suave' ? -14 : autoMixStyle === 'metal' ? -15 : -12;
      const baseDurationMs = transitionDurationSec * 1000;
      const durationMs =
        autoMixStyle === 'suave'
          ? Math.round(baseDurationMs * 1.15)
          : autoMixStyle === 'metal'
            ? Math.max(3000, Math.round(baseDurationMs * 0.8))
            : baseDurationMs;

      // Start incoming track synced with attenuated low-end so kicks blend seamlessly
      const syncedBpm =
        outgoingDeck.track && !outgoingDeck.track.unavailable
          ? outgoingDeck.bpm
          : incomingTrackToMix.bpm;
      const startOffsetSec = needsLoadIntoIncoming ? 0 : incomingDeck.currentTimeSec;
      const nextMarkers = needsLoadIntoIncoming
        ? detectMarkersFromWaveform(incomingTrackToMix)
        : incomingDeck.markers;

      recordSessionHistory(incomingTrackToMix, incomingId, 'mezclada');

      const applyIncomingStart = (prev: DeckState): DeckState => {
        const nextEq = { ...prev.eq, low: bassCutDb };
        djAudioEngine.setDeckEqAll(incomingId, nextEq);
        djAudioEngine.setDeckKeyLock(incomingId, prev.keyLock);
        djAudioEngine.startDeck(incomingId, incomingTrackToMix, syncedBpm, startOffsetSec);
        return {
          ...prev,
          track: incomingTrackToMix,
          isPlaying: true,
          currentTimeSec: startOffsetSec,
          cuePointSec: needsLoadIntoIncoming ? 0 : prev.cuePointSec,
          hotCues: needsLoadIntoIncoming ? [null, null, null] : prev.hotCues,
          isSynced: Boolean(outgoingDeck.track && !outgoingDeck.track.unavailable),
          bpm: syncedBpm,
          bpmConfidence: incomingTrackToMix.bpmConfidence,
          loopActive: false,
          loopStartSec: 0,
          eq: nextEq,
          markers: nextMarkers,
        };
      };

      if (incomingId === 'b') {
        setDeckB(applyIncomingStart);
      } else {
        setDeckA(applyIncomingStart);
      }

      setIsMixingNow(true);
      setMixProgress(0);
      setMixPhaseLabel(`Preparando entrada · ${incomingLabel}`);

      const startTime = performance.now();
      let lastUiUpdate = 0;

      const animate = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);

        // Smooth S-curve crossfade ramp (never abrupt)
        const curveT =
          autoMixStyle === 'metal'
            ? smoothStep(0.05, 0.95, Math.pow(t, 1.15))
            : smoothStep(0, 1, t);

        const nextCrossfader = startValue + (targetValue - startValue) * curveT;

        // Progressive bass swap between 28% and 76% of the transition
        const swapT = smoothStep(0.28, 0.76, t);
        const outgoingLow = outgoingStartLow + (bassCutDb - outgoingStartLow) * swapT;
        const incomingLow = bassCutDb + (incomingTargetLow - bassCutDb) * swapT;

        djAudioEngine.setCrossfader(nextCrossfader);
        djAudioEngine.setDeckEq(outgoingId, 'low', outgoingLow);
        djAudioEngine.setDeckEq(incomingId, 'low', incomingLow);

        // Throttle React state updates to ~20fps for silky slider animation without overhead
        if (now - lastUiUpdate >= 45 || t >= 1) {
          lastUiUpdate = now;
          setCrossfader(Math.round(nextCrossfader));
          setMixProgress(t * 100);

          if (t < 0.28) {
            setMixPhaseLabel(`Preparando entrada · ${incomingLabel}`);
          } else if (t < 0.76) {
            setMixPhaseLabel(`Bajando graves en ${outgoingLabel} / Cruzando a ${incomingLabel}`);
          } else {
            setMixPhaseLabel(`Cerrando cruce en ${incomingLabel}`);
          }

          if (outgoingId === 'a') {
            setDeckA((prev) => ({ ...prev, eq: { ...prev.eq, low: outgoingLow } }));
            setDeckB((prev) => ({ ...prev, eq: { ...prev.eq, low: incomingLow } }));
          } else {
            setDeckB((prev) => ({ ...prev, eq: { ...prev.eq, low: outgoingLow } }));
            setDeckA((prev) => ({ ...prev, eq: { ...prev.eq, low: incomingLow } }));
          }
        }

        if (t < 1) {
          mixAnimRef.current = requestAnimationFrame(animate);
        } else {
          // Gently pause outgoing deck once faded out, restore bass EQ, and cue next pending track from queue
          djAudioEngine.stopDeckPlayback(outgoingId);
          djAudioEngine.setDeckEq(outgoingId, 'low', 0);
          djAudioEngine.setDeckEq(incomingId, 'low', incomingTargetLow);

          let nextQueuedTrack: Track | null = null;
          if (queueConfig.autoAdvance && tracks.length > 2) {
            const playedLookup = new Set(playedTrackIds);
            playedLookup.add(incomingTrackToMix.id);
            if (outgoingDeck.track?.id) playedLookup.add(outgoingDeck.track.id);

            const playable = tracks.filter(
              (tr) =>
                !tr.unavailable &&
                tr.id !== incomingTrackToMix.id &&
                tr.id !== outgoingDeck.track?.id
            );
            const pendingPlayable = playable.filter((tr) => !playedLookup.has(tr.id));
            const pool =
              pendingPlayable.length > 0
                ? pendingPlayable
                : queueConfig.repeatQueue
                  ? playable
                  : [];

            if (pool.length > 0) {
              nextQueuedTrack = queueConfig.shuffle
                ? pool[Math.floor(Math.random() * pool.length)]
                : pool[0];
            }
          }

          const applyOutgoingReset = (prev: DeckState): DeckState => {
            if (nextQueuedTrack) {
              djAudioEngine.loadTrack(outgoingId, nextQueuedTrack);
              const nextBpm = Number(
                (nextQueuedTrack.bpm * (1 + prev.pitchPercent / 100)).toFixed(1)
              );
              djAudioEngine.setDeckBpm(outgoingId, nextBpm);
              return {
                ...prev,
                track: nextQueuedTrack,
                isPlaying: false,
                currentTimeSec: 0,
                cuePointSec: 0,
                hotCues: [null, null, null],
                bpm: nextBpm,
                bpmConfidence: nextQueuedTrack.bpmConfidence,
                isSynced: false,
                loopActive: false,
                loopStartSec: 0,
                eq: { ...prev.eq, low: 0 },
                markers: detectMarkersFromWaveform(nextQueuedTrack),
              };
            }
            return {
              ...prev,
              isPlaying: false,
              eq: { ...prev.eq, low: 0 },
            };
          };

          if (outgoingId === 'a') {
            setDeckA(applyOutgoingReset);
            setDeckB((prev) => ({
              ...prev,
              eq: { ...prev.eq, low: incomingTargetLow },
            }));
          } else {
            setDeckB(applyOutgoingReset);
            setDeckA((prev) => ({
              ...prev,
              eq: { ...prev.eq, low: incomingTargetLow },
            }));
          }

          mixAnimRef.current = null;
          setIsMixingNow(false);
          setMixProgress(0);
          setMixPhaseLabel('');
          setAutoDjCountdown(24);
        }
      };

      if (mixAnimRef.current) cancelAnimationFrame(mixAnimRef.current);
      mixAnimRef.current = requestAnimationFrame(animate);
    },
    [
      isEmpty,
      isMixingNow,
      crossfader,
      autoMixStyle,
      transitionDurationSec,
      deckA,
      deckB,
      tracks,
      playedTrackIds,
      queueConfig,
      recordSessionHistory,
    ]
  );

  const handleSkipToNext = useCallback(() => {
    if (isEmpty || isMixingNow) return;
    const goingToB = crossfader <= 50;
    const activeTrackId = goingToB ? deckA.track?.id : deckB.track?.id;
    const incomingDeck = goingToB ? deckB : deckA;
    const playedSet = new Set(playedTrackIds);

    // If the incoming deck already has an unplayed playable track different from active deck, mix directly into it
    if (
      incomingDeck.track &&
      !incomingDeck.track.unavailable &&
      incomingDeck.track.id !== activeTrackId &&
      !playedSet.has(incomingDeck.track.id)
    ) {
      triggerMixTransition();
      return;
    }

    // Otherwise pull the next pending track from the queue and mix immediately into it
    const playableOther = tracks.filter(
      (tr) => !tr.unavailable && tr.id !== activeTrackId
    );
    const pendingOther = playableOther.filter((tr) => !playedSet.has(tr.id));
    const pool =
      pendingOther.length > 0
        ? pendingOther
        : queueConfig.repeatQueue
          ? playableOther
          : [];

    if (pool.length > 0) {
      const nextTrack = queueConfig.shuffle
        ? pool[Math.floor(Math.random() * pool.length)]
        : pool[0];
      triggerMixTransition(nextTrack);
    } else {
      triggerMixTransition();
    }
  }, [
    isEmpty,
    isMixingNow,
    crossfader,
    deckA,
    deckB,
    tracks,
    playedTrackIds,
    queueConfig,
    triggerMixTransition,
  ]);

  const handleTrackFinishedOnDeck = useCallback(
    (deckId: DeckId, finishedTrack: Track) => {
      // Remove finished track from pending queue window so upcoming tracks slide up automatically
      setPlayedTrackIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.add(finishedTrack.id);
        const playableIds = tracks.filter((t) => !t.unavailable).map((t) => t.id);
        const remaining = playableIds.filter((id) => !nextSet.has(id));
        if (remaining.length === 0 && queueConfig.repeatQueue && playableIds.length > 1) {
          return [finishedTrack.id];
        }
        return Array.from(nextSet);
      });

      const otherDeckTrackId = deckId === 'a' ? deckB.track?.id : deckA.track?.id;
      const playedLookup = new Set(playedTrackIds);
      playedLookup.add(finishedTrack.id);

      const playable = tracks.filter(
        (tr) => !tr.unavailable && tr.id !== finishedTrack.id && tr.id !== otherDeckTrackId
      );
      const pendingPlayable = playable.filter((tr) => !playedLookup.has(tr.id));
      const pool =
        pendingPlayable.length > 0
          ? pendingPlayable
          : queueConfig.repeatQueue
            ? playable
            : [];

      if (queueConfig.autoAdvance && pool.length > 0) {
        const nextTrack = queueConfig.shuffle
          ? pool[Math.floor(Math.random() * pool.length)]
          : pool[0];
        djAudioEngine.loadTrack(deckId, nextTrack);
        const updateDeckWithNext = (prev: DeckState): DeckState => {
          const nextBpm = Number((nextTrack.bpm * (1 + prev.pitchPercent / 100)).toFixed(1));
          djAudioEngine.setDeckEqAll(deckId, prev.eq);
          djAudioEngine.setDeckKeyLock(deckId, prev.keyLock);
          djAudioEngine.startDeck(deckId, nextTrack, nextBpm, 0);
          return {
            ...prev,
            track: nextTrack,
            isPlaying: true,
            currentTimeSec: 0,
            cuePointSec: 0,
            hotCues: [null, null, null],
            bpm: nextBpm,
            bpmConfidence: nextTrack.bpmConfidence,
            isSynced: false,
            loopActive: false,
            loopStartSec: 0,
            markers: detectMarkersFromWaveform(nextTrack),
          };
        };
        recordSessionHistory(nextTrack, deckId, 'reproducida');
        if (deckId === 'a') {
          setDeckA(updateDeckWithNext);
        } else {
          setDeckB(updateDeckWithNext);
        }
      } else {
        djAudioEngine.stopDeckPlayback(deckId);
        djAudioEngine.seekDeck(deckId, 0);
        if (deckId === 'a') {
          setDeckA((prev) => ({ ...prev, isPlaying: false, currentTimeSec: 0 }));
        } else {
          setDeckB((prev) => ({ ...prev, isPlaying: false, currentTimeSec: 0 }));
        }
      }
    },
    [
      tracks,
      playedTrackIds,
      queueConfig,
      deckA.track?.id,
      deckB.track?.id,
      recordSessionHistory,
    ]
  );

  const trackFinishedRef = useRef(handleTrackFinishedOnDeck);
  useEffect(() => {
    trackFinishedRef.current = handleTrackFinishedOnDeck;
  }, [handleTrackFinishedOnDeck]);

  useEffect(() => {
    return () => {
      if (mixAnimRef.current) cancelAnimationFrame(mixAnimRef.current);
      if (importHideTimerRef.current) window.clearTimeout(importHideTimerRef.current);
    };
  }, []);

  // Subscribe to OS/browser prefers-reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Playback clock & loop progression (auto-advances queue cleanly when a track finishes)
  useEffect(() => {
    if (isEmpty) return;

    const interval = window.setInterval(() => {
      setDeckA((prev) => {
        if (!prev.isPlaying || !prev.track || prev.track.unavailable) return prev;
        let nextTime = prev.currentTimeSec + 0.5;
        const loopLengthSec = (60 / Math.max(60, prev.bpm)) * 4;
        if ((prev.loopActive || fx.loop) && nextTime >= prev.loopStartSec + loopLengthSec) {
          nextTime = prev.loopStartSec;
          djAudioEngine.seekDeck('a', nextTime);
          return { ...prev, currentTimeSec: nextTime };
        }
        if (nextTime >= prev.track.durationSec) {
          const finished = prev.track;
          queueMicrotask(() => trackFinishedRef.current('a', finished));
          return { ...prev, isPlaying: false, currentTimeSec: prev.track.durationSec };
        }
        return { ...prev, currentTimeSec: nextTime };
      });

      setDeckB((prev) => {
        if (!prev.isPlaying || !prev.track || prev.track.unavailable) return prev;
        let nextTime = prev.currentTimeSec + 0.5;
        const loopLengthSec = (60 / Math.max(60, prev.bpm)) * 4;
        if ((prev.loopActive || fx.loop) && nextTime >= prev.loopStartSec + loopLengthSec) {
          nextTime = prev.loopStartSec;
          djAudioEngine.seekDeck('b', nextTime);
          return { ...prev, currentTimeSec: nextTime };
        }
        if (nextTime >= prev.track.durationSec) {
          const finished = prev.track;
          queueMicrotask(() => trackFinishedRef.current('b', finished));
          return { ...prev, isPlaying: false, currentTimeSec: prev.track.durationSec };
        }
        return { ...prev, currentTimeSec: nextTime };
      });
    }, 500);

    return () => window.clearInterval(interval);
  }, [isEmpty, fx.loop]);

  // Real-time Frequency Spectrum (Deck A & B) synchronized with Master VU meter
  // Automatically halts when both decks are paused or when prefers-reduced-motion is enabled
  useEffect(() => {
    const anyDeckPlaying = !isEmpty && (deckA.isPlaying || deckB.isPlaying);

    if (!anyDeckPlaying) {
      setSpectrumA(EMPTY_SPECTRUM);
      setSpectrumB(EMPTY_SPECTRUM);
      setAudioRunning(djAudioEngine.isAudioRunning());
      setMasterDb(-24.0);
      setMeterSegments(0);
      return;
    }

    // Clear paused deck spectrum immediately even while the other deck plays
    if (!deckA.isPlaying) setSpectrumA(EMPTY_SPECTRUM);
    if (!deckB.isPlaying) setSpectrumB(EMPTY_SPECTRUM);

    // Under reduced motion, keep spectrum static and update master VU gently
    if (prefersReducedMotion) {
      setSpectrumA(EMPTY_SPECTRUM);
      setSpectrumB(EMPTY_SPECTRUM);
      const updateStaticMeter = () => {
        const running = djAudioEngine.isAudioRunning();
        setAudioRunning(running);
        if (audioUnlockedRef.current && running) {
          const meter = djAudioEngine.getMasterMeterLevel();
          if (meter.db > -30) {
            setMasterDb(meter.db);
            setMeterSegments(meter.segments);
          } else {
            const base = Math.round((masterVolume / 100) * 7);
            setMasterDb(Number((-6.5 + (masterVolume / 100) * 3.2).toFixed(1)));
            setMeterSegments(Math.max(1, Math.min(8, base)));
          }
        } else {
          setMasterDb(-4.2);
          setMeterSegments(6);
        }
      };
      updateStaticMeter();
      const slowId = window.setInterval(updateStaticMeter, 500);
      return () => window.clearInterval(slowId);
    }

    let rafId: number | null = null;
    let lastTick = 0;

    const tick = (now: number) => {
      if (now - lastTick >= 55) {
        lastTick = now;
        const running = djAudioEngine.isAudioRunning();
        setAudioRunning(running);

        if (running) {
          setSpectrumA(
            deckA.isPlaying
              ? djAudioEngine.getDeckSpectrum('a', SPECTRUM_BAR_COUNT)
              : EMPTY_SPECTRUM
          );
          setSpectrumB(
            deckB.isPlaying
              ? djAudioEngine.getDeckSpectrum('b', SPECTRUM_BAR_COUNT)
              : EMPTY_SPECTRUM
          );
          const meter = djAudioEngine.getMasterMeterLevel();
          if (meter.db > -30) {
            setMasterDb(meter.db);
            setMeterSegments(meter.segments);
          } else {
            const base = Math.round((masterVolume / 100) * 7);
            setMasterDb(Number((-6.5 + (masterVolume / 100) * 3.2).toFixed(1)));
            setMeterSegments(Math.max(1, Math.min(8, base)));
          }
        } else {
          setSpectrumA(EMPTY_SPECTRUM);
          setSpectrumB(EMPTY_SPECTRUM);
          setMasterDb(-4.2);
          setMeterSegments(6);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isEmpty, deckA.isPlaying, deckB.isPlaying, masterVolume, prefersReducedMotion]);

  // Auto-Mix countdown
  useEffect(() => {
    if (isEmpty || mode !== 'auto' || isMixingNow || autoMixPaused) return;
    if (!deckA.isPlaying && !deckB.isPlaying) return;

    const timer = window.setInterval(() => {
      setAutoDjCountdown((prev) => {
        if (prev <= 1) {
          triggerMixTransition();
          return 24;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isEmpty, mode, isMixingNow, autoMixPaused, deckA.isPlaying, deckB.isPlaying, triggerMixTransition]);

  const handleTogglePlay = useCallback(
    (deckId: DeckId) => {
      if (isEmpty) return;
      audioUnlockedRef.current = true;
      const targetDeck = deckId === 'a' ? deckA : deckB;
      if (!targetDeck.track || targetDeck.track.unavailable) return;
      const nextPlaying = !targetDeck.isPlaying;

      if (nextPlaying) {
        djAudioEngine.setDeckEqAll(deckId, targetDeck.eq);
        djAudioEngine.startDeck(deckId, targetDeck.track, targetDeck.bpm, targetDeck.currentTimeSec);
        recordSessionHistory(targetDeck.track, deckId, 'reproducida');
      } else {
        djAudioEngine.stopDeckPlayback(deckId);
      }

      if (deckId === 'a') {
        setDeckA((prev) => ({ ...prev, isPlaying: nextPlaying }));
      } else {
        setDeckB((prev) => ({ ...prev, isPlaying: nextPlaying }));
      }
    },
    [isEmpty, deckA, deckB, recordSessionHistory]
  );

  // Spacebar toggles active deck Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'SELECT') return;
      e.preventDefault();
      handleTogglePlay(crossfader <= 50 ? 'a' : 'b');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [crossfader, handleTogglePlay]);

  const handleCue = (deckId: DeckId) => {
    if (isEmpty) return;
    unlockAudioIfNeeded(deckA, deckB);
    if (deckId === 'a') {
      setDeckA((prev) => {
        djAudioEngine.stopDeckPlayback('a');
        djAudioEngine.seekDeck('a', prev.cuePointSec);
        return { ...prev, isPlaying: false, currentTimeSec: prev.cuePointSec };
      });
    } else {
      setDeckB((prev) => {
        djAudioEngine.stopDeckPlayback('b');
        djAudioEngine.seekDeck('b', prev.cuePointSec);
        return { ...prev, isPlaying: false, currentTimeSec: prev.cuePointSec };
      });
    }
  };

  const handleSync = (deckId: DeckId) => {
    if (isEmpty) return;
    unlockAudioIfNeeded(deckA, deckB);
    if (deckId === 'a') {
      setDeckA((prev) => {
        const nextSynced = !prev.isSynced;
        const baseBpm = prev.track?.bpm ?? prev.bpm;
        const targetBpm = nextSynced ? deckB.bpm : baseBpm;
        const nextPitch =
          nextSynced && baseBpm > 0
            ? Math.max(-12, Math.min(12, Number((((targetBpm / baseBpm) - 1) * 100).toFixed(1))))
            : 0;
        djAudioEngine.setDeckBpm('a', targetBpm);
        return { ...prev, isSynced: nextSynced, bpm: targetBpm, pitchPercent: nextPitch };
      });
    } else {
      setDeckB((prev) => {
        const nextSynced = !prev.isSynced;
        const baseBpm = prev.track?.bpm ?? prev.bpm;
        const targetBpm = nextSynced ? deckA.bpm : baseBpm;
        const nextPitch =
          nextSynced && baseBpm > 0
            ? Math.max(-12, Math.min(12, Number((((targetBpm / baseBpm) - 1) * 100).toFixed(1))))
            : 0;
        djAudioEngine.setDeckBpm('b', targetBpm);
        return { ...prev, isSynced: nextSynced, bpm: targetBpm, pitchPercent: nextPitch };
      });
    }
  };

  const handleToggleDeckLoop = (deckId: DeckId) => {
    if (isEmpty) return;
    unlockAudioIfNeeded(deckA, deckB);
    const toggle = (prev: DeckState): DeckState => {
      if (!prev.track || prev.track.unavailable) return prev;
      const nextActive = !prev.loopActive;
      return {
        ...prev,
        loopActive: nextActive,
        loopStartSec: nextActive ? prev.currentTimeSec : prev.loopStartSec,
      };
    };
    if (deckId === 'a') {
      setDeckA(toggle);
    } else {
      setDeckB(toggle);
    }
  };

  const handleSeek = (deckId: DeckId, newTimeSec: number) => {
    if (isEmpty) return;
    unlockAudioIfNeeded(deckA, deckB);
    djAudioEngine.seekDeck(deckId, newTimeSec);
    if (deckId === 'a') {
      setDeckA((prev) => ({ ...prev, currentTimeSec: newTimeSec }));
    } else {
      setDeckB((prev) => ({ ...prev, currentTimeSec: newTimeSec }));
    }
  };

  const handleSaveBpm = (deckId: DeckId, newBpm: number) => {
    djAudioEngine.setDeckBpm(deckId, newBpm);
    if (deckId === 'a') {
      setDeckA((prev) => ({
        ...prev,
        bpm: newBpm,
        pitchPercent: 0,
        bpmConfidence: 'manual',
        isSynced: false,
      }));
    } else {
      setDeckB((prev) => ({
        ...prev,
        bpm: newBpm,
        pitchPercent: 0,
        bpmConfidence: 'manual',
        isSynced: false,
      }));
    }
  };

  const handleToggleFx = (key: keyof FxState) => {
    unlockAudioIfNeeded(deckA, deckB);
    setFx((prev) => {
      const nextVal = !prev[key];
      if (key === 'filter') {
        djAudioEngine.setFilter(nextVal);
      }
      if (key === 'reverb') {
        djAudioEngine.setReverb(nextVal);
      }
      if (key === 'loop') {
        setDeckA((d) => ({
          ...d,
          loopActive: nextVal,
          loopStartSec: nextVal ? d.currentTimeSec : d.loopStartSec,
        }));
        setDeckB((d) => ({
          ...d,
          loopActive: nextVal,
          loopStartSec: nextVal ? d.currentTimeSec : d.loopStartSec,
        }));
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const handleTriggerPad = useCallback(
    (pad: PadId, options?: { hold?: boolean }) => {
      audioUnlockedRef.current = true;
      void djAudioEngine.triggerPad(pad, {
        durationScale: padDurationScale,
        hold: options?.hold,
      });
    },
    [padDurationScale]
  );

  const handleReleaseHoldPad = useCallback((pad: HoldablePadId) => {
    djAudioEngine.releaseHoldPad(pad);
  }, []);

  const handleAssignTrack = (track: Track, deckId: DeckId) => {
    unlockAudioIfNeeded(deckA, deckB);
    djAudioEngine.loadTrack(deckId, track);
    const nextMarkers = track.unavailable ? [] : detectMarkersFromWaveform(track);
    if (deckId === 'a') {
      setDeckA((prev) => {
        const nextBpm = Number((track.bpm * (1 + prev.pitchPercent / 100)).toFixed(1));
        djAudioEngine.setDeckEqAll('a', prev.eq);
        djAudioEngine.setDeckKeyLock('a', prev.keyLock);
        djAudioEngine.setDeckBpm('a', nextBpm);
        return {
          id: 'a',
          track,
          isPlaying: false,
          currentTimeSec: 0,
          cuePointSec: 0,
          hotCues: [null, null, null],
          bpm: nextBpm,
          pitchPercent: prev.pitchPercent,
          keyLock: prev.keyLock,
          bpmConfidence: track.bpmConfidence,
          isSynced: false,
          loopActive: false,
          loopStartSec: 0,
          eq: prev.eq,
          markers: nextMarkers,
          showMarkers: prev.showMarkers,
        };
      });
    } else {
      setDeckB((prev) => {
        const nextBpm = Number((track.bpm * (1 + prev.pitchPercent / 100)).toFixed(1));
        djAudioEngine.setDeckEqAll('b', prev.eq);
        djAudioEngine.setDeckKeyLock('b', prev.keyLock);
        djAudioEngine.setDeckBpm('b', nextBpm);
        return {
          id: 'b',
          track,
          isPlaying: false,
          currentTimeSec: 0,
          cuePointSec: 0,
          hotCues: [null, null, null],
          bpm: nextBpm,
          pitchPercent: prev.pitchPercent,
          keyLock: prev.keyLock,
          bpmConfidence: track.bpmConfidence,
          isSynced: false,
          loopActive: false,
          loopStartSec: 0,
          eq: prev.eq,
          markers: nextMarkers,
          showMarkers: prev.showMarkers,
        };
      });
    }
  };

  const handleRepairTrack = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? {
              ...t,
              unavailable: false,
              title: t.title.replace(' (Archivo movido)', ''),
            }
          : t
      )
    );
  };

  const handleRemoveTrack = (trackId: string) => {
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
    setSessionHistory((prev) => prev.filter((entry) => entry.track.id !== trackId));
    setPlayedTrackIds((prev) => prev.filter((id) => id !== trackId));
  };

  const handleRecoverUnavailableDeck = (deckId: DeckId) => {
    const fallback = tracks.find(
      (t) => !t.unavailable && t.id !== deckA.track?.id && t.id !== deckB.track?.id
    );
    if (fallback) {
      handleAssignTrack(fallback, deckId);
    }
  };

  const handleDisconnectFolder = () => {
    cancelActiveTransition();
    djAudioEngine.stopDeckPlayback('a');
    djAudioEngine.stopDeckPlayback('b');
    setMusicSource('none');
    setDeckA((prev) => ({
      ...prev,
      track: null,
      isPlaying: false,
      hotCues: [null, null, null],
      markers: [],
    }));
    setDeckB((prev) => ({
      ...prev,
      track: null,
      isPlaying: false,
      hotCues: [null, null, null],
      markers: [],
    }));
  };

  const handleClearAllMusic = () => {
    cancelActiveTransition();

    // Stop playback and unload tracks from Deck A & Deck B only (keep EQ, Pitch, FX, crossfader, volume)
    djAudioEngine.stopDeckPlayback('a');
    djAudioEngine.stopDeckPlayback('b');
    djAudioEngine.loadTrack('a', null);
    djAudioEngine.loadTrack('b', null);

    // Release temporary in-memory object URLs created for local files (never touches disk or Drive)
    tracks.forEach((t) => {
      if (t.objectUrl) {
        URL.revokeObjectURL(t.objectUrl);
      }
    });

    // Clear only in-memory library/queue, tracks on Deck A & Deck B, history, hot cues, and markers on those tracks
    setTracks([]);
    setSessionHistory([]);
    setPlayedTrackIds([]);
    setDeckA((prev) => ({
      ...prev,
      track: null,
      isPlaying: false,
      currentTimeSec: 0,
      cuePointSec: 0,
      hotCues: [null, null, null],
      isSynced: false,
      loopActive: false,
      loopStartSec: 0,
      markers: [],
    }));
    setDeckB((prev) => ({
      ...prev,
      track: null,
      isPlaying: false,
      currentTimeSec: 0,
      cuePointSec: 0,
      hotCues: [null, null, null],
      isSynced: false,
      loopActive: false,
      loopStartSec: 0,
      markers: [],
    }));
    setMasterDb(-24.0);
    setMeterSegments(0);
    setEditingBpmDeck(null);
    setShowResetModal(false);
    setResetNoticeVisible(true);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const audioFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(f.name)
    );
    if (audioFiles.length === 0) {
      e.target.value = '';
      return;
    }

    const batch = audioFiles.slice(0, 60);
    const importSource: 'local' | 'drive' = musicSource === 'drive' ? 'drive' : 'local';

    if (importHideTimerRef.current) {
      window.clearTimeout(importHideTimerRef.current);
      importHideTimerRef.current = null;
    }

    cancelActiveTransition();
    setResetNoticeVisible(false);
    if (musicSource === 'none') {
      setMusicSource('local');
    }

    setImportProgress({
      status: 'loading',
      source: importSource,
      processed: 0,
      total: batch.length,
      currentFileName: batch[0]?.name,
    });

    let deckAHasTrack = Boolean(deckA.track);
    let deckBHasTrack = Boolean(deckB.track);

    for (let i = 0; i < batch.length; i++) {
      const file = batch[i];
      setImportProgress({
        status: 'loading',
        source: importSource,
        processed: i,
        total: batch.length,
        currentFileName: file.name,
      });

      // Yield a tick so progress bar paints smoothly without freezing the console UI
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

      const parsedTrack = await djAudioEngine.analyzeLocalAudioFile(file, i);
      setTracks((prev) => [...prev, parsedTrack]);

      if (!deckAHasTrack) {
        deckAHasTrack = true;
        djAudioEngine.loadTrack('a', parsedTrack);
        setDeckA((prev) => {
          if (prev.track) return prev;
          const nextBpm = Number((parsedTrack.bpm * (1 + prev.pitchPercent / 100)).toFixed(1));
          djAudioEngine.setDeckBpm('a', nextBpm);
          return {
            ...createDeckState('a', parsedTrack),
            bpm: nextBpm,
            pitchPercent: prev.pitchPercent,
            keyLock: prev.keyLock,
            eq: prev.eq,
            showMarkers: prev.showMarkers,
          };
        });
      } else if (!deckBHasTrack) {
        deckBHasTrack = true;
        djAudioEngine.loadTrack('b', parsedTrack);
        setDeckB((prev) => {
          if (prev.track) return prev;
          const nextBpm = Number((parsedTrack.bpm * (1 + prev.pitchPercent / 100)).toFixed(1));
          djAudioEngine.setDeckBpm('b', nextBpm);
          return {
            ...createDeckState('b', parsedTrack),
            bpm: nextBpm,
            pitchPercent: prev.pitchPercent,
            keyLock: prev.keyLock,
            eq: prev.eq,
            showMarkers: prev.showMarkers,
          };
        });
      }

      setImportProgress({
        status: 'loading',
        source: importSource,
        processed: i + 1,
        total: batch.length,
        currentFileName: file.name,
      });
    }

    setImportProgress({
      status: 'complete',
      source: importSource,
      processed: batch.length,
      total: batch.length,
    });

    importHideTimerRef.current = window.setTimeout(() => {
      setImportProgress((prev) => (prev.status === 'complete' ? { ...prev, status: 'idle' } : prev));
      importHideTimerRef.current = null;
    }, 3600);

    e.target.value = '';
  };

  const nextQueuedDeck = crossfader <= 50 ? deckB : deckA;
  const activeDeck = crossfader <= 50 ? deckA : deckB;
  const autoDjProgress = Math.max(5, Math.min(100, ((24 - autoDjCountdown) / 24) * 100));

  // Determine the upcoming track preview for the Quick Automix card (synced with dynamic pending queue)
  const upcomingQueueTrack = (() => {
    const playedSet = new Set(playedTrackIds);
    const pendingOutsideDecks = tracks.filter(
      (t) =>
        !t.unavailable &&
        !playedSet.has(t.id) &&
        t.id !== deckA.track?.id &&
        t.id !== deckB.track?.id
    );
    if (pendingOutsideDecks.length > 0) {
      return {
        track: pendingOutsideDecks[0],
        context: queueConfig.shuffle ? 'Próxima en cola · Aleatorio' : 'Próxima en cola',
      };
    }
    const playableOutsideDecks = tracks.filter(
      (t) => !t.unavailable && t.id !== deckA.track?.id && t.id !== deckB.track?.id
    );
    if (playableOutsideDecks.length > 0 && queueConfig.repeatQueue) {
      return {
        track: playableOutsideDecks[0],
        context: 'Próxima en cola · Repetir',
      };
    }
    if (nextQueuedDeck.track && !nextQueuedDeck.track.unavailable) {
      return {
        track: nextQueuedDeck.track,
        context: `Lista para mezclar · ${nextQueuedDeck.id === 'b' ? 'Deck B' : 'Deck A'}`,
      };
    }
    return {
      track: null,
      context: 'Próxima en cola',
    };
  })();

  return (
    <div className="relative min-h-screen bg-canvas text-on-surface font-body antialiased">
      <AmbientBackdrop />

      {/* Hidden local audio file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
        className="hidden"
        onChange={handleFilesSelected}
      />

      <div className="relative z-10 min-h-screen w-full max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin py-gutter-md lg:py-gutter-lg flex flex-col gap-gutter-md lg:gap-gutter-lg">
        {/* ZONA 1: BARRA SUPERIOR */}
        <HeaderBar
          mode={mode}
          autoMixStyle={autoMixStyle}
          onModeChange={(nextMode) => {
            if (nextMode !== 'auto' && isMixingNow) cancelActiveTransition();
            setMode(nextMode);
          }}
          onAutoMixStyleChange={setAutoMixStyle}
          musicSource={musicSource}
          trackCount={tracks.length}
          onSelectSource={(src) => {
            setMusicSource(src);
          }}
          onConnectFolderClick={() => fileInputRef.current?.click()}
          onDisconnectFolder={handleDisconnectFolder}
          onRequestClearAll={() => setShowResetModal(true)}
          masterDb={masterDb}
          meterSegments={meterSegments}
        />

        {/* Global top progress bar when reading Local MP3 or Drive audio files */}
        {importProgress.status !== 'idle' && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-lg border px-gutter-lg py-gutter-sm flex flex-col gap-1.5 backdrop-blur-md transition-all duration-300 ${
              importProgress.status === 'complete'
                ? 'bg-success-container/45 border-success/70'
                : 'bg-surface/95 border-deck-a/60 shadow-[0_0_18px_rgba(56,189,248,0.16)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`material-symbols-outlined text-[18px] shrink-0 ${
                    importProgress.status === 'complete'
                      ? 'text-on-success-container'
                      : 'text-deck-a animate-pulse'
                  }`}
                  aria-hidden="true"
                >
                  {importProgress.status === 'complete'
                    ? 'check_circle'
                    : importProgress.source === 'drive'
                      ? 'cloud_download'
                      : 'audio_file'}
                </span>
                <span className="font-label text-body-sm font-semibold text-on-surface truncate">
                  {importProgress.status === 'complete'
                    ? `Carga completa: ${importProgress.total} ${
                        importProgress.total === 1 ? 'pista lista' : 'pistas listas'
                      } para mezclar`
                    : `${
                        importProgress.source === 'drive'
                          ? 'Cargando pistas de Drive'
                          : 'Cargando pistas'
                      }: ${importProgress.processed} de ${importProgress.total} MP3… ${Math.round(
                        (importProgress.processed / Math.max(1, importProgress.total)) * 100
                      )}%`}
                </span>
              </div>
              {importProgress.status === 'loading' && importProgress.currentFileName ? (
                <span className="font-body text-[11px] text-on-surface-muted truncate max-w-[280px]">
                  Analizando BPM: {importProgress.currentFileName}
                </span>
              ) : (
                <span className="font-mono text-mono-sm text-on-success-container tabular-nums">
                  100%
                </span>
              )}
            </div>
            <div className="h-1.5 w-full bg-surface-recessed rounded-full overflow-hidden border border-outline-subtle/70">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  importProgress.status === 'complete'
                    ? 'bg-success'
                    : 'bg-gradient-to-r from-[#38BDF8] to-[#A78BFA]'
                }`}
                style={{
                  width: `${
                    importProgress.status === 'complete'
                      ? 100
                      : Math.max(
                          4,
                          Math.round(
                            (importProgress.processed / Math.max(1, importProgress.total)) * 100
                          )
                        )
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Post-reset reassuring banner */}
        {resetNoticeVisible && (
          <div
            role="status"
            className="bg-success-container/40 border border-success/70 rounded-lg px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-[18px] text-on-success-container"
                aria-hidden="true"
              >
                verified_user
              </span>
              <span className="font-body text-body-sm text-on-success-container">
                Música cargada limpiada (Decks A y B, biblioteca/cola y marcas). Tus modos, fuente
                conectada, Pitch, ecualización y cola Automix siguen intactos, y ningún archivo real
                de tu computadora ni de Google Drive fue borrado.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setResetNoticeVisible(false)}
              className="font-label text-body-sm text-on-success-container hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1"
            >
              Entendido
            </button>
          </div>
        )}

        {/* ZONA 2: CONSOLA DE MEZCLA (Deck A + Centro + Deck B) */}
        {isEmpty ? (
          <NoFolderView
            onSelectFolderClick={() => fileInputRef.current?.click()}
          />
        ) : (
          <>
            <main className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md lg:gap-gutter-lg items-stretch">
              {/* DECK A */}
              <div className="order-2 lg:order-1 lg:col-span-4 flex flex-col [&>section]:flex-1">
                <DeckCard
                  deck={deckA}
                  otherDeckBpm={deckB.track && !deckB.track.unavailable ? deckB.bpm : null}
                  isOnAir={crossfader <= 75}
                  isBassSwapActive={isMixingNow}
                  spectrumBins={spectrumA}
                  audioRunning={audioRunning}
                  prefersReducedMotion={prefersReducedMotion}
                  masterSegments={meterSegments}
                  onTogglePlay={handleTogglePlay}
                  onCue={handleCue}
                  onTriggerHotCue={handleTriggerHotCue}
                  onClearHotCue={handleClearHotCue}
                  onSync={handleSync}
                  onToggleLoop={handleToggleDeckLoop}
                  onToggleKeyLock={handleToggleKeyLock}
                  onBeatJump={handleBeatJump}
                  onPitchChange={handlePitchChange}
                  onResetPitch={handleResetPitch}
                  onSeek={handleSeek}
                  onEqChange={handleEqChange}
                  onResetEq={handleResetEq}
                  onToggleShowMarkers={handleToggleShowMarkers}
                  onToggleMarkerAtPlayhead={handleToggleMarkerAtPlayhead}
                  onOpenBpmEditor={setEditingBpmDeck}
                  onRecoverUnavailableTrack={handleRecoverUnavailableDeck}
                />
              </div>

              {/* MEZCLADOR CENTRAL */}
              <div className="order-1 lg:order-2 lg:col-span-4 flex flex-col [&>section]:flex-1">
                <MixerCenter
                  mode={mode}
                  autoMixStyle={autoMixStyle}
                  transitionDurationSec={transitionDurationSec}
                  onAutoMixStyleChange={setAutoMixStyle}
                  onTransitionDurationChange={setTransitionDurationSec}
                  isMixingNow={isMixingNow}
                  mixProgress={mixProgress}
                  mixPhaseLabel={mixPhaseLabel}
                  hasLoadedTracks={Boolean(deckA.track || deckB.track || tracks.length > 0)}
                  autoMixPaused={autoMixPaused}
                  anyDeckPlaying={deckA.isPlaying || deckB.isPlaying}
                  onMixNow={() => triggerMixTransition()}
                  onToggleAutoMixPause={handleToggleAutoMixPause}
                  onSkipToNext={handleSkipToNext}
                  crossfader={crossfader}
                  onCrossfaderChange={handleCrossfaderChange}
                  masterVolume={masterVolume}
                  onMasterVolumeChange={handleMasterVolumeChange}
                  autoDjCountdown={autoDjCountdown}
                  autoDjProgress={autoDjProgress}
                  nextDeck={nextQueuedDeck}
                  onSwitchToLibre={() => {
                    cancelActiveTransition();
                    setMode('libre');
                  }}
                  onSwitchToAuto={() => setMode('auto')}
                  queueTracks={tracks}
                  playedTrackIds={playedTrackIds}
                  deckATrackId={deckA.track?.id ?? null}
                  deckBTrackId={deckB.track?.id ?? null}
                  queueConfig={queueConfig}
                  onToggleQueueConfig={handleToggleQueueConfig}
                  onMoveQueueTrack={handleMoveTrackInQueue}
                  onAssignTrack={handleAssignTrack}
                  onResetQueueProgress={() => setPlayedTrackIds([])}
                  onAddLocalFilesClick={() => fileInputRef.current?.click()}
                />
              </div>

              {/* DECK B */}
              <div className="order-3 lg:order-3 lg:col-span-4 flex flex-col [&>section]:flex-1">
                <DeckCard
                  deck={deckB}
                  otherDeckBpm={deckA.track && !deckA.track.unavailable ? deckA.bpm : null}
                  isOnAir={crossfader >= 25}
                  isBassSwapActive={isMixingNow}
                  spectrumBins={spectrumB}
                  audioRunning={audioRunning}
                  prefersReducedMotion={prefersReducedMotion}
                  masterSegments={meterSegments}
                  onTogglePlay={handleTogglePlay}
                  onCue={handleCue}
                  onTriggerHotCue={handleTriggerHotCue}
                  onClearHotCue={handleClearHotCue}
                  onSync={handleSync}
                  onToggleLoop={handleToggleDeckLoop}
                  onToggleKeyLock={handleToggleKeyLock}
                  onBeatJump={handleBeatJump}
                  onPitchChange={handlePitchChange}
                  onResetPitch={handleResetPitch}
                  onSeek={handleSeek}
                  onEqChange={handleEqChange}
                  onResetEq={handleResetEq}
                  onToggleShowMarkers={handleToggleShowMarkers}
                  onToggleMarkerAtPlayhead={handleToggleMarkerAtPlayhead}
                  onOpenBpmEditor={setEditingBpmDeck}
                  onRecoverUnavailableTrack={handleRecoverUnavailableDeck}
                />
              </div>
            </main>

            {/* ZONA 3A: ACCIONES RÁPIDAS Y PADS */}
            <QuickActionsBar
              fx={fx}
              padDurationScale={padDurationScale}
              onPadDurationScaleChange={setPadDurationScale}
              onToggleFx={handleToggleFx}
              onTriggerPad={handleTriggerPad}
              onReleaseHoldPad={handleReleaseHoldPad}
            />
          </>
        )}

        {/* ZONA 3B: BIBLIOTECA / COLA + DJ MASTER */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md lg:gap-gutter-lg items-start">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <LibraryPanel
              tracks={tracks}
              playedTrackIds={playedTrackIds}
              importProgress={importProgress}
              deckATrackId={deckA.track?.id ?? null}
              deckBTrackId={deckB.track?.id ?? null}
              isEmpty={isEmpty}
              onAssignTrack={handleAssignTrack}
              onMoveTrack={handleMoveTrackInQueue}
              onResetQueueProgress={() => setPlayedTrackIds([])}
              onAddLocalFilesClick={() => fileInputRef.current?.click()}
              onRepairTrack={handleRepairTrack}
              onRemoveTrack={handleRemoveTrack}
            />
          </div>

          <div className="order-1 lg:order-2 lg:col-span-5 flex flex-col gap-gutter-md lg:gap-gutter-lg">
            <DjMasterPanel
              mode={mode}
              autoMixStyle={autoMixStyle}
              transitionDurationSec={transitionDurationSec}
              isMixingNow={isMixingNow}
              isEmpty={isEmpty}
              hasLoadedMusic={tracks.length > 0 || Boolean(deckA.track || deckB.track)}
              bpmA={deckA.bpm}
              bpmB={deckB.bpm}
              autoDjCountdown={autoDjCountdown}
              nextDeckLabel={nextQueuedDeck.id === 'b' ? 'Deck B' : 'Deck A'}
            />

            <AutomixQuickPanel
              queueConfig={queueConfig}
              transitionDurationSec={transitionDurationSec}
              tracks={tracks}
              deckATrackId={deckA.track?.id ?? null}
              deckBTrackId={deckB.track?.id ?? null}
              nextQueuedTrack={upcomingQueueTrack.track}
              nextQueuedContext={upcomingQueueTrack.context}
              isEmpty={isEmpty}
              onToggleQueueConfig={handleToggleQueueConfig}
              onTransitionDurationChange={setTransitionDurationSec}
              onAssignTrack={handleAssignTrack}
            />

            <SessionHistoryPanel
              entries={sessionHistory}
              deckATrackId={deckA.track?.id ?? null}
              deckBTrackId={deckB.track?.id ?? null}
              onAssignTrack={handleAssignTrack}
              onClearHistory={() => setSessionHistory([])}
            />
          </div>
        </section>

        {/* PIE DE PÁGINA DISCRETO Y ELEGANTE */}
        <footer className="mt-auto pt-gutter-sm pb-1 border-t border-outline-subtle/60 text-center">
          <p className="font-body text-[12px] leading-relaxed tracking-wide text-[#A0AEC0]">
            INFINITY DJ · Your music. Seamlessly mixed. · Un producto elaborado por Novanty · Novanty.cr · Por: AMRC · Derechos reservados
          </p>
        </footer>
      </div>

      {/* BPM Editor Modal */}
      {editingBpmDeck && (
        <BpmEditModal
          deckId={editingBpmDeck}
          trackTitle={
            (editingBpmDeck === 'a' ? deckA.track?.title : deckB.track?.title) ?? 'Pista actual'
          }
          currentBpm={editingBpmDeck === 'a' ? deckA.bpm : deckB.bpm}
          onSave={handleSaveBpm}
          onClose={() => setEditingBpmDeck(null)}
        />
      )}

      {/* Clear Loaded Music Confirmation Modal */}
      {showResetModal && (
        <ResetSessionModal
          onConfirm={handleClearAllMusic}
          onClose={() => setShowResetModal(false)}
        />
      )}
    </div>
  );
}
