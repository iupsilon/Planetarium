// Scena Three.js del sistema solare: materiali, shader, orbite, aggiornamento per istante.

import * as THREE from 'three';
import { BODIES, getBody, type BodyDef } from '../core/bodies';
import { sampleCometOrbitEqjAU } from '../core/comets';
import { sampleSatelliteOrbit } from '../core/satellites';
import {
  bodyHelioEqj,
  earthIlluminationFromMoon,
  gmstRadians,
  moonIllumination,
  moonOffsetEqj,
  orbitalPeriodDays,
  scale3,
  type Vec3,
} from '../core/ephemeris';
import { buildEphemerisFrame, type EphemerisFrame } from '../core/frame';
import {
  AU_KM,
  displayHelio,
  displayMoonOffset,
  displayRadius,
  eqjToScene,
  type ScaleMode,
} from '../core/scale';
import {
  ATMOSPHERE_FRAG,
  GLOW_FRAG,
  GLOW_VERT,
  PLANET_VERT,
  RING_FRAG,
  RING_VERT,
} from './shaders';
import { createBodyMaterial } from './materials';
import { type TextureSet, makeGlowTexture } from './textures';
import { MinorBelts } from './minorBelts';
import { OrbitBatch, type OrbitBatchSource } from './orbitBatch';
import {
  ORBIT_SAMPLES,
  buildExtras,
  buildStars,
  createOrbitLine,
  createSunGlow,
  poleQuaternion,
  tidalLockQuaternion,
  updateCometTail,
} from './environment';
import type { BodyNode } from './types';

export type { BodyNode, SatelliteRuntimeState } from './types';

export interface SolarSystemOptions {
  mode: ScaleMode;
  orbits: boolean;
  nightLights: boolean;
  clouds: boolean;
  moonLight: boolean;
  satellites: boolean;
  comets: boolean;
  minorBelts: boolean;
}

const OUTER_ORBIT_SAMPLES = 64;
const MOON_ORBIT_SAMPLES = 72;
const PLANET_ORBIT_REFRESH_DAYS = 36525; // 100 anni: l'ellisse varia in modo trascurabile
const MOON_ORBIT_REFRESH_DAYS = 0.5;
const SAT_ORBIT_SAMPLES = 72;
const SAT_ORBIT_REFRESH_DAYS = 0.5;
const ORBIT_BUILD_BUDGET_MS = 4;
const SAT_UP = new THREE.Vector3(0, 1, 0);
const _satDir = new THREE.Vector3();
const _satQuat = new THREE.Quaternion();
const OUTER_PLANETS = new Set(['jupiter', 'saturn', 'uranus', 'neptune', 'pluto']);

interface OrbitBuildJob {
  node: BodyNode;
  def: BodyDef;
  bodyIndex: number;
  mode: ScaleMode;
  epochMs: number;
  samples: number;
  next: number;
  written: number;
  failures: number;
  centerMs: number;
  periodMs: number;
  buffer: Float32Array;
}

export class SolarSystem {
  readonly scene = new THREE.Scene();
  readonly nodes = new Map<string, BodyNode>();
  mode: ScaleMode;
  showOrbits: boolean;
  nightLightsOn: boolean;
  cloudsOn: boolean;
  moonLightOn: boolean;
  satellitesOn: boolean;
  cometsOn: boolean;
  minorBeltsOn: boolean;
  focusedId = 'sun';
  private sunGlow: THREE.Sprite;
  readonly belts = new MinorBelts();
  private orbitEpochMs = 0;
  private orbitWallMs = 0;
  private orbitCursor = 0;
  private satOrbitCursor = 0;
  private orbitPending = false;
  private orbitDirty = false;
  private orbitBatchDirty = true;
  private orbitBatch!: OrbitBatch;
  private satOrbitsPending = false;
  private orbitJob: OrbitBuildJob | null = null;
  // LOD sferico: alta solo quando il corpo e' grande a schermo, bassa per i
  // puntini lontani (taglia ~98% dei triangoli nella vista d'insieme).
  private sphereGeos = [
    new THREE.SphereGeometry(1, 64, 48),
    new THREE.SphereGeometry(1, 20, 14),
    new THREE.SphereGeometry(1, 8, 6),
  ];
  private glowTexture: THREE.Texture;
  private glowNodes: BodyNode[] = [];
  private glowPoints?: THREE.Points;
  private glowPosAttr?: THREE.BufferAttribute;
  private glowSizeAttr?: THREE.BufferAttribute;
  private glowPixelHeight = { value: 1 };
  private lodScale = 1;

