import * as THREE from 'three';

/**
 * Figura humana 3D para las demostraciones de técnica.
 * La malla (public/exercises/human.*) sale de MPFB/MakeHuman (CC0) con scripts/exercise3d.
 * Los huesos tienen rotación identidad en reposo y son una lista plana: acá se calcula la
 * posición y rotación de cada uno en el mundo. Metros, Y arriba, mira a +Z, su izquierda es +X.
 */

export type Vec = [number, number, number];
export type Side = 'L' | 'R';
export type MuscleKey =
  | 'chest' | 'upperChest' | 'frontDelt' | 'sideDelt' | 'rearDelt' | 'traps' | 'lats' | 'midBack'
  | 'lowerBack' | 'abs' | 'obliques' | 'biceps' | 'triceps' | 'forearmFlex' | 'forearmExt'
  | 'glutes' | 'abductors' | 'quads' | 'hams' | 'adductors' | 'calves';
/** 1 = músculo principal; menos de 0,7 = ayuda. */
export type MuscleMap = Partial<Record<MuscleKey, number>>;

export interface ArmPose {
  /** Centro del agarre (donde pasa la barra o el mango). */
  hand?: Vec;
  /** Alternativa a `hand`: dirección del brazo y del antebrazo. */
  upper?: Vec;
  fore?: Vec;
  /** Hacia dónde apunta el codo. */
  pole?: Vec;
  /** Dirección del mango, del meñique al pulgar. */
  grip?: Vec;
  /** Dirección de la mano; por defecto sigue al antebrazo. */
  dir?: Vec;
  /** 0 = mano abierta, 1 = cerrada sobre el mango. */
  curl?: number;
}
export interface LegPose {
  ankle: Vec;
  /** Hacia dónde apunta la rodilla. */
  pole?: Vec;
  /** Grados: positivo = punta del pie hacia abajo. */
  pitch?: number;
  /** Grados: positivo = punta hacia afuera. */
  yaw?: number;
  toe?: number;
}
export interface Pose {
  pelvis: Vec;
  /** Inclinación de la pelvis hacia adelante, en grados. */
  tilt?: number;
  yaw?: number;
  roll?: number;
  /** Flexión total de la columna (negativo = extensión). */
  spine?: number;
  side?: number;
  twist?: number;
  neck?: number;
  /** Hombros: elevar y adelantar, en grados (se suma al movimiento natural de la escápula). */
  shrug?: number;
  protract?: number;
  /** Brazo izquierdo; el derecho es el espejo salvo que se indique `armR`. */
  arm: ArmPose;
  armR?: ArmPose;
  leg: LegPose;
  legR?: LegPose;
}

interface HumanMeta {
  vertices: number;
  scale: number;
  buffers: Record<string, [number, number]>;
  muscles: MuscleKey[];
  bones: { name: string; parent: number; pos: Vec }[];
}

export const RAD = Math.PI / 180;
const v = (a: Vec) => new THREE.Vector3(a[0], a[1], a[2]);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const orth = (a: THREE.Vector3, axis: THREE.Vector3) => {
  const r = a.clone().addScaledVector(axis, -a.dot(axis));
  if (r.lengthSq() < 1e-8) r.copy(Math.abs(axis.y) < 0.9 ? Y : Z).addScaledVector(axis, -r.dot(axis));
  return r.normalize();
};
const basis = (a: THREE.Vector3, b: THREE.Vector3) => {
  const p = a.clone().normalize();
  const s = orth(b, p);
  return new THREE.Matrix4().makeBasis(p, s, p.clone().cross(s));
};
/** Rotación que lleva el par (a0, b0) de reposo al par (a, b). */
const align = (a0: THREE.Vector3, b0: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) =>
  new THREE.Quaternion().setFromRotationMatrix(basis(a, b).multiply(basis(a0, b0).transpose()));
