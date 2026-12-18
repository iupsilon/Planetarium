import * as THREE from 'three';
import './style.css';
import { BODIES, BODY_BY_ID, getBody } from './core/bodies';
import { SimClock } from './core/clock';
import { nextLunarEclipse, nextSolarEclipse, type EclipseKind } from './core/eclipses';
import {
  bodyHelioEqj,
  len3,
  orbitalPeriodDays,
  sub3,
  type Vec3,
} from './core/ephemeris';
import { DESCRIPTIONS } from './core/descriptions';
import { SolarSystem } from './scene/solarSystem';
import { CameraController } from './scene/camera';
import { loadTextures, type TextureRequest } from './scene/textures';
import { Ui, type LabelItem, type ToggleKey, type UiState } from './ui/ui';

async function main(): Promise<void> {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const loadingEl = document.getElementById('loading')!;
  const params = new URLSearchParams(location.search);

  const requestedFocus = params.get('focus');
  const focus = requestedFocus && BODY_BY_ID.has(requestedFocus) ? requestedFocus : 'sun';
  const mode = params.get('mode') === 'real' ? 'real' : 'compressed';
  const orbits = params.get('orbits') !== '0';
  const labelsOn = params.get('labels') !== '0';
  const clouds = params.get('clouds') !== '0';
  const nightOn = params.get('night') !== '0';
  const moonOn = params.get('moon') !== '0';
  const fly = params.get('fly') === '1';
  const rateParam = Number(params.get('rate'));
  const startRate = Number.isFinite(rateParam) && rateParam >= 1 ? Math.min(rateParam, SimClock.MAX_RATE) : 1;

  // --- texture (tutte caricate prima di costruire la scena) ---
  const files = new Map<string, TextureRequest>();
  const addTex = (
    file: string,
    linear = false,
    fallback: { color?: string; alpha?: number; noise?: boolean } = {},
  ) => {
    if (!files.has(file)) {
      files.set(file, {
        file,
        linear,
        fallbackColor: fallback.color ?? '#8b8b8b',
        fallbackAlpha: fallback.alpha,
        fallbackNoise: fallback.noise,
      });
    }
  };
  for (const b of BODIES) if (b.texture) addTex(b.texture);
  addTex('2k_earth_nightmap.jpg', false, { color: '#000000', noise: false });
  addTex('2k_earth_clouds.jpg', false, { color: '#000000', noise: false });
  addTex('2k_earth_specular_map.jpg', true, { color: '#000000', noise: false });
  addTex('2k_saturn_ring_alpha.png', false, { color: '#000000', alpha: 0, noise: false });

  const textures = await loadTextures(import.meta.env.BASE_URL, [...files.values()], (done, total) => {
    loadingEl.textContent = `Caricamento texture ${done}/${total}…`;
  });

  // --- renderer e camera ---
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1e-6, 120000);
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // --- orologio e sistema ---
  const clock = new SimClock(new Date());
  if (params.get('t')) {
    const d = new Date(params.get('t')!);
    if (!Number.isNaN(d.getTime())) clock.seek(d);
  }
  clock.setRate(startRate);
  if (params.get('paused') === '1') clock.pause();

  const system = new SolarSystem(textures, {
    mode,
    orbits,
    nightLights: nightOn,
    clouds,
    moonLight: moonOn,
  });

  let showLabels = labelsOn;
  let urlTimer: number | undefined;

  const uiState: UiState = {
    focusedId: focus,
    paused: clock.isPaused(),
    rate: startRate,
    realScale: mode === 'real',
    freeFly: fly,
    orbits,
    labels: labelsOn,
    clouds,
    nightLights: nightOn,
    moonLight: moonOn,
  };

  let ui!: Ui;

  const controller = new CameraController(camera, canvas, system, {
    onFreeFlyChange: (on) => {
      ui.setFreeFly(on);
      scheduleUrl();
    },
  });

  function scheduleUrl(): void {
    window.clearTimeout(urlTimer);
    urlTimer = window.setTimeout(() => {
      const p = new URLSearchParams();
      p.set('t', clock.now().toISOString());
      if (controller.focusId !== 'sun') p.set('focus', controller.focusId);
      if (system.mode === 'real') p.set('mode', 'real');
      if (Math.abs(clock.getRate() - 1) > 0.001) p.set('rate', String(clock.getRate()));
      if (clock.isPaused()) p.set('paused', '1');
      if (!system.showOrbits) p.set('orbits', '0');
      if (!showLabels) p.set('labels', '0');
      if (!system.cloudsOn) p.set('clouds', '0');
      if (!system.nightLightsOn) p.set('night', '0');
      if (!system.moonLightOn) p.set('moon', '0');
      if (controller.freeFly) p.set('fly', '1');
      history.replaceState(null, '', `?${p.toString()}`);
    }, 350);
  }

  const callbacks = {
    onFocus(id: string) {
      controller.focus(id);
      ui.setFocus(id);
      scheduleUrl();
    },
    onSeek(date: Date) {
      clock.seek(date);
      if (clock.isPaused()) clock.play();
      ui.setPaused(false);
      scheduleUrl();
    },
    onPlayPause() {
      clock.toggle();
      ui.setPaused(clock.isPaused());
      scheduleUrl();
    },
    onNow() {
      clock.seek(new Date());
      scheduleUrl();
    },
    onRate(rate: number) {
      clock.setRate(rate);
      ui.setRate(clock.getRate());
      scheduleUrl();
    },
    onToggle(key: ToggleKey, on: boolean) {
      switch (key) {
        case 'orbits':
          system.setToggles({ showOrbits: on });
          break;
        case 'labels':
          showLabels = on;
          if (!on) ui.hideLabels();
          break;
        case 'realScale':
          system.setMode(on ? 'real' : 'compressed');
          controller.onScaleModeChanged();
          controller.focus(controller.focusId);
          ui.setRealScale(on);
          break;
        case 'clouds':
          system.setToggles({ cloudsOn: on });
          break;
        case 'nightLights':
          system.setToggles({ nightLightsOn: on });
          break;
        case 'moonLight':
          system.setToggles({ moonLightOn: on });
          break;
      }
      scheduleUrl();
    },
    onResetView() {
      controller.resetView();
      ui.setFocus('sun');
      scheduleUrl();
    },
    onFreeFly(on: boolean) {
      controller.setFreeFly(on);
      scheduleUrl();
    },
    onEclipse(kind: EclipseKind) {
      const info = kind === 'solar' ? nextSolarEclipse(clock.now()) : nextLunarEclipse(clock.now());
      clock.seek(info.peak);
      clock.pause();
      ui.setPaused(true);
      const target = kind === 'solar' ? 'earth' : 'moon';
      controller.focus(target);
      ui.setFocus(target);
      scheduleUrl();
    },
  };

  ui = new Ui(callbacks, uiState);
  controller.setClickFocus((id) => callbacks.onFocus(id));

  if (requestedFocus && BODY_BY_ID.has(requestedFocus)) {
    controller.focus(focus, true);
  } else {
    controller.focus('sun', true);
    camera.position.set(-380, 300, 640);
    controller.controls.target.set(0, 0, 0);
    controller.controls.update();
  }
  if (fly) controller.setFreeFly(true);

  // --- scorciatoie tastiera ---
  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const target = ev.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
    switch (ev.code) {
      case 'Space':
        ev.preventDefault();
        callbacks.onPlayPause();
        break;
      case 'KeyO':
        ui.setToggleChecked('orbits', !system.showOrbits);
        callbacks.onToggle('orbits', !system.showOrbits);
        break;
      case 'KeyL':
        ui.setToggleChecked('labels', !showLabels);
        callbacks.onToggle('labels', !showLabels);
        break;
      case 'KeyF': {
        const on = !controller.freeFly;
        controller.setFreeFly(on);
        ui.setFreeFly(on);
        scheduleUrl();
        break;
      }
      default:
        break;
    }
  });

  // --- dati per HUD/scheda ---
  const auxVec = (id: string, date: Date): Vec3 => bodyHelioEqj(id, date);

  const updateInfo = (date: Date) => {
    const def = getBody(controller.focusId);
    const helio = auxVec(def.id, date);
    const earthHelio = auxVec('earth', date);
    const sunDistAU = len3(helio);
    const earthDistAU = def.id === 'earth' ? null : len3(sub3(helio, earthHelio));
    ui.updateInfo({
      name: def.name,
      description: DESCRIPTIONS[def.id] ?? '',
      approximate: Boolean(def.approximate),
      radiusKm: def.radiusKm,
      sunDistAU,
      earthDistAU,
      periodDays: orbitalPeriodDays(def),
      rotationHours: def.rotationHours ?? null,
    });
  };

  const itemsForLabels = (): LabelItem[] => {
    const out: LabelItem[] = [];
    const focusId = controller.focusId;
    for (const def of BODIES) {
      const node = system.nodes.get(def.id)!;
      if (def.kind === 'moon') {
        if (focusId !== def.parent && focusId !== def.id) continue;
      }
      out.push({ id: def.id, name: def.name, pos: node.renderPos, kind: def.kind });
    }
    return out;
  };

  // --- loop ---
  let last = performance.now();
  let lastHud = 0;
  let lastInfo = 0;
  let firstFrame = true;

  const frame = (now: number) => {
    const dt = Math.min(now - last, 100);
    last = now;

    clock.tick(dt);
    const date = clock.now();
    system.update(date, dt);
    controller.update(dt);
    system.applyViewOrigin(controller.getOrigin());

    if (now - lastHud > 100) {
      lastHud = now;
      ui.setDate(date);
      const node = system.getNode(controller.focusId);
      ui.updateHud({
        date,
        rate: clock.getRate(),
        paused: clock.isPaused(),
        focusName: getBody(controller.focusId).name,
        realScale: system.mode === 'real',
        camDist: camera.position.distanceTo(node.renderPos),
      });
    }
    if (now - lastInfo > 400) {
      lastInfo = now;
      updateInfo(date);
    }

    if (showLabels) {
      ui.updateLabels(itemsForLabels(), camera, window.innerWidth, window.innerHeight);
    }

    renderer.render(system.scene, camera);

    if (firstFrame) {
      firstFrame = false;
      loadingEl.classList.add('hidden');
      window.setTimeout(() => loadingEl.remove(), 600);
    }
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}


main().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading');
  if (el) el.textContent = `Errore: ${err instanceof Error ? err.message : String(err)}`;
});
