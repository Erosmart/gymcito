import type { AppLanguage } from '../types/gym';
import { COPY } from '../landing/copy';
import type { DayKind } from './plan';

/**
 * Semana de 7 celdas: los días de entrenamiento con el gradiente de barras, el descanso apagado.
 * Texto siempre en tinta (nunca blanco sobre el gradiente).
 */
export function WeekStrip({ week, language }: { week: DayKind[]; language: AppLanguage }) {
  const p = COPY[language].onboarding.plan;
  return (
    <ol className="week-strip" aria-label={p.title}>
      {week.map((kind, i) => (
        <li
          key={i}
          className={`week-cell ${kind === 'rest' ? 'rest' : kind === 'light' ? 'light' : 'train'}`}
          aria-label={`${p.weekdaysLong[i]}: ${p.kinds[kind]}`}
        >
          <span className="week-day" aria-hidden="true">
            {p.weekdays[i]}
          </span>
          <span className="week-kind" aria-hidden="true">
            {p.kindsShort[kind]}
          </span>
        </li>
      ))}
    </ol>
  );
}