const rot = (axis: THREE.Vector3, deg: number) => new THREE.Quaternion().setFromAxisAngle(axis, deg * RAD);
const mirror = (a?: Vec): Vec | undefined => (a ? [-a[0], a[1], a[2]] : undefined);
export const mirrorArm = (a: ArmPose): ArmPose => ({
  ...a, hand: mirror(a.hand), upper: mirror(a.upper), fore: mirror(a.fore), pole: mirror(a.pole), grip: mirror(a.grip), dir: mirror(a.dir),
});
export const mirrorLeg = (l: LegPose): LegPose => ({ ...l, ankle: mirror(l.ankle)!, pole: mirror(l.pole) });

export interface HumanData { meta: HumanMeta; bin: ArrayBuffer }
let cache: Promise<HumanData> | null = null;
export function loadHuman(): Promise<HumanData> {
  cache ??= Promise.all([
    fetch('/exercises/human.json').then((r) => (r.ok ? (r.json() as Promise<HumanMeta>) : Promise.reject(new Error('human.json')))),
    fetch('/exercises/human.bin').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('human.bin')))),
  ]).then(([meta, bin]) => ({ meta, bin }));
  cache.catch(() => { cache = null; });
  return cache;
}

export class Figure {
  readonly mesh: THREE.SkinnedMesh;
  /** Agarre resuelto de cada mano: centro del mango y su dirección. */
  readonly grips: Record<Side, { pos: THREE.Vector3; axis: THREE.Vector3; palm: THREE.Vector3; dir: THREE.Vector3 }>;
  /** Cuánto le faltó a cada extremidad para llegar a su objetivo (m). Solo para control. */
  reachError = 0;
  private bones: THREE.Bone[] = [];
  private idx = new Map<string, number>();
  private rest: THREE.Vector3[] = [];
  private parent: number[] = [];
  private q: THREE.Quaternion[] = [];
  private p: THREE.Vector3[] = [];
  private baseColor: Uint8Array;
  private muscle: Uint8Array;
  private meta: HumanMeta;

