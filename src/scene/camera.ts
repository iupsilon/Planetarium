// Controlli camera: orbita attorno al corpo focalizzato, transizioni fluide,
// modalità volo libero (WASD + mouse), zoom proporzionale alla distanza.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SolarSystem } from './solarSystem';

const MAX_VIEW_DISTANCE = 40000;
const FREE_FLY_MOVE_KEYS = [
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
] as const;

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
  /** Moltiplicatore sensibilità look (1 = default). */
  lookSensitivity = 1;
  /** Moltiplicatore sensibilità pan/zoom in volo libero (1 = default). */
  pointerSensitivity = 1;
  private detached = false;
  private tween: Tween | null = null;
  private originPos = new THREE.Vector3();
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private dragging = false;
  private panDrag = false;
  private panPending = false;
  private ptrX = 0;
  private ptrY = 0;
  private onClickFocus?: (id: string) => void;
  private ignorePointerUnlock = false;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private dom: HTMLElement,
    private system: SolarSystem,
    opts: { onFreeFlyChange?: (on: boolean) => void; onActivity?: () => void } = {},
  ) {
    this.controls = new OrbitControls(camera, dom);
    this.onActivity = opts.onActivity;
    this.controls.addEventListener('change', () => this.onActivity?.());
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.8;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.001;
    this.controls.maxDistance = MAX_VIEW_DISTANCE;
    this.controls.enablePan = true;
    this.camera.position.set(-380, 260, 620);
    this.controls.target.set(0, 0, 0);
    // Se l'utente interagisce durante la transizione, la si completa subito:
    // orbita, zoom e pan restano riferiti al corpo focalizzato, mai al Sole.
    this.controls.addEventListener('start', () => {
      if (!this.tween) return;
      const tw = this.tween;
      this.tween = null;
      this.camera.position.copy(tw.dir).multiplyScalar(tw.dist);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
    });

    this.onFreeFlyChange = opts.onFreeFlyChange;
    this.bindFreeFly();
  }

  private onFreeFlyChange?: (on: boolean) => void;
  private onExitFreeFly?: () => void;
  private onActivity?: () => void;

  setExitFreeFlyCallback(cb: () => void): void {
    this.onExitFreeFly = cb;
  }

  setClickFocus(cb: (id: string) => void): void {
    this.onClickFocus = cb;
  }

  /** Origine del floating origin: le posizioni di rendering sono relative a questo punto. */
  getOrigin(): THREE.Vector3 {
    return this.originPos;
  }

  /** Focalizza un corpo con transizione fluida. */
  focus(id: string, instant = false): void {
    const node = this.system.nodes.get(id);
    if (!node) return;
    if (this.freeFly) this.setFreeFly(false);
    const oldCamAbs = this.originPos.clone().add(this.camera.position);
    const oldTargetAbs = this.originPos.clone().add(this.controls.target);
    this.focusId = id;
    this.detached = false;
    this.system.setFocused(id);
    this.originPos.copy(node.pos);

    const dir = oldCamAbs.clone().sub(oldTargetAbs);
    if (dir.lengthSq() < 1e-12) dir.set(0.4, 0.35, 1);
    dir.normalize();

    const kindMul =
      node.def.kind === 'star'
        ? 4.8
        : node.def.kind === 'moon'
          ? 5.5
          : node.def.kind === 'satellite'
            ? 5.5
            : node.def.kind === 'comet'
              ? 55
              : 4.4;
    const dist = node.satDef
      ? Math.max(node.radius * kindMul, this.system.getNode('earth').radius * 2.4)
      : Math.max(node.radius * kindMul, node.radius + 1e-5);
    this.controls.minDistance = node.satDef ? node.radius * 8 : node.radius * 1.12;
    this.controls.maxDistance = MAX_VIEW_DISTANCE;

    if (instant) {
      this.tween = null;
      this.camera.position.copy(dir).multiplyScalar(dist);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
      return;
    }
    this.tween = {
      t0: performance.now(),
      dur: 900,
      camFrom: oldCamAbs.clone().sub(this.originPos),
      targetFrom: oldTargetAbs.clone().sub(this.originPos),
      dir,
      dist,
    };
  }

  /** Raggio massimo della scena (orbite campionate e corpi correnti). */
  private systemRadius(): number {
    let maxR = 0;
    for (const node of this.system.nodes.values()) {
      if (node.def.kind === 'moon' || node.def.kind === 'star' || node.satDef) continue;
      maxR = Math.max(maxR, node.pos.length() + node.radius);
      const line = node.orbitLine;
      if (!line) continue;
      const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!attr) continue;
      for (let i = 0; i < attr.count; i++) {
        const r = Math.hypot(attr.getX(i), attr.getY(i), attr.getZ(i));
        if (r > maxR) maxR = r;
      }
    }
    return maxR;
  }

  /** Distanza camera che inquadra l'intero sistema nella scala corrente. */
  private systemViewDistance(): number {
    const radius = this.systemRadius();
    if (!(radius > 0)) return 760;
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect);
    return (radius / Math.sin(Math.min(vHalf, hHalf))) * 1.08;
  }

  /** Riporta la vista al sistema solare (fuoco sul Sole, distanza ampia). */
  resetView(): void {
    if (this.freeFly) this.setFreeFly(false);
    const sun = this.system.nodes.get('sun')!;
    const oldCamAbs = this.originPos.clone().add(this.camera.position);
    const oldTargetAbs = this.originPos.clone().add(this.controls.target);
    this.focusId = 'sun';
    this.detached = false;
    this.system.setFocused('sun');
    this.originPos.copy(sun.pos);
    this.controls.minDistance = sun.radius * 1.12;
    this.controls.maxDistance = MAX_VIEW_DISTANCE;
    const dir = new THREE.Vector3(0.45, 0.5, 1).normalize();
    this.tween = {
      t0: performance.now(),
      dur: 900,
      camFrom: oldCamAbs.clone().sub(this.originPos),
      targetFrom: oldTargetAbs.clone().sub(this.originPos),
      dir,
      dist: this.systemViewDistance(),
    };
  }

  /** Imposta sensibilità mouse/rotella in volo libero. */
  setPointerTuning(look: number, pointer: number): void {
    this.lookSensitivity = Math.max(0.2, Math.min(3, look));
    this.pointerSensitivity = Math.max(0.2, Math.min(3, pointer));
  }

  setFreeFly(on: boolean): void {
    if (on === this.freeFly) return;
    this.freeFly = on;
    if (!on) {
      this.dragging = false;
      this.panDrag = false;
      if (document.pointerLockElement === this.dom) {
        this.ignorePointerUnlock = true;
        document.exitPointerLock();
      }
    }
    const node = this.system.nodes.get(this.focusId)!;
    const absCam = this.originPos.clone().add(this.camera.position);
    if (on) {
      this.tween = null;
      this.originPos.copy(node.pos);
      this.camera.position.copy(absCam).sub(this.originPos);
      this.controls.enabled = false;
      const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = e.y;
      this.pitch = e.x;
    } else {
      this.originPos.copy(node.pos);
      this.camera.position.copy(absCam).sub(this.originPos);
      this.controls.target.set(0, 0, 0);
      this.controls.enabled = true;
    }
    this.onFreeFlyChange?.(on);
    this.onActivity?.();
  }

  private bindFreeFly(): void {
    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement) return;
      this.keys.add(ev.code);
      if (this.freeFly) this.onActivity?.();
      if (ev.code === 'KeyP' && this.freeFly && !ev.repeat) {
        if (document.pointerLockElement === this.dom) {
          this.ignorePointerUnlock = true;
          document.exitPointerLock();
        } else {
          const req = this.dom.requestPointerLock?.() as unknown as
            | Promise<void>
            | undefined;
          req?.catch(() => {
            /* pointer lock negato dal browser */
          });
        }
      }
      if (ev.code === 'Escape' && this.freeFly) {
        this.setFreeFly(false);
        this.onExitFreeFly?.();
      }
    });
    window.addEventListener('keyup', (ev) => {
      this.keys.delete(ev.code);
      if (this.freeFly) this.onActivity?.();
    });
    window.addEventListener('blur', () => this.keys.clear());
    // Il browser consuma Escape per sbloccare il pointer lock: senza questo
    // listener il volo libero resterebbe attivo dopo Esc.
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.dom) {
        this.ignorePointerUnlock = false;
        return;
      }
      if (this.ignorePointerUnlock) {
        this.ignorePointerUnlock = false;
        return;
      }
      if (this.freeFly) {
        this.setFreeFly(false);
        this.onExitFreeFly?.();
      }
    });

    this.dom.addEventListener('pointerdown', (ev) => {
      if (!this.freeFly) {
        this.ptrX = ev.clientX;
        this.ptrY = ev.clientY;
        // Pan (tasto destro o Ctrl/Shift + sinistro): candidato alla vista libera.
        this.panPending = ev.button === 2 || (ev.button === 0 && (ev.ctrlKey || ev.metaKey || ev.shiftKey));
        return;
      }
      this.dragging = true;
      // Drag destro o Shift/Alt + sinistro = pan; altrimenti look.
      this.panDrag = ev.button === 2 || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey;
      this.ptrX = ev.clientX;
      this.ptrY = ev.clientY;
      if (document.pointerLockElement !== this.dom) this.dom.setPointerCapture(ev.pointerId);
      this.onActivity?.();
    });
    this.dom.addEventListener('contextmenu', (ev) => {
      if (this.freeFly) ev.preventDefault();
    });
    this.dom.addEventListener('pointermove', (ev) => {
      if (!this.freeFly) {
        if (this.panPending && Math.hypot(ev.clientX - this.ptrX, ev.clientY - this.ptrY) > 2) {
          this.detached = true;
        }
        // OrbitControls emette 'change' solo oltre la soglia EPS: durante un
        // drag/pan richiedi comunque il frame, anche per spostamenti piccoli.
        if (ev.buttons !== 0 || this.panPending) this.onActivity?.();
        return;
      }
      const locked = document.pointerLockElement === this.dom;
      if (!this.dragging && !locked) return;
      const dx = locked ? ev.movementX : ev.clientX - this.ptrX;
      const dy = locked ? ev.movementY : ev.clientY - this.ptrY;
      if (!locked) {
        this.ptrX = ev.clientX;
        this.ptrY = ev.clientY;
      }
      if (this.panDrag && !locked) {
        // Pan: il mondo segue il cursore, come OrbitControls.
        const node = this.system.nodes.get(this.focusId)!;
        const nodeRel = new THREE.Vector3().copy(node.pos).sub(this.originPos);
        const dist = Math.max(this.camera.position.distanceTo(nodeRel), node.radius * 2);
        const worldPerPx =
          (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * dist) /
          Math.max(1, this.dom.clientHeight || window.innerHeight);
        const k = worldPerPx * this.pointerSensitivity;
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
        this.camera.position.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
      } else {
        // Trascinamento come OrbitControls: il mondo segue il cursore.
        const k = 0.0026 * this.lookSensitivity;
        this.yaw += dx * k;
        this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + dy * k));
        this.camera.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
      }
      this.onActivity?.();
    });
    this.dom.addEventListener('pointerup', (ev) => {
      this.panPending = false;
      if (this.freeFly) {
        this.dragging = false;
        this.panDrag = false;
        try {
          this.dom.releasePointerCapture(ev.pointerId);
        } catch {
          /* noop */
        }
        this.onActivity?.();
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
        const nodeRel = new THREE.Vector3().copy(node.pos).sub(this.originPos);
        const baseDist = Math.max(this.camera.position.distanceTo(nodeRel), node.radius * 2);
        const step =
          -Math.sign(ev.deltaY) *
          Math.max(0.01, baseDist * 0.12 * this.pointerSensitivity);
        this.camera.position.addScaledVector(forward, step);
        this.onActivity?.();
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
    this.controls.minDistance = node.satDef ? node.radius * 8 : node.radius * 1.12;
    this.controls.maxDistance = MAX_VIEW_DISTANCE;
    this.tween = null;
  }

  /** True se tween camera in corso o volo libero con tasti di movimento premuti. */
  isAnimating(): boolean {
    if (this.tween !== null) return true;
    if (!this.freeFly) return false;
    for (const code of FREE_FLY_MOVE_KEYS) {
      if (this.keys.has(code)) return true;
    }
    return false;
  }

  /** Avanza camera/tween; restituisce true se serve un altro frame. */
  update(dtMs: number): boolean {
    const node = this.system.nodes.get(this.focusId);
    if (!node) return false;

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
        const nodeRel = new THREE.Vector3().copy(node.pos).sub(this.originPos);
        const dist = Math.max(this.camera.position.distanceTo(nodeRel), node.radius * 3);
        const speed = Math.max(0.02, dist * 0.75) * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 4 : 1);
        this.camera.position.addScaledVector(dir, (speed * dtMs) / 1000);
        return true;
      }
      return false;
    }

    // insegui il corpo finché la vista non viene staccata con il pan libero:
    // l'origine di rendering segue il fuoco, la camera resta relativa ad esso.
    const prevOrigin = this.originPos.clone();
    if (!this.detached) this.originPos.copy(node.pos);
    const deltaOrigin = this.originPos.clone().sub(prevOrigin);

    const now = performance.now();
    if (this.tween) {
      const tw = this.tween;
      // Mantieni l'inizio della transizione fisso nello spazio assoluto mentre l'origine si sposta.
      tw.camFrom.sub(deltaOrigin);
      tw.targetFrom.sub(deltaOrigin);
      const raw = tw.dur <= 0 ? 1 : Math.min(1, (now - tw.t0) / tw.dur);
      const e = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const goal = tw.dir.clone().multiplyScalar(tw.dist);
      this.camera.position.lerpVectors(tw.camFrom, goal, e);
      this.controls.target.lerpVectors(tw.targetFrom, new THREE.Vector3(), e);
      if (raw >= 1) {
        this.tween = null;
        this.camera.position.copy(goal);
        this.controls.target.set(0, 0, 0);
      }
      this.controls.update();
      return this.tween !== null;
    }

    return this.controls.update();
  }
}
