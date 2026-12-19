import * as THREE from 'three';

/** Genera una texture procedurale di ripiego (nessuna rete). */
function proceduralTexture(color: string, seed = 1, alpha = 1, noise = true): THREE.Texture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const a = Math.round(255 * Math.max(0, Math.min(1, alpha)));
  for (let i = 0; i < img.data.length; i += 4) {
    if (noise) {
      const n = (rnd() - 0.5) * 40;
      img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n * 0.9));
      img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n * 0.8));
    }
    img.data[i + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export interface TextureRequest {
  /** nome file in public/textures */
  file: string;
  /** il file e' una mappa lineare (specular, alpha) e non va decodificato in sRGB */
  linear?: boolean;
  /** colore di ripiego se il download fallisce */
  fallbackColor?: string;
  /** opacita' di ripiego (default 1) */
  fallbackAlpha?: number;
  /** rumore procedurale nel ripiego (default true) */
  fallbackNoise?: boolean;
}

export class TextureSet {
  private map = new Map<string, THREE.Texture>();

  get(file: string): THREE.Texture {
    const t = this.map.get(file);
    if (!t) return proceduralTexture('#777777');
    return t;
  }

  set(file: string, tex: THREE.Texture): void {
    this.map.set(file, tex);
  }
}

/** Decodifica l'immagine fuori dal thread principale e la prepara per il flipY di Three. */
async function loadImageBitmap(url: string): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') {
    throw new Error('createImageBitmap non disponibile');
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  // Three ignora UNPACK_FLIP_Y_WEBGL per gli ImageBitmap: il flip va fatto qui.
  return createImageBitmap(blob, {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
  });
}

/** Carica in parallelo tutte le texture richieste, con fallback procedurale. */
export async function loadTextures(
  baseUrl: string,
  requests: TextureRequest[],
  onProgress?: (done: number, total: number) => void,
): Promise<TextureSet> {
  const set = new TextureSet();
  const loader = new THREE.TextureLoader();
  const maxAniso = 8;
  const base = `${baseUrl.replace(/\/$/, '')}/textures/`;
  let done = 0;
  await Promise.all(
    requests.map(async (req) => {
      try {
        let tex: THREE.Texture;
        try {
          const bitmap = await loadImageBitmap(`${base}${req.file}`);
          tex = new THREE.Texture(bitmap);
        } catch {
          // Fallback a HTMLImageElement se fetch/createImageBitmap non funziona.
          tex = await loader.loadAsync(`${base}${req.file}`);
        }
        tex.colorSpace = req.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        set.set(req.file, tex);
      } catch {
        const fb = proceduralTexture(
          req.fallbackColor ?? '#8a8a8a',
          req.file.length,
          req.fallbackAlpha ?? 1,
          req.fallbackNoise ?? true,
        );
        fb.colorSpace = req.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        fb.anisotropy = maxAniso;
        fb.wrapS = THREE.RepeatWrapping;
        fb.wrapT = THREE.ClampToEdgeWrapping;
        fb.needsUpdate = true;
        set.set(req.file, fb);
      } finally {
        done++;
        onProgress?.(done, requests.length);
      }
    }),
  );
  return set;
}

/** Texture radiale per il bagliore del Sole. */
export function makeGlowTexture(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 244, 214, 1)');
  g.addColorStop(0.18, 'rgba(255, 214, 128, 0.75)');
  g.addColorStop(0.42, 'rgba(255, 150, 60, 0.22)');
  g.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
