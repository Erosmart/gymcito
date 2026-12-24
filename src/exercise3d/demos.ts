import type { ArmPose, LegPose, MuscleMap, Pose, Vec } from './figure';
import { ANKLE, FLOOR, type Kit, type Movable } from './kit';

/** Demostraciones 3D: una por ejercicio del catálogo (misma clave que exercises.json). */
export interface Demo {
  muscles: MuscleMap;
  /** Cámara: azimut (0 = de frente, 90 = su izquierda), elevación, distancia y centro. */
  view: { az: number; el: number; dist: number; center: Vec };
  /** Segundos: ida, pausa, vuelta, pausa. */
  tempo: [number, number, number, number];
  /** Qué hacer en la ida y en la vuelta. */
  cues: (rep: number) => [string, string];
  /** Repeticiones que forman un ciclo (2 si alterna lados). */
  cycle: number;
  /** Se sostiene la posición: sin repeticiones. */
  hold?: boolean;
  /** p: 0 = posición inicial, 1 = final de la ida. */
  build: (k: Kit) => (p: number, rep: number) => void;
}

const sin = (d: number) => Math.sin((d * Math.PI) / 180);
const cos = (d: number) => Math.cos((d * Math.PI) / 180);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mixV = (a: Vec, b: Vec, t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const flip = (a: Vec): Vec => [-a[0], a[1], a[2]];
/** Punto del tronco (relativo a la pelvis) con inclinación `t` hacia adelante. */
const tf = (P: Vec, t: number, l: Vec): Vec => [P[0] + l[0], P[1] + l[1] * cos(t) - l[2] * sin(t), P[2] + l[1] * sin(t) + l[2] * cos(t)];
const dirT = (t: number, l: Vec): Vec => tf([0, 0, 0], t, l);

const OVER: Vec = [-1, 0, 0]; // prono: pulgar hacia adentro
const UNDER: Vec = [1, 0, 0]; // supino
const FWD: Vec = [0, 0, 1]; // neutro
const stand: LegPose = { ankle: [0.13, ANKLE, -0.01], yaw: 10, pole: [0.15, 0, 1] };
const STAND: Vec = [0, 0.925, 0];
const T: Demo['tempo'] = [1.1, 0.35, 2.2, 0.35];
const DOWN: Demo['tempo'] = [2.2, 0.25, 1.1, 0.4];
const UP = (a = 'Subí', b = 'Bajá lento') => (): [string, string] => [a, b];

type Opt = Partial<Pick<Demo, 'tempo' | 'cues' | 'cycle' | 'hold'>>;
const demo = (muscles: MuscleMap, view: [number, number, number, Vec], build: Demo['build'], o: Opt = {}): Demo => ({
  muscles, build, view: { az: view[0], el: view[1], dist: view[2], center: view[3] },
  tempo: o.tempo ?? T, cues: o.cues ?? UP(), cycle: o.cycle ?? 1, hold: o.hold,
});
const FULL: Vec = [0, 0.88, 0];

/** Asiento con respaldo: `a` = grados hacia atrás. Devuelve la pelvis. */
function chair(k: Kit, h: number, a: number, o: { back?: number; z?: number; w?: number } = {}): Vec {
  const z = o.z ?? 0;
  const P: Vec = [0, h + 0.092, z];
  k.pad(0.4, 0.07, 0.42, [0, h - 0.035, z + 0.07]);
  const len = o.back ?? 0.66;
  if (len) {
    const c = tf(P, -a, [0, len / 2 + 0.02, -0.145]);
    k.pad(o.w ?? 0.3, len, 0.075, c, -a);
    const low = tf(P, -a, [0, 0.12, -0.2]);
    k.tube(low, [0, FLOOR + 0.04, low[2] - 0.03], 0.03);
    k.tube(low, tf(P, -a, [0, len * 0.8, -0.2]), 0.026);
  }
  k.tube([0, h - 0.07, z + 0.1], [0, FLOOR + 0.03, z + 0.1], 0.032);
  k.tube([0, FLOOR + 0.03, z - 0.32], [0, FLOOR + 0.03, z + 0.3], 0.03);
  k.tube([-0.28, FLOOR + 0.03, z - 0.32], [0.28, FLOOR + 0.03, z - 0.32], 0.03);
  return P;
}
const seated = (P: Vec, x = 0.16): LegPose => ({ ankle: [x, ANKLE, P[2] + 0.42], yaw: 8, pole: [0.12, 1, 0.6] });
/** Inclinación del pie para que quede a 90° de una tibia con dirección `s`. */
const footFor = (s: Vec, relax = 0) => (Math.atan2(-s[2], -s[1]) * 180) / Math.PI + relax;
/** Tobillo cuando el pie apoya sobre la punta. */
const onBall = (ball: Vec, pitch: number): Vec => [ball[0], ball[1] + 0.044 * cos(pitch) + 0.14 * sin(pitch), ball[2] + 0.044 * sin(pitch) - 0.14 * cos(pitch)];
const curlDir = (e: number, x = 0.05): Vec => [x, -cos(e), sin(e)];
/** Eje de un mango neutro perpendicular al antebrazo. */
const neutral = (e: number): Vec => [0, sin(e), cos(e)];
const pair = (k: Kit, size = 1) => { const a = k.dumbbell(size); const b = k.dumbbell(size); return () => { k.hold(a, 'L'); k.hold(b, 'R'); }; };
/** Palancas de máquina que van de un pivote fijo a cada mano. */
function levers(k: Kit, pivot: Vec, elbow?: (hand: Vec) => Vec) {
  const parts = [0, 1].map(() => ({ a: k.link(0.022), b: k.link(0.022), h: k.link(0.017, '#2a3042') }));
  return () => (['L', 'R'] as const).forEach((s, i) => {
    const g = k.fig.grips[s]; const sg = i ? -1 : 1;
    const out: Vec = [g.pos.x + g.axis.x * 0.0, g.pos.y, g.pos.z];
    const pv: Vec = [pivot[0] * sg, pivot[1], pivot[2]];
    const ends = [0.075, -0.075].map((d) => [g.pos.x + g.axis.x * d, g.pos.y + g.axis.y * d, g.pos.z + g.axis.z * d] as Vec);
    parts[i].h.set(ends[0], ends[1]);
    // la palanca llega al extremo del mango más lejano del cuerpo
    const tip = Math.abs(ends[0][0]) > Math.abs(ends[1][0]) + 0.01 ? ends[0] : Math.abs(ends[1][0]) > Math.abs(ends[0][0]) + 0.01 ? ends[1] : ends[0][1] > ends[1][1] ? ends[0] : ends[1];
    const e = elbow ? elbow([out[0] * sg, tip[1], tip[2]]) : ([tip[0] * sg, pivot[1], pivot[2]] as Vec);
    const eb: Vec = [e[0] * sg, e[1], e[2]];
    parts[i].a.set(pv, eb); parts[i].b.set(eb, tip);
  });
}
/** Banco plano y persona acostada boca arriba. */
const LIE: Vec = [0, 0.545, 0.22];

const curl = (k: Kit, grip: (e: number) => Vec, both = true) => {
  const put = pair(k);
  return (p: number, rep = 0) => {
    const arm = (q: number): ArmPose => { const e = mix(8, 138, q); return { upper: [0.13, -1, mix(0, 0.1, q)], fore: curlDir(e, 0.08), grip: grip(e), pole: [0.1, 0, -1] }; };
    const l = arm(both || rep % 2 === 0 ? p : 0); const r = arm(both || rep % 2 === 1 ? p : 0);
    k.pose({ pelvis: STAND, arm: l, armR: { ...r, upper: flip(r.upper!), fore: flip(r.fore!), grip: flip(r.grip!), pole: [-0.1, 0, -1] }, leg: stand });
    put();
  };
};

/** Sentadilla con barra: `z` fija la barra en una vertical (Smith). */
function squatPose(p: number, z: number, foot: number): Pose {
  const t = mix(2, 30, p);
  const y = mix(0.915, 0.5, p);
  const off = dirT(t, [0, 0.505, -0.105]);
  const P: Vec = [0, y, z - off[2]];
  return {
    pelvis: P, tilt: t, spine: 0, neck: -t * 0.5,
    arm: { hand: [0.4, y + off[1], z], grip: OVER, pole: [0.15, -1, -0.25] },
    leg: { ankle: [0.17, ANKLE, foot], yaw: 18, pole: [0.36, 0, 1] },
  };
}

/** Colgado de una barra a la altura `bar`. */
function pullup(k: Kit, p: number, bar: number, leg: (P: Vec) => LegPose) {
  const P: Vec = [0, mix(bar - 1.03, bar - 0.63, p), mix(-0.03, -0.11, p)];
  k.pose({
    pelvis: P, tilt: mix(0, -12, p), spine: mix(0, -8, p), neck: mix(-4, -4, p),
    arm: { hand: [0.32, bar, 0], grip: OVER, dir: [0.05, 1, 0.12], pole: mixV([0.8, -0.6, 0.2], [0.55, -1, -0.15], p) }, leg: leg(P),
  });
}
function pullupBar(k: Kit, bar: number) {
  k.tube([-0.62, bar, 0], [0.62, bar, 0], 0.016, '#aeb8c8');
  k.tube2([0.62, FLOOR, 0], [0.62, bar + 0.06, 0], 0.032);
  k.tube2([0.62, FLOOR + 0.03, -0.45], [0.62, FLOOR + 0.03, 0.45], 0.032);
}

/** Distancia de la cadera a los pies con la pierna estirada. */
const footZ = (hip: number) => -Math.sqrt(0.858 ** 2 - (hip - 0.15) ** 2);
/** Plancha: hombros a la altura `s`, pies en punta. */
function plank(s: number): { P: Vec; tilt: number; foot: LegPose } {
  const hip = 0.15 + (s - 0.15) * 0.655 + 0.012;
  const t = 90 - (Math.asin((s - hip) / 0.45) * 180) / Math.PI;
  return { P: [0, hip, 0], tilt: t, foot: { ankle: [0.09, 0.15, footZ(hip)], pitch: 82, toe: 82, yaw: 0, pole: [0.05, -1, 0.1] } };
}
const flatHand = (at: Vec): ArmPose => ({ hand: at, dir: [0, 0, 1], grip: OVER, curl: 0.05, pole: [0.5, 0, -1] });

/** Acostado boca arriba en el piso. */
function crunch(k: Kit, tilt: number, spine: number, leg: LegPose, legR: LegPose, twist = 0, P: Vec = [0, 0.092, -0.1]) {
  const base: Pose = { pelvis: P, tilt, spine, twist, neck: spine > 5 ? 8 : 0, arm: { upper: [1, 0, 0] }, leg, legR };
  k.pose(base);
  const h = k.fig.pos('head'); const a = tilt + spine;
  const at = (s: number): Vec => {
    const l: Vec = [s * 0.115, 0.075, -0.045];
    const y = (twist * Math.PI) / 180;
    const tw: Vec = [l[0] * Math.cos(y) + l[2] * Math.sin(y), l[1], -l[0] * Math.sin(y) + l[2] * Math.cos(y)];
    return add([h.x, h.y, h.z], dirT(a, tw));
  };
  const arm = (s: number): ArmPose => ({ hand: at(s), dir: add([0, 0, 0], [-s * 0.75, ...(dirT(a, [0, 0.55, -0.3]).slice(1) as [number, number])]), grip: dirT(a, [0, 1, 0.2]), curl: 0.25, pole: add([s, 0, 0], dirT(a, [0, 0.25, 0.1])) });
  k.pose({ ...base, arm: arm(1), armR: arm(-1) });
}

export const DEMOS: Record<string, Demo> = {
  // ───────────── Pecho ─────────────
  'press-pecho-sentado': demo({ chest: 1, frontDelt: 0.5, triceps: 0.5 }, [48, 12, 4.1, [0, 0.82, 0.12]], (k) => {
    const P = chair(k, 0.43, 6); const S = tf(P, -6, [0, 0.45, 0]);
    k.tube2([0.44, FLOOR, -0.38], [0.44, 1.62, -0.38], 0.03); k.tube([-0.44, 1.62, -0.38], [0.44, 1.62, -0.38], 0.03);
    const lv = levers(k, [0.44, 1.6, -0.34], (h) => [0.5, h[1] + 0.02, h[2] - 0.1]);
    return (p) => {
      k.pose({ pelvis: P, tilt: -6, protract: -6, arm: { hand: [mix(0.37, 0.25, p), S[1] - 0.11, S[2] + mix(0.2, 0.55, p)], grip: OVER, pole: [1, -0.55, -0.35] }, leg: seated(P) });
      lv();
    };
  }, { cues: UP('Empujá', 'Volvé lento') }),
  'banca-convergente': demo({ chest: 1, frontDelt: 0.5, triceps: 0.5 }, [40, 16, 4.1, [0, 0.82, 0.12]], (k) => {
    const P = chair(k, 0.43, 12); const S = tf(P, -12, [0, 0.45, 0]);
    k.tube2([0.3, FLOOR, -0.45], [0.3, 1.75, -0.45], 0.03); k.tube([-0.3, 1.75, -0.45], [0.3, 1.75, -0.45], 0.03);
    const lv = levers(k, [0.3, 1.72, -0.42], (h) => [h[0] + 0.12, h[1] + 0.1, h[2] - 0.08]);
    return (p) => {
      k.pose({ pelvis: P, tilt: -12, protract: -6, arm: { hand: [mix(0.42, 0.13, p), S[1] - 0.09 + 0.05 * p, S[2] + mix(0.2, 0.505, p)], grip: [-1, 0.25, 0], pole: [1, -0.5, -0.35] }, leg: seated(P) });
      lv();
    };
  }, { cues: UP('Empujá y juntá', 'Volvé lento') }),
  'press-inclinado-mancuernas': demo({ upperChest: 1, chest: 0.6, frontDelt: 0.6, triceps: 0.5 }, [55, 14, 4.2, [0, 0.8, 0]], (k) => {
    const a = 55; const P = chair(k, 0.42, a, { back: 0.72, z: 0.15 }); const S = tf(P, -a, [0, 0.45, 0]); const put = pair(k, 1.2);
    return (p) => {
      k.pose({ pelvis: P, tilt: -a, protract: -6, neck: 6, arm: { hand: [mix(0.4, 0.2, p), S[1] + mix(0.1, 0.565, p), S[2] + mix(0.1, 0.06, p)], dir: [0, 1, 0], grip: [-1, 0, 0.12], pole: [1, -0.8, 0.45] }, leg: seated(P, 0.2) });
      put();
    };
  }),
  'press-inclinado-maquina': demo({ upperChest: 1, chest: 0.6, frontDelt: 0.6, triceps: 0.5 }, [55, 12, 4.3, [0, 0.85, 0]], (k) => {
    const a = 42; const P = chair(k, 0.42, a, { back: 0.7, z: 0.15 }); const S = tf(P, -a, [0, 0.45, 0]);
    const n: Vec = [0, sin(58), cos(58)];
    k.tube2([0.46, FLOOR, -0.75], [0.46, 1.28, -0.75], 0.032); k.tube([-0.46, 1.28, -0.75], [0.46, 1.28, -0.75], 0.03); k.tube2([0.46, FLOOR + 0.03, -0.8], [0.46, FLOOR + 0.03, 0.2], 0.03);
    const lv = levers(k, [0.46, 1.26, -0.72], (h) => [0.5, h[1] + 0.02, h[2] - 0.06]);
    const w = [k.barbell(0.34, 0.16), k.barbell(0.34, 0.16)];
    return (p) => {
      const h = add([mix(0.36, 0.23, p), S[1] - 0.02, S[2]], n, mix(0.17, 0.53, p));
      k.pose({ pelvis: P, tilt: -a, protract: -6, neck: 6, arm: { hand: h, grip: OVER, pole: [1, -0.7, 0.2] }, leg: seated(P, 0.2) });
      lv();
      w.forEach((m, i) => m.at([(i ? -1 : 1) * 0.66, mix(1.26, h[1], 0.55), mix(-0.72, h[2], 0.55)]));
    };
  }, { cues: UP('Empujá', 'Bajá lento') }),
  mariposa: demo({ chest: 1, frontDelt: 0.45 }, [30, 20, 4.1, [0, 0.86, 0.12]], (k) => {
    const P = chair(k, 0.43, 4); const S = tf(P, -4, [0, 0.45, 0]);
    k.tube([0, 0.7, -0.24], [0, 1.72, -0.24], 0.034); k.tube([-0.2, 1.72, -0.1], [0.2, 1.72, -0.1], 0.03); k.tube([0, 1.72, -0.24], [0, 1.72, -0.1], 0.03);
    const L = [0, 1].map(() => ({ a: k.link(0.022), b: k.link(0.022), h: k.link(0.018, '#2a3042') }));
    return (p) => {
      const t = mix(2, 80, p); const e = mix(16, 26, p);
      k.pose({ pelvis: P, tilt: -4, protract: mix(-10, 2, p), arm: { upper: [cos(t), -0.1, sin(t)], fore: [cos(t + e), 0.02, sin(t + e)], grip: [0, 1, 0], pole: [0.4, -0.3, -1] }, leg: seated(P) });
      (['L', 'R'] as const).forEach((s, i) => {
        const g = k.grip(s); const sg = i ? -1 : 1; const pv: Vec = [0.2 * sg, 1.72, S[2] - 0.06];
        const out: Vec = [g.x + cos(t) * 0.0, 1.72, g.z];
        L[i].a.set(pv, out); L[i].b.set(out, [g.x, g.y - 0.09, g.z]); L[i].h.set([g.x, g.y - 0.08, g.z], [g.x, g.y + 0.08, g.z]);
      });
    };
  }, { cues: UP('Cerrá', 'Abrí lento') }),

  // ───────────── Espalda ─────────────
  'jalon-pecho': demo({ lats: 1, midBack: 0.6, biceps: 0.5, rearDelt: 0.3 }, [140, 10, 4.9, [0, 1.05, 0.2]], (k) => {
    const P = chair(k, 0.45, 0, { back: 0 }); const st = k.stack(0, 0.95, 2.2);
    k.tube([0, 2.2, 0.95], [0, 2.2, 0.16], 0.034); k.pulley([0, 2.14, 0.2]);
    const r = k.roller(0.46, 0.055); r.at([0, P[1] + 0.135, 0.26]); k.tube([0, 0.4, 0.42], [0, P[1] + 0.1, 0.3], 0.024);
    const bar = k.barbell(1.1, 0); const c = k.cable();
    return (p) => {
      const t = mix(-4, -16, p); const S = tf(P, t, [0, 0.45, 0]);
      const h: Vec = [mix(0.44, 0.42, p), mix(1.54, S[1] - 0.02, p), mix(0.12, S[2] + 0.22, p)];
      k.pose({ pelvis: P, tilt: t, spine: mix(0, -6, p), neck: mix(-6, 6, p), shrug: mix(4, -6, p), arm: { hand: h, grip: OVER, dir: [0.1, 1, 0.1], pole: mixV([0.7, -0.5, 0.1], [0.45, -1, -0.35], p) }, leg: seated(P) });
      k.both(bar); const m = k.grip('L'); c.set([0, 2.1, 0.22], [0, m.y, m.z]); st.lift(1.54 - m.y);
    };
  }, { cues: UP('Bajá la barra', 'Subí lento') }),
  dominadas: demo({ lats: 1, midBack: 0.6, biceps: 0.6, rearDelt: 0.3, abs: 0.3 }, [150, 6, 5.6, [0, 1.25, 0]], (k) => {
    pullupBar(k, 2.18);
    return (p) => pullup(k, p, 2.18, (P) => ({ ankle: [0.07, P[1] - 0.68, P[2] - 0.42], pole: [0.08, -0.4, 1], pitch: 65, yaw: 0 }));
  }),
  'dominadas-asistidas': demo({ lats: 1, midBack: 0.6, biceps: 0.6, rearDelt: 0.3 }, [140, 8, 5.7, [0, 1.25, 0.1]], (k) => {
    pullupBar(k, 2.18); const st = k.stack(0, 0.75, 1.9); k.tube([-0.62, 1.9, 0], [-0.17, 1.9, 0.75], 0.026); k.tube([0.62, 1.9, 0], [0.17, 1.9, 0.75], 0.026);
    const pad = k.pad(0.46, 0.08, 0.36, [0, 0, 0]); const a = k.link(0.026);
    return (p) => {
      let P: Vec = [0, 0, 0];
      pullup(k, p, 2.18, (q) => { P = q; return { ankle: [0.1, q[1] - 0.47, q[2] - 0.42], pole: [0.02, 0, 1], pitch: 82, yaw: 0 }; });
      pad.position.set(0, P[1] - 0.525, P[2] - 0.1); a.set([0, P[1] - 0.56, P[2] - 0.05], [0, P[1] - 0.62, 0.72]); st.lift(mix(0.43, 0, p));
    };
  }),
  'dominadas-negativas': demo({ lats: 1, midBack: 0.6, biceps: 0.6, rearDelt: 0.3, forearmFlex: 0.4 }, [150, 6, 5.6, [0, 1.2, 0]], (k) => {
    pullupBar(k, 2.1); k.pad(0.5, 0.36, 0.34, [0, 0.17, 0.36], 0, '#8fa3c8');
    return (p) => pullup(k, 1 - p, 2.1, (P) => ({ ankle: [0.07, P[1] - 0.7, P[2] - 0.4], pole: [0.08, -0.4, 1], pitch: 65, yaw: 0 }));
  }, { tempo: [4, 0.4, 0.9, 0.6], cues: UP('Bajá en 3 a 5 segundos', 'Subí con ayuda del cajón') }),
  'remo-maquina': demo({ midBack: 1, lats: 1, rearDelt: 0.5, biceps: 0.5 }, [125, 14, 4.2, [0, 0.82, 0.25]], (k) => {
    const P = chair(k, 0.45, 0, { back: 0 }); const S: Vec = [0, P[1] + 0.45, 0];
    k.pad(0.26, 0.36, 0.07, [0, S[1] - 0.14, 0.2]); k.tube([0, S[1] - 0.14, 0.24], [0, S[1] - 0.14, 0.95], 0.03);
    const st = k.stack(0, 0.98, 1.7); k.tube([0, FLOOR + 0.03, 0.2], [0, FLOOR + 0.03, 0.95], 0.03); k.tube2([0, 0.2, 0.7], [0.28, 0.2, 0.7], 0.026);
    const lv = levers(k, [0.28, 0.2, 0.7], (h) => [0.28, h[1] - 0.1, h[2] + 0.03]);
    return (p) => {
      k.pose({ pelvis: P, tilt: mix(3, 0, p), spine: mix(2, -5, p), protract: mix(6, -16, p), arm: { hand: [mix(0.21, 0.25, p), S[1] - mix(0.17, 0.25, p), mix(0.57, 0.17, p)], grip: [0, 1, 0.15], pole: [0.3, -0.45, -1] }, leg: seated(P, 0.2) });
      lv(); st.lift(0.3 * p);
    };
  }, { cues: UP('Tirá de los codos', 'Estirá lento') }),
  'remo-mancuerna': demo({ lats: 1, midBack: 0.7, rearDelt: 0.5, biceps: 0.5 }, [62, 14, 4, [0.05, 0.62, 0.1]], (k) => {
    k.bench(0.45, 0.2, 1.15); const d = k.dumbbell(1.25);
    return (p) => {
      const P: Vec = [0.13, 0.9, -0.1]; const t = 77; const S = tf(P, t, [0.2, 0.45, 0]);
      k.pose({
        pelvis: P, tilt: t, spine: 0, neck: -12, twist: mix(-3, 5, p),
        arm: { hand: [mix(0.33, 0.27, p), mix(S[1] - 0.575, 0.86, p), mix(S[2], 0.1, p)], grip: FWD, pole: [0.25, 0.5, -1] },
        armR: { hand: [-0.09, 0.465, S[2] + 0.02], dir: [0, 0, 1], grip: [1, 0, 0], curl: 0.05, pole: [-0.4, 0, -1] },
        leg: { ankle: [0.36, ANKLE, -0.16], yaw: 6, pole: [0.1, 0, 1] },
        legR: { ankle: [0.02, 0.52, -0.52], pole: [0, -1, 0.35], pitch: 88, yaw: 0 },
      });
      k.hold(d, 'L');
    };
  }, { cues: UP('Llevá el codo a la cadera', 'Bajá lento') }),
  'banco-lumbar': demo({ lowerBack: 1, glutes: 0.7, hams: 0.6 }, [78, 8, 4.2, [0, 0.72, 0.1]], (k) => {
    const A: Vec = [0.1, 0.24, -0.53]; const d: Vec = [0, sin(45), cos(45)]; const P = add([0, A[1], A[2]], d, 0.862); const n: Vec = [0, -sin(45), cos(45)];
    const c = add(add(P, d, -0.17), n, 0.135); k.pad(0.36, 0.3, 0.09, c, 45);
    k.tube(add(c, n, 0.04), [0, FLOOR + 0.03, c[2] + 0.1], 0.032); k.tube([0, FLOOR + 0.03, -0.75], [0, FLOOR + 0.03, 0.55], 0.032);
    const r = k.roller(0.42, 0.045); r.at(add([0, A[1] + 0.06, A[2]], n, -0.11)); k.tube([0, FLOOR + 0.03, -0.66], [0, 0.3, -0.66], 0.026);
    k.pad(0.4, 0.03, 0.3, [0, 0.13, -0.5], 45, '#8fa3c8'); k.tube([-0.24, FLOOR + 0.03, 0.5], [0.24, FLOOR + 0.03, 0.5], 0.03);
    return (p) => {
      const t = mix(112, 46, p); const s = mix(12, 0, p); const o = t + s * 0.7;
      const at = (x: number, z: number): Vec => add(tf(P, o, [x, 0.36, z]), [0, 0, 0]);
      k.pose({ pelvis: P, tilt: t, spine: s, neck: -4,
        arm: { hand: at(-0.09, 0.185), dir: [-1, 0, 0].concat() as Vec, grip: dirT(o, [0, 1, 0]), curl: 0.15, pole: add([0.7, 0, 0], dirT(o, [0, -0.8, 0.3])) },
        armR: { hand: at(0.09, 0.215), dir: [1, 0, 0], grip: dirT(o, [0, 1, 0]), curl: 0.15, pole: add([-0.7, 0, 0], dirT(o, [0, -0.8, 0.3])) },
        leg: { ankle: A, pitch: 45, yaw: 0, pole: [0, -0.5, 1] } });
    };
  }, { cues: UP('Subí hasta quedar recto', 'Bajá lento') }),

  // ───────────── Hombros ─────────────
  'press-militar-maquina': demo({ frontDelt: 1, sideDelt: 0.8, triceps: 0.5, traps: 0.3 }, [45, 8, 4.5, [0, 0.98, 0.05]], (k) => {
    const P = chair(k, 0.45, 8); const S = tf(P, -8, [0, 0.45, 0]);
    k.tube2([0.46, FLOOR, -0.42], [0.46, 1.3, -0.42], 0.032); k.tube([-0.46, 1.3, -0.42], [0.46, 1.3, -0.42], 0.03);
    const lv = levers(k, [0.46, 1.25, -0.4], (h) => [0.5, h[1], h[2] - 0.06]);
    return (p) => { k.pose({ pelvis: P, tilt: -8, arm: { hand: [mix(0.36, 0.27, p), S[1] + mix(0.1, 0.6, p), S[2] + mix(0.13, 0.07, p)], dir: [0, 1, 0], grip: OVER, pole: [0.8, -1, 0.25] }, leg: seated(P, 0.2) }); lv(); };
  }, { cues: UP('Empujá', 'Bajá lento') }),
  'press-militar-mancuernas': demo({ frontDelt: 1, sideDelt: 0.8, triceps: 0.5, traps: 0.3 }, [32, 8, 4.6, [0, 1.0, 0.05]], (k) => {
    const P = chair(k, 0.45, 8); const S = tf(P, -8, [0, 0.45, 0]); const put = pair(k, 1.1);
    return (p) => { k.pose({ pelvis: P, tilt: -8, arm: { hand: [mix(0.43, 0.2, p), S[1] + mix(0.13, 0.6, p), S[2] + mix(0.07, 0.05, p)], dir: [0, 1, 0], grip: OVER, pole: [1, -1, 0.3] }, leg: seated(P, 0.2) }); put(); };
  }, { cues: UP('Empujá', 'Bajá lento') }),
  'vuelos-laterales': demo({ sideDelt: 1, traps: 0.35, frontDelt: 0.3 }, [18, 8, 4.4, FULL], (k) => {
    const put = pair(k, 0.85);
    return (p) => { const a = mix(9, 86, p); k.pose({ pelvis: STAND, tilt: 4, arm: { upper: [sin(a), -cos(a), 0.12], fore: [sin(a - 5), -cos(a - 5), 0.32], grip: FWD, pole: [0.2, 0.1, -1] }, leg: stand }); put(); };
  }, { cues: UP('Subí hasta el hombro') }),
  'elevacion-lateral-polea': demo({ sideDelt: 1, traps: 0.35 }, [14, 8, 4.8, [-0.1, 0.9, 0]], (k) => {
    const st = k.stack(-0.92, 0, 2); k.pulley([-0.74, 0.1, 0.08]); k.tube([-0.75, 0.1, 0], [-0.75, 0.1, 0.08], 0.02); const c = k.cable(); const h = k.link(0.016, '#2a3042');
    return (p) => {
      const a = mix(-6, 86, p); const z = mix(0.4, 0.12, p);
      k.pose({ pelvis: STAND, arm: { upper: [sin(a) + 0.08, -cos(a), z], fore: [sin(a - 4), -cos(a), z + 0.14], grip: mixV([0.4, 0, 1], FWD, p), pole: [0.3, 0.1, -1] },
        armR: { hand: [-0.2, 0.98, 0.07], dir: [0.6, -0.5, 0.6], grip: [0.3, 0.5, -0.6], curl: 0.25, pole: [-1, 0, -0.5] }, leg: stand });
      const g = k.fig.grips.L; const q = g.pos; h.set(q.clone().addScaledVector(g.axis, 0.06), q.clone().addScaledVector(g.axis, -0.06)); c.set([-0.74, 0.1, 0.1], q); st.lift(0.42 * p);
    };
  }, { cues: UP('Subí hasta el hombro') }),
  'vuelos-frontales': demo({ frontDelt: 1, sideDelt: 0.35, upperChest: 0.35 }, [58, 8, 4.3, [0, 0.88, 0.15]], (k) => {
    const put = pair(k, 0.85);
    return (p) => { const a = mix(10, 88, p); k.pose({ pelvis: STAND, arm: { upper: [0.06, -cos(a), sin(a)], fore: [-0.02, -cos(a + 5), sin(a + 5)], grip: OVER, pole: [0.7, 0, -0.5] }, leg: stand }); put(); };
  }, { cues: UP('Subí hasta el hombro') }),
  'elevacion-frontal-polea': demo({ frontDelt: 1, sideDelt: 0.35, upperChest: 0.35 }, [62, 8, 4.7, [0, 0.9, -0.1]], (k) => {
    const st = k.stack(0, -1.0, 2); k.pulley([0, 0.1, -0.82]); k.tube([0, 0.1, -1], [0, 0.1, -0.82], 0.02); const bar = k.barbell(0.5, 0); const c = k.cable();
    return (p) => {
      const a = mix(14, 88, p);
      k.pose({ pelvis: STAND, tilt: 3, arm: { upper: [-0.08, -cos(a), sin(a)], fore: [-0.1, -cos(a + 5), sin(a + 5)], grip: OVER, pole: [0.7, 0, -0.5] }, leg: { ...stand, ankle: [0.17, ANKLE, 0] } });
      k.both(bar); const g = k.grip('L'); c.set([0, 0.1, -0.8], [0, g.y, g.z]); st.lift(0.45 * p);
    };
  }, { cues: UP('Subí hasta el hombro') }),
  'encogimiento-hombro-barra': demo({ traps: 1, forearmFlex: 0.4 }, [150, 10, 4.3, FULL], (k) => {
    const b = k.barbell(1.7, 0.2);
    return (p) => { k.pose({ pelvis: STAND, tilt: 3, neck: -2, shrug: mix(-4, 20, p), arm: { upper: [0.06, -1, 0.13], fore: [0.05, -1, 0.16], grip: OVER, pole: [0.5, 0, -1] }, leg: stand }); k.both(b); };
  }, { cues: UP('Hombros a las orejas') }),

  // ───────────── Bíceps y antebrazo ─────────────
  'curl-alternado': demo({ biceps: 1, forearmFlex: 0.4 }, [30, 8, 4.2, FULL], (k) => curl(k, () => UNDER, false), { cycle: 2, cues: (r) => [r % 2 ? 'Subí el derecho' : 'Subí el izquierdo', 'Bajá lento'] }),
  'curl-martillo': demo({ biceps: 1, forearmExt: 0.6, forearmFlex: 0.4 }, [48, 8, 4.2, FULL], (k) => curl(k, neutral)),
  'curl-21': demo({ biceps: 1, forearmFlex: 0.4 }, [48, 8, 4.2, FULL], (k) => {
    const c = curl(k, () => UNDER);
    return (p, rep) => c(rep % 3 === 0 ? p * 0.62 : rep % 3 === 1 ? mix(0.62, 1, p) : p);
  }, { cycle: 3, cues: (r) => ([['Mitad de abajo (7 reps)', 'Bajá lento'], ['Mitad de arriba (7 reps)', 'Hasta 90°'], ['Completo (7 reps)', 'Bajá lento']] as [string, string][])[r % 3] }),
  'curl-inclinado': demo({ biceps: 1, forearmFlex: 0.4 }, [68, 8, 4.2, [0, 0.72, 0]], (k) => {
    const a = 42; const P = chair(k, 0.45, a, { back: 0.72, z: 0.12 }); const put = pair(k);
    return (p) => { const e = mix(0, 128, p); k.pose({ pelvis: P, tilt: -a, neck: 14, arm: { upper: [0.12, -1, -0.03], fore: curlDir(e, 0.1), grip: UNDER, pole: [0.1, 0, -1] }, leg: seated(P) }); put(); };
  }),
  'banco-scott': demo({ biceps: 1, forearmFlex: 0.4 }, [62, 12, 4, [0, 0.78, 0.22]], (k) => {
    const P: Vec = [0, 0.565, 0]; k.pad(0.36, 0.07, 0.36, [0, 0.435, 0]); k.tube([0, 0.4, 0], [0, FLOOR + 0.03, 0], 0.032); k.tube([0, FLOOR + 0.03, -0.25], [0, FLOOR + 0.03, 0.75], 0.03); k.tube([-0.28, FLOOR + 0.03, 0.7], [0.28, FLOOR + 0.03, 0.7], 0.03);
    const a = 48; const S = tf(P, 10, [0, 0.45, 0]); const u: Vec = [0, -cos(a), sin(a)]; const n: Vec = [0, sin(a), cos(a)];
    const c = add(add(S, u, 0.2), n, -0.0); k.pad(0.56, 0.4, 0.07, [0, c[1] - 0.07, c[2] - 0.015], -(90 - a) + 0, undefined);
    k.tube([0, c[1] - 0.1, c[2]], [0, FLOOR + 0.03, c[2]], 0.032);
    const b = k.ezbar();
    return (p) => {
      const e = mix(6, 118, p);
      k.pose({ pelvis: P, tilt: 10, spine: 4, neck: 8, arm: { upper: add(u, [-0.1, 0, 0]), fore: [0.0, -cos(a + e), sin(a + e)], grip: UNDER, pole: [0.1, -1, -0.6] }, leg: { ...seated(P, 0.2), ankle: [0.24, ANKLE, 0.36], pole: [0.35, 1, 0.6] } });
      k.both(b);
    };
  }),
  'curl-invertido': demo({ forearmExt: 1, biceps: 0.6 }, [42, 8, 4.2, FULL], (k) => {
    const b = k.barbell(1.3, 0.12);
    return (p) => { const e = mix(10, 128, p); k.pose({ pelvis: STAND, arm: { upper: [0.04, -1, mix(0.02, 0.08, p)], fore: curlDir(e, 0), grip: OVER, pole: [0.1, 0, -1] }, leg: stand }); k.both(b); };
  }),
  'curl-muneca': wristCurl(true),
  'curl-muneca-invertido': wristCurl(false),

  // ───────────── Tríceps ─────────────
  'press-frances': demo({ triceps: 1 }, [62, 16, 4.1, [0, 0.62, -0.12]], (k) => {
    k.bench(0.45, -0.24, 1.25); const b = k.ezbar();
    return (p) => {
      const e = mix(4, 112, p); const a = mix(4, 14, p);
      k.pose({ pelvis: LIE, tilt: -90, neck: 4, arm: { upper: [-0.05, cos(a), -sin(a)], fore: [-0.03, cos(a + e), -sin(a + e)], grip: OVER, pole: [0.1, 1, 0.4] }, leg: { ankle: [0.2, ANKLE, 0.62], yaw: 10, pole: [0.2, 1, 0.3] } });
      k.both(b);
    };
  }, { tempo: DOWN, cues: UP('Bajá lento a la frente', 'Extendé los codos') }),
  fondera: demo({ triceps: 1, chest: 0.5, frontDelt: 0.4 }, [58, 10, 4.1, [0, 0.8, 0.12]], (k) => {
    const P = chair(k, 0.46, 4); const S = tf(P, 4, [0, 0.45, 0]);
    k.tube2([0.4, FLOOR, -0.45], [0.4, 1.05, -0.45], 0.032); k.tube([-0.4, 1.05, -0.45], [0.4, 1.05, -0.45], 0.03);
    const lv = levers(k, [0.4, 1.0, -0.42], (h) => [0.4, h[1] + 0.02, h[2] - 0.1]);
    return (p) => { k.pose({ pelvis: P, tilt: 4, spine: 2, shrug: mix(3, -5, p), arm: { hand: [0.3, mix(S[1] - 0.17, S[1] - 0.57, p), mix(0.12, 0.13, p)], dir: [0, -0.85, 0.5], grip: [0, 0.5, 0.85], pole: [0.25, 0.3, -1] }, leg: seated(P, 0.18) }); lv(); };
  }, { cues: UP('Empujá hacia abajo', 'Subí lento') }),
  'triceps-polea-barra': demo({ triceps: 1 }, [58, 8, 4.8, [0, 1.0, 0.25]], (k) => {
    const st = k.stack(0, 0.85, 2.12); k.tube([0, 2.12, 0.85], [0, 2.12, 0.42], 0.03); k.pulley([0, 2.06, 0.42]); const b = k.barbell(0.52, 0); const c = k.cable();
    return (p) => {
      const e = mix(108, 8, p);
      k.pose({ pelvis: [0, 0.922, -0.03], tilt: 9, neck: -4, arm: { upper: [0.02, -1, 0.04], fore: curlDir(e, -0.12), grip: OVER, pole: [0.1, 0, -1] }, leg: stand });
      k.both(b); const g = k.grip('L'); c.set([0, 2.02, 0.42], [0, g.y, g.z]); st.lift(0.4 * p);
    };
  }, { cues: UP('Extendé los codos', 'Subí lento') }),

  // ───────────── Piernas ─────────────
  'sentadilla-smith': demo({ quads: 1, glutes: 0.8, hams: 0.4, lowerBack: 0.3 }, [55, 8, 4.8, [0, 0.95, 0]], (k) => {
    k.tube2([0.72, FLOOR, 0], [0.72, 2.05, 0], 0.02, '#aeb8c8'); k.tube2([0.72, 2.05, -0.3], [0.72, 2.05, 0.3], 0.03); k.tube2([0.72, FLOOR + 0.03, -0.45], [0.72, FLOOR + 0.03, 0.45], 0.032); k.tube([-0.72, 2.05, -0.3], [0.72, 2.05, -0.3], 0.03);
    k.tube2([0.72, FLOOR, -0.3], [0.72, 2.05, -0.3], 0.03);
    const b = k.barbell(1.9, 0.2);
    return (p) => { k.pose(squatPose(p, 0, 0.1)); b.at([0, k.grip('L').y, 0]); };
  }, { tempo: DOWN, cues: UP('Bajá controlado', 'Empujá el piso') }),
  'sentadilla-isometrica': demo({ quads: 1, glutes: 0.6 }, [62, 8, 4.3, [0, 0.72, 0.12]], (k) => {
    k.pad(1.5, 1.9, 0.06, [0, 0.95 + FLOOR, -0.14], 0, '#dfe5ee');
    return (p) => { k.pose({ pelvis: [0, 0.515, 0], tilt: 0, spine: mix(0, -1.5, p), arm: { hand: [0.15, 0.62, 0.3], dir: [0, -0.1, 1], grip: OVER, curl: 0.05, pole: [0.7, 0, -0.6] }, leg: { ankle: [0.14, ANKLE, 0.42], yaw: 6, pole: [0.08, 1, 1] } }); };
  }, { hold: true, tempo: [1.8, 0.2, 2, 0.2], cues: UP('Mantené · inhalá', 'Mantené · exhalá') }),
  'prensa-45': demo({ quads: 1, glutes: 0.7, hams: 0.4 }, [72, 10, 5, [0, 0.72, 0.15]], (k) => {
    const P: Vec = [0, 0.42, -0.35]; const a = 52; const d: Vec = [0, sin(45), cos(45)];
    k.pad(0.4, 0.72, 0.08, tf(P, -a, [0, 0.36, -0.15]), -a); k.pad(0.42, 0.08, 0.34, add(P, [0, -0.12, 0.09]), -12);
    const low = add(P, [0, -0.16, 0.05]); k.tube(low, [0, FLOOR + 0.03, low[2]], 0.035); k.tube(tf(P, -a, [0, 0.55, -0.2]), [0, FLOOR + 0.03, -0.95], 0.03); k.tube([0, FLOOR + 0.03, -0.95], [0, FLOOR + 0.03, 0.82], 0.032);
    const base = add(P, [0, -0.02, 0.1]); k.tube2(add([0.36, base[1] - 0.12, base[2] + 0.12], d, 0), add([0.36, base[1] - 0.12, base[2] + 0.12], d, 1.35), 0.024, '#aeb8c8');
    k.tube2([0.36, FLOOR, 0.82], [0.36, 1.25, 0.82], 0.03); k.tube([-0.36, 1.22, 0.82], [0.36, 1.22, 0.82], 0.026); k.tube2([0.36, FLOOR + 0.03, -0.13], [0.36, FLOOR + 0.03, 0.82], 0.03); k.tube2([0.36, 0.28, -0.13], [0.36, FLOOR, -0.13], 0.026); k.tube([-0.36, FLOOR + 0.03, 0.82], [0.36, FLOOR + 0.03, 0.82], 0.03); k.tube2([0.24, 0.36, -0.36], [0.33, 0.36, -0.36], 0.018, '#2a3042');
    const plate = k.pad(0.66, 0.05, 0.5, [0, 0, 0], 0, '#8fa3c8'); plate.rotation.x = Math.PI / 4; const w = k.barbell(1.15, 0.2);
    return (p) => {
      const L = mix(0.835, 0.5, p); const f = add(add(P, d, L), [0, 0.03, -0.03]);
      k.pose({ pelvis: P, tilt: mix(-a, -a, p), neck: 14, arm: { hand: [0.29, 0.38, -0.3], grip: [0, 0.2, 1], pole: [0.8, 0.2, -1] }, leg: { ankle: [0.16, f[1], f[2]], pitch: -135, yaw: 0, pole: [0.32, 1, -0.55] } });
      const c = add([0, f[1], f[2]], d, 0.115); plate.position.set(c[0], c[1], c[2]); w.at(add(c, d, 0.13));
    };
  }, { tempo: DOWN, cues: UP('Bajá controlado', 'Empujá con todo el pie') }),
  'banca-cuadriceps': demo({ quads: 1 }, [62, 10, 4.2, [0, 0.8, 0.15]], (k) => {
    const P = chair(k, 0.54, 10); const K: Vec = [0.11, P[1] + 0.015, P[2] + 0.42]; k.tube2([0.12, 0.49, -0.05], [0.25, 0.49, -0.05], 0.018); k.tube2([0.25, 0.49, -0.05], [0.25, 0.66, -0.05], 0.018, '#2a3042');
    const r = k.roller(0.42, 0.05); const a = k.link(0.024); const b = k.link(0.024);
    return (p) => {
      const e = mix(-8, 84, p); const s: Vec = [0, -cos(e), sin(e)]; const A = add(K, s, 0.44);
      k.pose({ pelvis: P, tilt: -10, arm: { hand: [0.25, 0.6, -0.04], grip: FWD, pole: [0.4, 0, -1] }, leg: { ankle: A, pitch: footFor(s, 6), yaw: 0, pole: [0, 1, 0.5] } });
      const n: Vec = [0, sin(e), cos(e)]; const q = add(add([0, A[1], A[2]], s, -0.05), n, 0.095); r.at(q); a.set([0.27, K[1], K[2]], [0.27, q[1], q[2]]); b.set([0.27, q[1], q[2]], [0.18, q[1], q[2]]);
    };
  }, { cues: UP('Extendé las rodillas') }),
  'sillon-isquios': demo({ hams: 1, calves: 0.3 }, [62, 10, 4.2, [0, 0.8, 0.2]], (k) => {
    const P = chair(k, 0.56, 14); const K: Vec = [0.11, P[1] + 0.015, P[2] + 0.42];
    const t = k.roller(0.44, 0.05); t.at([0, K[1] + 0.12, K[2] - 0.06]); k.tube([0.25, 0.5, 0.2], [0.25, K[1] + 0.12, K[2] - 0.06], 0.02);
    const r = k.roller(0.42, 0.05); const a = k.link(0.024);
    return (p) => {
      const e = mix(80, -14, p); const s: Vec = [0, -cos(e), sin(e)]; const A = add(K, s, 0.44);
      k.pose({ pelvis: P, tilt: -14, neck: 6, arm: { hand: [0.24, P[1] + 0.13, 0.3], grip: [0, 0.5, 1], pole: [0.6, -0.3, -1] }, leg: { ankle: A, pitch: footFor(s, 0), yaw: 0, pole: [0, 1, 0.5] } });
      const n: Vec = [0, sin(e), cos(e)]; const q = add(add([0, A[1], A[2]], s, -0.06), n, -0.1); r.at(q); a.set([0.27, K[1], K[2]], [0.23, q[1], q[2]]);
    };
  }, { cues: UP('Llevá los talones atrás', 'Volvé lento') }),
  'banca-isquios': demo({ hams: 1, calves: 0.3 }, [62, 12, 4.3, [0, 0.6, -0.1]], (k) => {
    k.pad(0.42, 0.08, 1.2, [0, 0.54, 0.22]); for (const z of [-0.2, 0.62]) { k.tube([0, 0.5, z], [0, FLOOR + 0.03, z], 0.03); k.tube([-0.26, FLOOR + 0.03, z], [0.26, FLOOR + 0.03, z], 0.03); } k.tube([0, 0.3, -0.2], [0, 0.3, 0.62], 0.028);
    const P: Vec = [0, 0.695, 0]; const K: Vec = [0.11, 0.665, -0.42]; const r = k.roller(0.4, 0.05); const a = k.link(0.024);
    k.tube2([0.12, 0.44, 0.66], [0.27, 0.44, 0.66], 0.016, '#2a3042');
    return (p) => {
      const e = mix(4, 112, p); const s: Vec = [0, sin(e), -cos(e)]; const A = add(K, s, 0.44);
      k.pose({ pelvis: P, tilt: 90, neck: -14, arm: { hand: [0.24, 0.44, 0.66], grip: OVER, pole: [1, 0.2, -0.3] }, leg: { ankle: A, pitch: footFor(s, 10), yaw: 0, pole: [0, -1, -0.2] } });
      const n: Vec = [0, cos(e), sin(e)]; const q = add(add([0, A[1], A[2]], s, -0.05), n, 0.1); r.at(q); a.set([0.25, K[1], K[2]], [0.21, q[1], q[2]]);
    };
  }, { cues: UP('Talones a los glúteos') }),
  'peso-muerto-rumano': demo({ hams: 1, glutes: 0.9, lowerBack: 0.6, forearmFlex: 0.3 }, [72, 8, 4.4, [0, 0.82, 0]], (k) => {
    const put = pair(k, 1.15);
    return (p) => {
      const t = mix(2, 84, p); const P: Vec = [0, mix(0.918, 0.865, p), mix(0, -0.2, p)]; const S = tf(P, t, [0, 0.45, 0]);
      k.pose({ pelvis: P, tilt: t, spine: mix(0, -14, p), neck: mix(0, -10, p), protract: mix(-4, -20, p), arm: { hand: [mix(0.24, 0.17, p), S[1] - mix(0.59, 0.515, p), mix(0.1, 0.1, p)], grip: mixV([-0.35, 0, 1], OVER, p), pole: [0.4, 0, -1] }, leg: { ankle: [0.12, ANKLE, 0], yaw: 6, pole: [0.08, 0, 1] } });
      put();
    };
  }, { tempo: DOWN, cues: UP('Cadera atrás, bajá lento', 'Cadera adelante') }),
  'hip-thrust': demo({ glutes: 1, hams: 0.5, quads: 0.3 }, [72, 9, 4.2, [0, 0.45, 0.05]], (k) => {
    k.pad(1.1, 0.09, 0.32, [0, 0.375, -0.5]); k.tube2([0.4, 0.33, -0.5], [0.4, FLOOR, -0.5], 0.03); k.tube([-0.4, 0.08, -0.5], [0.4, 0.08, -0.5], 0.024);
    const b = k.barbell(1.7, 0.21); const C: Vec = [0, 0.42, -0.38];
    return (p) => {
      const t = mix(-52, -89, p); const o = dirT(t, [0, 0.33, -0.1]); const P: Vec = [0, C[1] - o[1], C[2] - o[2]]; const h = add(P, dirT(t, [0, 0.02, 0.145]));
      k.pose({ pelvis: P, tilt: t, neck: mix(8, 38, p), arm: { hand: [0.36, h[1], h[2]], grip: OVER, pole: [0.7, 0.2, -1] }, leg: { ankle: [0.17, ANKLE, 0.42], yaw: 10, pole: [0.16, 1, 0.5] } });
      b.at(h);
    };
  }, { tempo: [1.1, 0.8, 2, 0.3], cues: UP('Subí la cadera') }),
  'patada-gluteos-polea': demo({ glutes: 1, hams: 0.5, lowerBack: 0.3 }, [75, 8, 4.7, [0, 0.88, 0.1]], (k) => {
    const st = k.stack(0, 0.74, 1.95); k.pulley([0.12, 0.1, 0.6]); k.tube([0.12, 0.1, 0.74], [0.12, 0.1, 0.6], 0.02); const c = k.cable(); const cuff = k.link(0.056, '#2a3042'); k.tube([-0.24, 1.08, 0.58], [0.24, 1.08, 0.58], 0.018, '#2a3042'); k.tube2([0.17, 1.08, 0.58], [0.17, 1.08, 0.74], 0.018);
    return (p) => {
      const P: Vec = [0, 0.915, 0]; const a = mix(-14, 30, p); const L = mix(0.83, 0.85, p); const A: Vec = [0.12, P[1] - cos(a) * L, -sin(a) * L];
      k.pose({ pelvis: P, tilt: mix(14, 20, p), neck: -8, spine: mix(0, -3, p), arm: { hand: [0.21, 1.08, 0.58], grip: OVER, pole: [0.5, -1, 0] }, leg: { ankle: A, pitch: mix(-10, 34, p), yaw: 4, pole: [0, 0, 1] }, legR: { ankle: [-0.11, ANKLE, 0.02], yaw: 6, pole: [-0.1, 0, 1] } });
      const s = k.fig.pos('shin2L'); const f = k.fig.pos('footL'); cuff.set(s.clone().lerp(f, 0.7), s.clone().lerp(f, 0.94)); c.set([0.12, 0.1, 0.58], s.clone().lerp(f, 0.82)); st.lift(0.4 * p);
    };
  }, { cues: UP('Empujá el talón atrás', 'Volvé lento') }),
  'pantorrilla-sentado': demo({ calves: 1 }, [62, 6, 4, [0, 0.62, 0.22]], (k) => {
    const h = 0.47; const P: Vec = [0, h + 0.092, 0]; k.pad(0.4, 0.07, 0.4, [0, h - 0.035, 0.04]); k.tube([0, 0.4, 0.04], [0, FLOOR + 0.03, 0.04], 0.032); k.tube([0, FLOOR + 0.03, -0.25], [0, FLOOR + 0.03, 0.85], 0.03);
    k.pad(0.5, 0.1, 0.14, [0, 0.036, 0.54], 0, '#8fa3c8'); const pad = k.pad(0.44, 0.09, 0.15, [0, 0, 0]); const arm = k.link(0.026); const w = k.barbell(0.36, 0.15);
    return (p) => {
      const a = mix(-20, 30, p); const A = onBall([0.12, 0.113, 0.52], a);
      const leg: LegPose = { ankle: A, pitch: a, toe: a, yaw: 0, pole: [0, 1, 0.8] };
      k.pose({ pelvis: P, tilt: 3, arm: { upper: [0, -1, 0] }, leg });
      const q = k.fig.pos('shin1L'); const top: Vec = [0, q.y + 0.115, q.z - 0.05];
      k.pose({ pelvis: P, tilt: 3, arm: { hand: [0.12, top[1] + 0.065, top[2]], grip: OVER, pole: [0.5, -0.4, -1] }, leg });
      pad.position.set(...top); arm.set([0, top[1] + 0.03, top[2]], [0, 0.72, 0.95]); w.at([0, mix(top[1], 0.72, 0.55) + 0.02, mix(top[2], 0.95, 0.6)]); 
    };
  }, { tempo: [1, 0.8, 2, 0.6], cues: UP('Subí los talones') }),
  'banca-pantorrillas': demo({ calves: 1 }, [115, 8, 4.7, [0, 0.98, 0.05]], (k) => {
    k.pad(0.52, 0.12, 0.2, [0, 0.046, 0.14], 0, '#8fa3c8'); const st = k.stack(0, 0.72, 2.05); const pads = [k.pad(0.12, 0.07, 0.3, [0, 0, 0]), k.pad(0.12, 0.07, 0.3, [0, 0, 0])]; const ar = [k.link(0.026), k.link(0.026)]; const hs = k.link(0.015, '#2a3042');
    return (p) => {
      const a = mix(-22, 36, p); const A = onBall([0.1, 0.133, 0.1], a); const P: Vec = [0, A[1] + 0.852, 0.02];
      const y = P[1] + 0.535;
      k.pose({ pelvis: P, arm: { hand: [0.23, y - 0.02, 0.25], dir: [0, 0.8, 0.6], grip: [-0.6, 0.5, -0.3], pole: [0.6, -1, 0] }, leg: { ankle: A, pitch: a, toe: a, yaw: 0, pole: [0, 0, 1] } });
      pads.forEach((q, i) => { const x = (i ? -1 : 1) * 0.145; q.position.set(x, y, 0.03); ar[i].set([x * 1.35, y + 0.01, 0.15], [x * 1.15, y + 0.01, 0.7]); }); hs.set([-0.2, y + 0.01, 0.3], [0.2, y + 0.01, 0.3]); st.lift((a + 22) * 0.002);
    };
  }, { tempo: [1, 0.8, 2, 0.6], cues: UP('Subí los talones') }),
  'aductor-maquina': hipMachine(true),
  'sillon-abductor': hipMachine(false),
  'subir-bajar-step': demo({ quads: 1, glutes: 0.8, calves: 0.4 }, [58, 8, 4.7, [0, 0.98, 0.15]], (k) => {
    const h = 0.28; k.pad(0.8, h, 0.4, [0, FLOOR + h / 2, 0.36], 0, '#8fa3c8');
    return (p, rep) => {
      const s = rep % 2 ? -1 : 1; const y = ANKLE + h; const q = ease((p - 0.12) / 0.88);
      const P: Vec = [0, mix(0.84, 0.92 + h, q), mix(0.05, 0.3, ease(p * 1.25))];
      const lead: LegPose = { ankle: [s * 0.11, y, 0.29], yaw: 6, pole: [s * 0.1, 0.2, 1] };
      const lift = Math.sin(Math.PI * clamp(p)) * 0.12;
      const trail: LegPose = { ankle: [s * -0.11, mix(ANKLE + 0.02, y, ease(p * 1.05)) + lift, mix(-0.17, 0.29, ease((p - 0.15) / 0.85))], pitch: mix(16, 0, p) + lift * 160, toe: mix(16, 0, clamp(p * 4)), yaw: 6, pole: [s * -0.1, 0.1, 1] };
      const sw = mix(22, 0, p);
      const arm = (g: number, a: number): ArmPose => ({ upper: [g * 0.15, -cos(a), sin(a)], fore: [g * 0.02, -cos(a + 75), sin(a + 75)], grip: neutral(a + 75), curl: 0.7, pole: [0, 0, -1] });
      k.pose({ pelvis: P, tilt: mix(16, 2, p), arm: arm(1, s > 0 ? -sw : sw), armR: arm(-1, s > 0 ? sw : -sw), leg: s > 0 ? lead : trail, legR: s > 0 ? trail : lead });
    };
  }, { cycle: 2, cues: (r) => [r % 2 ? 'Subí con la derecha' : 'Subí con la izquierda', 'Bajá lento'] }),

  // ───────────── Core ─────────────
  'abdominales-cortos': demo({ abs: 1, obliques: 0.3 }, [68, 12, 3.9, [0, 0.3, -0.05]], (k) => {
    k.mat3(1.9, 0.75, -0.15); const leg: LegPose = { ankle: [0.13, ANKLE, 0.4], yaw: 6, pole: [0.1, 1, 0.3] };
    return (p) => crunch(k, mix(-90, -86, p), mix(0, 38, p), leg, { ...leg, ankle: flip(leg.ankle), pole: [-0.1, 1, 0.3] });
  }, { cues: UP('Subí los omóplatos') }),
  'abdominales-oblicuos': demo({ obliques: 1, abs: 0.7 }, [52, 20, 3.9, [0, 0.3, 0]], (k) => {
    k.mat3(1.9, 0.75, -0.1);
    return (p, rep) => {
      const s = rep % 2 ? -1 : 1;
      const inn = (g: number): LegPose => ({ ankle: [g * 0.1, mix(ANKLE, 0.42, p), mix(0.42, 0.3, p)], yaw: 0, pitch: mix(0, -10, p), pole: [0, 1, mix(0.4, -0.6, p)] });
      const out = (g: number): LegPose => ({ ankle: [g * 0.12, ANKLE, 0.42], yaw: 4, pole: [g * 0.05, 1, 0.4] });
      crunch(k, mix(-90, -84, p), mix(0, 40, p), s > 0 ? out(1) : inn(1), s > 0 ? inn(-1) : out(-1), s * mix(0, -38, p));
    };
  }, { cycle: 2, cues: () => ['Codo a la rodilla contraria', 'Bajá lento'] }),
  'abdominales-bisagra': demo({ abs: 1, quads: 0.35, obliques: 0.3 }, [72, 10, 4.3, [0, 0.42, 0.05]], (k) => {
    k.mat3(2, 0.75, -0.05);
    return (p, rep) => {
      const s = rep % 2 ? -1 : 1; const P: Vec = [0, 0.095, 0]; const a = mix(4, 68, p);
      const H: Vec = [0.108, P[1], P[2]]; const up: Vec = [s * H[0], H[1] + sin(a) * 0.855, H[2] + cos(a) * 0.855];
      const lift: LegPose = { ankle: up, pitch: footFor([0, sin(a), cos(a)], 14), yaw: 0, pole: [0, 1, -0.3] };
      const rest: LegPose = { ankle: [-s * 0.13, ANKLE, 0.44], yaw: 4, pole: [-s * 0.05, 1, 0.3] };
      const g = mix(-4, 40, p); const sp = mix(0, 42, p); const tilt = -90 + g * 0.55;
      // los brazos barren desde atrás de la cabeza hasta el tobillo
      const w = mix(178, 62, p) + 0; const d: Vec = [0, sin(w) * 1, cos(w)];
      const arm = (x: number): ArmPose => ({ upper: [x * 0.05 - s * 0.0, d[1], d[2]], fore: [x * -0.12 + s * 0.1 * p, sin(w - 4), cos(w - 4)], grip: [0, cos(w), -sin(w)], curl: 0.05, pole: [x, 0, 0] });
      k.pose({ pelvis: P, tilt, spine: sp, neck: 6 * p, arm: arm(1), armR: arm(-1), leg: s > 0 ? lift : rest, legR: s > 0 ? rest : lift });
    };
  }, { cycle: 2, cues: (r) => [r % 2 ? 'Manos al pie derecho' : 'Manos al pie izquierdo', 'Bajá lento'] }),
  'plancha-baja': demo({ abs: 1, obliques: 0.5, glutes: 0.4, frontDelt: 0.3 }, [68, 6, 4.2, [0, 0.28, -0.12]], (k) => {
    k.mat3(2.2, 0.75, -0.08);
    return (p) => { const q = plank(0.305); k.pose({ pelvis: q.P, tilt: q.tilt, spine: mix(1, 2.5, p), neck: -4, arm: { upper: [0, -1, 0], fore: [-0.12, 0.05, 1], grip: [-0.25, 1, 0], pole: [0.2, 0, -1] }, leg: q.foot }); };
  }, { hold: true, tempo: [1.8, 0.2, 2, 0.2], cues: UP('Mantené · inhalá', 'Mantené · exhalá') }),
  'plancha-alta': demo({ abs: 1, obliques: 0.5, frontDelt: 0.5, triceps: 0.3 }, [66, 6, 4.2, [0, 0.36, -0.12]], (k) => {
    k.mat3(2.2, 0.75, -0.08);
    return (p) => { const q = plank(0.6); const S = tf(q.P, q.tilt, [0, 0.45, 0]); k.pose({ pelvis: q.P, tilt: q.tilt, spine: mix(1, 2.5, p), neck: -6, arm: flatHand([0.21, 0.012, S[2] + 0.05]), leg: q.foot }); };
  }, { hold: true, tempo: [1.8, 0.2, 2, 0.2], cues: UP('Mantené · inhalá', 'Mantené · exhalá') }),
  'plancha-subo-bajo': demo({ abs: 1, triceps: 0.6, frontDelt: 0.6, obliques: 0.5 }, [58, 13, 4.1, [0, 0.35, -0.12]], (k) => {
    k.mat3(2.2, 0.75, -0.08);
    return (p, rep) => {
      const a = ease(p / 0.55); const b = ease((p - 0.45) / 0.55); const s = rep % 2 ? -1 : 1;
      const q = plank(mix(0.31, 0.595, (a + b) / 2)); const S = tf(q.P, q.tilt, [0, 0.45, 0]);
      const arm = (g: number, t: number): ArmPose => ({ hand: [g * mix(0.17, 0.2, t), 0.012 + Math.sin(Math.PI * t) * 0.035, S[2] + mix(0.34, 0.06, t)], dir: [0, 0, 1], grip: [-g, 0, 0], curl: 0.05, pole: [g * 0.35, -0.5, -1] });
      k.pose({ pelvis: q.P, tilt: q.tilt, roll: s * (a - b) * -5, spine: 1.5, neck: -6, arm: arm(1, s > 0 ? a : b), armR: arm(-1, s > 0 ? b : a), leg: { ...q.foot, ankle: [0.15, 0.15, q.foot.ankle[2] + 0.006] } });
    };
  }, { tempo: [1.8, 0.4, 1.8, 0.4], cycle: 2, cues: () => ['Subí: una mano, después la otra', 'Bajá: un codo, después el otro'] }),
  escaladores: demo({ abs: 1, quads: 0.5, frontDelt: 0.4, obliques: 0.4 }, [66, 6, 4.2, [0, 0.36, -0.12]], (k) => {
    k.mat3(2.2, 0.75, -0.08);
    return (p, rep) => {
      const s = rep % 2 ? -1 : 1; const q = plank(0.6); const S = tf(q.P, q.tilt, [0, 0.45, 0]);
      const run = (g: number): LegPose => ({ ankle: [g * 0.09, mix(0.15, 0.2, p) + Math.sin(Math.PI * p) * 0.05, mix(q.foot.ankle[2], -0.22, p)], pitch: mix(82, 62, p), toe: 82 * (1 - clamp(p * 4)), yaw: 0, pole: [g * 0.06, -0.9, mix(0.1, 1, p)] });
      const hold = (g: number): LegPose => ({ ...q.foot, ankle: [g * 0.09, 0.15, q.foot.ankle[2]] });
      k.pose({ pelvis: q.P, tilt: q.tilt + 2 * p, spine: mix(1, 8, p), neck: -8, arm: flatHand([0.21, 0.012, S[2] + 0.05]), leg: s > 0 ? run(1) : hold(1), legR: s > 0 ? hold(-1) : run(-1) });
    };
  }, { tempo: [0.45, 0.05, 0.45, 0.05], cycle: 2, cues: () => ['Rodilla al pecho', 'Cambiá de pierna'] }),
};

function wristCurl(palmUp: boolean): Demo {
  return demo(palmUp ? { forearmFlex: 1 } : { forearmExt: 1 }, [50, 16, 3.2, [0, 0.72, 0.25]], (k) => {
    k.bench(0.45, -0.25, 0.9); const P: Vec = [0, 0.542, 0]; const put = pair(k, 0.8);
    return (p) => {
      const w = palmUp ? mix(-48, 42, p) : mix(-52, 34, p); const d: Vec = [0, sin(w), cos(w)]; const n: Vec = palmUp ? [0, cos(w), -sin(w)] : [0, -cos(w), sin(w)];
      const W: Vec = [0.175, 0.665, 0.475];
      k.pose({ pelvis: P, tilt: 24, spine: 16, neck: -6, arm: { hand: add(add(W, d, 0.082), n, 0.03), dir: d, grip: palmUp ? UNDER : OVER, pole: [0.35, -0.6, -1] }, leg: { ankle: [0.19, ANKLE, 0.41], yaw: 6, pole: [0.16, 1, 0.5] } });
      put();
    };
  }, { tempo: [0.9, 0.4, 1.6, 0.3], cues: UP('Subí solo la mano') });
}

/** Aductor (cierra) y abductor (abre). */
function hipMachine(close: boolean): Demo {
  return demo(close ? { adductors: 1 } : { abductors: 1, glutes: 0.7 }, [close ? 14 : 24, 16, 4.1, [0, 0.72, 0.15]], (k) => {
    const P = chair(k, 0.5, close ? 14 : 8); k.tube2([0.12, 0.45, -0.04], [0.28, 0.45, -0.04], 0.018); k.tube2([0.28, 0.45, -0.04], [0.28, 0.69, -0.04], 0.018, '#2a3042');
    const pads: Movable[] = [k.roller(0.24, 0.05), k.roller(0.24, 0.05)]; const ar = [k.link(0.022), k.link(0.022)]; const down = [k.link(0.018), k.link(0.018)]; const rest = [k.pad(0.12, 0.03, 0.26, [0, 0, 0], 0, '#8fa3c8'), k.pad(0.12, 0.03, 0.26, [0, 0, 0], 0, '#8fa3c8')];
    return (p) => {
      const w = close ? mix(40, 5, p) : mix(6, 38, p); const K: Vec = [0.108 + 0.42 * sin(w), P[1] - 0.01, 0.42 * cos(w)]; const A: Vec = [K[0] + 0.03, 0.17, K[2] + 0.03];
      k.pose({ pelvis: P, tilt: close ? -14 : -8, arm: { hand: [0.28, 0.63, -0.04], grip: FWD, pole: [0.5, 0, -1] }, leg: { ankle: A, yaw: w * 0.8, pole: [sin(w), 1, cos(w)] } });
      const off = close ? -0.105 : 0.115;
      pads.forEach((m, i) => {
        const g = i ? -1 : 1; const c: Vec = [g * (K[0] + off * cos(w) - 0.09 * sin(w)), K[1] + 0.01, K[2] - 0.09 * cos(w) - off * sin(w)];
        m.at(c, [g * sin(w), 0, cos(w)]); ar[i].set([c[0], c[1] - 0.04, c[2]], [g * 0.06, 0.32, 0.12]); down[i].set([c[0], c[1] - 0.04, c[2]], [g * (A[0] + 0.04), A[1] - ANKLE - 0.02, A[2] - 0.05]); rest[i].position.set(g * (A[0] + 0.04), A[1] - ANKLE + FLOOR - 0.015, A[2] + 0.06);
      });
    };
  }, { tempo: [1.1, 0.7, 2.2, 0.3], cues: close ? UP('Cerrá las piernas', 'Abrí lento') : UP('Abrí las piernas', 'Cerrá lento') });
}
