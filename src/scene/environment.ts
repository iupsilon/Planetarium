// Elementi di contorno della scena: cielo stellato, aloni, satelliti, comete e
// costruzione delle linee orbitali. Estratto da solarSystem.ts.

import * as THREE from 'three';
import type { BodyDef } from '../core/bodies';
import { COMETS } from '../core/comets';
import { SATELLITES } from '../core/satellites';
import { len3, type Vec3 } from '../core/ephemeris';
import { eqjToScene, type ScaleMode } from '../core/scale';
import { STAR_FRAG, STAR_VERT } from './shaders';
import { createSatelliteMesh } from './satelliteModels';
import type { BodyNode } from './types';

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

export const ORBIT_SAMPLES = 128;

/** Cielo stellato procedurale deterministico. */
export function buildStars(scene: THREE.Scene): void {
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
    const R = 50000;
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
  scene.add(points);
}

/** Sprite additiva dell'alone solare. */
export function createSunGlow(scene: THREE.Scene, glowTexture: THREE.Texture): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffffff,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    opacity: 0.85,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = -1;
  scene.add(sprite);
  return sprite;
}

const _tidalDir = new THREE.Vector3();
const _tidalInv = new THREE.Quaternion();
const _tidalSpin = new THREE.Quaternion();
const _tidalBasis = new THREE.Quaternion();
const _tidalFlip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
const _tidalUp = new THREE.Vector3(0, 1, 0);

/**
 * Blocco mareale: orienta il corpo con l'asse del polo `basis` e la faccia
 * locale +X verso il genitore, proiettata nel piano equatoriale.
 */
export function tidalLockQuaternion(
  out: THREE.Quaternion,
  parentPos: { x: number; y: number; z: number },
  bodyPos: { x: number; y: number; z: number },
  basis: THREE.Quaternion,
  retrograde = false,
): THREE.Quaternion {
  _tidalBasis.copy(basis);
  if (retrograde) _tidalBasis.multiply(_tidalFlip);
  _tidalDir.set(
    parentPos.x - bodyPos.x,
    parentPos.y - bodyPos.y,
    parentPos.z - bodyPos.z,
  );
  _tidalInv.copy(_tidalBasis).invert();
  _tidalDir.applyQuaternion(_tidalInv);
  const yaw = Math.atan2(-_tidalDir.z, _tidalDir.x);
  _tidalSpin.setFromAxisAngle(_tidalUp, yaw);
  return out.copy(_tidalBasis).multiply(_tidalSpin);
}

/** Quaternione che porta l'asse +Y locale sul polo nord IAU (RA/Dec J2000). */
export function poleQuaternion(def: BodyDef): THREE.Quaternion {
  if (def.poleRaDeg !== undefined && def.poleDecDeg !== undefined) {
    const ra = (def.poleRaDeg * Math.PI) / 180;
    const dec = (def.poleDecDeg * Math.PI) / 180;
    const p = eqjToScene({
      x: Math.cos(dec) * Math.cos(ra),
      y: Math.cos(dec) * Math.sin(ra),
      z: Math.sin(dec),
    });
    const pole = new THREE.Vector3(p.x, p.y, p.z).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pole);
  }
  return new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    ((def.obliquityDeg ?? 0) * Math.PI) / 180,
  );
}

/** Crea la linea orbitale del nodo e la registra nella scena se locale. */
export function createOrbitLine(node: BodyNode, scene: THREE.Scene): void {
  if (node.def.kind === 'star') return;
  const minor = node.def.kind === 'asteroid' || node.def.kind === 'kuiper';
  const count = node.cometDef ? 160 : node.satDef ? 72 : minor ? 96 : ORBIT_SAMPLES;
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const extraColor = node.satDef
    ? new THREE.Color(node.satDef.color)
    : node.cometDef
      ? new THREE.Color(node.cometDef.color)
      : null;
  const color = extraColor ? extraColor.getHex() : (ORBIT_COLORS[node.def.id] ?? 0x8a9bb5);
  const small = node.def.kind === 'moon' || node.satDef;
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: small ? 0.38 : node.cometDef ? 0.32 : 0.6,
    depthWrite: false,
  });
  const line = new THREE.LineLoop(geo, mat);
  line.frustumCulled = false;
  // Le orbite eliocentriche confluiscono nel batch unico; restano oggetti
  // Three solo come sorgente dati. Luna e satelliti sono locali al genitore.
  if (node.def.kind === 'moon' || node.def.kind === 'satellite') scene.add(line);
  node.orbitLine = line;
}