  constructor(
    private textures: TextureSet,
    opts: SolarSystemOptions,
  ) {
    this.mode = opts.mode;
    this.showOrbits = opts.orbits;
    this.nightLightsOn = opts.nightLights;
    this.cloudsOn = opts.clouds;
    this.moonLightOn = opts.moonLight;
    this.satellitesOn = opts.satellites;
    this.cometsOn = opts.comets;
    this.minorBeltsOn = opts.minorBelts;
    this.glowTexture = makeGlowTexture();

    buildStars(this.scene);
    this.buildBodies();
    for (const node of buildExtras(this.scene, this.sphereGeos[0])) {
      this.nodes.set(node.def.id, node);
      if (node.glowColor) this.glowNodes.push(node);
    }
    this.buildOrbitBatch();
    this.buildGlowPoints();
    this.scene.add(this.belts.group);
    this.belts.setVisible(this.minorBeltsOn);
    this.sunGlow = createSunGlow(this.scene, this.glowTexture);
    this.applyScale();
  }

  private buildBodies(): void {
    for (const def of BODIES) {
      const group = new THREE.Group();
      group.name = def.id;
      const material = createBodyMaterial(def, this.textures);
      const mesh = new THREE.Mesh(this.sphereGeos[0], material);
      mesh.frustumCulled = false;
      mesh.userData.bodyId = def.id;
      group.add(mesh);

      let atmosphereMesh: THREE.Mesh | undefined;
      if (def.id === 'earth') {
        const atmMat = new THREE.ShaderMaterial({
          vertexShader: PLANET_VERT,
          fragmentShader: ATMOSPHERE_FRAG,
          uniforms: {
            uColor: { value: new THREE.Color(0x3d8bff) },
            uSunPos: { value: new THREE.Vector3(0, 0, 0) },
            uStrength: { value: 1.0 },
          },
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.BackSide,
        });
        atmosphereMesh = new THREE.Mesh(this.sphereGeos[0], atmMat);
        atmosphereMesh.frustumCulled = false;
        group.add(atmosphereMesh);
      }

      let ringMesh: THREE.Mesh | undefined;
      if (def.ring) {
        const ringMat = new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          uniforms: {
            uMap: { value: this.textures.get(def.ring.texture) },
            uTint: { value: new THREE.Color(1.0, 0.94, 0.84) },
            uSunPos: { value: new THREE.Vector3(0, 0, 0) },
            uPlanetCenter: { value: new THREE.Vector3() },
            uPlanetRadius: { value: 1 },
            uInner: { value: def.ring.innerScale },
            uOuter: { value: def.ring.outerScale },
            uOpacity: { value: 0.95 },
          },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const geo = new THREE.RingGeometry(def.ring.innerScale, def.ring.outerScale, 180, 1);
        ringMesh = new THREE.Mesh(geo, ringMat);
        ringMesh.frustumCulled = false;
        ringMesh.renderOrder = 1;
        group.add(ringMesh);
      }

      this.scene.add(group);

      const node: BodyNode = {
        def,
        group,
        mesh,
        material,
        radius: 1,
        pos: new THREE.Vector3(),
        renderPos: new THREE.Vector3(),
        helioEqjAU: { x: 0, y: 0, z: 0 },
        atmosphereMesh,
        ringMesh,
        tintQuat: poleQuaternion(def),
      };
      this.nodes.set(def.id, node);
      createOrbitLine(node, this.scene);
    }
  }

  /** Un'unica LineSegments per tutte le orbite eliocentriche visibili. */
  private buildOrbitBatch(): void {
    let capacity = 0;
    for (const node of this.nodes.values()) {
      if (!node.orbitLine || this.isLocalOrbit(node)) continue;
      const attr = node.orbitLine.geometry.getAttribute('position');
      capacity += attr.count * 2;
    }
    this.orbitBatch = new OrbitBatch(capacity);
    this.scene.add(this.orbitBatch.object);
  }

  private isLocalOrbit(node: BodyNode): boolean {
    return node.def.kind === 'moon' || node.def.kind === 'satellite';
  }

  private syncOrbitBatch(): void {
    const sources: OrbitBatchSource[] = [];
    for (const node of this.nodes.values()) {
      const line = node.orbitLine;
      if (!line || this.isLocalOrbit(node)) continue;
      const mat = line.material as THREE.LineBasicMaterial;
      sources.push({ line, color: mat.color, opacity: mat.opacity });
    }
    this.orbitBatch.rebuild(sources);
    this.orbitBatchDirty = false;
  }

