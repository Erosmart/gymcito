import { useCallback, useEffect, useRef, useState } from 'react';

function playDoneBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio restrictions
  }
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate([120, 80, 120]);
    } catch {
      // ignore
    }
  }
}

export function useRestTimer() {
  const [remainingSec, setRemainingSec] = useState(0);
  const [totalSec, setTotalSec] = useState(0);
  const [status, setStatus] = useState<'idle' | 'running' | 'done'>('idle');
  const endTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(() => {
      if (!endTimeRef.current) return;
      const diff = Math.ceil((endTimeRef.current - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSec(0);
        setStatus('done');
        endTimeRef.current = null;
        playDoneBeep();
      } else {
        setRemainingSec(diff);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [status]);

  const start = useCallback((seconds: number) => {
    const sec = Math.max(15, seconds);
    endTimeRef.current = Date.now() + sec * 1000;
    setTotalSec(sec);
    setRemainingSec(sec);
    setStatus('running');
  }, []);

  const adjust = useCallback((deltaSec: number) => {
    setRemainingSec((prev) => {
      const next = Math.max(5, prev + deltaSec);
      endTimeRef.current = Date.now() + next * 1000;
      setTotalSec((t) => Math.max(t, next));
      setStatus('running');
      return next;
    });
  }, []);

  const stop = useCallback(() => {
    endTimeRef.current = null;
    setRemainingSec(0);
    setStatus('idle');
  }, []);

  return {
    remainingSec,
    totalSec,
    status,
    start,
    adjust,
    stop,
  };
}
