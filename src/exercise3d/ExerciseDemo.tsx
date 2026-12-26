import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Loader2, Pause, Play, Rotate3d, RotateCcw } from 'lucide-react';
import type { AppLanguage } from '../types/gym';
import { CUES_EN } from './cues.en';
import { DEMOS } from './demos';
import { loadHuman } from './figure';
import { Stage } from './stage';

const COPY = {
  es: {
    loading: 'Cargando la demostración…', error: 'No se pudo cargar la demostración 3D. Los pasos están abajo.', retry: 'Reintentar', play: 'Reproducir', pause: 'Pausar',
    slow: 'Lento', views: ['Ideal', 'Frente', 'Costado', 'Espalda'], scrub: 'Punto del movimiento', main: 'Músculo principal', help: 'Ayudan', drag: 'Arrastrá para girar', view: 'Vista',
    aria: (n: string) => `Demostración 3D de ${n}`,
  },
  en: {
    loading: 'Loading demo…', error: 'The 3D demo could not load. The steps are below.', retry: 'Try again', play: 'Play', pause: 'Pause',
    slow: 'Slow', views: ['Best', 'Front', 'Side', 'Back'], scrub: 'Point in the movement', main: 'Main muscle', help: 'Assisting', drag: 'Drag to rotate', view: 'View',
    aria: (n: string) => `3D demo of ${n}`,
  },
} as const;

const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** Visor 3D de un ejercicio: gira, se pausa, va lento y se recorre a mano. */
export default function ExerciseDemo({ id, name, language }: { id: string; name: string; language: AppLanguage }) {
  const c = COPY[language];
  const demo = DEMOS[id];
  const holderRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const time = useRef(0);
  const pRef = useRef(0);
  const playingRef = useRef(true);
  const slowRef = useRef(false);
  const dirty = useRef(true);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState(0);
  const [cue, setCue] = useState('');
  const [attempt, setAttempt] = useState(0);
  const sliderRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  playingRef.current = playing;
  slowRef.current = slow;

  useEffect(() => {
    let alive = true;
    let raf = 0;
    let visible = true;
    let ro: ResizeObserver | undefined;
    let io: IntersectionObserver | undefined;
    let stage: Stage | null = null;
    setStatus('loading');
    setView(0);
    time.current = 0;
    loadHuman()
      .then((human) => {
        if (!alive || !holderRef.current || !boxRef.current) return;
        // Un canvas nuevo por montaje: al cerrar se libera el contexto gráfico (los celulares permiten pocos).
        const canvas = document.createElement('canvas');
        // El celular puede quitarle la memoria gráfica a la página y devolvérsela después.
        canvas.addEventListener('webglcontextlost', () => { if (alive) setStatus('error'); });
        canvas.addEventListener('webglcontextrestored', () => {
          if (!alive) return;
          dirty.current = true;
          setStatus('ready');
        });
        holderRef.current.replaceChildren(canvas);
        stage = new Stage(canvas, human);
        stageRef.current = stage;
        stage.load(demo);
        const fit = () => {
          const r = boxRef.current?.getBoundingClientRect();
          if (r && r.width > 0) { stage?.resize(r.width, r.height); dirty.current = true; }
        };
        fit();
        ro = new ResizeObserver(fit); ro.observe(boxRef.current);
        io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; }); io.observe(boxRef.current);
        const [a, h, b, r] = demo.tempo;
        const total = a + h + b + r;
        let last = performance.now();
        let shown = '';
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          // En pantallas de 120 Hz alcanza con 60 cuadros por segundo: gasta la mitad de batería.
          if (now - last < 10) return;
          const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
          last = now;
          if (!visible || (!playingRef.current && !dirty.current)) return;
          if (playingRef.current) time.current += dt * (slowRef.current ? 0.4 : 1);
          const rep = Math.floor(time.current / total) % demo.cycle;
          const x = time.current % total;
          const p = x < a ? smooth(x / a) : x < a + h ? 1 : x < a + h + b ? 1 - smooth((x - a - h) / b) : 0;
          pRef.current = p;
          const text = demo.cues(rep)[x < a + h ? 0 : 1];
          if (text !== shown) { shown = text; setCue(text); }
          if (sliderRef.current && playingRef.current) sliderRef.current.value = String(x / total);
          stage?.render(p, rep);
          dirty.current = false;
        };
        dirty.current = true;
        raf = requestAnimationFrame(loop);
        setStatus('ready');
      })
      .catch(() => alive && setStatus('error'));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro?.disconnect(); io?.disconnect();
      stage?.dispose();
      stageRef.current = null;
    };
  }, [demo, attempt]);

  const pickView = (i: number) => {
    setView(i);
    const st = stageRef.current;
    if (!st) return;
    if (i === 0) st.view(demo.view.az, demo.view.el);
    else st.view([0, 0, 90, 180][i], 7);
    dirty.current = true;
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current) return;
    stageRef.current?.orbit(e.clientX - drag.current.x, e.clientY - drag.current.y);
    drag.current = { x: e.clientX, y: e.clientY };
    dirty.current = true;
    setView(-1);
  };
  const scrub = (value: number) => {
    const total = demo.tempo.reduce((s, n) => s + n, 0);
    time.current = Math.floor(time.current / total) * total + Math.min(value, 0.9999) * total;
    setPlaying(false);
    dirty.current = true;
  };

  const cueText = language === 'es' ? cue : CUES_EN[cue];

  return (
    <div className="demo3d">
      <div
        className="demo3d-stage"
        ref={boxRef}
        onPointerDown={(e) => {
          if (status !== 'ready') return;
          drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={onMove}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      >
        <div className="demo3d-canvas" ref={holderRef} role="img" aria-label={c.aria(name)} />
        {status === 'loading' && <div className="demo3d-msg" role="status"><Loader2 size={20} className="auth-spin" /> {c.loading}</div>}
        {status === 'error' && (
          <div className="demo3d-msg demo3d-failed">
            <span role="alert">{c.error}</span>
            <button type="button" className="btn btn-glass" onClick={() => setAttempt((n) => n + 1)}><RotateCcw size={16} aria-hidden="true" /> {c.retry}</button>
          </div>
        )}
        {status === 'ready' && (
          <>
            {cueText && <div className="demo3d-cue">{cueText}</div>}
            <div className="demo3d-hint"><Rotate3d size={13} /> {c.drag}</div>
          </>
        )}
      </div>
      {status !== 'error' && (
        <>
          <div className="demo3d-controls">
            <button type="button" className="btn btn-primary demo3d-play" onClick={() => setPlaying((v) => !v)} aria-label={playing ? c.pause : c.play}>
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <input ref={sliderRef} type="range" min={0} max={1} step={0.002} defaultValue={0} aria-label={c.scrub} onChange={(e) => scrub(Number(e.target.value))} />
            <button type="button" className={`chip ${slow ? 'active' : ''}`} aria-pressed={slow} onClick={() => setSlow((v) => !v)}>{c.slow}</button>
          </div>
          <div className="demo3d-views" role="group" aria-label={c.view}>
            {c.views.map((label, i) => (
              <button key={label} type="button" className={`chip ${view === i ? 'active' : ''}`} aria-pressed={view === i} onClick={() => pickView(i)}>{label}</button>
            ))}
          </div>
          <div className="demo3d-legend">
            <span><i style={{ background: '#e0402a' }} /> {c.main}</span>
            {Object.values(demo.muscles).some((m) => m < 0.7) && <span><i style={{ background: '#f0a35c' }} /> {c.help}</span>}
          </div>
        </>
      )}
    </div>
  );
}
