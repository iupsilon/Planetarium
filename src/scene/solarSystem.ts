// Scena Three.js del sistema solare: materiali, shader, orbite, aggiornamento per istante.

import * as THREE from 'three';
import { BODIES, getBody, type BodyDef } from '../core/bodies';
import {
  bodyHelioEqj,
  earthIlluminationFromMoon,
  gmstRadians,
  moonIllumination,
  moonOffsetEqj,
  sampleOrbitEqj,
  scale3,
  type Vec3,
} from '../core/ephemeris';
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
  EARTH_FRAG,
  MOON_FRAG,
  PLANET_FRAG,
  PLANET_VERT,
  RING_FRAG,
  RING_VERT,
  STAR_FRAG,
  STAR_VERT,
  SUN_FRAG,
} from './shaders';
import { type TextureSet, makeGlowTexture } from './textures';

export interface SolarSystemOptions {
  mode: ScaleMode;
  orbits: boolean;
  nightLights: boolean;
  clouds: boolean;
  moonLight: boolean;
}

export interface BodyNode {
  def: BodyDef;
  group: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  radius: number;
  pos: THREE.Vector3; // posizione di scena corrente
  helioEqjAU: Vec3;
  orbitLine?: THREE.Line;
  ringMesh?: THREE.Mesh;
  atmosphereMesh?: THREE.Mesh;
  tintQuat: THREE.Quaternion;
}

const ORBIT_COLORS: Record<string, number> = {
  mercury: 0x9aa4b2,
  venus: 0xd9c08a,
  earth: 0x4f9dff,
  mars: 0xd97a55,
  jupiter: 0xd9aa70,
  saturn: 0xe0cc8c,
  uranus: 0x7fd6e0,
  neptune: 0x5c8cff,
  pluto: 0xbba0d8,
  ceres: 0xa9b9b0,
  eris: 0xb0a4d8,
  makemake: 0xd8a6b8,
  haumea: 0xa6c9cc,
};

const ORBIT_SAMPLES = 220;

export class SolarSystem {
  readonly scene = new THREE.Scene();
  readonly nodes = new Map<string, BodyNode>();
  mode: ScaleMode;
  showOrbits: boolean;
  nightLightsOn: boolean;
  cloudsOn: boolean;
  moonLightOn: boolean;
  focusedId = 'sun';
  private sunGlow: THREE.Sprite;
  private orbitEpochMs = 0;
  private orbitWallMs = 0;
  private sphereGeo = new THREE.SphereGeometry(1, 64, 48);

  constructor(
    private textures: TextureSet,
    opts: SolarSystemOptions,
  ) {
    this.mode = opts.mode;
    this.showOrbits = opts.orbits;
    this.nightLightsOn = opts.nightLights;
    this.cloudsOn = opts.clouds;
    this.moonLightOn = opts.moonLight;

    this.buildStars();
    this.buildBodies();
    this.sunGlow = this.buildSunGlow();
    this.applyScale();
  }

