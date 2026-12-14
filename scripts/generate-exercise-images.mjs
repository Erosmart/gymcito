/**
 * One 640×640 WebP illustration per exercise in src/data/json/exercises.json.
 *
 * Usage:
 *   node scripts/generate-exercise-images.mjs
 *   node scripts/generate-exercise-images.mjs --only press-pecho-sentado
 *
 * Reads GEMINI_API_KEY (then GEMINI_API_KEY_2, GEMINI_API_KEY_3, GEMINI_API_KEY_REDIM)
 * from .env.local. Key values are never printed.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'exercises');
const exercisesPath = join(root, 'src', 'data', 'json', 'exercises.json');

const MODELS = ['gemini-3.1-flash-image', 'gemini-2.5-flash-image'];
const KEY_NAMES = ['GEMINI_API_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3', 'GEMINI_API_KEY_REDIM'];
const BETWEEN_MS = 2000;
const MAX_ATTEMPTS = 3;

const MUSCLE = {
  pecho: 'chest (pectorals)',
  triceps: 'triceps',
  hombros: 'shoulders (deltoids)',
  espalda: 'back (latissimus and upper back)',
  biceps: 'biceps',
  gluteos: 'glutes',
  isquios: 'hamstrings',
  cuadriceps: 'quadriceps',
  pantorrillas: 'calves',
  aductores: 'hip adductors',
  abductores: 'hip abductors',
  core: 'abdominal core',
  antebrazo: 'forearms',
};

const EQUIPMENT = {
  maquina: 'a gym machine',
  mancuernas: 'dumbbells',
  polea: 'a cable pulley',
  peso_corporal: 'bodyweight only',
  banco: 'a gym bench',
  barra: 'a barbell',
  smith: 'a Smith machine',
};

/** English name plus the key safe position, keyed by exercise id. */
const CUES = {
  'press-pecho-sentado': {
    exercise: 'a seated chest press',
    position: 'seated at a chest-press machine, pressing the handles forward until the elbows are nearly straight but not locked, upper arms about 45 degrees from the torso',
  },
  'press-inclinado-mancuernas': {
    exercise: 'an incline dumbbell bench press',
    position: 'lying on an incline bench, pressing two dumbbells up over the upper chest, wrists stacked over elbows',
  },
  mariposa: {
    exercise: 'a machine pec-deck butterfly fly',
    position: 'seated at a pec-deck machine, bringing the forearm pads together in front of the chest in a fly, elbows softly bent',
  },
  'banca-convergente': {
    exercise: 'a converging chest press',
    position: 'seated at a converging chest-press machine, pressing handles that arc inward toward the midline',
  },
  'jalon-pecho': {
    exercise: 'a lat pulldown',
    position: 'seated at a cable lat-pulldown station, pulling the bar down to the upper chest, torso slightly leaned back, elbows driving down',
  },
  dominadas: {
    exercise: 'a pull-up',
    position: 'hanging from a pull-up bar with an overhand grip, chin just over the bar, shoulders packed down, body straight',
  },
  'dominadas-asistidas': {
    exercise: 'a negative pull-up',
    position: 'at the top of a pull-up on a bar, chin over the bar, beginning a slow controlled lowering, bodyweight, body straight',
  },
  'remo-maquina': {
    exercise: 'a seated machine row',
    position: 'seated at a row machine, chest tall, pulling the handles toward the lower ribs, elbows close to the body',
  },
  'remo-mancuerna': {
    exercise: 'a one-arm dumbbell row',
    position: 'one knee and one hand braced on a flat bench, pulling a dumbbell toward the hip with the free arm, back flat',
  },
  'banco-lumbar': {
    exercise: 'a back extension on a hyperextension bench',
    position: 'hips supported on a roman-chair back-extension bench, lifting the torso until the body is a straight line, not craned past neutral',
  },
  'press-militar-maquina': {
    exercise: 'a seated machine shoulder press',
    position: 'seated at a shoulder-press machine, pressing the handles overhead until the elbows are nearly straight, wrists over elbows',
  },
  'vuelos-laterales': {
    exercise: 'a dumbbell lateral raise',
    position: 'standing, raising both dumbbells out to the sides to shoulder height with a soft elbow bend, no shrugging',
  },
  'elevacion-lateral-polea': {
    exercise: 'a cable lateral raise',
    position: 'standing side-on to a low cable, one arm lifting the handle out to the side to shoulder height',
  },
  'vuelos-frontales': {
    exercise: 'a dumbbell front raise',
    position: 'standing, lifting the dumbbells in front of the body to shoulder height, elbows softly bent',
  },
  'elevacion-frontal-polea': {
    exercise: 'a cable front raise',
    position: 'standing facing away from a low cable, raising the handle in front of the body to shoulder height',
  },
  'encogimiento-hombro-barra': {
    exercise: 'a barbell shrug',
    position: 'standing, holding a barbell in front of the thighs, elevating the shoulders straight up toward the ears; the orange-red glow sits on the upper trapezius',
  },
  'banco-scott': {
    exercise: 'a preacher curl on a Scott bench',
    position: 'seated at a preacher-curl bench, upper arms fixed on the pad, curling the handle up without lifting the elbows',
  },
  'curl-martillo': {
    exercise: 'a hammer curl',
    position: 'standing, curling dumbbells with a neutral grip, palms facing each other, elbows pinned at the sides',
  },
  'curl-inclinado': {
    exercise: 'an incline dumbbell curl',
    position: 'lying back on an incline bench, arms hanging behind the torso, curling the dumbbells up',
  },
  'curl-alternado': {
    exercise: 'an alternating dumbbell curl',
    position: 'standing, one arm curling a dumbbell while the other arm hangs at the side, elbows still',
  },
  'curl-21': {
    exercise: 'a dumbbell biceps curl held isometrically at mid-range',
    position: 'standing, elbows at the sides, forearms parallel to the floor in a static mid-curl squeeze with dumbbells',
  },
  'press-frances': {
    exercise: 'a lying barbell French press (skull crusher)',
    position: 'lying on a flat bench, upper arms vertical, lowering a barbell toward the forehead by bending the elbows, then the extended position',
  },
  fondera: {
    exercise: 'a seated dip machine press',
    position: 'seated upright at a dip machine, pressing the handles downward by extending the elbows, shoulders down',
  },
  'prensa-45': {
    exercise: 'a 45-degree leg press',
    position: 'seated in a 45-degree leg-press machine, feet shoulder-width, knees bent to about 90 degrees and tracking over the toes',
  },
  'sentadilla-smith': {
    exercise: 'a Smith machine squat',
    position: 'standing in a Smith machine with the bar on the upper back, thighs parallel to the floor, knees tracking over the toes, torso upright',
  },
  'banca-cuadriceps': {
    exercise: 'a seated leg extension',
    position: 'seated at a leg-extension machine, knees extending to lift the pad, torso against the backrest',
  },
  'sentadilla-isometrica': {
    exercise: 'an isometric squat hold',
    position: 'bodyweight squat held still with thighs parallel to the floor, knees over toes, chest up, arms forward for balance',
  },
  'subir-bajar-step': {
    exercise: 'a step-up',
    position: 'one foot planted on a low aerobic step, driving up to stand on that leg, opposite foot leaving the floor, torso upright',
  },
  'peso-muerto-rumano': {
    exercise: 'a dumbbell Romanian deadlift',
    position: 'standing, soft knees, hinging at the hips with a flat back, dumbbells sliding close to the legs, hips pushed back',
  },
  'banca-isquios': {
    exercise: 'a lying leg curl',
    position: 'lying face down on a leg-curl machine, curling the heels toward the glutes',
  },
  'patada-gluteos-polea': {
    exercise: 'a cable glute kickback',
    position: 'hinged forward and braced, one leg extended straight back against a low-cable ankle strap',
  },
  'pantorrilla-sentado': {
    exercise: 'a seated calf raise',
    position: 'seated at a calf-raise machine, pad across the knees, heels raised, balls of the feet on the platform',
  },
  'banca-pantorrillas': {
    exercise: 'a standing calf raise',
    position: 'standing in a calf-raise machine, shoulders under the pads, rising onto the toes',
  },
  'aductor-maquina': {
    exercise: 'a hip adduction on the adductor machine',
    position: 'seated, pressing the thigh pads inward so the legs close together',
  },
  'sillon-abductor': {
    exercise: 'a seated hip abduction',
    position: 'seated at a hip-abductor machine, pressing the thigh pads outward so the knees open',
  },
  'abdominales-cortos': {
    exercise: 'a short-range crunch',
    position: 'lying on the back, knees bent, lifting the shoulder blades a short distance off the floor, lower back staying down',
  },
  'plancha-baja': {
    exercise: 'a forearm plank',
    position: 'body in a straight line from head to heels, elbows under the shoulders, forearms on the floor',
  },
  'plancha-alta': {
    exercise: 'a high plank',
    position: 'body in a straight line, hands under the shoulders, arms straight, on the toes',
  },
  'plancha-subo-bajo': {
    exercise: 'a plank up-down',
    position: 'moving from a forearm plank up onto one hand toward a high plank, body staying straight',
  },
  escaladores: {
    exercise: 'mountain climbers',
    position: 'in a high plank, one knee driving toward the chest, the other leg extended',
  },
  'abdominales-bisagra': {
    exercise: 'a single-leg abdominal hinge',
    position: 'seated on the floor, one leg extended, torso leaning back in a controlled hinge with the core braced, then ready to crunch up',
  },
  'abdominales-oblicuos': {
    exercise: 'an oblique crunch',
    position: 'lying on the back, one knee crossed, shoulder curling toward the opposite knee',
  },
  'press-inclinado-maquina': {
    exercise: 'a plate-loaded incline chest press',
    position: 'seated at a plate-loaded incline chest-press machine, pressing the handles up along the incline',
  },
  'hip-thrust': {
    exercise: 'a barbell hip thrust',
    position: 'upper back on a bench, barbell across the hips, hips driven up until the torso is parallel to the floor, chin tucked',
  },
  'curl-muneca': {
    exercise: 'a dumbbell wrist curl',
    position: 'seated, forearms resting on the thighs, palms up, curling the wrists to lift the dumbbells',
  },
  'curl-invertido': {
    exercise: 'a reverse barbell curl',
    position: 'standing, overhand grip on a barbell, curling the bar up with elbows pinned at the sides',
  },
  'curl-muneca-invertido': {
    exercise: 'a reverse dumbbell wrist curl',
    position: 'seated, forearms resting on the thighs, palms down, extending the wrists to lift the dumbbells',
  },
};

