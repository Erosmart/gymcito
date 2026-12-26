import { useSyncExternalStore } from 'react';

/**
 * Descanso entre series. Vive fuera de los componentes: sigue contando (y suena) aunque cambies de
 * pestaña, y se recupera si se recarga la app.
 */
interface RestState {
  remainingSec: number;
  totalSec: number;
  status: 'idle' | 'running' | 'done';
}

const KEY = 'gymcito_rest_v1';
const IDLE: RestState = { remainingSec: 0, totalSec: 0, status: 'idle' };

let state: RestState = IDLE;
let endTime = 0;
let interval: number | undefined;
const listeners = new Set<() => void>();

function set(next: RestState) {
  state = next;
  listeners.forEach((l) => l());
}

function persist() {
  try {
    if (state.status === 'running') {
      localStorage.setItem(KEY, JSON.stringify({ endTime, totalSec: state.totalSec }));
    } else localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

let audio: AudioContext | undefined;
/** iOS solo deja sonar si el audio se habilitó dentro de un toque: se llama al arrancar. */
function unlockAudio() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state !== 'running') void audio.resume().catch(() => undefined);
  } catch {
    // ignore
  }
}

function playDoneBeep() {
  try {
    if (audio && audio.state === 'running') {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const now = audio.currentTime;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1100, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start();
      osc.stop(now + 0.36);
    }
    navigator.vibrate?.([120, 80, 120]);
  } catch {
    // ignore
  }
}

function tick() {
  const left = Math.ceil((endTime - Date.now()) / 1000);
  if (left <= 0) {
    window.clearInterval(interval);
    set({ ...state, remainingSec: 0, status: 'done' });
    persist();
    playDoneBeep();
  } else if (left !== state.remainingSec) set({ ...state, remainingSec: left });
}

function run(remainingSec: number, totalSec: number) {
  endTime = Date.now() + remainingSec * 1000;
  window.clearInterval(interval);
  interval = window.setInterval(tick, 250);
  set({ remainingSec, totalSec, status: 'running' });
  persist();
}

const start = (seconds: number) => {
  unlockAudio();
  const sec = Math.max(15, seconds);
  run(sec, sec);
};
const adjust = (deltaSec: number) => {
  // Con el descanso ya cumplido no hay nada que restar.
  if (deltaSec < 0 && state.status !== 'running') return;
  unlockAudio();
  const next = Math.max(5, state.remainingSec + deltaSec);
  run(next, Math.max(state.totalSec, next));
};
const stop = () => {
  window.clearInterval(interval);
  if (state !== IDLE) set(IDLE);
  persist();
};

// Recarga en medio de un descanso.
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
    endTime?: number;
    totalSec?: number;
  } | null;
  const left = Math.ceil(((saved?.endTime ?? 0) - Date.now()) / 1000);
  if (left > 0 && left <= 3600) run(left, Math.max(saved?.totalSec ?? left, left));
  else localStorage.removeItem(KEY);
} catch {
  // ignore
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useRestTimer() {
  const snapshot = useSyncExternalStore(subscribe, () => state);
  return { ...snapshot, start, adjust, stop };
}
