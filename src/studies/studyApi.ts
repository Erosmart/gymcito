import { useEffect, useState } from 'react';
import { BACKEND_ENABLED, backend } from '../auth/backend';
import type { BodyMeasurement } from '../types/gym';
import { getTodayISO } from '../utils/calculations';

/** Lo que devuelve POST /api/studies/parse (server/studies.mjs). Todo opcional menos confidence. */
export interface StudyResult {
  date?: string;
  weightKg?: number;
  heightCm?: number;
  bodyFatPct?: number;
  muscleMassKg?: number;
  perimeters?: { name: string; cm: number }[];
  skinfolds?: { name: string; mm: number }[];
  notes?: string;
  confidence: 'alta' | 'media' | 'baja';
}

export type StudyErrorCode =
  | 'too_large'
  | 'unsupported'
  | 'signed_out'
  | 'rate_limited'
  | 'not_a_study'
  | 'offline'
  | 'failed';

export const STUDY_MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

async function readAccessToken(): Promise<string | null> {
  if (!BACKEND_ENABLED) return null;
  try {
    const { data } = await backend().auth.getSession();
    return data?.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * ¿Se puede leer un estudio? Solo con cuenta y si el servidor tiene la clave de Claude
 * (GET /api/studies/status). Sin red o sin servidor de /api, false.
 */
export function useStudyAvailability(signedIn: boolean): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!signedIn || !BACKEND_ENABLED) {
      setAvailable(false);
      return;
    }
    let cancelled = false;
    fetch('/api/studies/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { available?: boolean } | null) => {
        if (!cancelled) setAvailable(body?.available === true);
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);
  return available;
}

function readAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_error'));
    reader.onload = () => {
      const url = String(reader.result ?? '');
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

/** Fotos de otros formatos (por ejemplo HEIC si el navegador la abre) o enormes → JPEG. */
async function imageToJpeg(file: File, maxDim = 2200): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85));
  } catch {
    return null;
  }
}

/** Manda el archivo a leer. El archivo no se guarda: solo viaja en este pedido. */
export async function parseStudyFile(
  file: File
): Promise<{ ok: true; result: StudyResult } | { ok: false; error: StudyErrorCode }> {
  let blob: Blob = file;
  let mediaType = file.type;
  // Algunos celulares no informan el tipo de un PDF elegido desde Archivos.
  if (!mediaType.startsWith('image/') && /\.pdf$/i.test(file.name)) mediaType = 'application/pdf';
  if (mediaType !== 'application/pdf') {
    if (!mediaType.startsWith('image/')) return { ok: false, error: 'unsupported' };
    if (!IMAGE_TYPES.includes(mediaType) || file.size > 4 * 1024 * 1024) {
      const jpeg = await imageToJpeg(file);
      if (!jpeg) return { ok: false, error: 'unsupported' };
      blob = jpeg;
      mediaType = 'image/jpeg';
    }
  }
  if (blob.size > STUDY_MAX_BYTES) return { ok: false, error: 'too_large' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, error: 'offline' };
  }

  const jwt = await readAccessToken();
  if (!jwt) return { ok: false, error: 'signed_out' };

  try {
    const data = await readAsBase64(blob);
    const res = await fetch('/api/studies/parse', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ mediaType, data }),
      cache: 'no-store',
    });
    if (res.status === 401) return { ok: false, error: 'signed_out' };
    if (res.status === 413) return { ok: false, error: 'too_large' };
    if (res.status === 415) return { ok: false, error: 'unsupported' };
    if (res.status === 422) return { ok: false, error: 'not_a_study' };
    if (res.status === 429) return { ok: false, error: 'rate_limited' };
    if (!res.ok) return { ok: false, error: 'failed' };
    const body = (await res.json()) as { result?: StudyResult };
    if (!body.result) return { ok: false, error: 'failed' };
    return { ok: true, result: body.result };
  } catch {
    return { ok: false, error: navigator.onLine === false ? 'offline' : 'failed' };
  }
}

type PerimeterField =
  | 'brazoRelajado'
  | 'brazoTension'
  | 'cintura'
  | 'cadera'
  | 'musloMaximo'
  | 'musloMedio'
  | 'pantorrilla';

const strip = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Campo de Cuerpo que corresponde a un perímetro del estudio, o null si no hay. */
export function perimeterField(name: string): PerimeterField | null {
  const n = strip(name);
  if (/antebrazo|forearm/.test(n)) return null;
  if (/brazo|arm/.test(n)) return /contra|flex|tens/.test(n) ? 'brazoTension' : 'brazoRelajado';
  if (/cintura|waist/.test(n)) return 'cintura';
  // Antes que cadera: "muslo (1 cm del glúteo)" es un muslo.
  if (/muslo|thigh/.test(n)) return /medi|mid/.test(n) ? 'musloMedio' : 'musloMaximo';
  if (/cadera|gluteo|hip/.test(n)) return 'cadera';
  if (/pantorrilla|gemelo|calf/.test(n)) return 'pantorrilla';
  return null;
}

/**
 * Pasa un estudio revisado a una medición de Cuerpo: los perímetros conocidos van a sus campos;
 * grasa, masa muscular, pliegues y el resto de los perímetros quedan en las notas.
 */
export function studyToMeasurement(
  study: StudyResult,
  labels: {
    context: string;
    notesTitle: string;
    bodyFat: string;
    muscleMass: string;
    skinfolds: string;
    otherPerimeters: string;
    height: string;
  }
): Omit<BodyMeasurement, 'id'> {
  const fields: Partial<Record<PerimeterField, number>> = {};
  const others: string[] = [];
  for (const p of study.perimeters ?? []) {
    const field = perimeterField(p.name);
    if (field && fields[field] === undefined) fields[field] = p.cm;
    else others.push(`${p.name} ${p.cm} cm`);
  }
  const parts: string[] = [labels.notesTitle];
  if (study.heightCm != null) parts.push(`${labels.height} ${study.heightCm} cm`);
  if (study.bodyFatPct != null) parts.push(`${labels.bodyFat} ${study.bodyFatPct} %`);
  if (study.muscleMassKg != null) parts.push(`${labels.muscleMass} ${study.muscleMassKg} kg`);
  if (study.skinfolds?.length) {
    parts.push(`${labels.skinfolds}: ${study.skinfolds.map((s) => `${s.name} ${s.mm} mm`).join(', ')}`);
  }
  if (others.length) parts.push(`${labels.otherPerimeters}: ${others.join(', ')}`);
  if (study.notes) parts.push(study.notes);

  return {
    date: study.date ?? getTodayISO(),
    weightKg: study.weightKg ?? null,
    ...fields,
    conditions: {
      fasting: false,
      morning: false,
      afterBathroom: false,
      noWorkout: false,
      contextLabel: labels.context,
    },
    notes: parts.join(' · '),
  };
}