  constructor({ meta, bin }: HumanData) {
    this.meta = meta;
    const at = (n: string) => meta.buffers[n];
    const g = new THREE.BufferGeometry();
    const raw = new Int16Array(bin, at('position')[0], at('position')[1]);
    const pos = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) pos[i] = raw[i] * meta.scale;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, at('index')[0], at('index')[1]), 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bin, at('skinIndex')[0], at('skinIndex')[1]), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bin, at('skinWeight')[0], at('skinWeight')[1]), 4, true));
    this.baseColor = new Uint8Array(bin, at('color')[0], at('color')[1]);
    this.muscle = new Uint8Array(bin, at('muscle')[0], at('muscle')[1]);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(meta.vertices * 3), 3));
    g.computeVertexNormals();

    meta.bones.forEach((b, i) => {
      const bone = new THREE.Bone();
      bone.name = b.name;
      this.bones.push(bone);
      this.idx.set(b.name, i);
      this.rest.push(v(b.pos));
      this.parent.push(b.parent);
      this.q.push(new THREE.Quaternion());
      this.p.push(v(b.pos));
    });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
    this.mesh = new THREE.SkinnedMesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.bones.forEach((b) => this.mesh.add(b));
    const inv = this.rest.map((r) => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z));
    this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4());
    const grip = () => ({ pos: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), palm: new THREE.Vector3(), dir: new THREE.Vector3() });
    this.grips = { L: grip(), R: grip() };
    this.setMuscles({});
  }

  setMuscles(map: MuscleMap) {
    const attr = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const n = this.meta.muscles.length;
    const level = this.meta.muscles.map((m) => map[m] ?? 0);
    const main = new THREE.Color('#e0402a');
    const help = new THREE.Color('#f0a35c');
    const c = new THREE.Color();
    for (let i = 0; i < this.meta.vertices; i += 1) {
      let hi = 0;
      let lo = 0;
      for (let k = 0; k < n; k += 1) {
        if (!level[k]) continue;
        const w = this.muscle[i * n + k] / 255;
        if (level[k] >= 0.7) hi = Math.max(hi, w); else lo = Math.max(lo, w);
      }
      c.setRGB(this.baseColor[i * 3] / 255, this.baseColor[i * 3 + 1] / 255, this.baseColor[i * 3 + 2] / 255, THREE.SRGBColorSpace);
      if (lo) c.lerp(help, lo * 0.8);
      if (hi) c.lerp(main, hi * 0.92);
      attr.setXYZ(i, c.r, c.g, c.b);
    }
    attr.needsUpdate = true;
  }

  private i(n: string) { return this.idx.get(n)!; }
  private r(n: string) { return this.rest[this.i(n)]; }
  pos(n: string) { return this.p[this.i(n)]; }
  private put(n: string, q: THREE.Quaternion) {
    const i = this.i(n);
    const pi = this.parent[i];
    this.q[i].copy(q);
    if (pi >= 0) this.p[i].copy(this.rest[i]).sub(this.rest[pi]).applyQuaternion(this.q[pi]).add(this.p[pi]);
  }

  /** Dos huesos: devuelve codo/rodilla y extremo alcanzable. */
  private ik(a: THREE.Vector3, target: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
    const d = target.clone().sub(a);
    const want = d.length();
    const len = Math.min(want, (l1 + l2) * 0.9985);
    if (want - len > 0.004) this.reachError = Math.max(this.reachError, want - len);
    d.normalize();
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const mid = a.clone().addScaledVector(d, x).addScaledVector(orth(pole, d), h);
    return { mid, end: a.clone().addScaledVector(d, len) };
  }

  solve(pose: Pose) {
    this.reachError = 0;
    // ---- tronco ----
    const qp = rot(Y, pose.yaw ?? 0).multiply(rot(X, pose.tilt ?? 0)).multiply(rot(Z, pose.roll ?? 0));
    this.p[0].set(...pose.pelvis);
    this.q[0].copy(qp);
    let q = qp.clone();
    const share: [string, number][] = [['spine1', 0.24], ['spine2', 0.26], ['spine3', 0.26], ['chest', 0.24]];
    for (const [n, k] of share) {
      q = q.clone().multiply(rot(Y, (pose.twist ?? 0) * k)).multiply(rot(Z, (pose.side ?? 0) * k)).multiply(rot(X, (pose.spine ?? 0) * k));
      this.put(n, q);
    }
    const chest = q;
    const nk = pose.neck ?? 0;
    this.put('neck', chest.clone().multiply(rot(X, nk * 0.5)));
    this.put('head', chest.clone().multiply(rot(X, nk)));
    this.arm('L', pose.arm, pose, chest);
    this.arm('R', pose.armR ?? mirrorArm(pose.arm), pose, chest);
    this.leg('L', pose.leg);
    this.leg('R', pose.legR ?? mirrorLeg(pose.leg));
    this.bones.forEach((b, i) => { b.position.copy(this.p[i]); b.quaternion.copy(this.q[i]); });
    this.mesh.updateMatrixWorld(true);
  }

  private arm(s: Side, a: ArmPose, pose: Pose, chest: THREE.Quaternion) {
    const sg = s === 'L' ? 1 : -1;
    const n = (b: string) => b + s;
    const u0 = this.r(n('fore1')).clone().sub(this.r(n('arm1')));
    const f0 = this.r(n('hand')).clone().sub(this.r(n('fore1')));
    const l1 = u0.length();
    const l2 = f0.length();
    u0.normalize(); f0.normalize();
    const b0 = orth(f0, u0);
    const hinge0 = u0.clone().cross(b0).normalize();
    // mano en reposo: dirección, eje del mango (meñique -> índice) y normal de la palma
    const h0 = this.r(n('f31')).clone().sub(this.r(n('hand'))).normalize();
    const g0 = orth(this.r(n('f21')).clone().sub(this.r(n('f51'))), h0);
    const palm0 = orth(this.r(n('f33')).clone().sub(this.r(n('f31'))), h0);
    palm0.addScaledVector(g0, -palm0.dot(g0)).normalize();

    const pole = v(a.pole ?? [0.3 * sg, -0.4, -1]).normalize();
    let up = pose.shrug ?? 0;
    let fwd = pose.protract ?? 0;
    const f = new THREE.Vector3();
    const u = new THREE.Vector3();
    const hd = new THREE.Vector3();
    const g = new THREE.Vector3();
    const palm = new THREE.Vector3();
    let clav = chest;
    let wrist = new THREE.Vector3();
    let elbow = new THREE.Vector3();
    if (a.fore) f.copy(v(a.fore)).normalize(); else f.set(0, -1, 0);
    const before = this.reachError;
    for (let it = 0; it < 9; it += 1) {
      this.reachError = before;
      clav = chest.clone().multiply(rot(Y, -sg * fwd)).multiply(rot(Z, sg * up));
      this.put(n('clav'), clav);
      this.put(n('arm1'), clav);
      const sh = this.pos(n('arm1'));
      const handFrame = () => {
        hd.copy(a.dir ? v(a.dir).normalize() : f);
        if (a.grip) {
          g.copy(v(a.grip)).normalize();
          if (!a.dir) hd.addScaledVector(g, -hd.dot(g) * 0.92).normalize();
          g.copy(orth(g, hd));
        } else g.copy(orth(new THREE.Vector3(0, 0, 1), hd));
        // misma orientación (mano izquierda / derecha) que en reposo
        const hand = h0.clone().cross(g0).dot(palm0) > 0 ? 1 : -1;
        palm.copy(hd).cross(g).multiplyScalar(hand);
      };
      if (a.hand) {
        handFrame();
        const goal = v(a.hand).addScaledVector(hd, -0.082).addScaledVector(palm, -0.030);
        const r = this.ik(sh, goal, l1, l2, pole);
        elbow = r.mid; wrist = r.end;
        u.copy(elbow).sub(sh).normalize();
        f.copy(wrist).sub(elbow).normalize();
      } else {
        u.copy(v(a.upper ?? [0, -1, 0])).normalize();
        elbow = sh.clone().addScaledVector(u, l1);
        wrist = elbow.clone().addScaledVector(f, l2);
      }
      handFrame();
      // ritmo escapulohumeral: la escápula acompaña cuando el brazo sube o va adelante
      const loc = u.clone().applyQuaternion(chest.clone().invert());
      const elev = Math.acos(THREE.MathUtils.clamp(-loc.y, -1, 1)) / RAD;
      up = (pose.shrug ?? 0) + Math.max(0, elev - 45) * 0.24;
      fwd = (pose.protract ?? 0) + Math.max(-0.5, loc.z) * 14;
    }
    if (a.hand) this.reachError = Math.max(this.reachError, wrist.distanceTo(v(a.hand).addScaledVector(hd, -0.082).addScaledVector(palm, -0.03)) - 0.004);
    let bend = f.clone().addScaledVector(u, -f.dot(u));
    if (bend.length() < 0.12) bend = pole.clone().negate();
    bend = orth(bend, u);
    const hinge = u.clone().cross(bend).normalize();
    const qa = align(u0, b0, u, bend);
    const qf = align(f0, hinge0, f, hinge);
    const qh = align(h0, g0, hd, g);
    // giro de la mano respecto del antebrazo, repartido a lo largo del antebrazo
    const rel = qh.clone().multiply(qf.clone().invert());
    let tw = 2 * Math.atan2(rel.x * f.x + rel.y * f.y + rel.z * f.z, rel.w);
    if (tw > Math.PI) tw -= 2 * Math.PI;
    if (tw < -Math.PI) tw += 2 * Math.PI;
    const twist = (k: number) => new THREE.Quaternion().setFromAxisAngle(f, tw * k).multiply(qf);
    this.put(n('arm1'), clav.clone().slerp(qa, 0.82));
    this.put(n('delt'), clav.clone().slerp(qa, 0.45));
    // arm1 está suavizado en el hombro: arm2 y el resto se ubican sobre el eje real del brazo
    const place = (b: string, at: THREE.Vector3, r: THREE.Quaternion) => { const i = this.i(n(b)); this.p[i].copy(at); this.q[i].copy(r); };
    const sh = this.pos(n('arm1'));
    const along = (b: string, from: string, base: THREE.Vector3, r: THREE.Quaternion) => this.r(n(b)).clone().sub(this.r(n(from))).applyQuaternion(r).add(base);
    place('arm2', along('arm2', 'arm1', sh, qa), qa);
    place('fore1', elbow, twist(0.22));
    place('fore2', along('fore2', 'fore1', elbow, qf), twist(0.62));
    place('hand', wrist, qh);
    // dedos: cierran girando alrededor del eje del mango
    const curl = a.curl ?? 1;
    const axis = h0.clone().cross(palm0).normalize();
    const angs = [62, 78, 48];
    for (let k = 2; k <= 5; k += 1) {
      let acc = curl * 0;
      for (let j = 1; j <= 3; j += 1) {
        acc += curl * angs[j - 1] - (1 - curl) * 8;
        this.put(n(`f${k}${j}`), qh.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, acc * RAD)));
      }
    }
    // pulgar: se opone (gira hacia la palma) y se cierra
    const oppose = new THREE.Quaternion().setFromAxisAngle(palm0.clone().cross(g0).normalize(), (h0.clone().cross(g0).dot(palm0) > 0 ? 1 : -1) * 34 * curl * RAD);
    let t = qh.clone().multiply(oppose);
    for (let j = 1; j <= 3; j += 1) {
      this.put(n(`f1${j}`), t);
      t = t.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, 30 * curl * RAD));
    }
    const gr = this.grips[s];
    gr.pos.copy(wrist).addScaledVector(hd, 0.082).addScaledVector(palm, 0.03);
    gr.axis.copy(g); gr.palm.copy(palm); gr.dir.copy(hd);
  }

  private leg(s: Side, l: LegPose) {
    const sg = s === 'L' ? 1 : -1;
    const n = (b: string) => b + s;
    const u0 = this.r(n('shin1')).clone().sub(this.r(n('thigh1')));
    const s0 = this.r(n('foot')).clone().sub(this.r(n('shin1')));
    const l1 = u0.length();
    const l2 = s0.length();
    this.put(n('thigh1'), this.q[0]);
    const hip = this.pos(n('thigh1')).clone();
    const pole = v(l.pole ?? [0.12 * sg, 0, 1]).normalize();
    const { mid, end } = this.ik(hip, v(l.ankle), l1, l2, pole);
    const u = mid.clone().sub(hip).normalize();
    const sh = end.clone().sub(mid).normalize();
    let hinge = u.clone().cross(sh).negate();
    hinge = hinge.length() < 0.05 ? orth(pole, u).cross(u) : hinge.negate();
    if (hinge.dot(orth(pole, u).cross(u)) < 0) hinge.negate();
    hinge.normalize();
    const qt = align(u0, X, u, hinge);
    const qs = align(s0, X, sh, hinge);
    const place = (b: string, at: THREE.Vector3, r: THREE.Quaternion) => { const i = this.i(n(b)); this.p[i].copy(at); this.q[i].copy(r); };
    const along = (b: string, from: string, base: THREE.Vector3, r: THREE.Quaternion) => this.r(n(b)).clone().sub(this.r(n(from))).applyQuaternion(r).add(base);
    place('thigh1', hip, qt);
    place('thigh2', along('thigh2', 'thigh1', hip, qt), qt);
    place('shin1', mid, qs);
    place('shin2', along('shin2', 'shin1', mid, qs), qs);
    const qf = rot(Y, sg * (l.yaw ?? 8)).multiply(rot(X, l.pitch ?? 0));
    place('foot', end, qf);
    this.put(n('toe'), qf.clone().multiply(rot(X, -(l.toe ?? 0))));
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
  }
}