function loadEnvFile(path) {
  const env = {};
  if (!existsSync(path)) return env;
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const raw = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eq = raw.indexOf('=');
    if (eq < 0) continue;
    const key = raw.slice(0, eq).trim();
    let value = raw.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function redact(message) {
  let out = String(message ?? '');
  for (const key of keys) {
    if (key) out = out.split(key).join('[redacted]');
  }
  out = out.replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[redacted]');
  return out.replace(/\s+/g, ' ').trim().slice(0, 220);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt) {
  return 2000 * 2 ** (attempt - 1);
}

function buildPrompt(exercise) {
  const cue = CUES[exercise.id];
  const name = cue?.exercise ?? exercise.name;
  const equipment = EQUIPMENT[exercise.equipment] ?? exercise.equipment;
  const primary = MUSCLE[exercise.primaryMuscle] ?? exercise.primaryMuscle;
  const secondary = (exercise.secondaryMuscles ?? []).map((muscle) => MUSCLE[muscle] ?? muscle);
  const secondaryClause = secondary.length
    ? `the secondary muscles (${secondary.join(', ')}) highlighted in a softer amber glow`
    : 'no secondary muscles highlighted';
  const position = cue?.position ? ` Key position: ${cue.position}.` : '';
  return [
    'Clean flat vector illustration, square 1:1, on a plain solid dark navy background (#0b1020), no gradient and no scenery.',
    `A gender-neutral athletic figure wearing a plain grey sleeveless top and shorts, performing ${name} using ${equipment}, with correct, safe technique, shown from a side or three-quarter view.${position}`,
    `The primary muscle (${primary}) is highlighted in a bright orange-red glow, and ${secondaryClause}. The rest of the body is neutral grey.`,
    'Consistent framing: one figure only, centered, fully visible, even margin.',
    'No text, no letters, no numbers, no logos, no watermark, no labels, no arrows.',
  ].join(' ');
}

function endpoint(model) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

function extractImage(payload) {
  const candidates = payload?.candidates ?? [];
  for (const candidate of candidates) {
    for (const part of candidate?.content?.parts ?? []) {
      const inline = part.inlineData || part.inline_data;
      const data = inline?.data;
      if (typeof data === 'string' && data.length > 0) return Buffer.from(data, 'base64');
    }
  }
  return null;
}

function finishReason(payload) {
  return payload?.candidates?.[0]?.finishReason || payload?.promptFeedback?.blockReason || '';
}

async function requestOnce(model, apiKey, prompt, useImageConfig, imageOnly) {
  const generationConfig = { responseModalities: imageOnly ? ['IMAGE'] : ['TEXT', 'IMAGE'] };
  if (useImageConfig) {
    generationConfig.imageConfig = { aspectRatio: '1:1' };
    if (model.startsWith('gemini-3')) generationConfig.imageConfig.imageSize = '1K';
  }
  const response = await fetch(endpoint(model), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (response.ok) {
    const payload = await response.json();
    const image = extractImage(payload);
    if (image) return { type: 'image', image };
    const reason = finishReason(payload) || 'no image part';
    const blocked = /SAFETY|PROHIBITED|BLOCK/i.test(reason);
    return { type: blocked ? 'model' : 'empty', message: `${model} ${reason}` };
  }

  const text = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  let message = parsed?.error?.message || parsed?.error?.status || text.slice(0, 400);
  const quotaIds = [];
  let retryDelaySec = 0;
  for (const detail of parsed?.error?.details ?? []) {
    const delay = String(detail?.retryDelay ?? '');
    const match = delay.match(/(\d+(?:\.\d+)?)s/);
    if (match) retryDelaySec = Math.max(retryDelaySec, Number(match[1]));
    for (const violation of detail?.violations ?? []) {
      if (violation?.quotaId) quotaIds.push(violation.quotaId);
    }
  }
  message = redact(`${response.status} ${message}`);
  const daily = quotaIds.some((id) => /PerDay/i.test(id));
  if (response.status === 429 && daily) return { type: 'quota', message: '429 daily free-tier quota' };
  if (response.status === 429) return { type: 'rate', message, retryDelaySec };
  if (response.status >= 500) return { type: 'server', message };
  const mentionsModel = /models\/|unknown model|invalid model|\bmodel\b/i.test(message);
  const modelUnavailable = /not found|not supported|does not exist|is not available|is not supported/i.test(message);
  if (response.status === 404 || (mentionsModel && modelUnavailable)) {
    return { type: 'model', message };
  }
  if (response.status === 400 && useImageConfig && /imageConfig|imageSize|aspectRatio|responseFormat/i.test(message)) {
    return { type: 'config', message };
  }
  if (response.status === 400 && imageOnly && /modalit/i.test(message)) {
    return { type: 'modality', message };
  }
  if (response.status === 401 || response.status === 403) return { type: 'badkey', message };
  return { type: 'model', message };
}

async function generateImage(prompt) {
  let lastMessage = 'request failed';
  const triedKeys = new Set();
  for (const model of MODELS) {
    let skipModel = false;
    for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
      if (skipModel) break;
      if (exhaustedKeys.has(keyIndex) || quotaBlocked.has(`${model}:${keyIndex}`)) continue;
      let useImageConfig = true;
      let imageOnly = true;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        let outcome;
        try {
          outcome = await requestOnce(model, keys[keyIndex], prompt, useImageConfig, imageOnly);
        } catch (error) {
          outcome = { type: 'server', message: redact(error?.message || error) };
        }
        if (outcome.type === 'image') {
          return { image: outcome.image, model, keyIndex };
        }
        lastMessage = outcome.message || lastMessage;
        triedKeys.add(keyIndex + 1);
        if (outcome.type === 'config' && useImageConfig) {
          useImageConfig = false;
          attempt -= 1;
          continue;
        }
        if (outcome.type === 'modality' && imageOnly) {
          imageOnly = false;
          attempt -= 1;
          continue;
        }
        if (outcome.type === 'quota') {
          quotaBlocked.add(`${model}:${keyIndex}`);
          break;
        }
        if (outcome.type === 'badkey') {
          exhaustedKeys.add(keyIndex);
          break;
        }
        if (outcome.type === 'model') {
          skipModel = true;
          break;
        }
        if ((outcome.type === 'rate' || outcome.type === 'server' || outcome.type === 'empty') && attempt < MAX_ATTEMPTS) {
          const retryMs =
            outcome.type === 'rate' && outcome.retryDelaySec > 0 && outcome.retryDelaySec <= 30
              ? Math.ceil(outcome.retryDelaySec * 1000)
              : backoffMs(attempt);
          await sleep(retryMs);
          continue;
        }
        if (outcome.type === 'rate') break;
        skipModel = outcome.type === 'server' || outcome.type === 'empty';
        break;
      }
    }
  }
  throw new Error(`keys=${[...triedKeys].join(',') || 'none'} ${lastMessage}`);
}

