// Batch unico per le orbite eliocentriche: un solo LineSegments al posto di
// una LineLoop per corpo, con colore per vertice e posizione relativa
// all'origine di rendering (floating origin).

import * as THREE from 'three';

export interface OrbitBatchSource {
  line: THREE.Line;
  color: THREE.Color;
  opacity: number;
}

export class OrbitBatch {
  readonly object: THREE.LineSegments;
  private positions: Float32Array;
  private colors: Float32Array;
  private vertexCount = 0;

  constructor(capacityVertices: number) {
    const capacity = Math.max(2, capacityVertices) * 3;
    this.positions = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 4);
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 4);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', colAttr);
    geo.setDrawRange(0, 0);
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    });
    this.object = new THREE.LineSegments(geo, mat);
    this.object.name = 'orbit-batch';
    this.object.frustumCulled = false;
  }

  setOrigin(origin: { x: number; y: number; z: number }): void {
    this.object.position.set(-origin.x, -origin.y, -origin.z);
  }

  rebuild(sources: OrbitBatchSource[]): void {
    const pos = this.positions;
    const col = this.colors;
    const capacityVerts = pos.length / 3;
    let v = 0;
    for (const { line, color, opacity } of sources) {
      if (!line.visible) continue;
      const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!attr) continue;
      const range = line.geometry.drawRange;
      const n = Math.min(
        attr.count,
        Number.isFinite(range.count) ? range.count : attr.count,
      );
      if (n < 2) continue;
      for (let k = 0; k < n; k++) {
        const next = (k + 1) % n;
        if (v + 2 > capacityVerts) break;
        for (let side = 0; side < 2; side++) {
          const idx = side === 0 ? k : next;
          pos[v * 3] = attr.getX(idx);
          pos[v * 3 + 1] = attr.getY(idx);
          pos[v * 3 + 2] = attr.getZ(idx);
          col[v * 4] = color.r;
          col[v * 4 + 1] = color.g;
          col[v * 4 + 2] = color.b;
          col[v * 4 + 3] = opacity;
          v++;
        }
      }
    }
    this.vertexCount = v;
    const geo = this.object.geometry;
    geo.setDrawRange(0, v);
    geo.getAttribute('position').needsUpdate = true;
    geo.getAttribute('color').needsUpdate = true;
    this.object.visible = v > 0;
  }

  get drawnVertices(): number {
    return this.vertexCount;
  }
}