  /** Glow di satelliti e comete fusi in un unico Points additivo. */
  private buildGlowPoints(): void {
    const count = this.glowNodes.length;
    if (count === 0) return;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const node = this.glowNodes[i];
      node.glowIndex = i;
      const c = node.glowColor!;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    this.glowPosAttr = new THREE.BufferAttribute(positions, 3);
    this.glowPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.glowSizeAttr = new THREE.BufferAttribute(sizes, 1);
    this.glowSizeAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.glowPosAttr);
    geo.setAttribute('glowColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('glowSize', this.glowSizeAttr);
    const mat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VERT,
      fragmentShader: GLOW_FRAG,
      uniforms: {
        uMap: { value: this.glowTexture },
        uOpacity: { value: 0.75 },
        uPixelHeight: this.glowPixelHeight,
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.glowPoints = points;
    this.scene.add(points);
  }

  /** Scala le soglie LOD: >1 riduce i dettagli, <1 li aumenta. */
  setQualityLod(scale: number): void {
    this.lodScale = Math.max(0.5, Math.min(4, Number.isFinite(scale) ? scale : 1));
  }

  private applyScale(): void {
    const earthR = displayRadius(6371, this.mode);
    for (const node of this.nodes.values()) {
      let r = displayRadius(node.def.radiusKm, this.mode);
      if (node.satDef) {
        r = this.mode === 'real' ? earthR * 0.012 : earthR * 0.035;
      } else if (node.cometDef) {
        r = Math.max(displayRadius(5, this.mode), this.mode === 'real' ? 1.2e-5 : 0.24);
      } else if (node.def.kind === 'asteroid' || node.def.kind === 'kuiper') {
        r = Math.max(r, this.mode === 'real' ? 0.00004 : 0.11);
      }
      node.radius = r;
      node.mesh.scale.setScalar(r);
      if (node.glowColor) node.glowSize = node.satDef ? r * 8 : r * 4.5;
      if (node.atmosphereMesh) node.atmosphereMesh.scale.setScalar(r * 1.022);
      if (node.ringMesh) {
        node.ringMesh.scale.setScalar(r);
        const mat = node.ringMesh.material as THREE.ShaderMaterial;
        mat.uniforms.uPlanetRadius.value = r;
      }
      const scale = node.def.kind === 'star' ? r * 5.5 : 0;
      if (scale > 0) this.sunGlow.scale.setScalar(scale);
    }
    this.belts.setMode(this.mode);
    this.orbitEpochMs = 0;
    this.satOrbitCursor = 0;
    this.orbitJob = null;
    this.orbitPending = false;
    this.satOrbitsPending = false;
  }

  setMode(mode: ScaleMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.applyScale();
  }

  setFocused(id: string): void {
    if (this.focusedId === id) return;
    this.focusedId = id;
    // Le orbite sono eliocentriche e non dipendono dal focus: la cache resta
    // valida. Solo le orbite che diventano visibili vengono campionate (orbitDirty).
    this.updateOrbitVisibility();
  }

  setToggles(
    t: Partial<
      Pick<
        SolarSystem,
        | 'showOrbits'
        | 'nightLightsOn'
        | 'cloudsOn'
        | 'moonLightOn'
        | 'satellitesOn'
        | 'cometsOn'
        | 'minorBeltsOn'
      >
    >,
  ): void {
    const prevOrbits = this.showOrbits;
    if (t.showOrbits !== undefined) this.showOrbits = t.showOrbits;
    if (t.nightLightsOn !== undefined) this.nightLightsOn = t.nightLightsOn;
    if (t.cloudsOn !== undefined) this.cloudsOn = t.cloudsOn;
    if (t.moonLightOn !== undefined) this.moonLightOn = t.moonLightOn;
    if (t.satellitesOn !== undefined) this.satellitesOn = t.satellitesOn;
    if (t.cometsOn !== undefined) this.cometsOn = t.cometsOn;
    if (t.minorBeltsOn !== undefined) {
      this.minorBeltsOn = t.minorBeltsOn;
      this.belts.setVisible(t.minorBeltsOn);
      this.orbitEpochMs = 0;
      this.orbitJob = null;
      this.orbitPending = false;
    }
    if (this.showOrbits && !prevOrbits) this.orbitEpochMs = 0;
    this.updateOrbitVisibility();
  }

  private updateOrbitVisibility(): void {
    for (const node of this.nodes.values()) {
      if (!node.orbitLine) continue;
      const def = node.def;
      let show: boolean;
      if (def.kind === 'moon') {
        show = this.showOrbits && (this.focusedId === def.parent || this.focusedId === def.id);
      } else if (def.kind === 'satellite') {
        show =
          this.showOrbits &&
          this.satellitesOn &&
          node.satOk !== false &&
          (this.focusedId === 'earth' || this.focusedId === def.id);
      } else if (def.kind === 'comet') {
        show = this.showOrbits && this.cometsOn;
      } else if (def.kind === 'asteroid' || def.kind === 'kuiper') {
        // Le orbite dei corpi minori nominati compaiono solo se focalizzati:
        // le fasce procedurali restano il riferimento visivo di insieme.
        show = this.showOrbits && this.focusedId === def.id;
      } else {
        show = this.showOrbits;
      }
      if (show && !node.orbitLine.visible) this.orbitDirty = true;
      if (show !== node.orbitLine.visible && !this.isLocalOrbit(node)) {
        this.orbitBatchDirty = true;
      }
      node.orbitLine.visible = show;
    }
  }

  getNode(id: string): BodyNode {
    const n = this.nodes.get(id);
    if (!n) throw new Error(`Nodo sconosciuto: ${id}`);
    return n;
  }

  /** Restano orbite in costruzione a budget cooperativo (es. in pausa). */
  hasPendingWork(): boolean {
    return this.orbitPending || this.orbitDirty || this.satOrbitsPending || this.belts.hasPendingWork();
  }

  /** Aggiorna posizioni reali/display, orientamenti, uniform e orbite per l'istante dato. */
  update(
    date: Date,
    dtMs: number,
    frame?: EphemerisFrame,
    camera?: THREE.Camera,
    viewHeight?: number,
  ): void {
    const t = date.getTime();
    const earthNode = this.nodes.get('earth')!;
    const moonNode = this.nodes.get('moon')!;
    const snap = frame ?? buildEphemerisFrame(date);
    const earthHelio = snap.helio.get('earth')!;
    const moonRel = snap.moonOffsets.get('moon')!;

    // 1) posizioni reali (AU) per tutti i corpi
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      const p = snap.helio.get(def.id);
      if (p) node.helioEqjAU = p;
    }

    // 2) posizioni di scena
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      let p: Vec3;
      if (def.kind === 'moon') {
        const parent = this.nodes.get(def.parent!)!;
        const off = displayMoonOffset(
          snap.moonOffsets.get(def.id)!,
          getBody(def.parent!).radiusKm,
          parent.radius,
          this.mode,
        );
        p = { x: parent.pos.x + off.x, y: parent.pos.y + off.y, z: parent.pos.z + off.z };
      } else {
        p = displayHelio(node.helioEqjAU, this.mode);
      }
      node.pos.set(p.x, p.y, p.z);
    }

