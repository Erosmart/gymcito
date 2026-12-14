import type { ReactNode } from 'react';

/**
 * Medidor radial de marcas con un numeral grande y liviano en el centro.
 * Portado del kit de FractaChain (rediseño oncopath): las marcas hasta el valor van en tinta,
 * el resto en un paso tenue de la misma tinta.
 */
export interface GaugeProps {
  value: number;
  min?: number;
  max: number;
  /** Texto del numeral (por defecto, el valor). */
  display?: ReactNode;
  /** Chip blanco debajo del numeral. */
  caption?: ReactNode;
  minLabel?: ReactNode;
  maxLabel?: ReactNode;
  /** Resumen accesible, p. ej. "3 de 4 sesiones esta semana". */
  ariaLabel: string;
  className?: string;
}

const TICKS = 64;
const SWEEP = 230;
const VIEW_W = 300;
const VIEW_H = 240;
const r2 = (n: number) => Math.round(n * 100) / 100;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: r2(cx + r * Math.cos(rad)), y: r2(cy + r * Math.sin(rad)) };
}

export function Gauge({ value, min = 0, max, display, caption, minLabel, maxLabel, ariaLabel, className = '' }: GaugeProps) {
  const span = Math.max(max - min, Number.EPSILON);
  const frac = Math.min(1, Math.max(0, (value - min) / span));
  const cx = 150;
  const cy = 150;
  const ticks = Array.from({ length: TICKS + 1 }, (_, i) => {
    const t = i / TICKS;
    const deg = -SWEEP / 2 + t * SWEEP;
    const inner = i % 8 === 0 ? 112 : 116;
    return { a: polar(cx, cy, inner, deg), b: polar(cx, cy, 128, deg), on: t <= frac + 1e-9, key: i };
  });
  const ends = [
    { label: minLabel, at: polar(cx, cy, 128, -SWEEP / 2) },
    { label: maxLabel, at: polar(cx, cy, 128, SWEEP / 2) },
  ];
  return (
    <figure className={`kit-gauge ${className}`} role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} aria-hidden="true">
        {ticks.map((tk) => (
          <line
            key={tk.key}
            x1={tk.a.x}
            y1={tk.a.y}
            x2={tk.b.x}
            y2={tk.b.y}
            stroke="rgb(var(--ink))"
            strokeOpacity={tk.on ? 0.9 : 0.22}
            strokeWidth={tk.on ? 2 : 1.4}
            strokeLinecap="round"
          />
        ))}
      </svg>
      <div className="kit-gauge-center">
        <span className="numeral kit-gauge-value">{display ?? value}</span>
        {caption && <span className="kit-gauge-caption">{caption}</span>}
      </div>
      {ends.map(({ label, at }, n) =>
        label === undefined ? null : (
          <span
            key={n}
            className="kit-gauge-end"
            style={{ left: `${(at.x / VIEW_W) * 100}%`, top: `${((at.y + 12) / VIEW_H) * 100}%` }}
          >
            {label}
          </span>
        ),
      )}
    </figure>
  );
}
