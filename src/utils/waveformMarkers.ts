import { Track, WaveformMarker } from '../types/dj';

/**
 * Detects approximate energy drops and strong level shifts directly from a decoded AudioBuffer.
 * Designed to be lightweight and non-blocking for both single tracks and long pre-mixed DJ sets.
 */
export function detectMarkersFromAudioBuffer(buffer: AudioBuffer): WaveformMarker[] {
  const duration = buffer.duration;
  if (!Number.isFinite(duration) || duration < 30) return [];

  const channel = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  // Use 2-second analysis windows (or slightly wider for very long sets > 30 min)
  const windowSec = duration > 1800 ? 4 : 2;
  const windowSamples = Math.max(1, Math.floor(sampleRate * windowSec));
  const totalWindows = Math.floor(channel.length / windowSamples);
  if (totalWindows < 8) return [];

  const energies: number[] = [];
  let sumEnergy = 0;

  // Subsample stride inside each window to keep analysis instantaneous even on 1-hour mixes
  const stride = Math.max(1, Math.floor(windowSamples / 2000));
  for (let w = 0; w < totalWindows; w++) {
    const start = w * windowSamples;
    const end = Math.min(channel.length, start + windowSamples);
    let sq = 0;
    let count = 0;
    for (let i = start; i < end; i += stride) {
      const s = channel[i];
      sq += s * s;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sq / count) : 0;
    energies.push(rms);
    sumEnergy += rms;
  }

  const avgEnergy = sumEnergy / energies.length || 0.01;
  const candidates: { timeSec: number; score: number; reason: 'caída de energía' | 'cambio de nivel' }[] = [];

  for (let w = 2; w < energies.length - 2; w++) {
    const prev = (energies[w - 2] + energies[w - 1]) / 2;
    const curr = energies[w];
    const next = (energies[w + 1] + energies[w + 2]) / 2;

    const dropRatio = prev > 0.005 ? (prev - curr) / prev : 0;
    const jumpDelta = Math.abs(next - prev) / avgEnergy;

    // Local energy trough (breakdown / mix transition valley)
    if (curr < prev * 0.72 && curr < next * 0.85 && dropRatio > 0.28) {
      candidates.push({
        timeSec: Math.round((w + 0.5) * windowSec),
        score: dropRatio * 1.4,
        reason: 'caída de energía',
      });
    } else if (jumpDelta > 0.42) {
      // Strong level shift between sections/tracks
      candidates.push({
        timeSec: Math.round((w + 0.5) * windowSec),
        score: jumpDelta,
        reason: 'cambio de nivel',
      });
    }
  }

  return selectSpacedMarkers(candidates, duration);
}

/**
 * Derives approximate estimated markers from a track's normalized waveform array
 * so preloaded tracks also expose realistic energy-drop and level-shift markers.
 */
export function detectMarkersFromWaveform(track: Track): WaveformMarker[] {
  if (track.autoMarkers && track.autoMarkers.length > 0) {
    return track.autoMarkers;
  }
  const wf = track.waveform;
  if (!wf || wf.length < 6 || track.durationSec < 20) return [];

  const candidates: { timeSec: number; score: number; reason: 'caída de energía' | 'cambio de nivel' }[] = [];

  for (let i = 2; i < wf.length - 2; i++) {
    const prev = (wf[i - 2] + wf[i - 1]) / 2;
    const curr = wf[i];
    const next = (wf[i + 1] + wf[i + 2]) / 2;
    const timeSec = Math.round(((i + 0.5) / wf.length) * track.durationSec);

    if (curr < prev - 0.14 && curr < next - 0.1) {
      candidates.push({
        timeSec,
        score: (prev - curr) + (next - curr),
        reason: 'caída de energía',
      });
    } else if (Math.abs(next - prev) > 0.22) {
      candidates.push({
        timeSec,
        score: Math.abs(next - prev),
        reason: 'cambio de nivel',
      });
    }
  }

  return selectSpacedMarkers(candidates, track.durationSec);
}

function selectSpacedMarkers(
  candidates: { timeSec: number; score: number; reason: 'caída de energía' | 'cambio de nivel' }[],
  durationSec: number
): WaveformMarker[] {
  const minMargin = Math.max(12, durationSec * 0.08);
  const maxTime = durationSec - minMargin;
  // Minimum spacing scales gently with track/set length (capped to keep waveform uncluttered)
  const minGapSec = Math.max(22, durationSec / 7);
  const maxMarkers = durationSec > 900 ? 6 : 3;

  const sorted = [...candidates]
    .filter((c) => c.timeSec >= minMargin && c.timeSec <= maxTime)
    .sort((a, b) => b.score - a.score);

  const picked: typeof sorted = [];
  for (const cand of sorted) {
    if (picked.length >= maxMarkers) break;
    if (picked.every((p) => Math.abs(p.timeSec - cand.timeSec) >= minGapSec)) {
      picked.push(cand);
    }
  }

  // Ensure at least 2 helpful estimated change markers for normal tracks if envelope was very flat
  if (picked.length === 0 && durationSec >= 60) {
    picked.push(
      { timeSec: Math.round(durationSec * 0.34), score: 0.5, reason: 'caída de energía' },
      { timeSec: Math.round(durationSec * 0.68), score: 0.5, reason: 'cambio de nivel' }
    );
  }

  return picked
    .sort((a, b) => a.timeSec - b.timeSec)
    .map((item, idx) => ({
      id: `auto-m-${idx}-${item.timeSec}`,
      timeSec: item.timeSec,
      source: 'auto',
      label: 'Posible cambio',
      reason: item.reason,
    }));
}