function capacityLeft() {
  return keys.some((_, index) => {
    if (exhaustedKeys.has(index)) return false;
    return MODELS.some((model) => !quotaBlocked.has(`${model}:${index}`));
  });
}

async function toWebp(image) {
  const webp = await sharp(image)
    .resize(640, 640, {
      fit: 'contain',
      background: { r: 11, g: 16, b: 32, alpha: 1 },
    })
    .webp({ quality: 80 })
    .toBuffer();
  const meta = await sharp(webp).metadata();
  if (meta.format !== 'webp' || meta.width !== 640 || meta.height !== 640) {
    throw new Error(`invalid webp ${meta.format} ${meta.width}x${meta.height}`);
  }
  if (webp.length < 4000) throw new Error(`webp too small (${webp.length} bytes)`);
  return webp;
}

function writeManifest(exercises) {
  const manifest = {};
  for (const exercise of exercises) {
    if (existsSync(join(outDir, `${exercise.id}.webp`))) {
      manifest[exercise.id] = `/exercises/${exercise.id}.webp`;
    }
  }
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return Object.keys(manifest).length;
}

function directoryBytes() {
  return readdirSync(outDir).reduce((sum, name) => sum + statSync(join(outDir, name)).size, 0);
}

const env = loadEnvFile(join(root, '.env.local'));
const keys = KEY_NAMES.map((name) => env[name] || process.env[name] || '').filter((value) => value.length > 0);
const exhaustedKeys = new Set();
const quotaBlocked = new Set();

