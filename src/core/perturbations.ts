// Perturbazioni planetarie: stima dell'accelerazione differenziale del corpo
// dominante rispetto al centro (Sole per i corpi eliocentrici, genitore per le
// lune). Modello newtoniano a punto massa: serve come indicatore didattico,
// non corregge le effemeridi kepleriane.

import type { Vec3 } from './ephemeris';

export interface PerturbationInfo {
  perturberId: string;
  accelerationMps2: number;
  /** rapporto tra accelerazione perturbatrice e gravità del centro */
  ratio: number;
  /** direzione dell'accelerazione differenziale in coordinate EQJ */
  direction: Vec3;
}

/** GM in m^3/s^2 (IAU/NASA). */
export const GM_M3_S2: Record<string, number> = {
  sun: 1.32712440018e20,
  mercury: 2.2032e13,
  venus: 3.24859e14,
  earth: 3.986004418e14,
  moon: 4.9048695e12,
  mars: 4.282837e13,
  jupiter: 1.26686534e17,
  io: 5.959916e12,
  europa: 3.202739e12,
  ganymede: 9.887834e12,
  callisto: 7.179289e12,
  saturn: 3.7931187e16,
  titan: 8.978138e12,
  uranus: 5.793939e15,
  neptune: 6.836529e15,
  triton: 1.4276e12,
  pluto: 8.71e11,
};

const AU_M = 149_597_870_700;
const PERTURBERS = Object.keys(GM_M3_S2);

function toMeters(v: Vec3): Vec3 {
  return { x: v.x * AU_M, y: v.y * AU_M, z: v.z * AU_M };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function norm(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

/**
 * Accelerazione differenziale dominante sul corpo `bodyId` rispetto al centro
 * `centerId` (default: Sole). `positions` contiene posizioni eliocentriche EQJ
 * in AU per i pianeti, il Sole (0,0,0), la Luna e gli altri eventuali corpi.
 */
export function dominantPerturbation(
  bodyId: string,
  positions: ReadonlyMap<string, Vec3>,
  centerId = 'sun',
): PerturbationInfo | null {
  const body = positions.get(bodyId);
  const center = centerId === 'sun' ? { x: 0, y: 0, z: 0 } : positions.get(centerId);
  if (!body || !center) return null;
  const gmCenter = GM_M3_S2[centerId] ?? 0;
  if (!(gmCenter > 0)) return null;

  const rb = toMeters(body);
  const rc = toMeters(center);
  const bodyFromCenter = sub(rb, rc);
  const bodyCenterDist = norm(bodyFromCenter);
  if (!(bodyCenterDist > 1e-6)) return null;
  const centralGravity = gmCenter / (bodyCenterDist * bodyCenterDist);
  let best: PerturbationInfo | null = null;

  for (const pid of PERTURBERS) {
    if (pid === bodyId || pid === centerId) continue;
    const p = positions.get(pid);
    const gm = GM_M3_S2[pid];
    if (!p || !gm) continue;
    const rp = toMeters(p);
    const direct = sub(rp, rb);
    const directDist = norm(direct);
    const indirect = sub(rp, rc);
    const indirectDist = norm(indirect);
    if (!(directDist > 1e-3) || !(indirectDist > 1e-3)) continue;
    const directK = gm / (directDist * directDist * directDist);
    const indirectK = gm / (indirectDist * indirectDist * indirectDist);
    const ax = direct.x * directK - indirect.x * indirectK;
    const ay = direct.y * directK - indirect.y * indirectK;
    const az = direct.z * directK - indirect.z * indirectK;
    const acc = Math.hypot(ax, ay, az);
    if (acc > 0 && (!best || acc > best.accelerationMps2)) {
      best = {
        perturberId: pid,
        accelerationMps2: acc,
        ratio: centralGravity > 0 ? acc / centralGravity : 0,
        direction: { x: ax / acc, y: ay / acc, z: az / acc },
      };
    }
  }
  return best;
}
