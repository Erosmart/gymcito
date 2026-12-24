import * as THREE from 'three';
import { Figure, type HumanData } from './figure';
import { FLOOR, Kit } from './kit';
import type { Demo } from './demos';

/** Escena: luces, piso, cámara orbital y el ejercicio cargado. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  readonly figure: Figure;
  private kit: Kit | null = null;
  private update: ((p: number, rep: number) => void) | null = null;
  private sun: THREE.DirectionalLight;
  private az = 0; private el = 0; private dist = 4; private zoom = 1;
  private center = new THREE.Vector3(0, 0.85, 0);
  demo: Demo | null = null;

  constructor(canvas: HTMLCanvasElement, human: HumanData) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#c9cfdc', 2.1));
    this.sun = new THREE.DirectionalLight('#fff4e6', 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 5;
    this.sun.shadow.normalBias = 0.035;
    const c = this.sun.shadow.camera;
    c.left = -1.7; c.right = 1.7; c.top = 1.9; c.bottom = -1.7; c.near = 0.5; c.far = 9;
    this.scene.add(this.sun, this.sun.target);
    const rim = new THREE.DirectionalLight('#cfe0ff', 1.1);
    rim.position.set(-2, 2.2, -3);
    this.scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.ShadowMaterial({ opacity: 0.2, color: '#1b2540' }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR - 0.012; floor.receiveShadow = true;
    this.scene.add(floor);
    this.figure = new Figure(human);
    this.scene.add(this.figure.mesh);
  }

  load(demo: Demo) {
    if (this.kit) { this.scene.remove(this.kit.root); this.kit.dispose(); }
    this.demo = demo;
    this.kit = new Kit(this.figure);
    this.figure.setMuscles(demo.muscles);
    this.update = demo.build(this.kit);
    this.scene.add(this.kit.root);
    this.center.set(...demo.view.center);
    this.dist = demo.view.dist;
    this.zoom = 1;
    this.view(demo.view.az, demo.view.el);
  }
  view(az: number, el: number) { this.az = az; this.el = el; this.place(); }
  orbit(dx: number, dy: number) {
    this.az -= dx * 0.5;
    this.el = Math.min(80, Math.max(-4, this.el + dy * 0.35));
    this.place();
  }
  setZoom(z: number) { this.zoom = Math.min(2.2, Math.max(0.75, z)); this.place(); }
  getZoom() { return this.zoom; }
  private place() {
    const a = this.az * Math.PI / 180; const e = this.el * Math.PI / 180;
    // en pantallas angostas se aleja para que entre el ancho
    const fit = Math.max(1, 1 / this.camera.aspect);
    const d = (this.dist * fit) / this.zoom;
    this.camera.position.set(Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d).add(this.center);
    this.camera.lookAt(this.center);
    // la luz principal acompaña a la cámara: nunca se ve a contraluz
    const l = a + 0.75;
    this.sun.position.set(Math.sin(l) * 2.6, 3.9, Math.cos(l) * 2.6);
    this.sun.target.position.set(0, 0.6, 0);
  }
  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.place();
  }
  /** p: 0 = posición inicial, 1 = final del esfuerzo. */
  render(p: number, rep = 0) {
    this.update?.(p, rep);
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.kit?.dispose(); this.figure.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
