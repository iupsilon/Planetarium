// Shader GLSL: corpi, Terra (giorno/notte/luci città/nuvole/luce lunare/eclissi),
// Luna (earthshine + eclissi), Sole, atmosfera, anelli di Saturno.
// Usano coordinate di scena; la geometria reale (AU) serve per eclissi e luce lunare.

export const PLANET_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}
`;

export const PLANET_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform float uHasMap;
uniform vec3 uTint;
uniform vec3 uColor;
uniform vec3 uBodyPosReal;    // centro corpo eliocentrico reale, AU, assi scena
uniform float uBodyRadiusReal; // raggio corpo in AU
uniform float uAmbient;
uniform vec3 uOccPosReal;     // centro genitore eliocentrico reale, AU, assi scena
uniform float uOccRadiusReal; // raggio genitore in AU
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 pointReal = uBodyPosReal + N * uBodyRadiusReal;
  vec3 L = normalize(-pointReal);
  float ndl = max(dot(N, L), 0.0);
  float shade = 1.0;
  if (uOccRadiusReal > 0.0) {
    vec3 toOcc = uOccPosReal - pointReal;
    float t = dot(toOcc, L);
    if (t > 0.0) {
      vec3 closest = pointReal + L * t;
      float d = length(closest - uOccPosReal);
      float pen = uOccRadiusReal * 0.12;
      shade = smoothstep(uOccRadiusReal - pen, uOccRadiusReal + pen, d);
    }
  }
  vec3 base = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb * uTint : uColor;
  vec3 col = base * (ndl * shade * 1.08 + uAmbient);
  gl_FragColor = vec4(col, 1.0);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

export const SUN_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform float uBoost;
varying vec2 vUv;
void main() {
  vec3 tex = texture2D(uMap, vUv).rgb;
  vec3 col = tex * uBoost;
  col += vec3(1.0, 0.55, 0.18) * dot(tex, vec3(0.33)) * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

export const EARTH_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uDayMap;
uniform sampler2D uNightMap;
uniform sampler2D uCloudMap;
uniform sampler2D uSpecMap;
uniform vec3 uEarthPosReal;    // centro Terra eliocentrico reale, AU, assi scena
uniform vec3 uMoonRelReal;     // Terra -> Luna, AU reali, assi scena
uniform float uMoonRadiusReal; // raggio Luna in AU
uniform float uEarthRadiusReal;
uniform float uMoonLight;      // frazione illuminata della Luna (0 novilunio, 1 plenilunio)
uniform float uNightIntensity;
uniform float uMoonStrength;
uniform float uClouds;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 pointRel = N * uEarthRadiusReal;
  vec3 L = normalize(-uEarthPosReal - pointRel);
  float ndl = dot(N, L);

  // Ombra della Luna sulla Terra: geometria reale (sole - punto - luna)
  vec3 toMoon = uMoonRelReal - pointRel;
  float t = dot(toMoon, L);
  float shade = 1.0;
  if (t > 0.0) {
    vec3 closest = pointRel + L * t;
    float d = length(closest - uMoonRelReal);
    float pen = uMoonRadiusReal * 0.10 + t * 0.006;
    shade = smoothstep(uMoonRadiusReal - pen, uMoonRadiusReal + pen, d);
  }

  vec3 dayCol = texture2D(uDayMap, vUv).rgb;
  vec3 nightRaw = texture2D(uNightMap, vUv).rgb;
  // La Black Marble ha un fondo bluastro: isola solo le luci delle citta',
  // cosi' il lato notte resta nero e non si illumina di azzurro.
  float cityMask = smoothstep(0.06, 0.16, max(nightRaw.r, nightRaw.g));
  vec3 nightTex = max(nightRaw - vec3(0.02, 0.028, 0.08), 0.0) * cityMask;
  float ocean = texture2D(uSpecMap, vUv).r;
  float cloudTex = texture2D(uCloudMap, vUv).r;

  vec3 sunColor = vec3(1.0, 0.98, 0.94);
  vec3 lit = dayCol * max(ndl, 0.0) * sunColor * shade;

  // Luce lunare: solo il riflesso speculare sugli oceani. Il lato notte
  // resta nero, come richiesto, invece di essere schiarito da una luce diffusa.
  vec3 Lm = normalize(uMoonRelReal - pointRel);
  float ndlm = max(dot(N, Lm), 0.0);
  float moonPowered = uMoonLight * uMoonStrength;

  // Luci delle citta' solo sul lato notte; nessun alone di fondo.
  float nightMask = 1.0 - smoothstep(-0.18, 0.10, ndl);
  vec3 lights = nightTex * vec3(1.45, 1.18, 0.72) * uNightIntensity;
  lights *= nightMask;

  // Riflessi speculari su oceani: Sole e Luna
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);
  float specSun = pow(max(dot(N, H), 0.0), 110.0) * ocean * max(ndl, 0.0) * shade;
  vec3 Hm = normalize(Lm + V);
  float specMoon = pow(max(dot(N, Hm), 0.0), 70.0) * ocean * ndlm * moonPowered * 0.34;

  vec3 surf = lit + lights;
  surf += vec3(1.0, 0.95, 0.85) * specSun * 1.0;
  surf += vec3(0.75, 0.85, 1.0) * specMoon;

  // Nuvole (layer separato come opzione): albedo bianco, solo luce solare.
  float cloudA = smoothstep(0.05, 0.55, cloudTex) * uClouds;
  vec3 cloudLit = vec3(1.0) * max(ndl, 0.0) * sunColor * shade * 0.92;
  vec3 col = mix(surf, cloudLit, cloudA * 0.90);

  // Bordo atmosferico Fresnel solo sul lato illuminato.
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += vec3(0.25, 0.45, 0.9) * fres * max(ndl, 0.0) * shade;

  gl_FragColor = vec4(col, 1.0);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

export const MOON_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform vec3 uTint;
uniform vec3 uMoonPosReal;     // centro Luna eliocentrico reale, AU, assi scena
uniform vec3 uEarthRelReal;    // Luna -> Terra, AU reali, assi scena
uniform float uEarthRadiusReal;
uniform float uMoonRadiusReal;
uniform float uEarthShine;     // frazione illuminata della Terra vista dalla Luna
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 pointRel = N * uMoonRadiusReal;
  vec3 L = normalize(-uMoonPosReal - pointRel);
  float ndl = dot(N, L);

  // Eclissi: ombra della Terra sulla Luna (geometria reale)
  vec3 toEarth = uEarthRelReal - pointRel;
  float t = dot(toEarth, L);
  float shade = 1.0;
  if (t > 0.0) {
    vec3 closest = pointRel + L * t;
    float d = length(closest - uEarthRelReal);
    float pen = uEarthRadiusReal * 0.06 + t * 0.003;
    shade = smoothstep(uEarthRadiusReal - pen, uEarthRadiusReal + pen, d);
  }

  vec3 albedo = texture2D(uMap, vUv).rgb * uTint;
  vec3 lit = albedo * max(ndl, 0.0) * vec3(1.0, 0.98, 0.94) * 1.15 * shade;

  // Earthshine sul lato buio: luce riflessa dalla Terra
  float darkMask = 1.0 - smoothstep(-0.25, 0.10, ndl);
  vec3 toEarthDir = normalize(uEarthRelReal);
  float ndle = max(dot(N, toEarthDir), 0.0);
  vec3 earthCol = vec3(0.58, 0.72, 1.0) * uEarthShine * 0.30;
  vec3 earthLit = albedo * earthCol * (0.35 + 0.65 * ndle) * darkMask;

  // Bordo debole
  float fres = pow(1.0 - max(dot(N, normalize(cameraPosition - vWorldPos)), 0.0), 4.0);
  lit += albedo * vec3(0.12, 0.12, 0.14) * fres * max(ndl, 0.0);

  gl_FragColor = vec4(lit + earthLit, 1.0);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

export const ATMOSPHERE_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor;
uniform vec3 uSunPos;
uniform float uStrength;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunPos - vWorldPos);
  float rim = pow(1.0 - abs(dot(N, V)), 3.2);
  float sunSide = smoothstep(-0.35, 0.45, dot(N, L));
  vec3 col = uColor * rim * sunSide * uStrength * 1.05;
  gl_FragColor = vec4(col, 1.0);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

export const RING_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vLocal;
varying vec3 vWorldPos;
void main() {
  vLocal = position.xy;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}
`;

