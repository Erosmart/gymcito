import { useId } from 'react';
import type { AppLanguage } from '../types/gym';
import { formatNumber } from '../utils/calculations';

interface Point {
  label: string;
  value: number;
}

interface MiniChartProps {
  points: Point[];
  unit?: string;
  height?: number;
  accentColor?: string;
  referenceValue?: number;
  referenceLabel?: string;
  /** Texto cuando no hay puntos (traducido por la pantalla). */
  emptyText?: string;
  /** Descripción accesible del gráfico. */
  ariaLabel?: string;
  /** Separador decimal: coma en español. Sin idioma, punto. */
  language?: AppLanguage;
}

export function MiniChart({
  points,
  unit = '',
  height = 152,
  accentColor = 'var(--chart-1)',
  referenceValue,
  referenceLabel,
  emptyText = 'Sin datos suficientes para graficar todavía.',
  ariaLabel,
  language = 'en',
}: MiniChartProps) {
  const gradId = useId();

  if (points.length === 0) {
    return (
      <div className="glass-soft" style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>
        {emptyText}
      </div>
    );
  }

  const width = 320;
  const padL = 38;
  const padR = 22;
  const padT = 22;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = points.map((p) => p.value);
  if (referenceValue !== undefined) allVals.push(referenceValue);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = rawMax - rawMin || Math.max(2, rawMax * 0.15);
  const minV = Math.max(0, rawMin - span * 0.22);
  const maxV = rawMax + span * 0.22;

  const getX = (idx: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - ((val - minV) / (maxV - minV || 1)) * plotH;

  const polyPoints = points.map((p, i) => `${getX(i).toFixed(1)},${getY(p.value).toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 1
      ? `M ${getX(0).toFixed(1)},${padT + plotH} L ${polyPoints.replace(/ /g, ' L ')} L ${getX(points.length - 1).toFixed(1)},${padT + plotH} Z`
      : '';

  // Evitar superposición de etiquetas cuando hay muchos puntos
  const labelStride = points.length > 6 ? Math.ceil(points.length / 5) : 1;
  const lastIdx = points.length - 1;
  // Con muchos registros los círculos se tapan entre sí: quedan solo los que llevan etiqueta.
  const dense = points.length > 24;
  const num = (v: number) => {
    const rounded = Math.round(v * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : formatNumber(rounded, language);
  };
  /** Los pesos con cuartos de kilo (61,25) van completos: redondeados se leería otro peso. */
  const exact = (v: number) =>
    Math.abs(v - Math.round(v * 10) / 10) < 0.001 ? num(v) : formatNumber(v, language, 2);

  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role={ariaLabel ? 'img' : undefined}
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: accentColor, stopOpacity: 0.32 }} />
            <stop offset="100%" style={{ stopColor: accentColor, stopOpacity: 0.02 }} />
          </linearGradient>
        </defs>

        {/* Grid horizontal */}
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          const v = minV + (maxV - minV) * t;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="var(--chart-grid)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                fill="var(--chart-text)"
                fontSize="10"
                fontFamily="inherit"
              >
                {num(v)}
              </text>
            </g>
          );
        })}

        {/* Línea de referencia opcional */}
        {referenceValue !== undefined && (
          <g>
            <line
              x1={padL}
              y1={getY(referenceValue)}
              x2={width - padR}
              y2={getY(referenceValue)}
              stroke="var(--chart-amber)"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            {referenceLabel && (
              <text
                x={width - padR}
                y={Math.max(12, getY(referenceValue) - 5)}
                textAnchor="end"
                fill="var(--chart-amber)"
                fontSize="9.5"
                fontWeight="600"
              >
                {referenceLabel}
              </text>
            )}
          </g>
        )}

        {/* Área */}
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

        {/* Línea */}
        {points.length > 1 && (
          <polyline
            fill="none"
            stroke={accentColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyPoints}
          />
        )}

        {/* Puntos y etiquetas */}
        {points.map((p, idx) => {
          const x = getX(idx);
          const y = getY(p.value);
          // La penúltima etiqueta no se dibuja si queda pegada a la última.
          const showLabel =
            idx === lastIdx || (idx % labelStride === 0 && lastIdx - idx >= labelStride);
          if (dense && !showLabel) return null;
          return (
            <g key={`${p.label}-${idx}`}>
              <circle cx={x} cy={y} r="4.5" fill="var(--chart-dot)" stroke={accentColor} strokeWidth="2.5" />
              {showLabel && (
                <>
                  <text
                    x={x}
                    y={Math.max(12, y - 9)}
                    textAnchor="middle"
                    fill="var(--chart-value)"
                    fontSize="10"
                    fontWeight="700"
                  >
                    {exact(p.value)}
                    {unit.startsWith('/') || !unit ? unit : ` ${unit}`}
                  </text>
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    fill="var(--chart-text)"
                    fontSize="9.5"
                  >
                    {p.label}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