if (keys.length === 0) {
  console.error('fail setup: no Gemini API key in .env.local');
  process.exit(1);
}

const onlyFlag = process.argv.indexOf('--only');
const onlyId = onlyFlag >= 0 ? process.argv[onlyFlag + 1] : null;
const exercises = JSON.parse(readFileSync(exercisesPath, 'utf8'));
if (!Array.isArray(exercises) || exercises.length === 0) {
  console.error('fail setup: exercises.json is empty');
  process.exit(1);
}
if (onlyId && !exercises.some((exercise) => exercise.id === onlyId)) {
  console.error(`fail setup: unknown id ${onlyId}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const selected = onlyId ? exercises.filter((exercise) => exercise.id === onlyId) : exercises;
let generated = 0;
let skipped = 0;
const failed = [];

for (let index = 0; index < selected.length; index += 1) {
  const exercise = selected[index];
  const dest = join(outDir, `${exercise.id}.webp`);
  if (existsSync(dest)) {
    skipped += 1;
    console.log(`skip ${exercise.id}`);
    continue;
  }
  if (!capacityLeft()) {
    failed.push(exercise.id);
    console.log(`fail ${exercise.id} all keys exhausted`);
    continue;
  }
  try {
    const { image, model, keyIndex } = await generateImage(buildPrompt(exercise));
    const webp = await toWebp(image);
    writeFileSync(dest, webp);
    generated += 1;
    const kb = Math.max(1, Math.round(webp.length / 1024));
    const keyLabel = keyIndex === 0 ? '' : ` key${keyIndex + 1}`;
    console.log(`ok ${exercise.id} ${kb}kb ${model}${keyLabel}`);
  } catch (error) {
    failed.push(exercise.id);
    console.log(`fail ${exercise.id} ${redact(error?.message || error)}`);
  }
  if (index < selected.length - 1) await sleep(BETWEEN_MS);
}

const listed = writeManifest(exercises);
const totalBytes = directoryBytes();

console.log(
  `summary generated=${generated} skipped=${skipped} failed=${failed.length} manifest=${listed} bytes=${totalBytes}`
);
if (failed.length) console.log(`failed-ids ${failed.join(',')}`);
process.exit(failed.length ? 1 : 0);
