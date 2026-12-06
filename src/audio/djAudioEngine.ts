import {
  DeckEq,
  DeckId,
  HoldablePadId,
  PadDurationScale,
  PadId,
  Track,
  WaveformMarker,
} from '../types/dj';
import { detectMarkersFromAudioBuffer } from '../utils/waveformMarkers';

interface ActiveHoldVoice {
  startedAtMs: number;
  release: (isQuickTap: boolean) => void;
  stopImmediately: () => void;
}

interface DeckChannel {
  audioEl: HTMLAudioElement | null;
  mediaSource: MediaElementAudioSourceNode | null;
  gainNode: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filterNode: BiquadFilterNode;
  analyser: AnalyserNode;
  freqBuffer: Uint8Array<ArrayBuffer>;
  stepTimer: number | null;
  stepIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  bpm: number;
  keyLock: boolean;
  eq: DeckEq;
}

const FILTER_RAMP_SEC = 2.5;
const FILTER_CUTOFF_ACTIVE_HZ = 540;
const FILTER_CUTOFF_OPEN_HZ = 18500;
const FILTER_Q_ACTIVE = 3.2;
const FILTER_Q_OPEN = 0.707;

class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWetGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private meterBuffer: Uint8Array<ArrayBuffer> | null = null;

  // Dedicated Pad FX Bus (clean headroom limiter + subtle stereo reverb & warm echo tail)
  private padBusLimiter: DynamicsCompressorNode | null = null;
  private padDryBus: GainNode | null = null;
  private padReverbSend: GainNode | null = null;
  private padEchoSend: GainNode | null = null;
  private stereoNoiseBuffer: AudioBuffer | null = null;
  private vinylBrakeBuffer: AudioBuffer | null = null;
  private voiceEchoBuffer: AudioBuffer | null = null;
  private voiceEchoLookupDone = false;
  private voiceEchoTimers: number[] = [];
  private activeHoldVoices: Partial<Record<HoldablePadId, ActiveHoldVoice>> = {};

  private channels: Record<DeckId, DeckChannel> | null = null;
  private crossfaderValue = 20; // 0 = 100% A, 100 = 100% B
  private masterVolumeValue = 82; // 0-100
  private filterEnabled = false;
  private reverbEnabled = false;
  private pendingEq: Record<DeckId, DeckEq> = {
    a: { low: 0, mid: 0, high: 0 },
    b: { low: 0, mid: 0, high: 0 },
  };
  private pendingKeyLock: Record<DeckId, boolean> = {
    a: true,
    b: true,
  };

  private applyKeyLock(audioEl: HTMLAudioElement, enabled: boolean) {
    const ext = audioEl as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in ext) ext.preservesPitch = enabled;
    if ('mozPreservesPitch' in ext) ext.mozPreservesPitch = enabled;
    if ('webkitPreservesPitch' in ext) ext.webkitPreservesPitch = enabled;
  }

  private createStereoNoiseBuffer(ctx: AudioContext, durationSec = 9.0): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  // Pre-rendered warm musical vinyl groove snippet (Rhodes chord + subtle warmth & vinyl dust)
  // Played via decelerating playbackRate for authentic physical turntable motor inertia
  private createVinylBrakeBuffer(ctx: AudioContext, durationSec = 2.6): AudioBuffer {
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, length, sr);
    // Warm deep-house Dm9 electric-piano voicing (D3, A3, C4, E4, F4)
    const freqs = [146.83, 220.0, 261.63, 329.63, 349.23];
    const weights = [0.34, 0.24, 0.2, 0.16, 0.14];

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const stereoSpread = ch === 0 ? -0.0018 : 0.0018;
      let pink = 0;
      for (let i = 0; i < length; i++) {
        const t = i / sr;
        let sample = 0;
        for (let n = 0; n < freqs.length; n++) {
          const f = freqs[n] * (1 + stereoSpread * (n % 2 === 0 ? 1 : -1));
          // Fundamental + warm 2nd harmonic (Rhodes bell warmth, zero sawtooth buzz)
          const env = Math.exp(-t * 0.45);
          const fundamental = Math.sin(2 * Math.PI * f * t);
          const warmHarm = 0.22 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 1.4);
          sample += (fundamental + warmHarm) * weights[n] * env;
        }
        // Subtle warm analog vinyl groove texture
        const white = Math.random() * 2 - 1;
        pink = 0.96 * pink + 0.04 * white;
        const crackle = Math.random() > 0.9992 ? (Math.random() * 2 - 1) * 0.08 : 0;
        // Soft attack fade to prevent any initial click
        const fadeIn = Math.min(1, t / 0.008);
        data[i] = Math.tanh((sample * 0.72 + pink * 0.09 + crackle) * fadeIn);
      }
    }
    return buffer;
  }

  private createWarmReverbImpulse(ctx: AudioContext, durationSec = 1.75): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Smooth early fade-in + natural exponential decay with high-frequency damping
        const fadeIn = Math.min(1, i / (ctx.sampleRate * 0.012));
        const decay = Math.pow(1 - t, 2.8);
        const white = Math.random() * 2 - 1;
        // Gentle one-pole lowpass damping for silky, non-metallic reverb tail
        const coeff = 0.25 + (1 - t) * 0.35;
        lp = lp + coeff * (white - lp);
        data[i] = lp * decay * fadeIn;
      }
    }
    return impulse;
  }

  private holdAndAnchorParam(param: AudioParam, now: number, minVal?: number): number {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
    }
    const safeVal = minVal !== undefined ? Math.max(minVal, param.value) : param.value;
    param.setValueAtTime(safeVal, now);
    return safeVal;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = (this.masterVolumeValue / 100) * 0.85;

      // Subtle master dynamics limiter to prevent clipping when layering pads over decks
      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -4;
      this.masterLimiter.knee.value = 10;
      this.masterLimiter.ratio.value = 6;
      this.masterLimiter.attack.value = 0.004;
      this.masterLimiter.release.value = 0.14;

      // Deck Delay / Reverb network
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.32;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.42;
      this.delayWetGain = this.ctx.createGain();
      this.delayWetGain.gain.value = this.reverbEnabled ? 0.38 : 0;

      this.delayNode.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayNode.connect(this.delayWetGain);
      this.delayWetGain.connect(this.masterGain);

      // Dedicated Pad FX Bus: clean limiter + dry bus + subtle stereo reverb + filtered DJ echo
      this.stereoNoiseBuffer = this.createStereoNoiseBuffer(this.ctx, 9.0);
      this.vinylBrakeBuffer = this.createVinylBrakeBuffer(this.ctx, 2.6);

      this.padBusLimiter = this.ctx.createDynamicsCompressor();
      this.padBusLimiter.threshold.value = -6;
      this.padBusLimiter.knee.value = 8;
      this.padBusLimiter.ratio.value = 5;
      this.padBusLimiter.attack.value = 0.003;
      this.padBusLimiter.release.value = 0.12;
      this.padBusLimiter.connect(this.masterGain);

      this.padDryBus = this.ctx.createGain();
      this.padDryBus.gain.value = 0.84;
      this.padDryBus.connect(this.padBusLimiter);

      this.padReverbSend = this.ctx.createGain();
      this.padReverbSend.gain.value = 1.0;
      const padReverbHp = this.ctx.createBiquadFilter();
      padReverbHp.type = 'highpass';
      padReverbHp.frequency.value = 175;
      const padConvolver = this.ctx.createConvolver();
      padConvolver.buffer = this.createWarmReverbImpulse(this.ctx, 1.75);
      const padReverbReturn = this.ctx.createGain();
      padReverbReturn.gain.value = 0.32;
      this.padReverbSend.connect(padReverbHp);
      padReverbHp.connect(padConvolver);
      padConvolver.connect(padReverbReturn);
      padReverbReturn.connect(this.padBusLimiter);

      this.padEchoSend = this.ctx.createGain();
      this.padEchoSend.gain.value = 1.0;
      const padEchoDelay = this.ctx.createDelay(1.0);
      padEchoDelay.delayTime.value = 0.33;
      const padEchoTone = this.ctx.createBiquadFilter();
      padEchoTone.type = 'lowpass';
      padEchoTone.frequency.value = 2400;
      padEchoTone.Q.value = 0.7;
      const padEchoFeedback = this.ctx.createGain();
      padEchoFeedback.gain.value = 0.42;
      const padEchoReturn = this.ctx.createGain();
      padEchoReturn.gain.value = 0.36;
      this.padEchoSend.connect(padEchoDelay);
      padEchoDelay.connect(padEchoTone);
      padEchoTone.connect(padEchoFeedback);
      padEchoFeedback.connect(padEchoDelay);
      padEchoTone.connect(padEchoReturn);
      padEchoReturn.connect(this.padBusLimiter);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.meterBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.masterGain.connect(this.masterLimiter);
      this.masterLimiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      const createChannel = (id: DeckId): DeckChannel => {
        const ctx = this.ctx!;
        const gainNode = ctx.createGain();

        // 3-band EQ nodes per deck (Graves / Medios / Agudos)
        const eqLow = ctx.createBiquadFilter();
        eqLow.type = 'lowshelf';
        eqLow.frequency.value = 240;
        eqLow.gain.value = this.pendingEq[id].low;

        const eqMid = ctx.createBiquadFilter();
        eqMid.type = 'peaking';
        eqMid.frequency.value = 1200;
        eqMid.Q.value = 0.9;
        eqMid.gain.value = this.pendingEq[id].mid;

        const eqHigh = ctx.createBiquadFilter();
        eqHigh.type = 'highshelf';
        eqHigh.frequency.value = 6200;
        eqHigh.gain.value = this.pendingEq[id].high;

        const filterNode = ctx.createBiquadFilter();
        filterNode.type = 'lowpass';
        filterNode.frequency.setValueAtTime(
          this.filterEnabled ? FILTER_CUTOFF_ACTIVE_HZ : FILTER_CUTOFF_OPEN_HZ,
          ctx.currentTime
        );
        filterNode.Q.setValueAtTime(
          this.filterEnabled ? FILTER_Q_ACTIVE : FILTER_Q_OPEN,
          ctx.currentTime
        );

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        analyser.minDecibels = -85;
        analyser.maxDecibels = -12;
        const freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

        gainNode.connect(eqLow);
        eqLow.connect(eqMid);
        eqMid.connect(eqHigh);
        eqHigh.connect(filterNode);
        filterNode.connect(analyser);
        filterNode.connect(this.masterGain!);
        filterNode.connect(this.delayNode!);

        return {
          audioEl: null,
          mediaSource: null,
          gainNode,
          eqLow,
          eqMid,
          eqHigh,
          filterNode,
          analyser,
          freqBuffer,
          stepTimer: null,
          stepIndex: 0,
          currentTrack: null,
          isPlaying: false,
          bpm: 124,
          keyLock: this.pendingKeyLock[id],
          eq: { ...this.pendingEq[id] },
        };
      };

      this.channels = {
        a: createChannel('a'),
        b: createChannel('b'),
      };
      this.applyCrossfader(this.crossfaderValue);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  public setCrossfader(value: number) {
    this.crossfaderValue = Math.max(0, Math.min(100, value));
    this.applyCrossfader(this.crossfaderValue);
  }

  private applyCrossfader(value: number) {
    if (!this.channels || !this.ctx) return;
    const norm = value / 100;
    // Equal-power crossfade curve for smooth constant-loudness transitions
    const gainA = Math.cos(norm * 0.5 * Math.PI);
    const gainB = Math.sin(norm * 0.5 * Math.PI);
    const now = this.ctx.currentTime;
    this.channels.a.gainNode.gain.setTargetAtTime(gainA, now, 0.035);
    this.channels.b.gainNode.gain.setTargetAtTime(gainB, now, 0.035);
  }

  public setDeckEq(deck: DeckId, band: keyof DeckEq, db: number) {
    const clamped = Math.max(-18, Math.min(6, db));
    this.pendingEq[deck] = { ...this.pendingEq[deck], [band]: clamped };
    if (!this.channels || !this.ctx) return;

    const ch = this.channels[deck];
    ch.eq = { ...ch.eq, [band]: clamped };
    const now = this.ctx.currentTime;
    const targetNode =
      band === 'low' ? ch.eqLow : band === 'mid' ? ch.eqMid : ch.eqHigh;
    targetNode.gain.setTargetAtTime(clamped, now, 0.04);
  }

  public setDeckEqAll(deck: DeckId, eq: DeckEq) {
    this.setDeckEq(deck, 'low', eq.low);
    this.setDeckEq(deck, 'mid', eq.mid);
    this.setDeckEq(deck, 'high', eq.high);
  }

  public setMasterVolume(value: number) {
    this.masterVolumeValue = Math.max(0, Math.min(100, value));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        (this.masterVolumeValue / 100) * 0.85,
        this.ctx.currentTime,
        0.025
      );
    }
  }

  public setFilter(enabled: boolean) {
    this.filterEnabled = enabled;
    const ctx = this.ensureContext();
    if (!this.channels) return;

    const now = ctx.currentTime + 0.01;
    const targetFreq = enabled ? FILTER_CUTOFF_ACTIVE_HZ : FILTER_CUTOFF_OPEN_HZ;
    const targetQ = enabled ? FILTER_Q_ACTIVE : FILTER_Q_OPEN;

    (['a', 'b'] as DeckId[]).forEach((id) => {
      const f = this.channels![id].filterNode;
      // Hold exact instantaneous value so mid-sweep toggles reverse cleanly with zero clicks
      this.holdAndAnchorParam(f.frequency, now, 40);
      this.holdAndAnchorParam(f.Q, now, 0.5);

      // Exponential frequency ramp over ~2.5s for natural logarithmic DJ filter sweep
      f.frequency.exponentialRampToValueAtTime(targetFreq, now + FILTER_RAMP_SEC);
      f.Q.linearRampToValueAtTime(targetQ, now + FILTER_RAMP_SEC * 0.92);
    });
  }

  public setReverb(enabled: boolean) {
    this.reverbEnabled = enabled;
    if (this.delayWetGain && this.ctx) {
      this.delayWetGain.gain.setTargetAtTime(enabled ? 0.42 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public loadTrack(deck: DeckId, track: Track | null) {
    if (!this.channels) {
      if (!track) return;
      this.ensureContext();
    }
    const ch = this.channels![deck];
    this.stopDeckPlayback(deck);
    ch.currentTrack = track;
    ch.bpm = track?.bpm ?? 124;

    if (ch.audioEl) {
      ch.audioEl.pause();
      ch.audioEl.src = '';
    }

    if (track?.objectUrl) {
      if (!ch.audioEl) {
        ch.audioEl = new Audio();
        ch.audioEl.crossOrigin = 'anonymous';
        ch.mediaSource = this.ctx!.createMediaElementSource(ch.audioEl);
        ch.mediaSource.connect(ch.gainNode);
      }
      this.applyKeyLock(ch.audioEl, ch.keyLock);
      ch.audioEl.src = track.objectUrl;
      ch.audioEl.currentTime = 0;
    }
  }

  public setDeckKeyLock(deck: DeckId, enabled: boolean) {
    this.pendingKeyLock[deck] = enabled;
    if (!this.channels) return;
    const ch = this.channels[deck];
    ch.keyLock = enabled;
    if (ch.audioEl) {
      this.applyKeyLock(ch.audioEl, enabled);
    }
  }

  public setDeckBpm(deck: DeckId, bpm: number) {
    if (!this.channels) return;
    const ch = this.channels[deck];
    ch.bpm = bpm;
    if (ch.audioEl && ch.currentTrack && ch.currentTrack.bpm > 0) {
      this.applyKeyLock(ch.audioEl, ch.keyLock);
      ch.audioEl.playbackRate = Math.max(0.5, Math.min(2.0, bpm / ch.currentTrack.bpm));
    }
    if (ch.isPlaying && !ch.currentTrack?.objectUrl) {
      this.restartSynthLoop(deck);
    }
  }

  public seekDeck(deck: DeckId, timeSec: number) {
    if (!this.channels) return;
    const ch = this.channels[deck];
    if (ch.audioEl && ch.currentTrack?.objectUrl) {
      ch.audioEl.currentTime = Math.max(0, Math.min(ch.currentTrack.durationSec, timeSec));
    }
  }

  public startDeck(deck: DeckId, track: Track, bpm: number, startAtSec = 0) {
    this.ensureContext();
    const ch = this.channels![deck];
    if (ch.currentTrack?.id !== track.id) {
      this.loadTrack(deck, track);
    }
    ch.bpm = bpm;
    ch.isPlaying = true;

    if (track.objectUrl && ch.audioEl) {
      this.applyKeyLock(ch.audioEl, ch.keyLock);
      ch.audioEl.currentTime = startAtSec;
      ch.audioEl.playbackRate = Math.max(0.5, Math.min(2.0, bpm / track.bpm));
      ch.audioEl.play().catch(() => {});
    } else {
      this.restartSynthLoop(deck);
    }
  }

  public stopDeckPlayback(deck: DeckId) {
    if (!this.channels) return;
    const ch = this.channels[deck];
    ch.isPlaying = false;
    if (ch.stepTimer !== null) {
      window.clearInterval(ch.stepTimer);
      ch.stepTimer = null;
    }
    if (ch.audioEl) {
      ch.audioEl.pause();
    }
  }

  private restartSynthLoop(deck: DeckId) {
    if (!this.channels || !this.ctx) return;
    const ch = this.channels[deck];
    if (ch.stepTimer !== null) {
      window.clearInterval(ch.stepTimer);
      ch.stepTimer = null;
    }
    const sixteenthMs = (60 / Math.max(60, Math.min(180, ch.bpm)) / 4) * 1000;
    this.triggerGrooveStep(deck);
    ch.stepTimer = window.setInterval(() => {
      if (ch.isPlaying) {
        this.triggerGrooveStep(deck);
      }
    }, sixteenthMs);
  }

  private triggerGrooveStep(deck: DeckId) {
    if (!this.ctx || !this.channels) return;
    const ch = this.channels[deck];
    const track = ch.currentTrack;
    if (!track) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const step = ch.stepIndex % 16;
    ch.stepIndex += 1;

    if (step % 4 === 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      g.gain.setValueAtTime(0.48, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(ch.gainNode);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    if (step % 4 === 2) {
      this.triggerHiHat(ch.gainNode, now, 0.14);
    } else if (track.grooveStyle === 'latin-electro' && step % 2 === 1) {
      this.triggerHiHat(ch.gainNode, now, 0.06);
    }

    if (step === 4 || step === 12) {
      this.triggerClap(ch.gainNode, now);
    }

    const bassSteps =
      track.grooveStyle === 'nu-disco'
        ? [0, 3, 6, 8, 11, 14]
        : track.grooveStyle === 'latin-electro'
          ? [0, 3, 4, 7, 10, 12]
          : [0, 2, 6, 8, 10, 14];

    if (bassSteps.includes(step)) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = track.grooveStyle === 'nu-disco' ? 'sawtooth' : 'triangle';
      const semitoneOffset = step === 6 || step === 10 ? 1.189 : step === 14 ? 1.498 : 1;
      osc.frequency.setValueAtTime(track.rootNoteHz * semitoneOffset, now);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.16);

      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(lp);
      lp.connect(g);
      g.connect(ch.gainNode);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    if (step === 0 || step === 10) {
      const ratios = [2, 2.378, 2.996];
      ratios.forEach((r) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(track.rootNoteHz * r, now);
        g.gain.setValueAtTime(0.07, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(ch.gainNode);
        osc.start(now);
        osc.stop(now + 0.3);
      });
    }
  }

  private triggerHiHat(dest: AudioNode, time: number, level: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const bufferSize = Math.floor(ctx.sampleRate * 0.05);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;

    const g = ctx.createGain();
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    noise.connect(hp);
    hp.connect(g);
    g.connect(dest);
    noise.start(time);
  }

  private triggerClap(dest: AudioNode, time: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const bufferSize = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.03));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    bp.Q.value = 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    noise.connect(bp);
    bp.connect(g);
    g.connect(dest);
    noise.start(time);
  }

  public releaseHoldPad(pad: HoldablePadId): void {
    const active = this.activeHoldVoices[pad];
    if (!active) return;
    const heldMs = performance.now() - active.startedAtMs;
    const isQuickTap = heldMs < 260;
    delete this.activeHoldVoices[pad];
    active.release(isQuickTap);
  }

  public async triggerPad(
    pad: PadId,
    options?: { durationScale?: PadDurationScale; hold?: boolean }
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        // Continue best-effort if browser blocks resume
      }
    }

    const dryBus = this.padDryBus!;
    const reverbSend = this.padReverbSend!;
    const echoSend = this.padEchoSend!;
    const noiseBuffer = this.stereoNoiseBuffer ?? this.createStereoNoiseBuffer(ctx, 9.0);
    const scale = options?.durationScale ?? 1;
    const isHoldCapable = Boolean(options?.hold);
    const now = ctx.currentTime + 0.015;

    if (pad === 'riser') {
      // PAD 1: RISER (Adjustable duration 1x/1.5x/2x + press-and-hold extension up to 12s)
      if (this.activeHoldVoices.riser) {
        this.activeHoldVoices.riser.stopImmediately();
        delete this.activeHoldVoices.riser;
      }

      const tapDur = 3.6 * scale;
      const holdMaxDur = Math.max(tapDur + 3.2, 11.5);
      const effectiveDur = isHoldCapable ? holdMaxDur : tapDur;
      const peakTime = now + effectiveDur - 0.16;
      const endTime = now + effectiveDur;

      // Layer A: Rising filtered stereo air/noise
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(190, now);
      hp.frequency.exponentialRampToValueAtTime(560, peakTime);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(240, now);
      bp.frequency.exponentialRampToValueAtTime(6600, peakTime);
      bp.Q.setValueAtTime(1.6, now);
      bp.Q.linearRampToValueAtTime(4.8, peakTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.048, now + 0.42);
      noiseGain.gain.exponentialRampToValueAtTime(0.28, peakTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

      noise.connect(hp);
      hp.connect(bp);
      bp.connect(noiseGain);

      // Layer B: Dual detuned warm rising synth tone + accelerating shimmer LFO
      const toneMix = ctx.createGain();
      toneMix.gain.setValueAtTime(0.0001, now);
      toneMix.gain.linearRampToValueAtTime(0.026, now + 0.45);
      toneMix.gain.exponentialRampToValueAtTime(0.15, peakTime);
      toneMix.gain.exponentialRampToValueAtTime(0.0001, endTime);

      const tremoloGain = ctx.createGain();
      tremoloGain.gain.setValueAtTime(1.0, now);

      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.setValueAtTime(420, now);
      toneFilter.frequency.exponentialRampToValueAtTime(4800, peakTime);
      toneFilter.Q.setValueAtTime(2.0, now);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(2.4, now);
      lfo.frequency.exponentialRampToValueAtTime(10.5, peakTime);
      lfoGain.gain.setValueAtTime(0.05, now);
      lfoGain.gain.linearRampToValueAtTime(0.2, peakTime);
      lfo.connect(lfoGain);
      lfoGain.connect(tremoloGain.gain);

      const riserOscs: OscillatorNode[] = [];
      const oscConfigs: { type: OscillatorType; detune: number; gain: number }[] = [
        { type: 'sawtooth', detune: -7, gain: 0.48 },
        { type: 'triangle', detune: 7, gain: 0.68 },
      ];
      oscConfigs.forEach(({ type, detune, gain }) => {
        const osc = ctx.createOscillator();
        const oscG = ctx.createGain();
        osc.type = type;
        osc.detune.value = detune;
        osc.frequency.setValueAtTime(146.83, now); // D3
        osc.frequency.exponentialRampToValueAtTime(587.33, peakTime); // D5
        oscG.gain.value = gain;
        osc.connect(oscG);
        oscG.connect(toneFilter);
        osc.start(now);
        osc.stop(endTime + 0.08);
        riserOscs.push(osc);
      });
      toneFilter.connect(tremoloGain);
      tremoloGain.connect(toneMix);

      const riserOut = ctx.createGain();
      riserOut.gain.setValueAtTime(0.82, now);
      noiseGain.connect(riserOut);
      toneMix.connect(riserOut);

      const riserRev = ctx.createGain();
      riserRev.gain.value = 0.68;
      const riserEcho = ctx.createGain();
      riserEcho.gain.value = 0.28;

      riserOut.connect(dryBus);
      riserOut.connect(riserRev);
      riserRev.connect(reverbSend);
      riserOut.connect(riserEcho);
      riserEcho.connect(echoSend);

      noise.start(now);
      noise.stop(endTime + 0.08);
      lfo.start(now);
      lfo.stop(endTime + 0.08);

      const rescheduleToDuration = (targetPeak: number, targetEnd: number) => {
        const t = ctx.currentTime + 0.008;
        if (targetEnd <= t + 0.05) return;
        this.holdAndAnchorParam(hp.frequency, t, 80);
        hp.frequency.exponentialRampToValueAtTime(560, targetPeak);
        this.holdAndAnchorParam(bp.frequency, t, 120);
        bp.frequency.exponentialRampToValueAtTime(6600, targetPeak);
        this.holdAndAnchorParam(bp.Q, t, 0.7);
        bp.Q.linearRampToValueAtTime(4.8, targetPeak);

        this.holdAndAnchorParam(noiseGain.gain, t, 0.0001);
        noiseGain.gain.exponentialRampToValueAtTime(0.28, targetPeak);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, targetEnd);

        this.holdAndAnchorParam(toneMix.gain, t, 0.0001);
        toneMix.gain.exponentialRampToValueAtTime(0.15, targetPeak);
        toneMix.gain.exponentialRampToValueAtTime(0.0001, targetEnd);

        this.holdAndAnchorParam(toneFilter.frequency, t, 200);
        toneFilter.frequency.exponentialRampToValueAtTime(4800, targetPeak);

        this.holdAndAnchorParam(lfo.frequency, t, 1.5);
        lfo.frequency.exponentialRampToValueAtTime(10.5, targetPeak);
        riserOscs.forEach((osc) => {
          this.holdAndAnchorParam(osc.frequency, t, 80);
          osc.frequency.exponentialRampToValueAtTime(587.33, targetPeak);
          try {
            osc.stop(targetEnd + 0.05);
          } catch {
            // already scheduled
          }
        });
        try {
          noise.stop(targetEnd + 0.05);
          lfo.stop(targetEnd + 0.05);
        } catch {
          // already scheduled
        }
      };

      const fadeOutNow = (fadeSec: number) => {
        const t = ctx.currentTime + 0.008;
        this.holdAndAnchorParam(riserOut.gain, t, 0.0001);
        riserOut.gain.exponentialRampToValueAtTime(0.0001, t + fadeSec);
        try {
          noise.stop(t + fadeSec + 0.04);
          lfo.stop(t + fadeSec + 0.04);
          riserOscs.forEach((o) => o.stop(t + fadeSec + 0.04));
        } catch {
          // ignore if already stopped
        }
      };

      if (isHoldCapable) {
        this.activeHoldVoices.riser = {
          startedAtMs: performance.now(),
          release: (isQuickTap) => {
            if (isQuickTap) {
              // Snap smoothly back to the configured 1x/1.5x/2x length for normal clicks
              const targetEnd = now + tapDur;
              rescheduleToDuration(targetEnd - 0.16, targetEnd);
            } else {
              // Released after holding: brief upward bloom into reverb/echo tail
              fadeOutNow(0.38);
            }
          },
          stopImmediately: () => fadeOutNow(0.06),
        };
      }
    } else if (pad === 'impact') {
      // PAD 2: IMPACT (Adjustable duration 1x/1.5x/2x + press-and-hold deep sub sustain)
      if (this.activeHoldVoices.impact) {
        this.activeHoldVoices.impact.stopImmediately();
        delete this.activeHoldVoices.impact;
      }

      const tapDur = 1.55 * scale;
      const holdMaxDur = Math.max(tapDur + 3.0, 8.0);
      const subEnd = now + (isHoldCapable ? holdMaxDur : tapDur);

      const impactMaster = ctx.createGain();
      impactMaster.gain.setValueAtTime(1.0, now);
      impactMaster.connect(dryBus);

      // Layer A: Core Sub-Bass Drop (135 Hz -> 50 Hz punch, gliding down to 29 Hz)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(135, now);
      subOsc.frequency.exponentialRampToValueAtTime(50, now + 0.075);
      subOsc.frequency.exponentialRampToValueAtTime(34, now + Math.min(1.4, tapDur));
      subOsc.frequency.exponentialRampToValueAtTime(29, subEnd);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.62, now + 0.008);
      if (isHoldCapable) {
        // Hold warm deep sub floor cleanly until release
        subGain.gain.exponentialRampToValueAtTime(0.36, now + 0.4);
        subGain.gain.exponentialRampToValueAtTime(0.24, subEnd - 0.45);
        subGain.gain.exponentialRampToValueAtTime(0.0001, subEnd);
      } else {
        subGain.gain.exponentialRampToValueAtTime(0.34, now + 0.35 * scale);
        subGain.gain.exponentialRampToValueAtTime(0.0001, subEnd);
      }

      subOsc.connect(subGain);
      subGain.connect(impactMaster);
      subOsc.start(now);
      subOsc.stop(subEnd + 0.08);

      // Layer B: Warm Low-Mid Punch
      const bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(205, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(60, now + 0.22 * Math.min(1.5, scale));

      const bodyLp = ctx.createBiquadFilter();
      bodyLp.type = 'lowpass';
      bodyLp.frequency.setValueAtTime(640, now);
      bodyLp.frequency.exponentialRampToValueAtTime(130, now + 0.3 * Math.min(1.5, scale));

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.0001, now);
      bodyGain.gain.linearRampToValueAtTime(0.26, now + 0.006);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36 * Math.min(1.6, scale));

      bodyOsc.connect(bodyLp);
      bodyLp.connect(bodyGain);
      bodyGain.connect(impactMaster);
      bodyOsc.start(now);
      bodyOsc.stop(now + 0.4 * Math.min(1.6, scale));

      // Layer C: Controlled Stereo Impact Transient feeding subtle stereo reverb tail
      const hitNoise = ctx.createBufferSource();
      hitNoise.buffer = noiseBuffer;
      hitNoise.loop = true;

      const hitLp = ctx.createBiquadFilter();
      hitLp.type = 'lowpass';
      hitLp.frequency.setValueAtTime(3200, now);
      hitLp.frequency.exponentialRampToValueAtTime(240, now + 0.42 * scale);
      hitLp.Q.value = 1.1;

      const hitGain = ctx.createGain();
      hitGain.gain.setValueAtTime(0.0001, now);
      hitGain.gain.linearRampToValueAtTime(0.24, now + 0.006);
      hitGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48 * scale);

      const hitRev = ctx.createGain();
      hitRev.gain.value = 0.88;

      hitNoise.connect(hitLp);
      hitLp.connect(hitGain);
      hitGain.connect(impactMaster);
      hitGain.connect(hitRev);
      hitRev.connect(reverbSend);

      hitNoise.start(now);
      hitNoise.stop(now + 0.52 * scale);

      const fadeOutImpact = (fadeSec: number) => {
        const t = ctx.currentTime + 0.008;
        this.holdAndAnchorParam(impactMaster.gain, t, 0.0001);
        impactMaster.gain.exponentialRampToValueAtTime(0.0001, t + fadeSec);
        try {
          subOsc.stop(t + fadeSec + 0.04);
        } catch {
          // ignore
        }
      };

      if (isHoldCapable) {
        this.activeHoldVoices.impact = {
          startedAtMs: performance.now(),
          release: (isQuickTap) => {
            if (isQuickTap) {
              const t = ctx.currentTime + 0.008;
              const targetEnd = now + tapDur;
              if (targetEnd > t + 0.08) {
                this.holdAndAnchorParam(subGain.gain, t, 0.0001);
                subGain.gain.exponentialRampToValueAtTime(0.0001, targetEnd);
                try {
                  subOsc.stop(targetEnd + 0.05);
                } catch {
                  // ignore
                }
              }
            } else {
              fadeOutImpact(0.52);
            }
          },
          stopImmediately: () => fadeOutImpact(0.06),
        };
      }
    } else if (pad === 'sweep') {
      // PAD 3: SWEEP (Adjustable duration 1x/1.5x/2x + press-and-hold stretched air descent)
      if (this.activeHoldVoices.sweep) {
        this.activeHoldVoices.sweep.stopImmediately();
        delete this.activeHoldVoices.sweep;
      }

      const tapDur = 2.25 * scale;
      const holdMaxDur = Math.max(tapDur + 3.5, 9.5);
      const effectiveDur = isHoldCapable ? holdMaxDur : tapDur;
      const endTime = now + effectiveDur;

      // Layer A: Primary descending stereo air sweep
      const sweepNoise = ctx.createBufferSource();
      sweepNoise.buffer = noiseBuffer;
      sweepNoise.loop = true;

      const sweepHp = ctx.createBiquadFilter();
      sweepHp.type = 'highpass';
      sweepHp.frequency.setValueAtTime(210, now);

      const sweepLp = ctx.createBiquadFilter();
      sweepLp.type = 'lowpass';
      sweepLp.frequency.setValueAtTime(9200, now);
      sweepLp.frequency.exponentialRampToValueAtTime(210, endTime - 0.1);
      sweepLp.Q.setValueAtTime(2.4, now);
      sweepLp.Q.linearRampToValueAtTime(1.0, endTime);

      const sweepGain = ctx.createGain();
      sweepGain.gain.setValueAtTime(0.0001, now);
      sweepGain.gain.linearRampToValueAtTime(0.3, now + 0.055);
      sweepGain.gain.exponentialRampToValueAtTime(0.11, now + effectiveDur * 0.55);
      sweepGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

      sweepNoise.connect(sweepHp);
      sweepHp.connect(sweepLp);
      sweepLp.connect(sweepGain);

      // Layer B: Silky resonant bandpass accent gliding down through the mids
      const airNoise = ctx.createBufferSource();
      airNoise.buffer = noiseBuffer;
      airNoise.loop = true;

      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(6000, now);
      airBp.frequency.exponentialRampToValueAtTime(320, endTime - 0.12);
      airBp.Q.value = 3.0;

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);
      airGain.gain.linearRampToValueAtTime(0.15, now + 0.045);
      airGain.gain.exponentialRampToValueAtTime(0.0001, endTime - 0.08);

      airNoise.connect(airBp);
      airBp.connect(airGain);

      const sweepOut = ctx.createGain();
      sweepOut.gain.setValueAtTime(0.84, now);
      sweepGain.connect(sweepOut);
      airGain.connect(sweepOut);

      const sweepRev = ctx.createGain();
      sweepRev.gain.value = 0.68;
      const sweepEcho = ctx.createGain();
      sweepEcho.gain.value = 0.72;

      sweepOut.connect(dryBus);
      sweepOut.connect(sweepRev);
      sweepRev.connect(reverbSend);
      sweepOut.connect(sweepEcho);
      sweepEcho.connect(echoSend);

      sweepNoise.start(now, 0.25);
      sweepNoise.stop(endTime + 0.08);
      airNoise.start(now, 1.1);
      airNoise.stop(endTime + 0.08);

      const fadeOutSweep = (fadeSec: number) => {
        const t = ctx.currentTime + 0.008;
        this.holdAndAnchorParam(sweepLp.frequency, t, 180);
        sweepLp.frequency.exponentialRampToValueAtTime(190, t + fadeSec);
        this.holdAndAnchorParam(sweepOut.gain, t, 0.0001);
        sweepOut.gain.exponentialRampToValueAtTime(0.0001, t + fadeSec);
        try {
          sweepNoise.stop(t + fadeSec + 0.04);
          airNoise.stop(t + fadeSec + 0.04);
        } catch {
          // ignore
        }
      };

      if (isHoldCapable) {
        this.activeHoldVoices.sweep = {
          startedAtMs: performance.now(),
          release: (isQuickTap) => {
            if (isQuickTap) {
              const t = ctx.currentTime + 0.008;
              const targetEnd = now + tapDur;
              if (targetEnd > t + 0.12) {
                this.holdAndAnchorParam(sweepLp.frequency, t, 190);
                sweepLp.frequency.exponentialRampToValueAtTime(210, targetEnd - 0.08);
                this.holdAndAnchorParam(airBp.frequency, t, 260);
                airBp.frequency.exponentialRampToValueAtTime(320, targetEnd - 0.1);
                this.holdAndAnchorParam(sweepGain.gain, t, 0.0001);
                sweepGain.gain.exponentialRampToValueAtTime(0.0001, targetEnd);
                this.holdAndAnchorParam(airGain.gain, t, 0.0001);
                airGain.gain.exponentialRampToValueAtTime(0.0001, targetEnd - 0.06);
                try {
                  sweepNoise.stop(targetEnd + 0.05);
                  airNoise.stop(targetEnd + 0.05);
                } catch {
                  // ignore
                }
              }
            } else {
              fadeOutSweep(0.55);
            }
          },
          stopImmediately: () => fadeOutSweep(0.06),
        };
      }
    } else if (pad === 'buildRoll') {
      // PAD 4: BUILD ROLL (~2.0s accelerating DJ snare/percussion roll with rising filter & gain)
      const hitTimes: number[] = [];
      let t = 0;
      const intervals = [
        0.22, 0.22, 0.22, 0.22,
        0.11, 0.11, 0.11, 0.11,
        0.055, 0.055, 0.055, 0.055, 0.055, 0.055, 0.055, 0.055,
        0.032, 0.032, 0.032, 0.032, 0.032, 0.032, 0.032, 0.032,
      ];
      for (const step of intervals) {
        hitTimes.push(t);
        t += step;
      }
      const totalDur = Math.max(0.1, t);

      hitTimes.forEach((offset, idx) => {
        const hitStart = now + offset;
        const progress = idx / Math.max(1, hitTimes.length - 1);
        const level = 0.14 + progress * 0.28;

        const bodyOsc = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        bodyOsc.type = 'triangle';
        const basePitch = 185 + progress * 125;
        bodyOsc.frequency.setValueAtTime(basePitch * 1.35, hitStart);
        bodyOsc.frequency.exponentialRampToValueAtTime(basePitch, hitStart + 0.055);
        bodyGain.gain.setValueAtTime(0.0001, hitStart);
        bodyGain.gain.linearRampToValueAtTime(level * 0.72, hitStart + 0.003);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, hitStart + 0.085);
        bodyOsc.connect(bodyGain);
        bodyGain.connect(dryBus);
        bodyOsc.start(hitStart);
        bodyOsc.stop(hitStart + 0.095);

        const snareNoise = ctx.createBufferSource();
        snareNoise.buffer = noiseBuffer;
        snareNoise.loop = true;
        const snareBp = ctx.createBiquadFilter();
        snareBp.type = 'bandpass';
        snareBp.frequency.setValueAtTime(1400 + progress * 2600, hitStart);
        snareBp.Q.value = 1.6;
        const snareGain = ctx.createGain();
        snareGain.gain.setValueAtTime(0.0001, hitStart);
        snareGain.gain.linearRampToValueAtTime(level * 0.65, hitStart + 0.003);
        snareGain.gain.exponentialRampToValueAtTime(0.0001, hitStart + 0.075);

        const revSend = ctx.createGain();
        revSend.gain.value = 0.35 + progress * 0.4;

        snareNoise.connect(snareBp);
        snareBp.connect(snareGain);
        snareGain.connect(dryBus);
        snareGain.connect(revSend);
        revSend.connect(reverbSend);

        snareNoise.start(hitStart, (idx * 0.17) % 3.5);
        snareNoise.stop(hitStart + 0.085);
      });

      const rollAir = ctx.createBufferSource();
      rollAir.buffer = noiseBuffer;
      rollAir.loop = true;
      const rollHp = ctx.createBiquadFilter();
      rollHp.type = 'bandpass';
      rollHp.frequency.setValueAtTime(600, now);
      rollHp.frequency.exponentialRampToValueAtTime(5200, now + totalDur);
      rollHp.Q.value = 2.4;
      const rollAirGain = ctx.createGain();
      rollAirGain.gain.setValueAtTime(0.0001, now);
      rollAirGain.gain.exponentialRampToValueAtTime(0.14, now + totalDur);
      rollAirGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur + 0.12);
      rollAir.connect(rollHp);
      rollHp.connect(rollAirGain);
      rollAirGain.connect(dryBus);
      rollAirGain.connect(reverbSend);
      rollAir.start(now);
      rollAir.stop(now + totalDur + 0.15);
    } else if (pad === 'echoShot') {
      // PAD 5: ECHO SHOT (Punchy dub/synth stab shot trailing into rhythmic stereo DJ echo)
      const shotOut = ctx.createGain();
      shotOut.gain.value = 0.78;

      const shotFilter = ctx.createBiquadFilter();
      shotFilter.type = 'lowpass';
      shotFilter.frequency.setValueAtTime(4800, now);
      shotFilter.frequency.exponentialRampToValueAtTime(620, now + 0.22);
      shotFilter.Q.value = 3.8;

      const chordFreqs = [293.66, 349.23, 440.0, 523.25]; // Dm7 dub stab
      chordFreqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.detune.value = (i - 1.5) * 6;
        osc.frequency.setValueAtTime(f * 1.03, now);
        osc.frequency.exponentialRampToValueAtTime(f, now + 0.035);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
        osc.connect(g);
        g.connect(shotFilter);
        osc.start(now);
        osc.stop(now + 0.27);
      });

      shotFilter.connect(shotOut);

      const shotRev = ctx.createGain();
      shotRev.gain.value = 0.55;
      const shotEcho = ctx.createGain();
      shotEcho.gain.value = 0.95;

      shotOut.connect(dryBus);
      shotOut.connect(shotRev);
      shotRev.connect(reverbSend);
      shotOut.connect(shotEcho);
      shotEcho.connect(echoSend);
    } else if (pad === 'infinityId') {
      // PAD 6: INFINITY ID (Warm, organic Rhodes/melodic-house Dmaj9 sonic signature + lush hall)
      const idBus = ctx.createGain();
      idBus.gain.value = 0.8;

      // Subtle warm sub-root cushion (D3) grounding the harmonic bloom
      const padRoot = ctx.createOscillator();
      padRoot.type = 'sine';
      padRoot.frequency.setValueAtTime(146.83, now);
      const padRootGain = ctx.createGain();
      padRootGain.gain.setValueAtTime(0.0001, now);
      padRootGain.gain.linearRampToValueAtTime(0.11, now + 0.14);
      padRootGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
      padRoot.connect(padRootGain);
      padRootGain.connect(idBus);
      padRoot.start(now);
      padRoot.stop(now + 1.95);

      // Expressive Rhodes-style strummed Dmaj9 voicing with warm filter envelopes
      const notes = [
        { freq: 293.66, offset: 0.0, level: 0.14 },    // D4
        { freq: 369.99, offset: 0.075, level: 0.13 },  // F#4
        { freq: 440.0, offset: 0.155, level: 0.14 },   // A4
        { freq: 554.37, offset: 0.24, level: 0.13 },   // C#5
        { freq: 659.25, offset: 0.33, level: 0.15 },   // E5
      ];

      notes.forEach(({ freq, offset, level }) => {
        const nStart = now + offset;
        const nEnd = nStart + 1.45;

        const bodyOsc = ctx.createOscillator();
        bodyOsc.type = 'sine';
        bodyOsc.frequency.setValueAtTime(freq, nStart);

        const tineOsc = ctx.createOscillator();
        tineOsc.type = 'triangle';
        tineOsc.frequency.setValueAtTime(freq * 2, nStart);
        tineOsc.detune.value = 3.5;

        const warmLp = ctx.createBiquadFilter();
        warmLp.type = 'lowpass';
        warmLp.frequency.setValueAtTime(900, nStart);
        warmLp.frequency.linearRampToValueAtTime(2400, nStart + 0.055);
        warmLp.frequency.exponentialRampToValueAtTime(820, nEnd);
        warmLp.Q.value = 0.85;

        const bodyGain = ctx.createGain();
        bodyGain.gain.setValueAtTime(0.0001, nStart);
        bodyGain.gain.linearRampToValueAtTime(level, nStart + 0.024);
        bodyGain.gain.exponentialRampToValueAtTime(level * 0.45, nStart + 0.42);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, nEnd);

        const tineGain = ctx.createGain();
        tineGain.gain.setValueAtTime(0.0001, nStart);
        tineGain.gain.linearRampToValueAtTime(level * 0.24, nStart + 0.012);
        tineGain.gain.exponentialRampToValueAtTime(0.0001, nStart + 0.38);

        bodyOsc.connect(bodyGain);
        tineOsc.connect(tineGain);
        bodyGain.connect(warmLp);
        tineGain.connect(warmLp);
        warmLp.connect(idBus);

        bodyOsc.start(nStart);
        bodyOsc.stop(nEnd + 0.05);
        tineOsc.start(nStart);
        tineOsc.stop(nStart + 0.42);
      });

      const idRev = ctx.createGain();
      idRev.gain.value = 0.92;
      const idEcho = ctx.createGain();
      idEcho.gain.value = 0.52;

      idBus.connect(dryBus);
      idBus.connect(idRev);
      idRev.connect(reverbSend);
      idBus.connect(idEcho);
      idEcho.connect(echoSend);
    } else if (pad === 'laserZap') {
      // PAD 7: LASER ZAP (Musical, smooth club accent with velvety filter sweep & stereo echo)
      const zapDur = 0.32;
      const zapEnd = now + zapDur;

      // Smooth sine + soft triangle harmonic pair (no harsh arcade sawtooth buzz)
      const oscMain = ctx.createOscillator();
      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(1760, now); // A6
      oscMain.frequency.exponentialRampToValueAtTime(440, now + 0.08);
      oscMain.frequency.exponentialRampToValueAtTime(110, zapEnd); // A2

      const oscHarm = ctx.createOscillator();
      oscHarm.type = 'triangle';
      oscHarm.frequency.setValueAtTime(2637, now); // E7 fifth shimmer
      oscHarm.frequency.exponentialRampToValueAtTime(220, zapEnd);

      const zapLp = ctx.createBiquadFilter();
      zapLp.type = 'lowpass';
      zapLp.frequency.setValueAtTime(4800, now);
      zapLp.frequency.exponentialRampToValueAtTime(340, zapEnd);
      zapLp.Q.value = 2.2;

      const mainGain = ctx.createGain();
      mainGain.gain.setValueAtTime(0.0001, now);
      mainGain.gain.linearRampToValueAtTime(0.34, now + 0.008);
      mainGain.gain.exponentialRampToValueAtTime(0.0001, zapEnd);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.0001, now);
      harmGain.gain.linearRampToValueAtTime(0.11, now + 0.006);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      // Tiny airy brush transient for organic booth snap
      const airSnap = ctx.createBufferSource();
      airSnap.buffer = noiseBuffer;
      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(3200, now);
      airBp.frequency.exponentialRampToValueAtTime(900, now + 0.06);
      airBp.Q.value = 1.6;
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);
      airGain.gain.linearRampToValueAtTime(0.08, now + 0.005);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      oscMain.connect(mainGain);
      oscHarm.connect(harmGain);
      mainGain.connect(zapLp);
      harmGain.connect(zapLp);
      airSnap.connect(airBp);
      airBp.connect(airGain);

      const zapOut = ctx.createGain();
      zapOut.gain.value = 0.88;
      zapLp.connect(zapOut);
      airGain.connect(zapOut);

      const zapEcho = ctx.createGain();
      zapEcho.gain.value = 0.62;
      const zapRev = ctx.createGain();
      zapRev.gain.value = 0.54;

      zapOut.connect(dryBus);
      zapOut.connect(zapEcho);
      zapEcho.connect(echoSend);
      zapOut.connect(zapRev);
      zapRev.connect(reverbSend);

      oscMain.start(now);
      oscMain.stop(zapEnd + 0.04);
      oscHarm.start(now);
      oscHarm.stop(now + 0.2);
      airSnap.start(now, 0.8);
      airSnap.stop(now + 0.08);
    } else if (pad === 'vinylBrake') {
      // PAD 8: VINYL BRAKE (Organic turntable platter slowdown using physical playbackRate inertia)
      const brakeDur = 1.28;
      const brakeEnd = now + brakeDur;
      const vinylBuf = this.vinylBrakeBuffer ?? this.createVinylBrakeBuffer(ctx, 2.6);

      const src = ctx.createBufferSource();
      src.buffer = vinylBuf;
      // Smooth Technics-style platter deceleration curve (both pitch & groove texture slow in lockstep)
      src.playbackRate.setValueAtTime(1.0, now);
      src.playbackRate.exponentialRampToValueAtTime(0.62, now + 0.34);
      src.playbackRate.exponentialRampToValueAtTime(0.24, now + 0.82);
      src.playbackRate.exponentialRampToValueAtTime(0.045, brakeEnd);

      // Gentle warm lowpass closing naturally as the stylus loses velocity
      const brakeLp = ctx.createBiquadFilter();
      brakeLp.type = 'lowpass';
      brakeLp.frequency.setValueAtTime(4200, now);
      brakeLp.frequency.exponentialRampToValueAtTime(1100, now + 0.6);
      brakeLp.frequency.exponentialRampToValueAtTime(210, brakeEnd);
      brakeLp.Q.value = 0.9;

      const brakeOut = ctx.createGain();
      brakeOut.gain.setValueAtTime(0.0001, now);
      brakeOut.gain.linearRampToValueAtTime(0.62, now + 0.02);
      brakeOut.gain.setValueAtTime(0.56, now + 0.68);
      brakeOut.gain.exponentialRampToValueAtTime(0.0001, brakeEnd);

      src.connect(brakeLp);
      brakeLp.connect(brakeOut);

      const brakeRev = ctx.createGain();
      brakeRev.gain.value = 0.42;

      brakeOut.connect(dryBus);
      brakeOut.connect(brakeRev);
      brakeRev.connect(reverbSend);

      src.start(now);
      src.stop(brakeEnd + 0.06);
    } else if (pad === 'bassDrop') {
      // PAD 9: BASS DROP (Deep, clean, sustained low-end drop with crisp body & controlled decay)
      const dropDur = 1.85;
      const dropEnd = now + dropDur;

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(96, now);
      sub.frequency.exponentialRampToValueAtTime(44, now + 0.24);
      sub.frequency.exponentialRampToValueAtTime(31, dropEnd);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.64, now + 0.01);
      subGain.gain.setValueAtTime(0.54, now + 0.28);
      subGain.gain.exponentialRampToValueAtTime(0.0001, dropEnd);

      sub.connect(subGain);
      subGain.connect(dryBus);
      sub.start(now);
      sub.stop(dropEnd + 0.04);

      const harmonic = ctx.createOscillator();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(192, now);
      harmonic.frequency.exponentialRampToValueAtTime(88, now + 0.24);
      harmonic.frequency.exponentialRampToValueAtTime(62, dropEnd);

      const harmLp = ctx.createBiquadFilter();
      harmLp.type = 'lowpass';
      harmLp.frequency.setValueAtTime(360, now);
      harmLp.frequency.exponentialRampToValueAtTime(120, dropEnd);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.0001, now);
      harmGain.gain.linearRampToValueAtTime(0.22, now + 0.008);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

      harmonic.connect(harmLp);
      harmLp.connect(harmGain);
      harmGain.connect(dryBus);
      harmonic.start(now);
      harmonic.stop(now + 1.15);

      const punch = ctx.createOscillator();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(240, now);
      punch.frequency.exponentialRampToValueAtTime(58, now + 0.065);
      const punchGain = ctx.createGain();
      punchGain.gain.setValueAtTime(0.0001, now);
      punchGain.gain.linearRampToValueAtTime(0.32, now + 0.004);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      punch.connect(punchGain);
      punchGain.connect(dryBus);
      punch.start(now);
      punch.stop(now + 0.095);
    } else if (pad === 'voiceEcho') {
      // PAD 10: INFINITY DJ (VOZ ECO) — pure voice only, zero pre-sound/noise, clean tail echo
      await this.triggerVoiceEchoPad(ctx, dryBus, reverbSend, echoSend);
    }
  }

  private async loadVoiceEchoBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
    if (this.voiceEchoBuffer) return this.voiceEchoBuffer;
    if (this.voiceEchoLookupDone) return null;
    this.voiceEchoLookupDone = true;

    const candidateUrls = [
      './sounds/infinity-dj-voice-echo.mp3',
      '/sounds/infinity-dj-voice-echo.mp3',
    ];

    for (const url of candidateUrls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const contentType = res.headers.get('content-type') || '';
        // Ignore SPA HTML fallback pages returned for missing static files
        if (contentType.includes('text/html')) continue;
        const arr = await res.arrayBuffer();
        if (arr.byteLength < 512) continue;
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        this.voiceEchoBuffer = decoded;
        return decoded;
      } catch {
        // Try next URL or fall back to clean Web Speech API
      }
    }
    return null;
  }

  private selectFemaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    if (!voices || voices.length === 0) return null;
    const femaleKeywords = [
      'samantha',
      'ava',
      'aria',
      'jenny',
      'allison',
      'victoria',
      'karen',
      'moira',
      'tessa',
      'susan',
      'sara',
      'monica',
      'paulina',
      'helena',
      'sabina',
      'laura',
      'lucia',
      'elena',
      'paloma',
      'sofia',
      'female',
      'google us english',
      'google uk english female',
      'google español',
    ];

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      const name = v.name.toLowerCase();
      const lang = v.lang.toLowerCase();
      let score = 0;
      if (femaleKeywords.some((k) => name.includes(k))) score += 55;
      if (lang.startsWith('en') || lang.startsWith('es')) score += 16;
      if (
        name.includes('natural') ||
        name.includes('neural') ||
        name.includes('enhanced') ||
        name.includes('premium') ||
        name.includes('online') ||
        name.includes('google')
      ) {
        score += 22;
      }
      // Penalize harsh/robotic or male voices
      if (
        name.includes('espeak') ||
        name.includes('compact') ||
        name.includes('robot') ||
        name.includes('fred') ||
        name.includes('zarvox') ||
        name.includes('trinoids')
      ) {
        score -= 80;
      }
      if (
        name.includes('male') ||
        name.includes('david') ||
        name.includes('jorge') ||
        name.includes('alex') ||
        name.includes('daniel') ||
        name.includes('mark')
      ) {
        score -= 45;
      }
      return score;
    };

    return [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? null;
  }

  private clearVoiceEchoTimers() {
    this.voiceEchoTimers.forEach((id) => window.clearTimeout(id));
    this.voiceEchoTimers = [];
  }

  private async triggerVoiceEchoPad(
    ctx: AudioContext,
    dryBus: GainNode,
    reverbSend: GainNode,
    echoSend: GainNode
  ): Promise<void> {
    this.clearVoiceEchoTimers();
    const buffer = await this.loadVoiceEchoBuffer(ctx);
    const now = ctx.currentTime + 0.01;

    if (buffer) {
      // Priority 1: Local MP3 vocal drop — pure clean voice + smooth echo/reverb bloom at end
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 90;

      const vocalGain = ctx.createGain();
      vocalGain.gain.setValueAtTime(0.88, now);

      // Keep the vocal crisp upfront and gently bloom reverb/echo toward the tail
      const tailStart = now + Math.max(0.15, buffer.duration * 0.42);
      const vRev = ctx.createGain();
      vRev.gain.setValueAtTime(0.24, now);
      vRev.gain.linearRampToValueAtTime(0.68, tailStart);

      const vEcho = ctx.createGain();
      vEcho.gain.setValueAtTime(0.08, now);
      vEcho.gain.linearRampToValueAtTime(0.62, tailStart);

      src.connect(hp);
      hp.connect(vocalGain);
      vocalGain.connect(dryBus);
      vocalGain.connect(vRev);
      vRev.connect(reverbSend);
      vocalGain.connect(vEcho);
      vEcho.connect(echoSend);

      src.start(now);
      return;
    }

    // Priority 2: Pure browser Web Speech API — ZERO pre-sounds, ZERO synth tones or noise.
    // Speaks "Infinity DJ" with a natural female voice, then adds clean fading tail echoes on completion.
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        synth.cancel();

        const voices = synth.getVoices();
        const femaleVoice = this.selectFemaleVoice(voices);
        const masterScale = Math.max(0.2, this.masterVolumeValue / 100);

        const primary = new SpeechSynthesisUtterance('Infinity DJ');
        if (femaleVoice) primary.voice = femaleVoice;
        primary.lang = femaleVoice?.lang || 'en-US';
        primary.pitch = 1.0; // Natural human timbre (avoid robotic pitch shift)
        primary.rate = 0.98;
        primary.volume = Math.min(1, masterScale * 0.94);

        // Clean fading vocal echo tail triggered ONLY after the main phrase ends
        primary.onend = () => {
          const t1 = window.setTimeout(() => {
            try {
              const tail1 = new SpeechSynthesisUtterance('Infinity DJ');
              if (femaleVoice) tail1.voice = femaleVoice;
              tail1.lang = femaleVoice?.lang || 'en-US';
              tail1.pitch = 1.0;
              tail1.rate = 0.97;
              tail1.volume = Math.min(0.4, masterScale * 0.3);

              tail1.onend = () => {
                const t2 = window.setTimeout(() => {
                  try {
                    const tail2 = new SpeechSynthesisUtterance('DJ');
                    if (femaleVoice) tail2.voice = femaleVoice;
                    tail2.lang = femaleVoice?.lang || 'en-US';
                    tail2.pitch = 1.0;
                    tail2.rate = 0.95;
                    tail2.volume = Math.min(0.2, masterScale * 0.14);
                    synth.speak(tail2);
                  } catch {
                    // Ignore speech synthesis tail errors
                  }
                }, 90);
                this.voiceEchoTimers.push(t2);
              };

              synth.speak(tail1);
            } catch {
              // Ignore speech synthesis tail errors
            }
          }, 85);
          this.voiceEchoTimers.push(t1);
        };

        synth.speak(primary);
      } catch {
        // Silent fail rather than emitting robotic synthetic tones
      }
    }
  }

  public isAudioRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public getDeckSpectrum(deck: DeckId, barCount = 16): number[] {
    if (!this.channels || !this.ctx || this.ctx.state !== 'running') {
      return Array.from({ length: barCount }, () => 0);
    }
    const ch = this.channels[deck];
    if (!ch.isPlaying) {
      return Array.from({ length: barCount }, () => 0);
    }

    ch.analyser.getByteFrequencyData(ch.freqBuffer);
    const binCount = ch.freqBuffer.length; // 128 bins (0..Nyquist ~22kHz)
    const maxUsefulBin = Math.min(binCount - 1, 96); // ~16.5 kHz upper focus
    const bars: number[] = new Array(barCount);

    // Logarithmically spaced frequency bands across bass, mids, and highs
    for (let i = 0; i < barCount; i++) {
      const startRatio = Math.pow(i / barCount, 1.55);
      const endRatio = Math.pow((i + 1) / barCount, 1.55);
      const startBin = Math.min(maxUsefulBin, Math.floor(1 + startRatio * (maxUsefulBin - 1)));
      const endBin = Math.min(
        maxUsefulBin,
        Math.max(startBin + 1, Math.ceil(1 + endRatio * (maxUsefulBin - 1)))
      );

      let sum = 0;
      let peak = 0;
      let count = 0;
      for (let b = startBin; b <= endBin; b++) {
        const val = ch.freqBuffer[b] || 0;
        sum += val;
        if (val > peak) peak = val;
        count++;
      }

      const avg = count > 0 ? sum / count : 0;
      // Blend average + peak for responsive club-style meter dynamics
      const blended = avg * 0.55 + peak * 0.45;
      // Subtle treble lift so high frequencies remain visually legible alongside kick energy
      const tilt = 0.92 + (i / Math.max(1, barCount - 1)) * 0.28;
      const normalized = Math.min(100, Math.max(0, Math.round((blended / 255) * 100 * tilt)));
      bars[i] = normalized;
    }

    return bars;
  }

  /**
   * Returns a logarithmically-mapped frequency column (low -> high, 0..1)
   * plus normalized Graves / Medios / Agudos energies (0..100) for the live spectrogram.
   */
  public getDeckSpectrogramData(
    deck: DeckId,
    rows = 48
  ): {
    bins: Float32Array;
    bands: { low: number; mid: number; high: number };
    active: boolean;
  } {
    const bins = new Float32Array(rows);
    if (!this.channels || !this.ctx || this.ctx.state !== 'running') {
      return { bins, bands: { low: 0, mid: 0, high: 0 }, active: false };
    }
    const ch = this.channels[deck];
    if (!ch.isPlaying) {
      return { bins, bands: { low: 0, mid: 0, high: 0 }, active: false };
    }

    ch.analyser.getByteFrequencyData(ch.freqBuffer);
    const binCount = ch.freqBuffer.length; // 128 bins (0..~22kHz)
    const maxUsefulBin = Math.min(binCount - 1, 98); // up to ~17kHz

    let lowSum = 0;
    let lowCount = 0;
    let midSum = 0;
    let midCount = 0;
    let highSum = 0;
    let highCount = 0;

    for (let r = 0; r < rows; r++) {
      // Logarithmic mapping from ~45Hz (r=0) to ~17kHz (r=rows-1)
      const norm = r / Math.max(1, rows - 1);
      const exactBin = 1 + Math.pow(norm, 1.85) * (maxUsefulBin - 1);
      const idx0 = Math.min(maxUsefulBin, Math.floor(exactBin));
      const idx1 = Math.min(maxUsefulBin, idx0 + 1);
      const frac = exactBin - idx0;

      const raw0 = ch.freqBuffer[idx0] || 0;
      const raw1 = ch.freqBuffer[idx1] || 0;
      const interpolated = raw0 + (raw1 - raw0) * frac;

      // Subtle perceptual high-frequency boost so hi-hats & harmonics stay vibrant
      const trebleLift = 0.9 + norm * 0.36;
      const val = Math.min(1, Math.max(0, (interpolated / 255) * trebleLift));
      bins[r] = val;

      if (norm < 0.34) {
        lowSum += val;
        lowCount++;
      } else if (norm < 0.68) {
        midSum += val;
        midCount++;
      } else {
        highSum += val;
        highCount++;
      }
    }

    return {
      bins,
      bands: {
        low: lowCount > 0 ? Math.round((lowSum / lowCount) * 100) : 0,
        mid: midCount > 0 ? Math.round((midSum / midCount) * 100) : 0,
        high: highCount > 0 ? Math.round((highSum / highCount) * 100) : 0,
      },
      active: true,
    };
  }

  public getMasterMeterLevel(): { db: number; segments: number } {
    if (!this.analyser || !this.meterBuffer) {
      return { db: -4.2, segments: 6 };
    }
    this.analyser.getByteTimeDomainData(this.meterBuffer);
    let sumSq = 0;
    for (let i = 0; i < this.meterBuffer.length; i++) {
      const v = (this.meterBuffer[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.meterBuffer.length);
    if (rms < 0.002) {
      return { db: -32, segments: 1 };
    }
    const db = Math.max(-32, Math.min(0, 20 * Math.log10(rms) + 6));
    const segments = Math.max(1, Math.min(8, Math.round(((db + 32) / 32) * 8)));
    return { db: Number(db.toFixed(1)), segments };
  }

  public async analyzeLocalAudioFile(file: File, index: number): Promise<Track> {
    const objectUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    const parts = cleanName.split(' - ');
    const artist = parts.length > 1 ? parts[0].trim() : 'Archivo local';
    const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : cleanName;

    let durationSec = 210;
    let waveform = [
      0.4, 0.65, 0.8, 0.55, 0.9, 0.72, 0.85, 0.6, 0.78, 0.5, 0.88, 0.76, 0.58, 0.92,
      0.66, 0.82, 0.6, 0.86, 0.7, 0.48, 0.72, 0.84, 0.54, 0.62, 0.36,
    ];
    let estimatedBpm = 124;
    let autoMarkers: WaveformMarker[] = [];

    try {
      const ctx = this.ensureContext();
      const buffer = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buffer.slice(0));
      durationSec = Math.max(10, Math.round(decoded.duration));

      const raw = decoded.getChannelData(0);
      const bars = 25;
      const step = Math.max(1, Math.floor(raw.length / bars));
      const peaks: number[] = [];
      let maxPeak = 0.01;
      for (let i = 0; i < bars; i++) {
        let sum = 0;
        const start = i * step;
        const sampleCount = Math.min(step, 2000);
        for (let j = 0; j < sampleCount; j++) {
          const sample = Math.abs(raw[start + j] || 0);
          if (sample > sum) sum = sample;
        }
        peaks.push(sum);
        if (sum > maxPeak) maxPeak = sum;
      }
      waveform = peaks.map((p) => Number(Math.max(0.25, Math.min(1, p / maxPeak)).toFixed(2)));
      estimatedBpm = 118 + ((Math.round(durationSec) + index * 3) % 11);
      autoMarkers = detectMarkersFromAudioBuffer(decoded);
    } catch {
      // Fallback if codec decoding fails
    }

    return {
      id: `local-${Date.now()}-${index}`,
      title,
      artist,
      genre: 'MP3 Local',
      bpm: estimatedBpm,
      bpmConfidence: 'estimated',
      durationSec,
      waveform,
      rootNoteHz: 110,
      grooveStyle: 'house',
      objectUrl,
      isLocalFile: true,
      autoMarkers,
    };
  }
}

export const djAudioEngine = new DjAudioEngine();
