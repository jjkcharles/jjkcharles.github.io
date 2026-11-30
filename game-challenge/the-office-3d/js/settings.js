/**
 * Player settings (pause menu). Persisted in localStorage when available —
 * every access is wrapped because private windows / blocked storage throw.
 */

const KEY = 'office3d.settings.v1';

export const settings = {
  sensitivity: 1.0,     // multiplier on mouse look
  invertY: false,
  volume: 0.8,          // master 0..1
  voice: true,          // narrator speech
  quality: 'auto',      // 'auto' | 'high' | 'low'
};

try {
  const raw = localStorage.getItem(KEY);
  if (raw) Object.assign(settings, JSON.parse(raw));
} catch (e) { /* storage unavailable — defaults are fine */ }

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
}
