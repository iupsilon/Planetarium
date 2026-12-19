// Rendering delle fasce procedurali (asteroidi e Kuiper) come punti con
// posizione eliocentrica aggiornata solo quando lo spostamento è visibile
// (soglia adattiva in pixel) o al cambio di modalità di scala. I punti seguono
// il floating origin tramite la posizione del gruppo.

import * as THREE from 'three';
import { ASTEROID_BELT, KUIPER_BELT, type BeltParticle } from '../core/asteroids';
import { julianDay, OBLIQUITY_COS, OBLIQUITY_SIN } from '../core/ephemeris';
import { displayOrbitRadius, type ScaleMode } from '../core/scale';

interface BeltCloud {
  points: THREE.Points;
  positions: Float32Array;
  particles: BeltParticle[];
  maxSpeed: number;
  rMin: number;
  rMax: number;
  lastJd: number;
  pendingJd: number;
  pendingIndex: number;
  pendingActive: boolean;
}

const JD_J2000 = 2451545.0;
const PIXEL_STEP = 0.5;
const WRITE_BUDGET_MS = 2;

function buildCloud(particles: BeltParticle[], colorBoost: number, size: number): BeltCloud {
  const positions = new Float32Array(particles.length * 3);
  const colors = new Float32Array(particles.length * 3);
  for (let i = 0; i < particles.length; i++) {
    const c = particles[i].color;
    colors[i * 3] = Math.min(1, c[0] * colorBoost);
    colors[i * 3 + 1] = Math.min(1, c[1] * colorBoost);
    colors[i * 3 + 2] = Math.min(1, c[2] * colorBoost);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return {
    points,
    positions,
    particles,
    maxSpeed: 0,
    rMin: 0,
    rMax: 0,
    lastJd: Number.NaN,
    pendingJd: Number.NaN,
    pendingIndex: 0,
    pendingActive: false,
  };
}

export class MinorBelts {
  readonly group = new THREE.Group();
  private asteroid: BeltCloud;
  private kuiper: BeltCloud;
  private mode: ScaleMode = 'compressed';
  private renderedMode: ScaleMode | null = null;
  visible = true;

  constructor() {
    this.group.name = 'minor-belts';
    this.asteroid = buildCloud(ASTEROID_BELT, 1.12, 2.0);
    this.kuiper = buildCloud(KUIPER_BELT, 1.0, 1.7);
    this.asteroid.points.name = 'asteroid-belt';
    this.kuiper.points.name = 'kuiper-belt';
    this.group.add(this.asteroid.points, this.kuiper.points);
    this.prepareCloud(this.asteroid, this.mode);
    this.prepareCloud(this.kuiper, this.mode);
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.group.visible = on;
    if (!on) {
      this.asteroid.pendingActive = false;
      this.kuiper.pendingActive = false;
    }
  }

  setMode(mode: ScaleMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    for (const cloud of [this.asteroid, this.kuiper]) {
      cloud.pendingActive = false;
      cloud.pendingJd = Number.NaN;
      cloud.pendingIndex = 0;
      cloud.lastJd = Number.NaN;
    }
    this.prepareCloud(this.asteroid, mode);
    this.prepareCloud(this.kuiper, mode);
  }

  /** True se resta una coda di posizioni da scrivere nei frame successivi. */
  hasPendingWork(): boolean {
    return (
      this.visible &&
      (this.asteroid.pendingActive || this.kuiper.pendingActive)
    );
  }

  /**
   * Aggiorna le posizioni delle fasce se la data è cambiata e lo spostamento
   * supera ~0,5 px alla distanza della camera (o al cambio modalità).
   */
  update(date: Date, camera?: THREE.Camera, viewHeight?: number): void {
    if (!this.visible) return;
    const jd = julianDay(date);
    const force = this.renderedMode !== this.mode;
    const threshold = {
      asteroid: this.screenStepWorld(camera, viewHeight, this.asteroid),
      kuiper: this.screenStepWorld(camera, viewHeight, this.kuiper),
    };
    this.scheduleCloud(this.asteroid, jd, force, threshold.asteroid);
    this.scheduleCloud(this.kuiper, jd, force, threshold.kuiper);
    const active = [this.asteroid, this.kuiper].filter((c) => c.pendingActive);
    if (active.length > 0) {
      const share = WRITE_BUDGET_MS / active.length;
      for (const cloud of active) {
        this.writeCloudSlice(cloud, performance.now() + share);
      }
    }
    this.renderedMode = this.mode;
  }

  /** Avvia un aggiornamento incrementale se lo spostamento supera la soglia. */
  private scheduleCloud(
    cloud: BeltCloud,
    jd: number,
    force: boolean,
    threshold: number,
  ): void {
    if (cloud.pendingActive) return;
    if (
      !force &&
      Number.isFinite(cloud.lastJd) &&
      Math.abs(jd - cloud.lastJd) * cloud.maxSpeed < threshold
    ) {
      return;
    }
    cloud.pendingJd = jd;
    cloud.pendingIndex = 0;
    cloud.pendingActive = true;
  }

  setOrigin(origin: { x: number; y: number; z: number }): void {
    this.group.position.set(-origin.x, -origin.y, -origin.z);
  }

  private prepareCloud(cloud: BeltCloud, mode: ScaleMode): void {
    let rMin = Infinity;
    let rMax = 0;
    let maxSpeed = 0;
    for (const p of cloud.particles) {
      const rPeriAU = p.aAU * (1 - p.e);
      const rAphAU = p.aAU * (1 + p.e);
      const rPeri = displayOrbitRadius(rPeriAU, mode);
      const rAph = displayOrbitRadius(rAphAU, mode);
      if (rPeri < rMin) rMin = rPeri;
      if (rAph > rMax) rMax = rAph;
      // Velocità massima in scena: velocità al perielio per la derivata
      // massima della mappatura raggio reale -> raggio di scena.
      const vPeriAU = p.nRadDay * p.aAU * Math.sqrt((1 + p.e) / (1 - p.e));
      // La componente tangenziale di scena vale R(r)/r (per reale e' 100,
      // per compresso prevale sulla derivata radiale 0.55*R/r).
      const dr = rPeri / rPeriAU;
      const speed = vPeriAU * dr;
      if (speed > maxSpeed) maxSpeed = speed;
    }
    cloud.rMin = rMin;
    cloud.rMax = rMax;
    cloud.maxSpeed = maxSpeed;
  }

  /** Spostamento in unità di scena corrispondente a ~0,5 px alla distanza dalla fascia. */
  private screenStepWorld(
    camera: THREE.Camera | undefined,
    viewHeight: number | undefined,
    cloud: BeltCloud,
  ): number {
    if (!camera) return 0;
    const h = viewHeight && viewHeight > 0 ? viewHeight : 800;
    const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 50;
    const distSun = camera.position.distanceTo(this.group.position);
    let dist: number;
    if (distSun < cloud.rMin) dist = cloud.rMin - distSun;
    else if (distSun > cloud.rMax) dist = distSun - cloud.rMax;
    else dist = this.nearestParticleDistance(camera.position, cloud);
    const worldPerPx = (2 * Math.tan((fov * Math.PI) / 360) * dist) / h;
    return worldPerPx * PIXEL_STEP;
  }

  /** Distanza dal punto della fascia più vicino alla camera (dentro la fascia). */
  private nearestParticleDistance(
    cameraPos: THREE.Vector3,
    cloud: BeltCloud,
  ): number {
    const arr = cloud.positions;
    const gx = this.group.position.x;
    const gy = this.group.position.y;
    const gz = this.group.position.z;
    let min2 = Infinity;
    for (let i = 0; i < arr.length; i += 3) {
      const dx = arr[i] + gx - cameraPos.x;
      const dy = arr[i + 1] + gy - cameraPos.y;
      const dz = arr[i + 2] + gz - cameraPos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < min2) min2 = d2;
    }
    return Number.isFinite(min2) ? Math.sqrt(min2) : cloud.rMax;
  }

  /**
   * Scrive una quota di particelle entro il budget; restituisce true quando
   * l'aggiornamento del cloud e' completo e il buffer e' stato marcato.
   */
  private writeCloudSlice(cloud: BeltCloud, deadline: number): boolean {
    const arr = cloud.positions;
    const mode = this.mode;
    const particles = cloud.particles;
    const jd = cloud.pendingJd;
    let i = cloud.pendingIndex;
    for (; i < particles.length; i++) {
      if ((i & 255) === 255 && performance.now() >= deadline) break;
      const p = particles[i];
      const M = p.m0Rad + p.nRadDay * (jd - JD_J2000);
      let E = M + p.e * Math.sin(M) + 0.5 * p.e * p.e * Math.sin(2 * M);
      for (let k = 0; k < 2; k++) {
        const d = (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E));
        E -= d;
        if (Math.abs(d) < 1e-9) break;
      }
      const xp = p.aAU * (Math.cos(E) - p.e);
      const yp = p.bAU * Math.sin(E);
      const x1 = xp * p.cw - yp * p.sw;
      const y1 = xp * p.sw + yp * p.cw;
      const y2 = y1 * p.ci;
      const z2 = y1 * p.si;
      const xe = x1 * p.cO - y2 * p.sO;
      const ye = x1 * p.sO + y2 * p.cO;
      // EQJ (x,y,z) -> scena Y-up (x,z,-y), stessa convenzione di eqjToScene.
      const ex = xe;
      const ey = ye * OBLIQUITY_COS - z2 * OBLIQUITY_SIN;
      const ez = ye * OBLIQUITY_SIN + z2 * OBLIQUITY_COS;
      const distAU = Math.hypot(ex, ey, ez);
      const r = displayOrbitRadius(distAU, mode);
      const k = distAU > 1e-12 ? r / distAU : 0;
      arr[i * 3] = ex * k;
      arr[i * 3 + 1] = ez * k;
      arr[i * 3 + 2] = -ey * k;
    }
    cloud.pendingIndex = i;
    if (i < particles.length) return false;
    cloud.pendingActive = false;
    cloud.lastJd = jd;
    cloud.points.geometry.getAttribute('position').needsUpdate = true;
    return true;
  }
}