export const RING_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform vec3 uTint;
uniform vec3 uSunPos;
uniform vec3 uPlanetCenter;
uniform float uPlanetRadius;
uniform float uInner;
uniform float uOuter;
uniform float uOpacity;
varying vec2 vLocal;
varying vec3 vWorldPos;
void main() {
  float r = length(vLocal);
  float s = (r - uInner) / (uOuter - uInner);
  if (s < 0.0 || s > 1.0) discard;
  vec4 tex = texture2D(uMap, vec2(s, 0.5));
  if (tex.a < 0.02) discard;

  // Ombra del pianeta sugli anelli
  vec3 L = normalize(uSunPos - vWorldPos);
  vec3 rel = vWorldPos - uPlanetCenter;
  float along = dot(rel, L);
  float shadow = 1.0;
  if (along < 0.0) {
    vec3 perp = rel - L * along;
    float d = length(perp);
    float pen = uPlanetRadius * 0.14;
    shadow = smoothstep(uPlanetRadius - pen, uPlanetRadius + pen, d);
  }
  vec3 col = tex.rgb * uTint * (0.30 + 0.70 * shadow);
  gl_FragColor = vec4(col, tex.a * uOpacity);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

export const STAR_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float size;
attribute vec3 starColor;
varying vec3 vColor;
void main() {
  vColor = starColor;
  gl_PointSize = size;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}
`;

export const STAR_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  float alpha = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor, alpha);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;

// Glow di satelliti e comete in un unico draw call (punti additivi con
// dimensione prospettica e attenuazione sub-pixel).
export const GLOW_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 glowColor;
attribute float glowSize;
uniform float uPixelHeight;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float depth = max(-mvPosition.z, 1e-4);
  float rawSize = glowSize * projectionMatrix[1][1] * uPixelHeight * 0.5 / depth;
  vColor = glowColor;
  vAlpha = glowSize > 0.0 ? (rawSize < 1.0 ? rawSize * rawSize : 1.0) : 0.0;
  gl_PointSize = clamp(rawSize, 1.0, 512.0);
  #include <logdepthbuf_vertex>
}
`;

export const GLOW_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  if (vAlpha <= 0.0) discard;
  vec4 tex = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(tex.rgb * vColor, tex.a * uOpacity * vAlpha);
  #include <logdepthbuf_fragment>
  #include <colorspace_fragment>
}
`;
