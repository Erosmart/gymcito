import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bluetooth,
  CalendarClock,
  Check,
  Dumbbell,
  Gauge,
  Github,
  HeartPulse,
  Moon,
  Salad,
  ShieldCheck,
  Mic,
  Scale,
  TrendingUp,
  Utensils,
  Watch,
  type LucideIcon,
} from 'lucide-react';
import { Gauge as KitGauge } from '../components/kit/Gauge';
import { MiniChart } from '../components/MiniChart';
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
  moon: Moon,
  watch: Watch,
  salad: Salad,
};

const REPO_URL = 'https://github.com/Erosmart/gymcito';

interface LandingPageProps {
  language: AppLanguage;
  onToggleLanguage: () => void;
  /** "Entrar" es para quien ya tiene cuenta; los demás botones, para crear una. */
  onStart: (intent: 'signIn' | 'signUp') => void;
}

/**
 * Landing pública: hero, "Qué medimos", "Cómo funciona", "Mirá tu progreso", dispositivos
 * (próximamente), preguntas frecuentes, cierre y pie.
 * Falta la captura real de la app en el hero: ver docs/02-FRONTEND-PENDIENTE.md.
 */
export function LandingPage({ language, onToggleLanguage, onStart }: LandingPageProps) {
  const t = COPY[language];

  return (
    <div className="landing" lang={language}>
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
          <button type="button" className="btn btn-sm btn-solid" onClick={() => onStart('signIn')}>
            {t.nav.enter}
          </button>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero" aria-labelledby="hero-title">
          <div className="landing-hero-card glass-card">
            <ul className="landing-chips">
              <li className="badge badge-muted">{t.hero.eyebrow}</li>
              <li className="badge badge-butter">{t.biohack.chip}</li>
              <li className="badge badge-muted">{t.how.voiceTitle}</li>
            </ul>
            <h1 id="hero-title">{t.hero.title}</h1>
            <p className="landing-lead">{t.hero.subtitle}</p>
            <div className="landing-hero-actions">
              <button type="button" className="btn btn-lg btn-primary" onClick={() => onStart('signUp')}>
                {t.hero.primary}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              <a className="btn btn-lg btn-glass" href="#mide">
                {t.hero.secondary}
              </a>
            </div>
            <dl className="landing-stats">
              {t.hero.stats.map((s) => (
                <div key={s.label} className="landing-stat">
                  <dt className="numeral">{s.value}</dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <aside className="gradient-panel landing-panel" aria-label={t.hero.panel.title}>
            <header className="landing-panel-head">
              <div>
                <h2 className="landing-panel-title">{t.hero.panel.title}</h2>
                <p className="landing-panel-sub">{t.hero.panel.subtitle}</p>
              </div>
              <span className="badge landing-panel-sample">{t.progress.sample}</span>
            </header>
            <KitGauge
              value={3}
              max={4}
              display="3"
              caption={t.hero.panel.gaugeCaption}
              minLabel="0"
              maxLabel="4"
              ariaLabel={t.hero.panel.gaugeAria}
            />
            <dl className="stat-grid">
              {t.hero.panel.stats.map((st) => (
                <div key={st.label}>
                  <dt>{st.label}</dt>
                  <dd>
                    <span className="numeral stat-value">{st.value}</span> <span className="stat-unit">{st.unit}</span>
                  </dd>
                  <dd className="stat-delta">{st.delta}</dd>
                </div>
              ))}
            </dl>
            <p className="panel-note">
              <CalendarClock size={16} aria-hidden="true" />
              {t.hero.panel.note}
            </p>
          </aside>
        </section>

        <section className="landing-section" id="biohack" aria-labelledby="biohack-title">
          <div className="gradient-panel landing-biohack">
            <div className="landing-biohack-intro">
              <div className="section-label landing-biohack-label">{t.biohack.label}</div>
              <h2 id="biohack-title">{t.biohack.title}</h2>
              <p className="landing-lead">{t.biohack.lead}</p>
            </div>
            <div className="landing-biohack-goals">
              <div className="landing-goal">
                <h3>
                  <ArrowUp size={16} aria-hidden="true" /> {t.biohack.maxTitle}
                </h3>
                <ul>
                  {t.biohack.max.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div className="landing-goal">
                <h3>
                  <ArrowDown size={16} aria-hidden="true" /> {t.biohack.minTitle}
                </h3>
                <ul>
                  {t.biohack.min.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <ol className="landing-steps">
            {t.biohack.steps.map((step, idx) => (
              <li key={step.title} className="glass-card landing-step">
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
          <div className="glass-card landing-backing">
            <h3 className="landing-backing-title">{t.biohack.backingTitle}</h3>
            <div className="landing-grid">
              {t.biohack.backing.map((b) => (
                <div key={b.title} className="landing-backing-item">
                  <span className="landing-icon" aria-hidden="true">
                    <ShieldCheck size={20} />
                  </span>
                  <div>
                    <h3>{b.title}</h3>
                    <p>{b.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="landing-backing-note">{t.biohack.backingNote}</p>
          </div>
        </section>

        <section className="landing-section" id="mide" aria-labelledby="mide-title">
          <div className="section-label">{t.measures.label}</div>
          <h2 id="mide-title">{t.measures.title}</h2>
          <div className="landing-grid">
            {t.measures.items.map((item) => {
              const Icon = ICONS[item.icon] ?? Dumbbell;
              return (
                <article key={item.title} className="glass-card landing-card">
                  <div className="landing-card-head">
                    <span className="landing-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="landing-section" aria-labelledby="how-title">
          <div className="section-label">{t.how.label}</div>
          <h2 id="how-title">{t.how.title}</h2>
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
                <span className="badge badge-success">
                  <Check size={12} aria-hidden="true" />
                  {t.how.voiceBadge}
                </span>
              </div>
              <p>{t.how.voiceText}</p>
            </div>
          </article>
        </section>

        <section className="landing-section" id="progreso" aria-labelledby="progress-title">
          <div className="section-label">{t.progress.label}</div>
          <h2 id="progress-title">{t.progress.title}</h2>
          <p className="landing-lead">{t.progress.text}</p>
          <div className="landing-progress">
            <figure className="glass-card landing-chart">
              <figcaption className="landing-card-head">
                <span className="row-center font-bold text-sm">
                  <TrendingUp size={16} aria-hidden="true" />
                  {t.progress.chartTitle}
                </span>
                <span className="badge badge-muted">{t.progress.sample}</span>
              </figcaption>
              <MiniChart
                points={[...t.progress.points]}
                unit="kg"
                accentColor="var(--chart-1)"
                ariaLabel={`${t.progress.chartTitle} (${t.progress.sample}): ${t.progress.points
                  .map((pt) => `${pt.label} ${pt.value} kg`)
                  .join(', ')}`}
              />
            </figure>
            <ul className="landing-checks">
              {t.progress.highlights.map((text) => (
                <li key={text} className="glass-soft">
                  <Check size={18} color="var(--success)" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="landing-section" aria-labelledby="devices-title">
          <div className="section-label">{t.devices.label}</div>
          <h2 id="devices-title">{t.devices.title}</h2>
          <p className="landing-lead">{t.devices.text}</p>
          <div className="landing-grid">
            {t.devices.items.map((item) => {
              const Icon = ICONS[item.icon] ?? Dumbbell;
              return (
                <article key={item.title} className="glass-card landing-card">
                  <div className="landing-card-head">
                    <span className="landing-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <span className="badge badge-info">{t.measures.soon}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="landing-section" id="faq" aria-labelledby="faq-title">
          <div className="section-label">{t.faq.label}</div>
          <h2 id="faq-title">{t.faq.title}</h2>
          <div className="landing-faq">
            {t.faq.items.map((item) => (
              <details key={item.q} className="glass-soft landing-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="landing-section landing-cta glass-card">
          <h2>{t.cta.title}</h2>
          <button type="button" className="btn btn-lg btn-primary" onClick={() => onStart('signUp')}>
            {t.cta.button}
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-links">
          <a className="btn btn-sm btn-glass" href={REPO_URL} target="_blank" rel="noreferrer">
            <Github size={16} aria-hidden="true" /> {t.footer.repo}
          </a>
          <span className="landing-footer-soon">
            {t.footer.article} <span className="badge badge-info">{t.measures.soon}</span>
          </span>
        </div>
        <p>{t.footer.credit}</p>
      </footer>
    </div>
  );
}