    // 2b) satelliti artificiali (TLE/SGP4) e comete (Kepler) dallo snapshot
    // condiviso (worker o fallback). Quota/velocità complete solo per il
    // satellite focalizzato; le posizioni di tutti gli altri arrivano comunque.
    for (const node of this.nodes.values()) {
      if (node.satDef) {
        const focused = this.focusedId === node.def.id;
        if (!this.satellitesOn && !focused) {
          node.group.visible = false;
          continue;
        }
        const st = snap.satellites.get(node.def.id);
        if (st) {
          this.applySatellitePosition(node, earthNode, earthHelio, st.offsetEqjAU);
          this.orientSatellite(node);
          node.satOk = true;
          node.group.visible = this.satellitesOn;
          if (focused) {
            node.satState = {
              altitudeKm: st.altitudeKm,
              speedKmS: st.speedKmS,
              periodMin: st.periodMin,
              epoch: new Date(st.epochMs),
              tleAgeDays: st.tleAgeDays,
              mode: st.mode,
              ok: true,
            };
          }
        } else {
          this.clearSatellitePosition(node, earthNode, earthHelio);
        }
      } else if (node.cometDef) {
        const p = snap.comets.get(node.def.id);
        if (p) {
          node.helioEqjAU = p;
          const dp = displayHelio(p, this.mode);
          node.pos.set(dp.x, dp.y, dp.z);
          updateCometTail(node, this.nodes.get('sun')!.pos, this.mode, p);
          node.group.visible = this.cometsOn;
        }
      } else if (node.def.kind === 'asteroid' || node.def.kind === 'kuiper') {
        node.group.visible = this.minorBeltsOn || this.focusedId === node.def.id;
      }
    }

