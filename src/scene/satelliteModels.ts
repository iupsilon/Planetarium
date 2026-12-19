// Modelli procedurali dei satelliti artificiali: geometrie fuse in un'unica
// Mesh con colori per vertice, scala normalizzata dal raggio del nodo.
// Convenzione: bus lungo Z, pannelli solari nel piano XZ (normale +Y).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SatDef } from '../core/satellites';

const PART_COLORS = {
  panel: '#163b78',
  panelEdge: '#8a99ad',
  truss: '#b8c4d2',
  body: '#d9dfe8',
  gold: '#c99a45',
  dark: '#333b47',
  dish: '#c3ccd8',
  radiator: '#eef2f7',
} as const;

function tint(geo: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const count = geo.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

class Builder {
  private parts: THREE.BufferGeometry[] = [];

  box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    this.parts.push(tint(g, color));
  }

  cyl(
    r: number,
    len: number,
    x: number,
    y: number,
    z: number,
    color: string,
    axis: 'x' | 'y' | 'z' = 'z',
    seg = 16,
  ): void {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    this.parts.push(tint(g, color));
  }

  cone(
    r: number,
    len: number,
    x: number,
    y: number,
    z: number,
    color: string,
    axis: 'x' | 'y' | 'z' = 'y',
  ): void {
    const g = new THREE.ConeGeometry(r, len, 16, 1, true);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    this.parts.push(tint(g, color));
  }

  panel(x: number, z: number, w: number, len: number, color = PART_COLORS.panel): void {
    this.box(w, 0.06, len, x, 0, z, color);
    // cornice chiara per leggibilità a distanza
    this.box(w + 0.12, 0.04, 0.12, x, 0, z - len / 2, PART_COLORS.panelEdge);
    this.box(w + 0.12, 0.04, 0.12, x, 0, z + len / 2, PART_COLORS.panelEdge);
  }

  build(): THREE.Mesh {
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    if (!merged) throw new Error('Modello satellite non valido');
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.frustumCulled = false;
    return mesh;
  }
}

function buildIss(b: Builder, accent: string): void {
  // truss principale
  b.box(12, 0.18, 0.2, 0, 0, 0, PART_COLORS.truss);
  // moduli pressurizzati centrali
  b.cyl(0.48, 3.6, 0, -0.15, 0, PART_COLORS.body, 'z');
  b.cyl(0.36, 1.2, 0, 0.2, 2.2, accent, 'z');
  b.cyl(0.3, 1.0, 0, 0.2, -2.1, PART_COLORS.body, 'z');
  // 4 coppie di array solari lungo il truss
  for (const x of [-5.1, -3.7, 3.7, 5.1]) {
    b.panel(x, 3.6, 1.15, 6.4);
    b.panel(x, -3.6, 1.15, 6.4);
  }
  // radiatori bianchi
  for (const x of [-1.7, 1.7]) {
    b.box(0.07, 0.06, 2.8, x, 0.05, 2.1, PART_COLORS.radiator);
    b.box(0.07, 0.06, 2.8, x, 0.05, -2.1, PART_COLORS.radiator);
  }
}

function buildTiangong(b: Builder, accent: string): void {
  b.cyl(0.5, 4.2, 0, 0, 0, PART_COLORS.body, 'z');
  b.cyl(0.42, 1.1, 0, 0, 2.4, accent, 'z');
  // laboratori Wentian/Mengtian disposti a T
  b.cyl(0.42, 3.0, 1.55, 0, -0.8, PART_COLORS.body, 'x');
  b.cyl(0.42, 3.0, -1.55, 0, -0.8, PART_COLORS.body, 'x');
  // ali solari
  b.panel(4.0, -0.8, 1.2, 5.2);
  b.panel(-4.0, -0.8, 1.2, 5.2);
  b.panel(0, 4.8, 1.3, 3.6);
  b.panel(0, -4.8, 1.3, 3.6);
  b.cyl(0.22, 0.5, 0, 0, 3.1, PART_COLORS.dark, 'z');
}

function buildHubble(b: Builder, accent: string): void {
  // tubo del telescopio
  b.cyl(1.05, 6.2, 0, 0, 0, PART_COLORS.body, 'z', 24);
  b.cyl(0.9, 0.35, 0, 0, 3.25, PART_COLORS.dark, 'z', 24);
  b.cyl(1.18, 0.55, 0, 0, -2.5, accent, 'z', 24);
  // paratoia posteriore e antene
  b.box(1.9, 0.16, 0.5, 0, 0, -3.2, PART_COLORS.truss);
  b.cyl(0.05, 1.4, 0.7, 0.75, -1.8, PART_COLORS.truss, 'y', 8);
  // pannelli solari laterali
  b.panel(3.3, 0, 2.6, 2.1);
  b.panel(-3.3, 0, 2.6, 2.1);
  b.box(1.8, 0.12, 0.12, 1.45, 0, 0, PART_COLORS.truss);
  b.box(1.8, 0.12, 0.12, -1.45, 0, 0, PART_COLORS.truss);
}

