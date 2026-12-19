// Tipi condivisi della scena: nodi corpo e stato runtime dei satelliti.

import * as THREE from 'three';
import type { BodyDef } from '../core/bodies';
import type { CometDef } from '../core/comets';
import type { SatDef, SatellitePropagation } from '../core/satellites';
import type { Vec3 } from '../core/ephemeris';
import type { ScaleMode } from '../core/scale';

export interface SatelliteRuntimeState {
  altitudeKm: number;
  speedKmS: number;
  periodMin: number;
  epoch: Date;
  tleAgeDays: number;
  mode: SatellitePropagation;
  ok: boolean;
}

export interface BodyNode {
  def: BodyDef;
  group: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial | THREE.MeshBasicMaterial;
  radius: number;
  pos: THREE.Vector3; // posizione di scena corrente (eliocentrica, unità scena)
  renderPos: THREE.Vector3; // posizione relativa al floating origin per il rendering
  helioEqjAU: Vec3;
  orbitLine?: THREE.Line;
  ringMesh?: THREE.Mesh;
  atmosphereMesh?: THREE.Mesh;
  glowColor?: THREE.Color;
  glowSize?: number;
  glowIndex?: number;
  detail?: number;
  satDef?: SatDef;
  cometDef?: CometDef;
  tailGroup?: THREE.Group;
  tailIon?: THREE.Mesh;
  tailDust?: THREE.Mesh;
  satState?: SatelliteRuntimeState;
  satOk?: boolean;
  tintQuat: THREE.Quaternion;
  orbitEpochMs?: number;
  orbitMode?: ScaleMode;
}
