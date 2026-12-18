// Controlli camera: orbita attorno al corpo focalizzato, transizioni fluide,
// modalità volo libero (WASD + mouse), zoom proporzionale alla distanza.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SolarSystem } from './solarSystem';

interface Tween {
  t0: number;
  dur: number;
  camFrom: THREE.Vector3;
  targetFrom: THREE.Vector3;
  dir: THREE.Vector3;
  dist: number;
}

export class CameraController {
  readonly controls: OrbitControls;
  focusId = 'sun';
  freeFly = false;
  private detached = false;
  private tween: Tween | null = null;
  private prevFocusPos = new THREE.Vector3();
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private dragging = false;
  private panPending = false;
  private ptrX = 0;
  private ptrY = 0;
  private onClickFocus?: (id: string) => void;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    private system: SolarSystem,
    opts: { onFreeFlyChange?: (on: boolean) => void } = {},
  ) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.8;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.001;
    this.controls.maxDistance = 9000;
    this.controls.enablePan = true;
    this.camera.position.set(-380, 260, 620);
    this.controls.target.set(0, 0, 0);
    // Se l'utente interagisce durante la transizione, la si completa subito:
    // orbita, zoom e pan restano riferiti al corpo focalizzato, mai al Sole.
    this.controls.addEventListener('start', () => {
      if (!this.tween) return;
      const tw = this.tween;
      const node = this.system.nodes.get(this.focusId);
      this.tween = null;
      if (node) {
        this.camera.position.copy(node.pos).addScaledVector(tw.dir, tw.dist);
        this.controls.target.copy(node.pos);
        this.prevFocusPos.copy(node.pos);
        this.controls.update();
      }
    });

    this.onFreeFlyChange = opts.onFreeFlyChange;
    this.bindFreeFly();
  }

  private onFreeFlyChange?: (on: boolean) => void;
  private onExitFreeFly?: () => void;

  setExitFreeFlyCallback(cb: () => void): void {
    this.onExitFreeFly = cb;
  }

  setClickFocus(cb: (id: string) => void): void {
    this.onClickFocus = cb;
  }

  /** Focalizza un corpo con transizione fluida. */
  focus(id: string, instant = false): void {
    const node = this.system.nodes.get(id);
    if (!node) return;
    if (this.freeFly) this.setFreeFly(false);
    this.focusId = id;
    this.detached = false;
    this.system.setFocused(id);

    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-12) dir.set(0.4, 0.35, 1);
    dir.normalize();

    const kindMul = node.def.kind === 'star' ? 4.8 : node.def.kind === 'moon' ? 5.5 : 4.4;
    const dist = Math.max(node.radius * kindMul, node.radius + 1e-5);
    this.controls.minDistance = node.radius * 1.12;
    this.controls.maxDistance = Math.max(node.radius * 4000, 2000);
    
    if (instant) {
      this.tween = null;
      this.camera.position.copy(node.pos).addScaledVector(dir, dist);
      this.controls.target.copy(node.pos);
      this.controls.update();
      this.prevFocusPos.copy(node.pos);
      return;
    }
    this.tween = {
      t0: performance.now(),
      dur: 900,
      camFrom: this.camera.position.clone(),
      targetFrom: this.controls.target.clone(),
      dir,
      dist,
    };
    this.prevFocusPos.copy(node.pos);
  }

  /** Riporta la vista al sistema solare (fuoco sul Sole, distanza ampia). */
  resetView(): void {
    const sun = this.system.nodes.get('sun')!;
    this.focusId = 'sun';
    this.detached = false;
    this.system.setFocused('sun');
    this.controls.minDistance = sun.radius * 1.12;
    this.controls.maxDistance = 9000;
    const dir = new THREE.Vector3(0.45, 0.5, 1).normalize();
    this.tween = {
      t0: performance.now(),
      dur: 900,
      camFrom: this.camera.position.clone(),
      targetFrom: this.controls.target.clone(),
      dir,
      dist: 760,
    };
  }

  setFreeFly(on: boolean): void {
    if (on === this.freeFly) return;
    this.freeFly = on;
    if (on) {
      this.tween = null;
      this.controls.enabled = false;
      const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = e.y;
      this.pitch = e.x;
      const node = this.system.nodes.get(this.focusId)!;
      this.prevFocusPos.copy(node.pos);
    } else {
      this.controls.enabled = true;
      const node = this.system.nodes.get(this.focusId)!;
      this.controls.target.copy(node.pos);
      this.prevFocusPos.copy(node.pos);
    }
    this.onFreeFlyChange?.(on);
  }

  private bindFreeFly(): void {
    window.addEventListener('keydown', (ev) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement) return;
      this.keys.add(ev.code);
      if (ev.code === 'Escape' && this.freeFly) {
        this.setFreeFly(false);
        this.onExitFreeFly?.();
      }
    });
    window.addEventListener('keyup', (ev) => {
      this.keys.delete(ev.code);
    });
    window.addEventListener('blur', () => this.keys.clear());

    this.dom.addEventListener('pointerdown', (ev) => {
      if (!this.freeFly) {
        this.ptrX = ev.clientX;
        this.ptrY = ev.clientY;
        // Pan (tasto destro o Ctrl/Shift + sinistro): candidato alla vista libera.
        this.panPending = ev.button === 2 || (ev.button === 0 && (ev.ctrlKey || ev.metaKey || ev.shiftKey));
        return;
      }
      this.dragging = true;
      this.ptrX = ev.clientX;
      this.ptrY = ev.clientY;
      this.dom.setPointerCapture(ev.pointerId);
    });
    this.dom.addEventListener('pointermove', (ev) => {
      if (!this.freeFly) {
        if (this.panPending && Math.hypot(ev.clientX - this.ptrX, ev.clientY - this.ptrY) > 2) {
          this.detached = true;
        }
        return;
      }
      if (!this.dragging) return;
      const dx = ev.clientX - this.ptrX;
      const dy = ev.clientY - this.ptrY;
      this.ptrX = ev.clientX;
      this.ptrY = ev.clientY;
      this.yaw -= dx * 0.0026;
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * 0.0026));
      this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    });
    this.dom.addEventListener('pointerup', (ev) => {
      this.panPending = false;
      if (this.freeFly) {
        this.dragging = false;
        try {
          this.dom.releasePointerCapture(ev.pointerId);
        } catch {
          /* noop */
        }
        return;
      }
      // click (non drag, tasto sinistro) su un corpo -> focus
      if (!this.onClickFocus || ev.button !== 0) return;
      const dx = ev.clientX - this.ptrX;
      const dy = ev.clientY - this.ptrY;
      if (Math.hypot(dx, dy) > 5) return;
      this.onClickFocusAt(ev.clientX, ev.clientY);
    });
    this.dom.addEventListener(
      'wheel',
      (ev) => {
        if (!this.freeFly) return;
        ev.preventDefault();
        const node = this.system.nodes.get(this.focusId)!;
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const baseDist = Math.max(this.camera.position.distanceTo(node.pos), node.radius * 2);
        const step = -Math.sign(ev.deltaY) * Math.max(0.01, baseDist * 0.12);
        this.camera.position.addScaledVector(forward, step);
      },
      { passive: false },
    );
  }

  private onClickFocusAt(clientX: number, clientY: number): void {
    const rect = this.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const meshes: THREE.Object3D[] = [];
    for (const node of this.system.nodes.values()) meshes.push(node.mesh);
    const hits = ray.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.bodyId as string | undefined;
      if (id) this.onClickFocus?.(id);
    }
  }

  /** Chiamato quando cambia la modalità di scala (raggi diversi). */
  onScaleModeChanged(): void {
    const node = this.system.nodes.get(this.focusId);
    if (!node) return;
    this.controls.minDistance = node.radius * 1.12;
    this.tween = null;
  }

  update(dtMs: number): void {
    const node = this.system.nodes.get(this.focusId);
    if (!node) return;

    if (this.freeFly) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0);
      const dir = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dir.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dir.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dir.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dir.sub(right);
      if (this.keys.has('KeyE')) dir.add(up);
      if (this.keys.has('KeyQ')) dir.sub(up);
      if (dir.lengthSq() > 0) {
        dir.normalize();
        const dist = Math.max(this.camera.position.distanceTo(node.pos), node.radius * 3);
        const speed = Math.max(0.02, dist * 0.75) * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 4 : 1);
        this.camera.position.addScaledVector(dir, (speed * dtMs) / 1000);
      }
      this.prevFocusPos.copy(node.pos);
      return;
    }

    const now = performance.now();
    if (this.tween) {
      const tw = this.tween;
      const raw = tw.dur <= 0 ? 1 : Math.min(1, (now - tw.t0) / tw.dur);
      const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const goal = node.pos.clone().addScaledVector(tw.dir, tw.dist);
      this.camera.position.lerpVectors(tw.camFrom, goal, e);
      this.controls.target.lerpVectors(tw.targetFrom, node.pos, e);
      if (raw >= 1) {
        this.tween = null;
        this.camera.position.copy(goal);
        this.controls.target.copy(node.pos);
      }
      this.prevFocusPos.copy(node.pos);
      this.controls.update();
      return;
    }

    // insegui il corpo finché la vista non viene staccata con il pan libero
    if (!this.detached) {
      const delta = node.pos.clone().sub(this.prevFocusPos);
      this.camera.position.add(delta);
      this.controls.target.add(delta);
    }
    this.prevFocusPos.copy(node.pos);
    this.controls.update();
  }
}
