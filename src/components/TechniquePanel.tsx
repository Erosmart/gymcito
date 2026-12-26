import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Lightbulb, Loader2, RotateCcw, Wind, X } from 'lucide-react';
import { TECHNIQUE, type Technique } from '../data/technique';
import type { AppLanguage, Exercise } from '../types/gym';
import { BottomSheet } from './BottomSheet';
import './technique.css';

// three.js pesa: se descarga recién al abrir una demostración.
const newDemo = () => lazy(() => import('../exercise3d/ExerciseDemo'));
let ExerciseDemo = newDemo();

// Los textos en inglés se bajan solo con la app en inglés.
let english: Record<string, Technique> | null = null;
const loadEnglish = () => import('../data/technique.en').then((m) => (english = m.TECHNIQUE_EN));

const COPY = {
  es: {
    open: 'Cómo se hace', setup: 'Antes de empezar', steps: 'El movimiento', mistakes: 'Errores comunes', breath: 'Respiración', tip: 'Clave',
    none: 'Este ejercicio lo creaste vos: todavía no tiene demostración.', note: '', loading: 'Cargando la demostración…', loadingText: 'Cargando los pasos…', close: 'Cerrar', retry: 'Reintentar',
    offline: 'No se pudo cargar la demostración 3D. Los pasos están abajo.',
    safety: 'Si algo te duele, pará. En los aparatos, pedile a un profe que te ajuste la máquina la primera vez.',
  },
  en: {
    open: 'How to do it', setup: 'Set up', steps: 'The movement', mistakes: 'Common mistakes', breath: 'Breathing', tip: 'Key point',
    none: 'You created this exercise, so it has no demo yet.', note: 'The English notes could not load, so here they are in Spanish.', loading: 'Loading demo…', loadingText: 'Loading the steps…', close: 'Close', retry: 'Try again',
    offline: 'The 3D demo could not load. The steps are below.',
    safety: 'If something hurts, stop. Ask a trainer to adjust the machine for you the first time.',
  },
} as const;

export const hasTechnique = (id: string) => id in TECHNIQUE;
export const techniqueLabel = (language: AppLanguage) => COPY[language].open;

/** Si falla la descarga del visor (sin conexión), quedan los pasos escritos. */
class DemoBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  // `lazy` recuerda la falla para siempre: con uno nuevo se puede reintentar al volver la señal.
  componentDidCatch() { ExerciseDemo = newDemo(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function TechniquePanel({ exercise, language }: { exercise: Exercise; language: AppLanguage }) {
  const c = COPY[language];
  const [en, setEn] = useState(english);
  const [enFailed, setEnFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (language !== 'en' || en) return;
    let alive = true;
    loadEnglish()
      .then((texts) => { if (alive) setEn(texts); })
      .catch(() => { if (alive) setEnFailed(true); });
    return () => { alive = false; };
  }, [language, en]);

  const spanish = TECHNIQUE[exercise.id];
  if (!spanish) return <p className="text-sm text-muted">{c.none}</p>;
  // En inglés, si los textos no se pudieron bajar, quedan los de español con un aviso.
  const info = language === 'es' ? spanish : en ? en[exercise.id] ?? spanish : enFailed ? spanish : null;
  const Demo = ExerciseDemo;
  return (
    <section className="stack-md technique" aria-label={c.open}>
      <DemoBoundary
        key={`${exercise.id}-${attempt}`}
        fallback={
          <div className="stack-xs">
            <p className="text-sm text-muted" role="alert" style={{ margin: 0 }}>{c.offline}</p>
            <button type="button" className="technique-link" style={{ alignSelf: 'flex-start' }} onClick={() => setAttempt((n) => n + 1)}>
              <RotateCcw size={16} aria-hidden="true" /> {c.retry}
            </button>
          </div>
        }
      >
        <Suspense fallback={<div className="demo3d-stage"><div className="demo3d-msg" role="status"><Loader2 size={20} className="auth-spin" /> {c.loading}</div></div>}>
          <Demo id={exercise.id} name={exercise.name} language={language} />
        </Suspense>
      </DemoBoundary>
      {language === 'en' && info === spanish && <p className="text-xs text-muted" style={{ margin: 0 }}>{c.note}</p>}
      {!info && <p className="text-sm text-muted" role="status" style={{ margin: 0 }}>{c.loadingText}</p>}
      {info && <div lang={info === spanish ? 'es' : 'en'} className="stack-md">
        <div>
          <h4>{c.setup}</h4>
          <ul>{info.setup.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div>
          <h4>{c.steps}</h4>
          <ol>{info.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
        <div>
          <h4>{c.mistakes}</h4>
          <ul className="technique-mistakes">
            {info.mistakes.map(([bad, fix]) => (
              <li key={bad}><X size={15} aria-hidden="true" /><span><strong>{bad}:</strong> {fix}.</span></li>
            ))}
          </ul>
        </div>
        <p className="technique-note"><Wind size={16} aria-hidden="true" /><span><strong>{c.breath}.</strong> {info.breath}</span></p>
        <p className="technique-note"><Lightbulb size={16} aria-hidden="true" /><span><strong>{c.tip}.</strong> {info.tip}</span></p>
      </div>}
      <p className="text-xs text-muted" style={{ margin: 0 }}>{c.safety}</p>
    </section>
  );
}

export function TechniqueSheet({ exercise, language, onClose }: { exercise: Exercise | null; language: AppLanguage; onClose: () => void }) {
  return (
    <BottomSheet open={Boolean(exercise)} title={exercise?.name ?? ''} onClose={onClose} closeLabel={COPY[language].close}>
      {exercise && <TechniquePanel exercise={exercise} language={language} />}
    </BottomSheet>
  );
}
