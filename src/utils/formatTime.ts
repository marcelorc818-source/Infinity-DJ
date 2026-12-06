export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRemaining(currentSec: number, durationSec: number): string {
  const remaining = Math.max(0, Math.floor(durationSec - currentSec));
  return `-${formatTime(remaining)}`;
}
