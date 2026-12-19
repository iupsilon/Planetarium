import * as THREE from 'three';
import './style.css';
import { BODIES, BODY_BY_ID, getBody } from './core/bodies';
import { SimClock } from './core/clock';
import {
  COMET_BY_ID,
  cometHelioEqjAU,
  cometPeriodDays,
  nextPerihelionDate,
} from './core/comets';
import { nextLunarEclipse, nextSolarEclipse, type EclipseKind } from './core/eclipses';
import { EphemerisClient } from './core/ephemerisClient';
import type { TimelineEvent } from './core/events';
import { len3, orbitalPeriodDays, sub3 } from './core/ephemeris';
import { SAT_BY_ID, satellitePeriodMin } from './core/satellites';
import { AU_KM } from './core/scale';
import { DESCRIPTIONS } from './core/descriptions';
import { t } from './i18n';
import { SolarSystem } from './scene/solarSystem';
import { CameraController } from './scene/camera';
import { createPlaceholderTextureSet, loadTextures, type TextureRequest } from './scene/textures';
import { Ui, type InfoRow, type LabelItem, type ToggleKey, type UiState } from './ui/ui';

const isKnownTarget = (id: string): boolean =>
  BODY_BY_ID.has(id) || SAT_BY_ID.has(id) || COMET_BY_ID.has(id);

/** Colori dei segnaposto texture mostrati nel primo frame prima delle immagini reali. */
const PREVIEW_TEXTURE_COLORS: Record<string, string> = {
  '2k_sun.jpg': '#ffd37a',
  '2k_mercury.jpg': '#9a9490',
  '2k_venus_atmosphere.jpg': '#d9b77a',
  '2k_earth_daymap.jpg': '#3b75b5',
  '2k_moon.jpg': '#9b9893',
  '2k_mars.jpg': '#b55232',
  '2k_jupiter.jpg': '#d2ad84',
  '2k_saturn.jpg': '#dcc48f',
  '2k_uranus.jpg': '#9bd8df',
  '2k_neptune.jpg': '#4e72d8',
  '2k_ceres_fictional.jpg': '#8d8a82',
  '2k_eris_fictional.jpg': '#b7b3c9',
  '2k_makemake_fictional.jpg': '#c7a29a',
  '2k_haumea_fictional.jpg': '#b8c7c7',
};

const fmtNum = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });

async function main(): Promise<void> {
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const loadingEl = document.getElementById('loading')!;
  const params = new URLSearchParams(location.search);

  const requestedFocus = params.get('focus');
  const focus = requestedFocus && isKnownTarget(requestedFocus) ? requestedFocus : 'sun';
  const mode = params.get('mode') === 'real' ? 'real' : 'compressed';
  const orbits = params.get('orbits') !== '0';
  const labelsOn = params.get('labels') !== '0';
  const clouds = params.get('clouds') !== '0';
  const nightOn = params.get('night') !== '0';
  const moonOn = params.get('moon') !== '0';
  const satellitesOn = params.get('sats') !== '0';
  const cometsOn = params.get('comets') !== '0';
  const minorBeltsOn = params.get('belts') !== '0';
  const fly = params.get('fly') === '1';
  const rateParam = Number(params.get('rate'));
  const startRate = Number.isFinite(rateParam) && rateParam >= 1 ? Math.min(rateParam, SimClock.MAX_RATE) : 1;

  // --- loop on-demand: rAF solo quando c'è qualcosa da aggiornare ---
  let started = false;
  let renderRequested = true;
  let forceUi = true;
  let inFrame = false;
  let idle = true;
  let rafId = 0;
  let last = performance.now();

  /** Chiede un frame; con showUi forza l'aggiornamento immediato di HUD e scheda. */
  function requestRender(showUi = false): void {
    if (showUi) forceUi = true;
    renderRequested = true;
    if (!started || inFrame || rafId !== 0) return;
    if (idle) {
      idle = false;
      last = performance.now();
    }
    rafId = requestAnimationFrame(frame);
  }

  // Orologio e worker effemeridi partono subito, in parallelo alle texture:
  // il primo frame arriva già calcolato dal worker senza bloccare il main thread.
  const clock = new SimClock(new Date());
  if (params.get('t')) {
    const d = new Date(params.get('t')!);
    if (!Number.isNaN(d.getTime())) clock.seek(d);
  }
  clock.setRate(startRate);
  if (params.get('paused') === '1') clock.pause();
  const ephemeris = new EphemerisClient(() => requestRender(clock.isPaused()));
  window.addEventListener('pagehide', () => ephemeris.dispose(), { once: true });
  const primeEphemeris = ephemeris.prime(clock.now());

  // --- texture: segnaposto subito, poi upload progressivo (1 per frame) ---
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
        fallbackColor: fallback.color ?? PREVIEW_TEXTURE_COLORS[file] ?? '#8b8b8b',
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

  const requests = [...files.values()];
  const textures = createPlaceholderTextureSet(requests);
  const textureRank = new Map<string, number>();
  const prioritize = (file: string | undefined) => {
    if (file && !textureRank.has(file)) textureRank.set(file, textureRank.size);
  };
  if (focus === 'earth') {
    prioritize('2k_earth_daymap.jpg');
    prioritize('2k_earth_nightmap.jpg');
    prioritize('2k_earth_clouds.jpg');
    prioritize('2k_earth_specular_map.jpg');
  } else {
    const focusBody = BODY_BY_ID.get(focus);
    prioritize(focusBody?.texture);
    prioritize(focusBody?.ring?.texture);
  }
  prioritize('2k_sun.jpg');
  prioritize('2k_moon.jpg');
  for (const b of BODIES) {
    prioritize(b.texture);
    prioritize(b.ring?.texture);
  }
  for (const f of files.keys()) prioritize(f);

  const pendingTextures: { file: string; tex: THREE.Texture }[] = [];
  const rankOf = (file: string) => textureRank.get(file) ?? Number.MAX_SAFE_INTEGER;
  loadTextures(
    import.meta.env.BASE_URL,
    requests,
    (done, total) => {
      loadingEl.textContent = `Caricamento texture ${done}/${total}…`;
    },
    (file, tex) => {
      const rank = rankOf(file);
      let idx = pendingTextures.length;
      while (idx > 0 && rankOf(pendingTextures[idx - 1].file) > rank) idx--;
      pendingTextures.splice(idx, 0, { file, tex });
      requestRender();
    },
  ).catch((err) => console.error('Caricamento texture fallito', err));
  await primeEphemeris;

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
    requestRender(true);
  };
  resize();
  window.addEventListener('resize', resize);

  // --- sistema ---
  const system = new SolarSystem(textures, {
    mode,
    orbits,
    nightLights: nightOn,
    clouds,
    moonLight: moonOn,
    satellites: satellitesOn,
    comets: cometsOn,
    minorBelts: minorBeltsOn,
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
    satellites: satellitesOn,
    comets: cometsOn,
    minorBelts: minorBeltsOn,
  };

  let ui!: Ui;

  const controller = new CameraController(camera, canvas, system, {
    onFreeFlyChange: (on) => {
      ui.setFreeFly(on);
      scheduleUrl();
      requestRender(true);
    },
    onActivity: () => requestRender(),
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
      if (!system.satellitesOn) p.set('sats', '0');
      if (!system.cometsOn) p.set('comets', '0');
      if (!system.minorBeltsOn) p.set('belts', '0');
      if (controller.freeFly) p.set('fly', '1');
      history.replaceState(null, '', `?${p.toString()}`);
    }, 350);
  }

  const callbacks = {
    onFocus(id: string) {
      controller.focus(id);
      ui.setFocus(id);
      scheduleUrl();
      requestRender(true);
    },
    onSeek(date: Date) {
      clock.seek(date);
      if (clock.isPaused()) clock.play();
      ui.setPaused(false);
      scheduleUrl();
      requestRender(true);
    },
    onScrub(date: Date) {
      clock.seek(date);
      if (!clock.isPaused()) clock.pause();
      ui.setPaused(true);
      scheduleUrl();
      requestRender(true);
    },
    onPlayPause() {
      clock.toggle();
      ui.setPaused(clock.isPaused());
      scheduleUrl();
      requestRender(true);
    },
    onNow() {
      clock.seek(new Date());
      scheduleUrl();
      requestRender(true);
    },
    onRate(rate: number) {
      clock.setRate(rate);
      ui.setRate(clock.getRate());
      scheduleUrl();
      requestRender(true);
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
        case 'satellites':
          system.setToggles({ satellitesOn: on });
          break;
        case 'comets':
          system.setToggles({ cometsOn: on });
          break;
        case 'minorBelts':
          system.setToggles({ minorBeltsOn: on });
          break;
      }
      scheduleUrl();
      requestRender(true);
    },
    onResetView() {
      controller.resetView();
      ui.setFocus('sun');
      scheduleUrl();
      requestRender(true);
    },
    onFreeFly(on: boolean) {
      controller.setFreeFly(on);
      scheduleUrl();
      requestRender(true);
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
      requestRender(true);
    },
    onTimelineEvent(event: TimelineEvent) {
      clock.seek(event.date);
      clock.pause();
      ui.setPaused(true);
      const target = isKnownTarget(event.focusId) ? event.focusId : 'earth';
      if (target.startsWith('comet-')) {
        system.setToggles({ cometsOn: true });
        ui.setToggleChecked('comets', true);
      }
      controller.focus(target);
      ui.setFocus(target);
      scheduleUrl();
      requestRender(true);
    },
  };

  ui = new Ui(callbacks, uiState);
  ui.setDate(clock.now());
  controller.setClickFocus((id) => callbacks.onFocus(id));

  if (requestedFocus && isKnownTarget(requestedFocus)) {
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
    const targetNode = ev.target as HTMLElement | null;
    const tag = targetNode?.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'SELECT' ||
      tag === 'TEXTAREA' ||
      targetNode?.isContentEditable
    ) {
      return;
    }
    // Spazio su un controllo attivabile deve premere quel controllo, non il play globale.
    if (ev.code === 'Space' && targetNode?.closest('button, a, summary, [role="button"]')) return;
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
        requestRender(true);
        break;
      }
      case 'Slash':
        if (ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey) break;
        ev.preventDefault();
        ui.focusSearch();
        break;
      default:
        break;
    }
  });

  // --- dati per HUD/scheda ---
  const updateInfo = (date: Date) => {
    const id = controller.focusId;
    const node = system.getNode(id);
    const earthHelio = system.getNode('earth').helioEqjAU;

    if (node.satDef) {
      const sat = node.satDef;
      const st = node.satState;
      const ok = st?.ok === true;
      const rows: InfoRow[] = [];
      const alt = ok ? st!.altitudeKm : null;
      if (alt !== null) rows.push({ label: t('infoAltitude'), value: `${fmtInt.format(alt)} km` });
      const periodMin = ok ? st!.periodMin : satellitePeriodMin(sat);
      if (periodMin > 0) {
        const value =
          periodMin >= 120
            ? `${fmtNum.format(periodMin / 60)} h (${fmtNum.format(periodMin)} min)`
            : `${fmtNum.format(periodMin)} min`;
        rows.push({ label: t('infoPeriod'), value });
      }
      if (ok && st!.speedKmS > 0) {
        rows.push({ label: t('infoSpeed'), value: `${fmtNum.format(st!.speedKmS)} km/s` });
      }
      const earthDistAU = len3(sub3(node.helioEqjAU, earthHelio));
      rows.push({
        label: t('infoEarthDistance'),
        value: `${fmtInt.format(earthDistAU * AU_KM)} km`,
      });
      if (ok) {
        rows.push({
          label: t('infoPropagation'),
          value: st!.mode === 'sgp4' ? t('propSgp4') : t('propKepler'),
        });
        rows.push({
          label: t('infoEpoch'),
          value: `${st!.epoch.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
        });
      }
      ui.updateInfo({
        name: sat.name,
        description: sat.description,
        approximate: sat.approximate,
        rows,
      });
      return;
    }

    if (node.cometDef) {
      const comet = node.cometDef;
      const p = cometHelioEqjAU(comet, date);
      const sunAU = len3(p);
      const earthAU = len3(sub3(p, earthHelio));
      const period = cometPeriodDays(comet);
      const rows: InfoRow[] = [
        {
          label: t('hudSunDistance'),
          value: `${fmtNum.format(sunAU)} UA · ${fmtInt.format(sunAU * AU_KM)} km`,
        },
        {
          label: t('infoEarthDistance'),
          value:
            earthAU < 0.01
              ? `${fmtInt.format(earthAU * AU_KM)} km`
              : `${fmtNum.format(earthAU)} UA`,
        },
        { label: t('infoEccentricity'), value: fmtNum.format(comet.e) },
      ];
      if (period > 0) {
        rows.push({
          label: t('infoPeriod'),
          value:
            period >= 365
              ? `${fmtNum.format(period / 365.25)} anni (${fmtNum.format(period)} g)`
              : `${fmtNum.format(period)} g`,
        });
      } else {
        rows.push({ label: t('infoPeriod'), value: t('infoNotPeriodic') });
      }
      const next = nextPerihelionDate(comet, date);
      if (next) {
        rows.push({ label: t('infoNextPerihelion'), value: next.toISOString().slice(0, 10) });
      }
      ui.updateInfo({
        name: comet.name,
        description: comet.description,
        approximate: comet.approximate,
        rows,
      });
      return;
    }

    const def = getBody(id);
    const helio = node.helioEqjAU;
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
    for (const node of system.nodes.values()) {
      const def = node.def;
      if (!node.group.visible) continue;
      if (def.kind === 'moon' || def.kind === 'satellite') {
        if (focusId !== def.parent && focusId !== def.id) continue;
      }
      if ((def.kind === 'asteroid' || def.kind === 'kuiper') && focusId !== def.id) continue;
      out.push({ id: def.id, name: def.name, pos: node.renderPos, kind: def.kind });
    }
    return out;
  };

  // --- loop on-demand ---
  let lastHud = 0;
  let lastInfo = 0;
  let firstFrame = true;

  function frame(now: number): void {
    rafId = 0;
    inFrame = true;
    renderRequested = false;
    const dt = Math.max(0, Math.min(now - last, 100));
    last = now;

    clock.tick(dt);
    const date = clock.now();
    const frameData = ephemeris.sample(date);
    system.update(date, dt, frameData, camera, window.innerHeight);
    const cameraActive = controller.update(dt);
    system.applyViewOrigin(controller.getOrigin(), camera, window.innerHeight, canvas.height);

    // Se il loop sta per fermarsi aggiorna comunque l'HUD con la camera finale
    // (evita distanza cam stale dopo un drag breve in pausa).
    const willContinue =
      !clock.isPaused() ||
      cameraActive ||
      controller.isAnimating() ||
      system.hasPendingWork() ||
      renderRequested;
    if (forceUi || !willContinue || now - lastHud >= 100) {
      lastHud = now;
      ui.setDate(date);
      const node = system.getNode(controller.focusId);
      ui.updateHud({
        date,
        rate: clock.getRate(),
        paused: clock.isPaused(),
        focusName: node.def.name,
        realScale: system.mode === 'real',
        camDist: camera.position.distanceTo(node.renderPos),
      });
    }
    if (forceUi || now - lastInfo >= 400) {
      lastInfo = now;
      updateInfo(date);
    }
    forceUi = false;

    if (showLabels) {
      ui.updateLabels(itemsForLabels(), camera, window.innerWidth, window.innerHeight);
    }

    if (!firstFrame && pendingTextures.length > 0) {
      const item = pendingTextures.shift()!;
      textures.setImage(item.file, item.tex);
    }
    renderer.render(system.scene, camera);

    if (firstFrame) {
      firstFrame = false;
      loadingEl.classList.add('hidden');
      window.setTimeout(() => loadingEl.remove(), 600);
    }

    inFrame = false;
    const active =
      !clock.isPaused() || cameraActive || controller.isAnimating() || system.hasPendingWork();
    if (active || renderRequested || pendingTextures.length > 0) {
      rafId = requestAnimationFrame(frame);
    } else {
      idle = true;
    }
  }

  started = true;
  requestRender(true);
}

main().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading');
  if (el) el.textContent = `Errore: ${err instanceof Error ? err.message : String(err)}`;
});