function buildGoes(b: Builder, accent: string): void {
  b.box(2.2, 1.8, 2.6, 0, 0, 0, PART_COLORS.body);
  b.box(2.3, 0.25, 2.7, 0, 0.95, 0, accent);
  // grande ala solare singola
  b.panel(5.4, 0, 8.0, 2.4);
  b.box(3.4, 0.12, 0.12, 2.7, 0, 0, PART_COLORS.truss);
  // antenna paraboliche e sensori
  b.cone(1.0, 0.6, 0, -1.25, 0.7, PART_COLORS.dish, 'y');
  b.cyl(0.35, 0.5, 0, -1.1, 0.7, PART_COLORS.dark, 'y', 12);
  b.box(0.6, 0.4, 0.8, 0, 0.3, 1.75, PART_COLORS.gold);
  b.cyl(0.08, 1.2, 0.8, 0.4, -1.6, PART_COLORS.truss, 'z', 8);
}

function buildGps(b: Builder, accent: string): void {
  b.box(2.4, 1.6, 2.0, 0, 0, 0, PART_COLORS.body);
  b.box(2.45, 0.18, 2.05, 0, 0.82, 0, accent);
  b.panel(3.0, 0, 3.2, 2.0);
  b.panel(-3.0, 0, 3.2, 2.0);
  b.box(1.6, 0.1, 0.1, 1.1, 0, 0, PART_COLORS.truss);
  b.box(1.6, 0.1, 0.1, -1.1, 0, 0, PART_COLORS.truss);
  b.cone(0.8, 0.55, 0, -1.05, 0, PART_COLORS.dish, 'y');
  b.cyl(0.18, 0.45, 0, -0.95, 0, PART_COLORS.gold, 'y', 10);
}

function buildEarthObserver(b: Builder, id: string, accent: string): void {
  const singleWing = id === 'sat-terra' || id === 'sat-aqua' || id === 'sat-landsat9';
  const h = id === 'sat-envisat' ? 2.1 : 1.6;
  const d = id === 'sat-envisat' ? 3.2 : 2.6;
  b.box(2.3, h, d, 0, 0, 0, PART_COLORS.body);
  b.box(2.35, 0.2, d + 0.05, 0, h / 2 + 0.05, 0, accent);
  if (singleWing) {
    b.panel(4.8, 0, 5.2, 2.2);
    b.box(2.6, 0.12, 0.12, 1.8, 0, 0, PART_COLORS.truss);
  } else {
    b.panel(3.0, 0, 3.0, 2.1);
    b.panel(-3.0, 0, 3.0, 2.1);
    b.box(1.4, 0.1, 0.1, 1.1, 0, 0, PART_COLORS.truss);
    b.box(1.4, 0.1, 0.1, -1.1, 0, 0, PART_COLORS.truss);
  }
  // strumenti e antenna
  b.cyl(0.75, 0.4, 0, -h / 2 - 0.2, 0, PART_COLORS.gold, 'y', 16);
  b.cone(0.85, 0.5, 0, h / 2 + 0.55, -0.4, PART_COLORS.dish, 'y');
  b.box(0.55, 0.35, 0.7, 0, h / 2 + 0.25, 0.45, PART_COLORS.dark);
  if (id === 'sat-envisat') {
    // grande antenna SAR piatta sotto il bus
    b.box(1.0, 0.08, 2.6, 0, -h / 2 - 0.35, 0.1, PART_COLORS.panel);
    b.box(0.24, 0.5, 0.24, 0, -h / 2 - 0.1, 0, PART_COLORS.truss);
  }
}

/** Modello procedurale specifico per satellite, con ripiego generico. */
export function createSatelliteMesh(sat: SatDef): THREE.Mesh {
  const b = new Builder();
  const accent = sat.color;
  switch (sat.id) {
    case 'sat-iss':
      buildIss(b, accent);
      break;
    case 'sat-css':
      buildTiangong(b, accent);
      break;
    case 'sat-hst':
      buildHubble(b, accent);
      break;
    case 'sat-goes16':
      buildGoes(b, accent);
      break;
    case 'sat-gps43':
      buildGps(b, accent);
      break;
    default:
      buildEarthObserver(b, sat.id, accent);
      break;
  }
  const mesh = b.build();
  mesh.name = sat.id;
  return mesh;
}
