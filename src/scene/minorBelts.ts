// Rendering delle fasce procedurali (asteroidi e Kuiper) come punti con
// posizione eliocentrica aggiornata a ogni frame. I punti seguono il floating
// origin tramite la posizione del gruppo.

import * as THREE from 'three';
import {
  ASTEROID_BELT,
  KUIPER_BELT,
  beltPositionEqjAtJdAU,
  type BeltParticle,
} from '../core/asteroids';
import { julianDay } from '../core/ephemeris';
import { displayOrbitRadius, len3, type ScaleMode, type Vec3 } from '../core/scale';

interface BeltCloud {
  points: THREE.Points;
  positions: Float32Array;
  particles: BeltParticle[];
}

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
  return { points, positions, particles };
}

export class MinorBelts {
  readonly group = new THREE.Group();
  private asteroid: BeltCloud;
  private kuiper: BeltCloud;
  private mode: ScaleMode = 'compressed';
  private tmp: Vec3 = { x: 0, y: 0, z: 0 };
  private lastMs = Number.NaN;
  private lastMode: ScaleMode | null = null;
  visible = true;

  constructor() {
    this.group.name = 'minor-belts';
    this.asteroid = buildCloud(ASTEROID_BELT, 1.12, 2.0);
    this.kuiper = buildCloud(KUIPER_BELT, 1.0, 1.7);
    this.asteroid.points.name = 'asteroid-belt';
    this.kuiper.points.name = 'kuiper-belt';
    this.group.add(this.asteroid.points, this.kuiper.points);
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.group.visible = on;
  }

  setMode(mode: ScaleMode): void {
    this.mode = mode;
  }

  update(date: Date): void {
    if (!this.visible) return;
    const ms = date.getTime();
    if (ms === this.lastMs && this.mode === this.lastMode) return;
    this.lastMs = ms;
    this.lastMode = this.mode;
    const jd = julianDay(date);
    this.writeCloud(this.asteroid, jd);
    this.writeCloud(this.kuiper, jd);
  }

  setOrigin(origin: { x: number; y: number; z: number }): void {
    this.group.position.set(-origin.x, -origin.y, -origin.z);
  }

  private writeCloud(cloud: BeltCloud, jd: number): void {
    const arr = cloud.positions;
    const tmp = this.tmp;
    for (let i = 0; i < cloud.particles.length; i++) {
      const p = beltPositionEqjAtJdAU(cloud.particles[i], jd, tmp);
      const d = len3(p);
      const r = displayOrbitRadius(d, this.mode);
      const k = d > 1e-12 ? r / d : 0;
      // EQJ (x,y,z) -> scena Y-up (x,z,-y), stessa convenzione di eqjToScene.
      arr[i * 3] = p.x * k;
      arr[i * 3 + 1] = p.z * k;
      arr[i * 3 + 2] = -p.y * k;
    }
    cloud.points.geometry.getAttribute('position').needsUpdate = true;
  }
}