    // 3) rotazioni e orientamenti
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      if (def.id === 'earth') {
        node.mesh.quaternion.identity();
        node.mesh.rotateY(gmstRadians(date));
      } else if (def.kind === 'moon' && def.parent) {
        // blocco mareale: l'asse di rotazione segue il polo del genitore e la
        // faccia u=0.5 (+X locale) guarda il genitore nel piano equatoriale.
        const parent = this.nodes.get(def.parent)!;
        const hasOwnPole = def.poleRaDeg !== undefined && def.poleDecDeg !== undefined;
        const basis = hasOwnPole ? node.tintQuat : parent.tintQuat;
        const retrograde = def.periodDays !== undefined && def.periodDays < 0;
        tidalLockQuaternion(node.mesh.quaternion, parent.pos, node.pos, basis, retrograde);
      } else {
        const spin = ((t / 3600000) / (def.rotationHours || 1)) * Math.PI * 2;
        const qSpin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin);
        node.mesh.quaternion.copy(node.tintQuat).multiply(qSpin);
      }
    }

    // 4) uniform specifici
    const earthMat = earthNode.material as THREE.ShaderMaterial;
    const earthReal = eqjToScene(earthNode.helioEqjAU);
    (earthMat.uniforms.uEarthPosReal.value as THREE.Vector3).set(earthReal.x, earthReal.y, earthReal.z);
    earthMat.uniforms.uMoonRelReal.value.set(...eqjVec(eqjToScene(moonRel)));
    earthMat.uniforms.uMoonLight.value = moonIllumination(earthHelio, moonRel);
    earthMat.uniforms.uMoonStrength.value = this.moonLightOn ? 1.0 : 0.0;
    earthMat.uniforms.uNightIntensity.value = this.nightLightsOn ? 1.0 : 0.0;
    earthMat.uniforms.uClouds.value = this.cloudsOn ? 1.0 : 0.0;

    const moonMat = moonNode.material as THREE.ShaderMaterial;
    const moonReal = eqjToScene(moonNode.helioEqjAU);
    (moonMat.uniforms.uMoonPosReal.value as THREE.Vector3).set(moonReal.x, moonReal.y, moonReal.z);
    moonMat.uniforms.uEarthRelReal.value.set(...eqjVec(eqjToScene(scale3(moonRel, -1))));
    moonMat.uniforms.uEarthShine.value = this.moonLightOn
      ? earthIlluminationFromMoon(earthHelio, moonRel)
      : 0.0;

    // geometria reale per luci e ombre dei materiali planetari (pianeti, nani, lune)
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      const mat = node.material as THREE.ShaderMaterial;
      if (mat.uniforms.uBodyPosReal) {
        const p = eqjToScene(node.helioEqjAU);
        (mat.uniforms.uBodyPosReal.value as THREE.Vector3).set(p.x, p.y, p.z);
        mat.uniforms.uBodyRadiusReal.value = def.radiusKm / AU_KM;
      }
      if (mat.uniforms.uOccPosReal) {
        if (def.kind === 'moon' && def.parent) {
          const parent = this.nodes.get(def.parent)!;
          const p = eqjToScene(parent.helioEqjAU);
          (mat.uniforms.uOccPosReal.value as THREE.Vector3).set(p.x, p.y, p.z);
          mat.uniforms.uOccRadiusReal.value = getBody(def.parent).radiusKm / AU_KM;
        } else {
          mat.uniforms.uOccRadiusReal.value = 0;
        }
      }
    }

    // ombra del pianeta sugli anelli e centro
    for (const def of BODIES) {
      if (!def.ring) continue;
      const node = this.nodes.get(def.id);
      if (!node || !node.ringMesh) continue;
      // anelli nel piano equatoriale del pianeta
      const qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      node.ringMesh.quaternion.copy(node.tintQuat).multiply(qFlat);
    }

    // fasce procedurali (posizioni eliocentriche; l'origine è applicata dopo)
    this.belts.update(date, camera, viewHeight);

    // 6) orbite (ricalcolo se il tempo simulato si è spostato abbastanza)
    this.orbitWallMs += dtMs;
    if (this.showOrbits) {
      const shiftedDays = Math.abs(t - this.orbitEpochMs) / 86400000;
      // ricalcolo al massimo ~4 volte/s: a time-lapse estremi le orbite restano fluide
      const due = this.orbitEpochMs === 0 || (shiftedDays > 0.01 && this.orbitWallMs > 250);
      if (due) {
        this.orbitEpochMs = t;
        this.orbitWallMs = 0;
      }
      if (due || this.orbitPending || this.orbitDirty) {
        this.orbitDirty = false;
        this.rebuildOrbits(date);
      }
      this.updateExtraOrbits(date);
    } else {
      this.orbitPending = false;
      this.orbitDirty = false;
      this.orbitJob = null;
      this.satOrbitsPending = false;
    }
    this.updateOrbitVisibility();
    if (this.orbitBatchDirty) this.syncOrbitBatch();
  }

  /**
   * Applica il floating origin: gruppi, orbite, glow e uniform di scena
   * vengono espressi rispetto a `origin` (coordinate eliocentriche di scena),
   * così i corpi minuscoli restano precisi anche in scala reale.
   */
  applyViewOrigin(
    origin: Vec3,
    camera?: THREE.Camera,
    viewHeight?: number,
    pixelHeight?: number,
  ): void {
    const ox = origin.x;
    const oy = origin.y;
    const oz = origin.z;
    let focalPx = 0;
    if (camera && viewHeight && viewHeight > 0) {
      const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 50;
      focalPx = viewHeight / (2 * Math.tan((fov * Math.PI) / 360));
    }
    const glowPos = this.glowPosAttr?.array as Float32Array | undefined;
    const glowSize = this.glowSizeAttr?.array as Float32Array | undefined;
    let anyGlow = false;
    for (const node of this.nodes.values()) {
      node.renderPos.set(node.pos.x - ox, node.pos.y - oy, node.pos.z - oz);
      node.group.position.copy(node.renderPos);
      if (focalPx > 0 && camera && !node.satDef) {
        const dist = camera.position.distanceTo(node.renderPos);
        const pxRadius = dist > 1e-12 ? (node.radius * focalPx) / dist : focalPx;
        const detail = pxRadius >= 28 * this.lodScale ? 0 : pxRadius >= 2.5 * this.lodScale ? 1 : 2;
        if (node.detail !== detail) {
          node.detail = detail;
          const geo = this.sphereGeos[detail];
          node.mesh.geometry = geo;
          if (node.atmosphereMesh) node.atmosphereMesh.geometry = geo;
        }
      }
      if (node.orbitLine && this.isLocalOrbit(node)) {
        // linea locale (luna/satellite): segue il genitore ogni frame
        const parent = this.nodes.get(node.def.parent!)!;
        node.orbitLine.position.set(parent.pos.x - ox, parent.pos.y - oy, parent.pos.z - oz);
      }
      if (node.glowIndex !== undefined && glowPos && glowSize) {
        const gi = node.glowIndex;
        const k = gi * 3;
        glowPos[k] = node.renderPos.x;
        glowPos[k + 1] = node.renderPos.y;
        glowPos[k + 2] = node.renderPos.z;
        const size = node.group.visible ? (node.glowSize ?? 0) : 0;
        glowSize[gi] = size;
        if (size > 0) anyGlow = true;
      }
    }
    if (this.glowPosAttr && this.glowSizeAttr) {
      this.glowPosAttr.needsUpdate = true;
      this.glowSizeAttr.needsUpdate = true;
    }
    if (this.glowPoints) {
      this.glowPoints.visible = anyGlow;
      this.glowPixelHeight.value = pixelHeight && pixelHeight > 0 ? pixelHeight : (viewHeight ?? 800);
    }
    this.orbitBatch.setOrigin(origin);
    const sun = this.nodes.get('sun')!;
    this.sunGlow.position.copy(sun.renderPos);
    this.belts.setOrigin(origin);
    for (const node of this.nodes.values()) {
      if (node.ringMesh) {
        const mat = node.ringMesh.material as THREE.ShaderMaterial;
        (mat.uniforms.uSunPos.value as THREE.Vector3).copy(sun.renderPos);
        (mat.uniforms.uPlanetCenter.value as THREE.Vector3).copy(node.renderPos);
      }
      if (node.atmosphereMesh) {
        const mat = node.atmosphereMesh.material as THREE.ShaderMaterial;
        (mat.uniforms.uSunPos.value as THREE.Vector3).copy(sun.renderPos);
      }
    }
  }

  /** Orienta i pannelli solari verso il Sole (normale locale +Y). */
  private orientSatellite(node: BodyNode): void {
    const sun = this.nodes.get('sun')!;
    _satDir.copy(sun.pos).sub(node.pos);
    if (_satDir.lengthSq() < 1e-18) return;
    _satDir.normalize();
    _satQuat.setFromUnitVectors(SAT_UP, _satDir);
    node.mesh.quaternion.copy(_satQuat);
  }

  private applySatellitePosition(
    node: BodyNode,
    earthNode: BodyNode,
    earthHelio: Vec3,
    offsetEqjAU: Vec3,
  ): void {
    node.helioEqjAU = {
      x: earthHelio.x + offsetEqjAU.x,
      y: earthHelio.y + offsetEqjAU.y,
      z: earthHelio.z + offsetEqjAU.z,
    };
    const off = displayMoonOffset(offsetEqjAU, 6371, earthNode.radius, this.mode);
    node.pos.set(earthNode.pos.x + off.x, earthNode.pos.y + off.y, earthNode.pos.z + off.z);
  }

  private clearSatellitePosition(node: BodyNode, earthNode: BodyNode, earthHelio: Vec3): void {
    node.helioEqjAU = { ...earthHelio };
    node.pos.copy(earthNode.pos);
    node.satState = {
      altitudeKm: 0,
      speedKmS: 0,
      periodMin: 0,
      epoch: new Date(0),
      tleAgeDays: 0,
      mode: 'kepler',
      ok: false,
    };
    node.satOk = false;
    node.group.visible = false;
  }

  private writeOrbitPoints(node: BodyNode, pts: Vec3[]): void {
    const attr = node.orbitLine!.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const n = Math.min(pts.length, attr.count);
    for (let k = 0; k < n; k++) {
      arr[k * 3] = pts[k].x;
      arr[k * 3 + 1] = pts[k].y;
      arr[k * 3 + 2] = pts[k].z;
    }
    for (let k = n; k < attr.count; k++) {
      arr[k * 3] = n > 0 ? arr[(n - 1) * 3] : 0;
      arr[k * 3 + 1] = n > 0 ? arr[(n - 1) * 3 + 1] : 0;
      arr[k * 3 + 2] = n > 0 ? arr[(n - 1) * 3 + 2] : 0;
    }
    attr.needsUpdate = true;
    node.orbitLine!.geometry.setDrawRange(0, n);
    if (n > 0) node.orbitLine!.geometry.computeBoundingSphere();
    if (!this.isLocalOrbit(node)) this.orbitBatchDirty = true;
  }

  /** Orbite di satelliti e comete: comete su richiesta, satelliti uno per frame. */
  private updateExtraOrbits(date: Date): void {
    const earthNode = this.nodes.get('earth')!;
    const t = date.getTime();
    const satNodes: BodyNode[] = [];
    for (const node of this.nodes.values()) {
      if (node.cometDef) {
        if (!node.orbitLine || !node.orbitLine.visible) continue;
        if (node.orbitMode === this.mode && node.orbitEpochMs !== undefined) continue;
        const pts = sampleCometOrbitEqjAU(node.cometDef, 60, 160).map((p) =>
          displayHelio(p, this.mode),
        );
        this.writeOrbitPoints(node, pts);
        node.orbitEpochMs = t;
        node.orbitMode = this.mode;
      } else if (node.satDef && node.orbitLine && node.orbitLine.visible) {
        satNodes.push(node);
      }
    }
    if (satNodes.length === 0) {
      this.satOrbitCursor = 0;
      this.satOrbitsPending = false;
      return;
    }
    const isSatDue = (node: BodyNode): boolean =>
      node.orbitMode !== this.mode ||
      node.orbitEpochMs === undefined ||
      Math.abs(t - node.orbitEpochMs) > SAT_ORBIT_REFRESH_DAYS * 86400000;
    // Un solo satellite ricalcolato per frame: niente picchi quando tutte le
    // orbite sono visibili durante il time-lapse. Il flag pending tiene vivo
    // il loop on-demand finché restano orbite satellitari da aggiornare.
    const start = this.satOrbitCursor % satNodes.length;
    for (let count = 0; count < satNodes.length; count++) {
      const idx = (start + count) % satNodes.length;
      const node = satNodes[idx];
      if (!isSatDue(node)) continue;
      const pts = sampleSatelliteOrbit(node.satDef!, date, SAT_ORBIT_SAMPLES).map((off) =>
        displayMoonOffset(off, 6371, earthNode.radius, this.mode),
      );
      this.writeOrbitPoints(node, pts);
      node.orbitEpochMs = t;
      node.orbitMode = this.mode;
      this.satOrbitCursor = (idx + 1) % satNodes.length;
      break;
    }
    this.satOrbitsPending = satNodes.some(isSatDue);
  }

  private orbitSamples(def: BodyDef): number {
    if (def.kind === 'moon') return MOON_ORBIT_SAMPLES;
    if (def.kind === 'asteroid' || def.kind === 'kuiper') return 96;
    return OUTER_PLANETS.has(def.id) ? OUTER_ORBIT_SAMPLES : ORBIT_SAMPLES;
  }

  private startOrbitJob(
    node: BodyNode,
    date: Date,
    bodyIndex: number,
  ): OrbitBuildJob | null {
    const def = node.def;
    const periodDays = orbitalPeriodDays(def);
    if (!(periodDays > 0)) return null;
    const samples = this.orbitSamples(def);
    return {
      node,
      def,
      bodyIndex,
      mode: this.mode,
      epochMs: date.getTime(),
      samples,
      next: 0,
      written: 0,
      failures: 0,
      centerMs: date.getTime(),
      periodMs: periodDays * 86400000,
      buffer: new Float32Array(samples * 3),
    };
  }

  private rebuildOrbits(date: Date): void {
    const t = date.getTime();
    const start = performance.now();
    this.orbitPending = true;

    for (;;) {
      if (!this.orbitJob) {
        let started = false;
        for (let count = 0; count < BODIES.length; count++) {
          const idx = (this.orbitCursor + count) % BODIES.length;
          const def = BODIES[idx];
          if (def.kind === 'star') continue;
          const node = this.nodes.get(def.id);
          if (!node || !node.orbitLine || !node.orbitLine.visible) continue;
          const refreshMs =
            def.model === 'kepler'
              ? Infinity
              : (def.kind === 'moon' ? MOON_ORBIT_REFRESH_DAYS : PLANET_ORBIT_REFRESH_DAYS) * 86400000;
          const needs =
            node.orbitMode !== this.mode ||
            node.orbitEpochMs === undefined ||
            Math.abs(t - node.orbitEpochMs) > refreshMs;
          if (!needs) continue;
          const job = this.startOrbitJob(node, date, idx);
          if (job) {
            this.orbitJob = job;
            started = true;
            break;
          }
          // Orbita non campionabile (periodo non disponibile): evita di ritentarla.
          node.orbitEpochMs = t;
          node.orbitMode = this.mode;
        }
        if (!started) {
          this.orbitPending = false;
          this.orbitCursor = 0;
          return;
        }
      }

      const job = this.orbitJob;
      if (!job) return;
      while (job.next < job.samples) {
        const k = job.next++;
        const sampleDate = new Date(
          job.centerMs + (k / job.samples - 0.5) * job.periodMs,
        );
        try {
          const raw =
            job.def.kind === 'moon'
              ? moonOffsetEqj(job.def, sampleDate)
              : bodyHelioEqj(job.def.id, sampleDate);
          let p: Vec3;
          if (job.def.kind === 'moon') {
            const parent = getBody(job.def.parent!);
            p = displayMoonOffset(
              raw,
              parent.radiusKm,
              this.nodes.get(parent.id)!.radius,
              job.mode,
            );
          } else {
            p = displayHelio(raw, job.mode);
          }
          const o = job.written * 3;
          job.buffer[o] = p.x;
          job.buffer[o + 1] = p.y;
          job.buffer[o + 2] = p.z;
          job.written++;
        } catch {
          job.failures++;
        }
        if ((k & 7) === 7 && performance.now() - start > ORBIT_BUILD_BUDGET_MS) {
          this.orbitCursor = job.bodyIndex;
          this.orbitPending = true;
          return;
        }
      }

      this.commitOrbitJob(job);
      this.orbitJob = null;
      this.orbitCursor = (job.bodyIndex + 1) % BODIES.length;
      if (performance.now() - start > ORBIT_BUILD_BUDGET_MS) {
        this.orbitPending = true;
        return;
      }
    }
  }

  private commitOrbitJob(job: OrbitBuildJob): void {
    const node = job.node;
    if (!node.orbitLine) return;
    if (job.failures > 0) {
      console.warn(`Orbita ${job.def.id}: ${job.failures}/${job.samples} campioni non calcolati`);
    }
    const attr = node.orbitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const n = Math.min(job.written, attr.count);
    for (let k = 0; k < n; k++) {
      arr[k * 3] = job.buffer[k * 3];
      arr[k * 3 + 1] = job.buffer[k * 3 + 1];
      arr[k * 3 + 2] = job.buffer[k * 3 + 2];
    }
    for (let k = n; k < attr.count; k++) {
      arr[k * 3] = n > 0 ? arr[(n - 1) * 3] : 0;
      arr[k * 3 + 1] = n > 0 ? arr[(n - 1) * 3 + 1] : 0;
      arr[k * 3 + 2] = n > 0 ? arr[(n - 1) * 3 + 2] : 0;
    }
    attr.needsUpdate = true;
    node.orbitLine.geometry.setDrawRange(0, n);
    if (n > 0) node.orbitLine.geometry.computeBoundingSphere();
    node.orbitEpochMs = job.epochMs;
    node.orbitMode = job.mode;
    if (!this.isLocalOrbit(node)) this.orbitBatchDirty = true;
  }
}

// helper: conversione Vec3 -> tupla per Vector3.set
export function eqjVec(v: Vec3): [number, number, number] {
  return [v.x, v.y, v.z];
}