/** Satelliti artificiali e comete: nodi extra con proprie orbite/effemeridi. */
export function buildExtras(scene: THREE.Scene, sphereGeo: THREE.BufferGeometry): BodyNode[] {
  const nodes: BodyNode[] = [];
  const addExtra = (
    def: BodyDef,
    color: THREE.Color,
    glowColor: THREE.Color | null,
    satDef?: BodyNode['satDef'],
    cometDef?: BodyNode['cometDef'],
  ) => {
    const group = new THREE.Group();
    group.name = def.id;
    const material = new THREE.MeshBasicMaterial({ color });
    const mesh = satDef
      ? createSatelliteMesh(satDef)
      : new THREE.Mesh(sphereGeo, material);
    mesh.frustumCulled = false;
    mesh.userData.bodyId = def.id;
    group.add(mesh);

    // Code delle comete: due coni additivi orientati dal Sole verso la cometa.
    // Ionica (blu, sottile) e polverosa (calda, più larga e corta).
    let tailGroup: THREE.Group | undefined;
    let tailIon: THREE.Mesh | undefined;
    let tailDust: THREE.Mesh | undefined;
    if (cometDef) {
      const makeTail = (tailColor: number, opacity: number): THREE.Mesh => {
        const geo = new THREE.CylinderGeometry(1, 0.07, 1, 16, 1, true);
        const mat = new THREE.MeshBasicMaterial({
          color: tailColor,
          transparent: true,
          opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const tailMesh = new THREE.Mesh(geo, mat);
        tailMesh.frustumCulled = false;
        tailMesh.renderOrder = 3;
        return tailMesh;
      };
      tailIon = makeTail(0x8fd4ff, 0.42);
      tailDust = makeTail(0xffd39a, 0.28);
      tailGroup = new THREE.Group();
      tailGroup.add(tailIon, tailDust);
      group.add(tailGroup);
    }

    scene.add(group);
    const node: BodyNode = {
      def,
      group,
      mesh,
      material,
      radius: 1,
      pos: new THREE.Vector3(),
      renderPos: new THREE.Vector3(),
      helioEqjAU: { x: 0, y: 0, z: 0 },
      glowColor: glowColor ?? undefined,
      satDef,
      cometDef,
      tailGroup,
      tailIon,
      tailDust,
      tintQuat: new THREE.Quaternion(),
    };
    createOrbitLine(node, scene);
    nodes.push(node);
  };

  for (const sat of SATELLITES) {
    const color = new THREE.Color(sat.color);
    addExtra(
      {
        id: sat.id,
        name: sat.name,
        kind: 'satellite',
        parent: 'earth',
        radiusKm: 0.1,
        model: 'tle',
        approximate: true,
      },
      color,
      color,
      sat,
    );
  }
  for (const comet of COMETS) {
    addExtra(
      {
        id: comet.id,
        name: comet.name,
        kind: 'comet',
        radiusKm: 5,
        model: 'comet-kepler',
        approximate: true,
      },
      new THREE.Color(0xdff4ff),
      new THREE.Color(comet.color),
      undefined,
      comet,
    );
  }
  return nodes;
}

/** Orientamento e attività delle due code della cometa. */
export function updateCometTail(
  node: BodyNode,
  sunPos: THREE.Vector3,
  mode: ScaleMode,
  helio: Vec3,
): void {
  if (!node.tailGroup || !node.tailIon || !node.tailDust) return;
  const dx = node.pos.x - sunPos.x;
  const dy = node.pos.y - sunPos.y;
  const dz = node.pos.z - sunPos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 1e-9)) {
    node.tailGroup.visible = false;
    return;
  }
  const rAU = len3(helio);
  // Attività massima vicino al Sole, svanisce dolcemente tra 3 e 6 UA.
  const fadeOut = 1 - THREE.MathUtils.smoothstep(rAU, 3, 6);
  const activity = Math.min(1, Math.pow(1.6 / Math.max(rAU, 0.25), 1.25)) * fadeOut;
  if (activity < 0.01) {
    node.tailGroup.visible = false;
    return;
  }
  const dir = new THREE.Vector3(dx / dist, dy / dist, dz / dist);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const baseLen = mode === 'real' ? 0.9 : 1.8;
  const gain = mode === 'real' ? 10 : 13;
  const ionLen = baseLen + activity * gain;
  const dustLen = ionLen * 0.68;
  const ionWidth = Math.max(ionLen * 0.045, node.radius * 0.5);
  const dustWidth = Math.max(dustLen * 0.13, node.radius * 1.0);

  node.tailIon.scale.set(ionWidth, ionLen, ionWidth);
  node.tailIon.position.copy(dir).multiplyScalar(ionLen * 0.5);
  node.tailIon.quaternion.copy(q);
  node.tailDust.scale.set(dustWidth, dustLen, dustWidth);
  node.tailDust.position.copy(dir).multiplyScalar(dustLen * 0.5);
  node.tailDust.quaternion.copy(q);
  (node.tailIon.material as THREE.MeshBasicMaterial).opacity = 0.08 + activity * 0.3;
  (node.tailDust.material as THREE.MeshBasicMaterial).opacity = 0.04 + activity * 0.16;
  node.tailGroup.visible = true;
}
