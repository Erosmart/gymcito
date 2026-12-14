import { useId } from 'react';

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
}

export function MiniChart({
  points,
  unit = '',
  height = 152,
  accentColor = '#38bdf8',
  referenceValue,
  referenceLabel,
  emptyText = 'Sin datos suficientes para graficar todavía.',
  ariaLabel,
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
  const padR = 18;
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
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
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
                stroke="rgba(255,255,255,0.09)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                fill="#94a3b8"
                fontSize="10"
                fontFamily="inherit"
              >
                {Number.isInteger(v) ? v : v.toFixed(1)}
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
              stroke="#fbbf24"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            {referenceLabel && (
              <text
                x={width - padR}
                y={Math.max(12, getY(referenceValue) - 5)}
                textAnchor="end"
                fill="#fbbf24"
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
          const showLabel =
            idx === 0 || idx === points.length - 1 || idx % labelStride === 0;
          return (
            <g key={`${p.label}-${idx}`}>
              <circle cx={x} cy={y} r="4.5" fill="#0b1120" stroke={accentColor} strokeWidth="2.5" />
              {showLabel && (
                <>
                  <text
                    x={x}
                    y={Math.max(12, y - 9)}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="10"
                    fontWeight="700"
                  >
                    {Number.isInteger(p.value) ? p.value : p.value.toFixed(1)}
                    {unit ? ` ${unit}` : ''}
                  </text>
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    fill="#94a3b8"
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
