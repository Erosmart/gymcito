import {
  Bluetooth,
  Dumbbell,
  Gauge,
  HeartPulse,
  Mic,
  Scale,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { AppLanguage } from '../types/gym';
import { COPY } from './copy';
import './landing.css';

const ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  gauge: Gauge,
  scale: Scale,
  utensils: Utensils,
  heart: HeartPulse,
  bluetooth: Bluetooth,
};

interface LandingPageProps {
  language: AppLanguage;
  onToggleLanguage: () => void;
  onStart: () => void;
}

/**
 * Landing pública: hero + "Qué medimos" + "Cómo funciona" + cierre.
 * Secciones que faltan (capturas reales, demo en video, FAQ, pie con enlaces):
 * ver docs/02-FRONTEND-PENDIENTE.md.
 */
export function LandingPage({ language, onToggleLanguage, onStart }: LandingPageProps) {
  const t = COPY[language];

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-brand">
          <img src="/icon.svg" alt="" width={28} height={28} />
          <span>Gymcito</span>
        </div>
        <div className="landing-nav-actions">
          <button
            type="button"
            className="btn btn-sm btn-glass"
            onClick={onToggleLanguage}
            aria-label={t.langToggleLabel}
          >
            {t.langToggle}
          </button>
          <button type="button" className="btn btn-sm btn-solid" onClick={onStart}>
            {t.nav.enter}
          </button>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-eyebrow">{t.hero.eyebrow}</div>
        <h1>{t.hero.title}</h1>
        <p className="landing-lead">{t.hero.subtitle}</p>
        <div className="landing-hero-actions">
          <button type="button" className="btn btn-lg btn-primary" onClick={onStart}>
            {t.hero.primary}
          </button>
          <a className="btn btn-lg btn-glass" href="#mide">
            {t.hero.secondary}
          </a>
        </div>
        <dl className="landing-stats">
          {t.hero.stats.map((s) => (
            <div key={s.label} className="glass-soft landing-stat">
              <dt>{s.value}</dt>
              <dd>{s.label}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="landing-section" id="mide">
        <div className="section-label">{t.measures.label}</div>
        <h2>{t.measures.title}</h2>
        <div className="landing-grid">
          {t.measures.items.map((item) => {
            const Icon = ICONS[item.icon] ?? Dumbbell;
            const soon = 'soon' in item && item.soon;
            return (
              <article key={item.title} className="glass-card landing-card">
                <div className="landing-card-head">
                  <span className="landing-icon" aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  {soon && <span className="chip tone-warning">{t.measures.soon}</span>}
                </div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="landing-section">
        <div className="section-label">{t.how.label}</div>
        <h2>{t.how.title}</h2>
        <ol className="landing-steps">
          {t.how.steps.map((step, idx) => (
            <li key={step.title} className="glass-soft landing-step">
              <span className="landing-step-num" aria-hidden="true">
                {idx + 1}
              </span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <article className="glass-card landing-voice">
          <span className="landing-icon" aria-hidden="true">
            <Mic size={20} />
          </span>
          <div>
            <div className="landing-card-head">
              <h3>{t.how.voiceTitle}</h3>
              <span className="chip tone-warning">{t.measures.soon}</span>
            </div>
            <p>{t.how.voiceText}</p>
          </div>
        </article>
      </section>

      <section className="landing-section landing-cta glass-card">
        <h2>{t.cta.title}</h2>
        <button type="button" className="btn btn-lg btn-primary" onClick={onStart}>
          {t.cta.button}
        </button>
      </section>
    </div>
  );
}
