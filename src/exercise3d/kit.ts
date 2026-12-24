import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RAD, type Figure, type Pose, type Side, type Vec } from './figure';

/** Piso de la escena: la suela de las zapatillas queda 14 mm por debajo del cero del modelo. */
export const FLOOR = -0.014;
/** Altura del tobillo con el pie apoyado. */
export const ANKLE = 0.071;

const NAVY = '#2b3a5e';
const STEEL = '#aeb8c8';
const FRAME = '#e3e8f0';
const RUBBER = '#2a3042';
const toV = (a: Vec | THREE.Vector3) => (Array.isArray(a) ? new THREE.Vector3(a[0], a[1], a[2]) : a.clone());
const mid = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b).multiplyScalar(0.5);
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

/** Un tubo cuyos extremos se pueden mover en cada cuadro (cables, palancas). */
export interface Link { set: (a: Vec | THREE.Vector3, b: Vec | THREE.Vector3) => void }
export interface Movable { group: THREE.Group; at: (pos: Vec | THREE.Vector3, axis?: Vec | THREE.Vector3) => void }

/** Aparatos y accesorios dibujados con piezas simples. */
export class Kit {
  readonly root = new THREE.Group();
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  constructor(readonly fig: Figure) {}

  private mat(color: string, metal = 0, rough = 0.6) {
    const k = `${color}${metal}`;
    let m = this.mats.get(k);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough }); this.mats.set(k, m); }
    return m;
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.root) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true; o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  pose(p: Pose) { this.fig.solve(p); }
  grip(s: Side) { return this.fig.grips[s].pos.clone(); }

  /** Almohadilla: ancho, alto, largo, centro y giro en X (grados). */
  pad(w: number, h: number, d: number, at: Vec, tilt = 0, color = NAVY) {
    const o = this.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(Math.min(w, h, d) * 0.35, 0.028)), this.mat(color, 0, 0.7));
    o.position.set(...at); o.rotation.x = tilt * RAD;
    return o;
  }
  link(r = 0.02, color = FRAME, metal = 0.1): Link {
    const o = this.add(new THREE.CylinderGeometry(r, r, 1, 14), this.mat(color, metal, 0.45));
    return {
      set: (a, b) => {
        const p = toV(a); const q = toV(b);
        const d = q.clone().sub(p);
        o.position.copy(mid(p, q)); o.scale.set(1, Math.max(d.length(), 1e-4), 1);
        o.quaternion.setFromUnitVectors(Y, d.normalize());
      },
    };
  }
  tube(a: Vec, b: Vec, r = 0.026, color = FRAME) { this.link(r, color).set(a, b); }
  /** Estructura espejada a izquierda y derecha. */
  tube2(a: Vec, b: Vec, r = 0.026, color = FRAME) {
    this.tube(a, b, r, color); this.tube([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r, color);
  }
  cable(): Link { return this.link(0.005, RUBBER); }
  /** Rodillo acolchado con eje en X. */
  roller(len = 0.36, r = 0.05): Movable {
    const g = new THREE.Group(); this.root.add(g);
    const o = this.add(new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 6, 18), this.mat(NAVY, 0, 0.7), g);
    o.rotation.z = Math.PI / 2;
    return this.movable(g);
  }
  private movable(group: THREE.Group): Movable {
    return {
      group,
      at: (pos, axis) => { group.position.copy(toV(pos)); if (axis) group.quaternion.setFromUnitVectors(X, toV(axis).normalize()); },
    };
  }
  private disc(r: number, w: number, x: number, g: THREE.Group, color = RUBBER) {
    const o = this.add(new THREE.CylinderGeometry(r, r, w, 36), this.mat(color, 0, 0.55), g);
    o.rotation.z = Math.PI / 2; o.position.x = x;
    const hub = this.add(new THREE.CylinderGeometry(r * 0.32, r * 0.32, w + 0.006, 24), this.mat(STEEL, 0.4, 0.4), g);
    hub.rotation.z = Math.PI / 2; hub.position.x = x;
  }
  dumbbell(size = 1): Movable {
    const g = new THREE.Group(); this.root.add(g);
    const h = this.add(new THREE.CylinderGeometry(0.0155, 0.0155, 0.16, 16), this.mat(STEEL, 0.5, 0.35), g);
    h.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const o = this.add(new THREE.CylinderGeometry(0.052 * size, 0.052 * size, 0.062 * size, 6), this.mat(RUBBER, 0, 0.6), g);
      o.rotation.z = Math.PI / 2; o.position.x = s * (0.066 + 0.031 * size);
      const c = this.add(new THREE.CylinderGeometry(0.03 * size, 0.03 * size, 0.066 * size, 24), this.mat(STEEL, 0.5, 0.4), g);
      c.rotation.z = Math.PI / 2; c.position.x = s * (0.066 + 0.031 * size);
    }
    return this.movable(g);
  }
  /** Pone una mancuerna en la mano. */
  hold(m: Movable, s: Side) { const g = this.fig.grips[s]; m.at(g.pos, g.axis); }
  barbell(len = 1.7, plate = 0.17): Movable {
    const g = new THREE.Group(); this.root.add(g);
    const b = this.add(new THREE.CylinderGeometry(0.014, 0.014, len, 16), this.mat(STEEL, 0.5, 0.35), g);
    b.rotation.z = Math.PI / 2;
    if (plate) for (const s of [-1, 1]) {
      this.disc(plate, 0.045, s * (len / 2 - 0.13), g);
      this.disc(plate * 0.72, 0.03, s * (len / 2 - 0.085), g, NAVY);
    }
    return this.movable(g);
  }
  /** Barra Z / romana corta. */
  ezbar(plate = 0.11): Movable {
    const g = new THREE.Group(); this.root.add(g);
    const pts: Vec[] = [[-0.56, 0, 0], [-0.3, 0, 0], [-0.22, 0, 0], [-0.12, -0.035, 0], [0, 0, 0], [0.12, -0.035, 0], [0.22, 0, 0], [0.3, 0, 0], [0.56, 0, 0]];
    for (let i = 1; i < pts.length; i += 1) {
      const a = toV(pts[i - 1]); const b = toV(pts[i]);
      const o = this.add(new THREE.CapsuleGeometry(0.0135, a.distanceTo(b), 4, 12), this.mat(STEEL, 0.5, 0.35), g);
      o.position.copy(mid(a, b)); o.quaternion.setFromUnitVectors(Y, b.sub(a).normalize());
    }
    for (const s of [-1, 1]) this.disc(plate, 0.05, s * 0.45, g);
    return this.movable(g);
  }
  /** Barra (en la mitad de las dos manos). */
  both(m: Movable, axis: Vec = [1, 0, 0]) { m.at(mid(this.grip('L'), this.grip('R')), axis); }

  pulley(at: Vec) {
    const o = this.add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 28), this.mat(STEEL, 0.4, 0.4));
    o.rotation.z = Math.PI / 2; o.position.set(...at);
  }
  /** Torre de placas; `lift` (m) mueve las placas elegidas. */
  stack(x: number, z: number, height = 1.95): { lift: (m: number) => void } {
    for (const s of [-1, 1]) this.tube([x + s * 0.17, FLOOR, z], [x + s * 0.17, height, z], 0.024);
    this.tube([x - 0.19, height, z], [x + 0.19, height, z], 0.028);
    this.tube([x - 0.19, FLOOR + 0.03, z], [x + 0.19, FLOOR + 0.03, z], 0.028);
    const top = new THREE.Group(); this.root.add(top);
    for (let i = 0; i < 12; i += 1) {
      const o = this.add(new RoundedBoxGeometry(0.27, 0.042, 0.1, 2, 0.006), this.mat(RUBBER, 0, 0.6), i >= 7 ? top : this.root);
      o.position.set(x, FLOOR + 0.085 + i * 0.046, z);
    }
    const rod = this.add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 10), this.mat(STEEL, 0.5, 0.4), top);
    rod.position.set(x, FLOOR + 0.085 + 12 * 0.046 + 0.12, z);
    return { lift: (m) => { top.position.y = m; } };
  }
  /** Banco: altura del asiento y centro; largo en Z. */
  bench(y: number, z: number, len: number, w = 0.28) {
    this.pad(w, 0.07, len, [0, y - 0.035, z]);
    for (const s of [-1, 1]) {
      const zz = z + s * (len / 2 - 0.14);
      this.tube([0, y - 0.07, zz], [0, FLOOR + 0.03, zz], 0.026);
      this.tube([-0.2, FLOOR + 0.025, zz], [0.2, FLOOR + 0.025, zz], 0.025);
    }
    this.tube([0, y - 0.1, z - len / 2 + 0.14], [0, y - 0.1, z + len / 2 - 0.14], 0.022);
  }
  mat3(len = 1.9, w = 0.75, z = 0) { this.pad(w, 0.012, len, [0, FLOOR - 0.005, z], 0, '#8fa3c8'); }

  dispose() {
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.mats.forEach((m) => m.dispose());
  }
}