  private buildStars(): void {
    const count = 6000;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const size = new Float32Array(count);
    let seed = 1337;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1;
      const th = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const R = 16000;
      pos[i * 3] = Math.cos(th) * r * R;
      pos[i * 3 + 1] = u * R;
      pos[i * 3 + 2] = Math.sin(th) * r * R;
      const temp = rnd();
      const c = new THREE.Color().setHSL(temp < 0.5 ? 0.58 : 0.09, 0.35 + rnd() * 0.3, 0.75 + rnd() * 0.25);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      size[i] = 1.0 + Math.pow(rnd(), 6) * 2.6;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('starColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.name = 'stars';
    points.frustumCulled = false;
    this.scene.add(points);
  }

  private buildSunGlow(): THREE.Sprite {
    const mat = new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      opacity: 0.85,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = -1;
    this.scene.add(sprite);
    return sprite;
  }

  private buildBodies(): void {
    for (const def of BODIES) {
      const group = new THREE.Group();
      group.name = def.id;
      const material = this.makeMaterial(def);
      const mesh = new THREE.Mesh(this.sphereGeo, material);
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
        atmosphereMesh = new THREE.Mesh(this.sphereGeo, atmMat);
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
        helioEqjAU: { x: 0, y: 0, z: 0 },
        atmosphereMesh,
        ringMesh,
        tintQuat: new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          ((def.obliquityDeg ?? 0) * Math.PI) / 180,
        ),
      };
      this.nodes.set(def.id, node);
      this.buildOrbitLine(node);
    }
  }

  private buildOrbitLine(node: BodyNode): void {
    if (node.def.kind === 'star') return;
    const count = ORBIT_SAMPLES + 1;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(count * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const color = ORBIT_COLORS[node.def.id] ?? 0x8a9bb5;
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: node.def.kind === 'moon' ? 0.38 : 0.6,
      depthWrite: false,
    });
    const line = new THREE.LineLoop(geo, mat);
    line.frustumCulled = false;
    this.scene.add(line);
    node.orbitLine = line;
  }

  private makeMaterial(def: BodyDef): THREE.ShaderMaterial {
    if (def.id === 'sun') {
      return new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT,
        fragmentShader: SUN_FRAG,
        uniforms: {
          uMap: { value: this.textures.get(def.texture!) },
          uBoost: { value: 1.75 },
        },
      });
    }
    if (def.id === 'earth') {
      return new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT,
        fragmentShader: EARTH_FRAG,
        uniforms: {
          uDayMap: { value: this.textures.get('2k_earth_daymap.jpg') },
          uNightMap: { value: this.textures.get('2k_earth_nightmap.jpg') },
          uCloudMap: { value: this.textures.get('2k_earth_clouds.jpg') },
          uSpecMap: { value: this.textures.get('2k_earth_specular_map.jpg') },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uMoonRelReal: { value: new THREE.Vector3(0, 0, 0) },
          uMoonRadiusReal: { value: 1737.4 / AU_KM },
          uEarthRadiusReal: { value: 6371 / AU_KM },
          uMoonLight: { value: 1 },
          uNightIntensity: { value: 1.0 },
          uMoonStrength: { value: 1.0 },
          uClouds: { value: 1.0 },
        },
      });
    }
    if (def.id === 'moon') {
      return new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT,
        fragmentShader: MOON_FRAG,
        uniforms: {
          uMap: { value: this.textures.get('2k_moon.jpg') },
          uTint: { value: new THREE.Color(1, 1, 1) },
          uSunPos: { value: new THREE.Vector3(0, 0, 0) },
          uEarthRelReal: { value: new THREE.Vector3(0, 0, 0) },
          uEarthRadiusReal: { value: 6371 / AU_KM },
          uMoonRadiusReal: { value: 1737.4 / AU_KM },
          uEarthShine: { value: 0.2 },
        },
      });
    }
    const hasTex = Boolean(def.texture);
    return new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: PLANET_FRAG,
      uniforms: {
        uMap: { value: hasTex ? this.textures.get(def.texture!) : null },
        uHasMap: { value: hasTex ? 1 : 0 },
        uTint: { value: new THREE.Color(def.tint ?? '#ffffff') },
        uColor: { value: new THREE.Color(def.tint ?? '#888888') },
        uSunPos: { value: new THREE.Vector3(0, 0, 0) },
        uAmbient: { value: 0.02 },
        uOccPos: { value: new THREE.Vector3(0, 0, 0) },
        uOccRadius: { value: 0 },
      },
    });
  }

  private applyScale(): void {
    for (const node of this.nodes.values()) {
      const r = displayRadius(node.def.radiusKm, this.mode);
      node.radius = r;
      node.mesh.scale.setScalar(r);
      if (node.atmosphereMesh) node.atmosphereMesh.scale.setScalar(r * 1.022);
      if (node.ringMesh) {
        node.ringMesh.scale.setScalar(r);
        const mat = node.ringMesh.material as THREE.ShaderMaterial;
        mat.uniforms.uPlanetRadius.value = r;
      }
      const scale = node.def.kind === 'star' ? r * 5.5 : 0;
      if (scale > 0) this.sunGlow.scale.setScalar(scale);
    }
    this.orbitEpochMs = 0;
  }

  setMode(mode: ScaleMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.applyScale();
    this.orbitEpochMs = 0;
  }

  setFocused(id: string): void {
    this.focusedId = id;
    this.updateOrbitVisibility();
  }

  setToggles(t: Partial<Pick<SolarSystem, 'showOrbits' | 'nightLightsOn' | 'cloudsOn' | 'moonLightOn'>>): void {
    if (t.showOrbits !== undefined) this.showOrbits = t.showOrbits;
    if (t.nightLightsOn !== undefined) this.nightLightsOn = t.nightLightsOn;
    if (t.cloudsOn !== undefined) this.cloudsOn = t.cloudsOn;
    if (t.moonLightOn !== undefined) this.moonLightOn = t.moonLightOn;
    this.updateOrbitVisibility();
  }

  private updateOrbitVisibility(): void {
    for (const node of this.nodes.values()) {
      if (!node.orbitLine) continue;
      const def = node.def;
      if (def.kind === 'moon') {
        const show =
          this.showOrbits && (this.focusedId === def.parent || this.focusedId === def.id);
        node.orbitLine.visible = show;
      } else {
        node.orbitLine.visible = this.showOrbits;
      }
    }
  }

  getNode(id: string): BodyNode {
    const n = this.nodes.get(id);
    if (!n) throw new Error(`Nodo sconosciuto: ${id}`);
    return n;
  }

  /** Aggiorna posizioni reali/display, orientamenti, uniform e orbite per l'istante dato. */
  update(date: Date, dtMs: number): void {
    const t = date.getTime();
    const earthNode = this.nodes.get('earth')!;
    const moonNode = this.nodes.get('moon')!;
    const earthHelio = bodyHelioEqj('earth', date);
    const moonRel = moonOffsetEqj(getBody('moon'), date);

    // 1) posizioni reali (AU) per tutti i corpi
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      node.helioEqjAU = bodyHelioEqj(def.id, date);
    }

    // 2) posizioni di scena
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      let p: Vec3;
      if (def.kind === 'moon') {
        const parent = this.nodes.get(def.parent!)!;
        const off = displayMoonOffset(
          moonOffsetEqj(def, date),
          getBody(def.parent!).radiusKm,
          parent.radius,
          this.mode,
        );
        p = { x: parent.pos.x + off.x, y: parent.pos.y + off.y, z: parent.pos.z + off.z };
      } else {
        p = displayHelio(node.helioEqjAU, this.mode);
      }
      node.pos.set(p.x, p.y, p.z);
      node.group.position.copy(node.pos);
      if (def.kind === 'moon' && node.orbitLine) {
        // linea lunare in coordinate locali: segue il genitore ogni frame
        node.orbitLine.position.copy(this.nodes.get(def.parent!)!.pos);
      }
    }

    // 3) rotazioni e orientamenti
    for (const def of BODIES) {
      const node = this.nodes.get(def.id);
      if (!node) continue;
      if (def.id === 'earth') {
        node.mesh.quaternion.identity();
        node.mesh.rotateY(gmstRadians(date));
        (node.mesh.material as THREE.ShaderMaterial).uniforms.uMoonRelReal.value.set(
          ...eqjVec(eqjToScene(moonRel)),
        );
      } else if (def.kind === 'moon' && def.parent) {
        // blocco mareale semplificato: la faccia u=0.5 (+X locale) guarda il genitore
        const parent = this.nodes.get(def.parent)!;
        const dx = parent.pos.x - node.pos.x;
        const dz = parent.pos.z - node.pos.z;
        node.mesh.quaternion.identity();
        node.mesh.rotateY(Math.atan2(-dz, dx));
      } else {
        const spin =
          def.rotationHours && def.kind !== 'star'
            ? ((-(t / 3600000)) / def.rotationHours) * Math.PI * 2
            : ((t / 3600000) / (def.rotationHours || 1)) * Math.PI * 2;
        const qSpin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin);
        node.mesh.quaternion.copy(node.tintQuat).multiply(qSpin);
      }
    }

    // 4) uniform specifici
    const earthMat = earthNode.material;
    earthMat.uniforms.uMoonLight.value = moonIllumination(earthHelio, moonRel);
    earthMat.uniforms.uMoonStrength.value = this.moonLightOn ? 1.0 : 0.0;
    earthMat.uniforms.uNightIntensity.value = this.nightLightsOn ? 1.0 : 0.0;
    earthMat.uniforms.uClouds.value = this.cloudsOn ? 1.0 : 0.0;

    const moonMat = moonNode.material;
    moonMat.uniforms.uEarthRelReal.value.set(...eqjVec(eqjToScene(scale3(moonRel, -1))));
    moonMat.uniforms.uEarthShine.value = this.moonLightOn
      ? earthIlluminationFromMoon(earthHelio, moonRel)
      : 0.0;

    // ombra del genitore sulle lune (semplificata con geometria di scena)
    for (const def of BODIES) {
      if (def.kind !== 'moon') continue;
      const node = this.nodes.get(def.id);
      if (!node) continue;
      const mat = node.material;
      if (mat.uniforms.uOccPos) {
        const parent = this.nodes.get(def.parent!)!;
        (mat.uniforms.uOccPos.value as THREE.Vector3).copy(parent.pos);
        mat.uniforms.uOccRadius.value = parent.radius;
      }
    }

    // ombra del pianeta sugli anelli e centro
    for (const def of BODIES) {
      if (!def.ring) continue;
      const node = this.nodes.get(def.id);
      if (!node || !node.ringMesh) continue;
      const mat = node.ringMesh.material as THREE.ShaderMaterial;
      (mat.uniforms.uPlanetCenter.value as THREE.Vector3).copy(node.pos);
      // anelli nel piano equatoriale del pianeta
      const qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      node.ringMesh.quaternion.copy(node.tintQuat).multiply(qFlat);
    }

    // 5) atmosfera/glow
    if (earthNode.atmosphereMesh) {
      const mat = earthNode.atmosphereMesh.material as THREE.ShaderMaterial;
      mat.uniforms.uSunPos.value.set(0, 0, 0);
    }

    // 6) orbite (ricalcolo se il tempo simulato si è spostato abbastanza)
    this.orbitWallMs += dtMs;
    const shiftedDays = Math.abs(t - this.orbitEpochMs) / 86400000;
    // ricalcolo al massimo ~4 volte/s: a time-lapse estremi le orbite restano fluide
    if (this.orbitEpochMs === 0 || (shiftedDays > 0.01 && this.orbitWallMs > 250)) {
      this.rebuildOrbits(date);
      this.orbitEpochMs = t;
      this.orbitWallMs = 0;
    }
    this.updateOrbitVisibility();
  }

  private rebuildOrbits(date: Date): void {
    for (const def of BODIES) {
      if (def.kind === 'star') continue;
      const node = this.nodes.get(def.id);
      if (!node || !node.orbitLine) continue;
      const pts = sampleOrbitEqj(def, date, ORBIT_SAMPLES);
      const attr = node.orbitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const n = Math.min(pts.length, attr.count);
      const arr = attr.array as Float32Array;
      for (let k = 0; k < n; k++) {
        // le lune sono in coordinate locali rispetto al genitore
        const p =
          def.kind === 'moon'
            ? displayMoonOffset(
                pts[k],
                getBody(def.parent!).radiusKm,
                this.nodes.get(def.parent!)!.radius,
                this.mode,
              )
            : displayHelio(pts[k], this.mode);
        arr[k * 3] = p.x;
        arr[k * 3 + 1] = p.y;
        arr[k * 3 + 2] = p.z;
      }
      for (let k = n; k < attr.count; k++) {
        arr[k * 3] = arr[(n - 1) * 3];
        arr[k * 3 + 1] = arr[(n - 1) * 3 + 1];
        arr[k * 3 + 2] = arr[(n - 1) * 3 + 2];
      }
      attr.needsUpdate = true;
      node.orbitLine.geometry.setDrawRange(0, Math.max(1, n));
      node.orbitLine.geometry.computeBoundingSphere();
    }
  }
}

// helper: conversione Vec3 -> tupla per Vector3.set
export function eqjVec(v: Vec3): [number, number, number] {
  return [v.x, v.y, v.z];
}
