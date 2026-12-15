/**
 * Lectura de estudios antropométricos o médicos con Claude (SDK oficial @anthropic-ai/sdk).
 *
 * Se manda el archivo como bloque `document` (PDF) o `image` (foto) en base64 y se pide la
 * respuesta con salida estructurada (`output_config.format` con JSON Schema), así siempre vuelve
 * un JSON válido. Después se validan los rangos acá: lo que no tiene sentido se descarta.
 * El archivo no se guarda en ningún lado y nunca se registra su contenido ni la clave.
 */

import Anthropic from '@anthropic-ai/sdk';

// Rápido y barato: alcanza para leer una planilla de medidas.
export const STUDY_MODEL = 'claude-haiku-5-5';

export const STUDY_MAX_BYTES = 8 * 1024 * 1024;
export const STUDY_MEDIA_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'isStudy',
    'date',
    'weightKg',
    'heightCm',
    'bodyFatPct',
    'muscleMassKg',
    'perimeters',
    'skinfolds',
    'notes',
    'confidence',
  ],
  properties: {
    isStudy: {
      type: 'boolean',
      description: 'true si el archivo es un estudio antropométrico, de composición corporal o médico con medidas.',
    },
    date: nullable({ type: 'string', format: 'date', description: 'Fecha de la evaluación, YYYY-MM-DD.' }),
    weightKg: nullable({ type: 'number', description: 'Peso corporal en kg.' }),
    heightCm: nullable({ type: 'number', description: 'Talla en cm.' }),
    bodyFatPct: nullable({ type: 'number', description: 'Porcentaje de grasa corporal.' }),
    muscleMassKg: nullable({ type: 'number', description: 'Masa muscular en kg.' }),
    perimeters: {
      type: 'array',
      description: 'Perímetros o circunferencias en cm.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'cm'],
        properties: { name: { type: 'string' }, cm: { type: 'number' } },
      },
    },
    skinfolds: {
      type: 'array',
      description: 'Pliegues cutáneos en mm.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'mm'],
        properties: { name: { type: 'string' }, mm: { type: 'number' } },
      },
    },
    notes: nullable({
      type: 'string',
      description: 'Otros datos útiles en una o dos frases en español (por ejemplo IMC, somatotipo, masa ósea). Sin datos personales.',
    }),
    confidence: { type: 'string', enum: ['alta', 'media', 'baja'] },
  },
};

const SYSTEM = `Leés estudios antropométricos, de composición corporal (bioimpedancia, ISAK, DEXA) o informes médicos con medidas, y extraés los valores numéricos.
Reglas:
- Copiá solo valores que estén escritos en el documento. Si un dato no aparece, devolvé null (o una lista vacía). No estimes ni calcules valores que no estén.
- Convertí unidades: libras a kg, pulgadas a cm. Perímetros en cm, pliegues en mm.
- Si hay varias evaluaciones, usá la más reciente y su fecha.
- Nombres de perímetros y pliegues en español y en minúscula, como en el estudio (por ejemplo "brazo relajado", "brazo contraído", "cintura", "cadera", "muslo máximo", "muslo medio", "pantorrilla", "tríceps", "subescapular").
- En notes no pongas nombre, documento, dirección ni otros datos personales.
- confidence: "alta" si el documento es claro y legible; "media" si hubo que interpretar algo; "baja" si es borroso, está incompleto o no es claro que los valores sean del paciente.
- Si el archivo no es un estudio con medidas corporales, isStudy = false y el resto en null o vacío.`;

const inRange = (v, min, max) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10) / 10 : undefined;

const cleanName = (v) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');

/** Pasa la salida del modelo a la forma que usa la app, descartando valores fuera de rango. */
export function toStudyResult(raw) {
  const result = { confidence: ['alta', 'media', 'baja'].includes(raw?.confidence) ? raw.confidence : 'baja' };
  if (typeof raw?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)) result.date = raw.date;
  const weightKg = inRange(raw?.weightKg, 20, 300);
  if (weightKg !== undefined) result.weightKg = weightKg;
  const heightCm = inRange(raw?.heightCm, 100, 250);
  if (heightCm !== undefined) result.heightCm = heightCm;
  const bodyFatPct = inRange(raw?.bodyFatPct, 2, 70);
  if (bodyFatPct !== undefined) result.bodyFatPct = bodyFatPct;
  const muscleMassKg = inRange(raw?.muscleMassKg, 5, 150);
  if (muscleMassKg !== undefined) result.muscleMassKg = muscleMassKg;
  const perimeters = (Array.isArray(raw?.perimeters) ? raw.perimeters : [])
    .map((p) => ({ name: cleanName(p?.name), cm: inRange(p?.cm, 5, 250) }))
    .filter((p) => p.name && p.cm !== undefined)
    .slice(0, 30);
  if (perimeters.length) result.perimeters = perimeters;
  const skinfolds = (Array.isArray(raw?.skinfolds) ? raw.skinfolds : [])
    .map((p) => ({ name: cleanName(p?.name), mm: inRange(p?.mm, 1, 80) }))
    .filter((p) => p.name && p.mm !== undefined)
    .slice(0, 20);
  if (skinfolds.length) result.skinfolds = skinfolds;
  if (typeof raw?.notes === 'string' && raw.notes.trim()) result.notes = raw.notes.trim().slice(0, 400);
  return result;
}

/**
 * @returns {Promise<{ok: true, result: object} | {ok: false, error: string}>}
 */
export async function parseStudy({ apiKey, mediaType, data }) {
  const fileBlock =
    mediaType === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
      : { type: 'image', source: { type: 'base64', media_type: mediaType, data } };

  // Sin reintentos automáticos largos: el usuario está esperando en la pantalla.
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 90_000 });
  let body;
  try {
    body = await client.messages.create({
      model: STUDY_MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: SCHEMA },
      },
      messages: [
        {
          role: 'user',
          content: [fileBlock, { type: 'text', text: 'Extraé los valores de este estudio.' }],
        },
      ],
    });
  } catch (error) {
    // Solo el tipo de error: el mensaje puede repetir partes del pedido.
    if (error instanceof Anthropic.RateLimitError) return { ok: false, error: 'provider_busy' };
    if (error instanceof Anthropic.APIConnectionError) return { ok: false, error: 'provider_unreachable' };
    if (error instanceof Anthropic.APIError) return { ok: false, error: `provider_error_${error.status ?? 'unknown'}` };
    return { ok: false, error: 'provider_unreachable' };
  }
  if (body?.stop_reason === 'refusal') return { ok: false, error: 'refused' };
  if (body?.stop_reason === 'max_tokens') return { ok: false, error: 'incomplete' };

  const text = (Array.isArray(body?.content) ? body.content : [])
    .filter((b) => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('');
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'provider_bad_response' };
  }
  if (!raw || raw.isStudy !== true) return { ok: false, error: 'not_a_study' };
  return { ok: true, result: toStudyResult(raw) };
}
