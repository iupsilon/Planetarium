// Materiali shader dei corpi celesti (Sole, Terra, Luna, pianeti e corpi minori).

import * as THREE from 'three';
import type { BodyDef } from '../core/bodies';
import { AU_KM } from '../core/scale';
import {
  EARTH_FRAG,
  MOON_FRAG,
  PLANET_FRAG,
  PLANET_VERT,
  SUN_FRAG,
} from './shaders';
import type { TextureSet } from './textures';

export function createBodyMaterial(
  def: BodyDef,
  textures: TextureSet,
): THREE.ShaderMaterial {
  if (def.id === 'sun') {
    return new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: SUN_FRAG,
      uniforms: {
        uMap: { value: textures.get(def.texture!) },
        uBoost: { value: 1.75 },
      },
    });
  }
  if (def.id === 'earth') {
    return new THREE.ShaderMaterial({
      vertexShader: PLANET_VERT,
      fragmentShader: EARTH_FRAG,
      uniforms: {
        uDayMap: { value: textures.get('2k_earth_daymap.jpg') },
        uNightMap: { value: textures.get('2k_earth_nightmap.jpg') },
        uCloudMap: { value: textures.get('2k_earth_clouds.jpg') },
        uSpecMap: { value: textures.get('2k_earth_specular_map.jpg') },
        uEarthPosReal: { value: new THREE.Vector3(1, 0, 0) },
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
        uMap: { value: textures.get('2k_moon.jpg') },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uMoonPosReal: { value: new THREE.Vector3(1, 0, 0) },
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
      uMap: { value: hasTex ? textures.get(def.texture!) : null },
      uHasMap: { value: hasTex ? 1 : 0 },
      uTint: { value: new THREE.Color(def.tint ?? '#ffffff') },
      uColor: { value: new THREE.Color(def.tint ?? '#888888') },
      uBodyPosReal: { value: new THREE.Vector3(1, 0, 0) },
      uBodyRadiusReal: { value: def.radiusKm / AU_KM },
      uAmbient: { value: 0.02 },
      uOccPosReal: { value: new THREE.Vector3(1, 0, 0) },
      uOccRadiusReal: { value: 0 },
    },
  });
}

