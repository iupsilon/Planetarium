// Smoke test browser end-to-end senza dipendenze: avvia Vite e Chromium
// headless, pilota la pagina via Chrome DevTools Protocol (WebSocket nativo).
// Uso: npm run test:e2e

import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = process.env.CHROMIUM || 'chromium';

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 20000, label = 'condizione') {
  const t0 = Date.now();
  let lastErr;
  while (Date.now() - t0 < timeout) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await sleep(100);
  }
  throw new Error(`Timeout ${label}${lastErr ? `: ${lastErr.message}` : ''}`);
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    const listeners = [];
    let seq = 0;
    ws.addEventListener('open', () => resolve(api));
    ws.addEventListener('error', reject);
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (!p) return;
        if (msg.error) p.reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else p.resolve(msg.result);
      } else {
        for (const l of listeners) l(msg);
      }
    });
    const api = {
      send(method, params = {}) {
        const id = ++seq;
        ws.send(JSON.stringify({ id, method, params }));
        return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
      },
      on(fn) {
        listeners.push(fn);
      },
      close() {
        ws.close();
      },
    };
  });
}

async function main() {
  const errors = [];
  const profile = await mkdtemp(join(tmpdir(), 'planetarium-e2e-'));
  const PORT = await freePort();
  const APP_URL = `http://127.0.0.1:${PORT}/`;
  let viteErr = '';
  const vite = spawn(
    join(ROOT, 'node_modules/.bin/vite'),
    ['--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  vite.stderr.setEncoding('utf8');
  vite.stderr.on('data', (chunk) => {
    if (viteErr.length < 2000) viteErr += chunk;
  });
  let chrome;
  let cdp;
  try {
    try {
      await waitFor(async () => (await fetch(APP_URL)).ok, 15000, 'server Vite');
    } catch (e) {
      throw new Error(`${e.message}${viteErr ? ` — ${viteErr.trim()}` : ''}`);
    }

    chrome = spawn(
      CHROME,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        '--enable-unsafe-swiftshader',
        '--use-angle=swiftshader',
        APP_URL,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    let devtoolsUrl = '';
    chrome.stderr.setEncoding('utf8');
    chrome.stderr.on('data', (chunk) => {
      const m = chunk.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) devtoolsUrl = m[1];
    });
    await waitFor(() => devtoolsUrl, 15000, 'DevTools');
    const port = new URL(devtoolsUrl).port;
    const targets = await waitFor(async () => {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      return list.find((t) => t.type === 'page' && t.url.startsWith(APP_URL))
        ? list
        : null;
    }, 15000, 'target pagina');
    const target = targets.find(
      (t) => t.type === 'page' && t.url.startsWith(APP_URL),
    );
    cdp = await connect(target.webSocketDebuggerUrl);

    const consoleErrors = [];
    cdp.on((msg) => {
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails.text || 'exception');
      }
      if (
        msg.method === 'Runtime.consoleAPICalled' &&
        msg.params.type === 'error'
      ) {
        consoleErrors.push(
          msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '),
        );
      }
    });
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');

    const evalJs = async (expression, awaitPromise = false) => {
      const res = await cdp.send('Runtime.evaluate', {
        expression,
        awaitPromise,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(
          res.exceptionDetails.exception?.description ||
            res.exceptionDetails.text,
        );
      }
      return res.result.value;
    };

    const waitLoaded = () =>
      waitFor(
        () =>
          evalJs(
            "!!document.querySelector('#scene') && (document.getElementById('loading') === null || document.getElementById('loading').classList.contains('hidden'))",
          ),
        30000,
        'primo frame',
      );

    await waitLoaded();
    const loaded = await evalJs(`(() => {
      const c = document.getElementById('scene');
      return {
        canvas: [c.width, c.height],
        hud: document.getElementById('hud').innerText,
        panel: !!document.getElementById('panel'),
        timeline: !!document.getElementById('timeline'),
      };
    })()`);
    if (loaded.canvas[0] <= 0 || loaded.canvas[1] <= 0) {
      throw new Error('Canvas non inizializzato');
    }
    if (!loaded.hud.includes('Sole') || !loaded.panel || !loaded.timeline) {
      throw new Error('UI principale mancante');
    }
    const localeDefault = await evalJs(`(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      select: document.getElementById('lang-select')?.value,
      title: document.title,
    }))()`);
    if (
      localeDefault.lang !== 'it' ||
      localeDefault.dir !== 'ltr' ||
      localeDefault.select !== 'it' ||
      !localeDefault.title.includes('Sistema Solare')
    ) {
      throw new Error(`Italiano non predefinito: ${JSON.stringify(localeDefault)}`);
    }

    // Ricerca + focus corpo
    await evalJs(`(() => {
      const s = document.querySelector('.body-search');
      s.value = 'terra';
      s.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.body-item[data-id="earth"]').click();
    })()`);
    await waitFor(
      () => evalJs("document.getElementById('hud-focus').textContent.includes('Terra')"),
      10000,
      'focus Terra',
    );

    // Volo libero: F, drag look, drag destro pan, tuning
    await evalJs(`(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    })()`);
    await waitFor(
      () => evalJs("document.body.classList.contains('freefly')"),
      5000,
      'volo libero',
    );
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: 500,
      y: 400,
      button: 'left',
      clickCount: 1,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 560,
      y: 430,
      button: 'left',
      buttons: 1,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: 560,
      y: 430,
      button: 'left',
      clickCount: 1,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: 500,
      y: 400,
      button: 'right',
      clickCount: 1,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 530,
      y: 390,
      button: 'right',
      buttons: 2,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: 530,
      y: 390,
      button: 'right',
      clickCount: 1,
    });
    const tuned = await evalJs(`(() => {
      const r = document.querySelector('.tuning input[type="range"]');
      if (r.value !== '1') throw new Error('Sensibilità default errata: ' + r.value);
      r.value = '1.7';
      r.dispatchEvent(new Event('input', { bubbles: true }));
      return localStorage.getItem('planetarium.lookSensitivity');
    })()`);
    if (tuned !== '1.7') throw new Error(`Tuning non salvato: ${tuned}`);
    await evalJs(`(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
    })()`);
    await waitFor(
      () => evalJs("!document.body.classList.contains('freefly')"),
      5000,
      'uscita volo libero',
    );
    // Il browser consuma Esc per sbloccare il pointer lock: il solo
    // pointerlockchange deve uscire dal volo libero.
    await evalJs(`(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    })()`);
    await waitFor(
      () => evalJs("document.body.classList.contains('freefly')"),
      5000,
      'rientro volo libero',
    );
    await evalJs("document.dispatchEvent(new Event('pointerlockchange'))");
    await waitFor(
      () => evalJs("!document.body.classList.contains('freefly')"),
      5000,
      'uscita volo libero da pointerlockchange',
    );

    // Satelliti: focus ISS (modello procedurale, non sfera)
    await evalJs(`(() => {
      const s = document.querySelector('.body-search');
      s.value = 'iss';
      s.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.body-item[data-id="sat-iss"]').click();
    })()`);
    await waitFor(
      () => evalJs("document.getElementById('hud-focus').textContent.includes('ISS')"),
      10000,
      'focus ISS',
    );
    const satInfo = await evalJs("document.getElementById('panel').innerText.includes('SGP4') || document.getElementById('panel').innerText.includes('TLE')");
    if (!satInfo) throw new Error('Scheda satellite ISS non aggiornata');

    // Pannellino dati orbitali: chiuso con 2 valori, aperto con tutte le metriche
    const dataPanel = await evalJs(`(() => {
      const p = document.getElementById('data-panel');
      const name = p.querySelector('.dp-name')?.textContent || '';
      const summaryRows = p.querySelectorAll('.dp-summary .dp-row').length;
      p.querySelector('#data-panel-toggle').click();
      const open = p.classList.contains('open');
      const expanded = p.querySelector('#data-panel-toggle').getAttribute('aria-expanded');
      const labels = [...p.querySelectorAll('.dp-metrics .dp-label')].map((e) => e.textContent);
      const values = [...p.querySelectorAll('.dp-metrics .dp-value')].map((e) => e.textContent);
      return { name, summaryRows, open, expanded, labels, values };
    })()`);
    if (
      !dataPanel.name.includes('ISS') ||
      dataPanel.summaryRows !== 2 ||
      !dataPanel.open ||
      dataPanel.expanded !== 'true' ||
      !dataPanel.labels.includes('Quota') ||
      !dataPanel.labels.includes('Velocità orbitale') ||
      !dataPanel.values.some((v) => v.includes('km'))
    ) {
      throw new Error(`Pannellino dati non valido: ${JSON.stringify(dataPanel)}`);
    }

    // Mobile: pannello collassato + toggle
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await waitFor(
      () =>
        evalJs(
          "getComputedStyle(document.getElementById('panel')).opacity === '0'",
        ),
      5000,
      'collassamento pannello mobile',
    );
    const mobileBefore = await evalJs(`(() => {
      const p = getComputedStyle(document.getElementById('panel'));
      const b = getComputedStyle(document.getElementById('panel-toggle'));
      return { opacity: p.opacity, toggle: b.display };
    })()`);
    if (mobileBefore.toggle === 'none' || mobileBefore.opacity !== '0') {
      throw new Error(`Pannello mobile non collassato: ${JSON.stringify(mobileBefore)}`);
    }
    await evalJs("document.getElementById('panel-toggle').click()");
    await waitFor(
      () =>
        evalJs(
          "getComputedStyle(document.getElementById('panel')).opacity === '1'",
        ),
      5000,
      'apertura pannello mobile',
    );
    const mobileAfter = await evalJs(`(() => ({
      open: document.body.classList.contains('mobile-panel-open'),
      opacity: getComputedStyle(document.getElementById('panel')).opacity,
    }))()`);
    if (!mobileAfter.open || mobileAfter.opacity !== '1') {
      throw new Error(`Pannello mobile non aperto: ${JSON.stringify(mobileAfter)}`);
    }
    const mobileLayout = await evalJs(`(() => {
      const r = (id) => {
        const b = document.getElementById(id).getBoundingClientRect();
        return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, w: b.width, h: b.height };
      };
      const toggle = r('panel-toggle');
      const data = r('data-panel');
      const overlap = !(
        toggle.right <= data.x ||
        data.right <= toggle.x ||
        toggle.bottom <= data.y ||
        data.bottom <= toggle.y
      );
      const vw = window.innerWidth;
      const outOfView = [toggle, data].some((b) => b.x < 0 || b.right > vw);
      return { toggle, data, overlap, outOfView };
    })()`);
    if (mobileLayout.overlap || mobileLayout.outOfView) {
      throw new Error(`Layout mobile sovrapposto: ${JSON.stringify(mobileLayout)}`);
    }
    await cdp.send('Emulation.clearDeviceMetricsOverride');

    // Offline texture: reload con risorse /textures bloccate, fallback procedurale
    await cdp.send('Network.setBlockedURLs', { urls: ['*/textures/2k_*'] });
    await cdp.send('Page.navigate', { url: `${APP_URL}?offline=1` });
    await waitFor(
      () =>
        evalJs(
          "location.search.includes('offline=1') && document.readyState === 'complete'",
        ),
      15000,
      'navigazione offline',
    );
    await waitLoaded();
    await cdp.send('Network.setBlockedURLs', { urls: [] });

    // Lingua: ?lang=en, cambio dal selettore a arabo (RTL + persistenza),
    // ricarica senza query e priorità di ?lang= su localStorage.
    const nav = async (url, label) => {
      await evalJs('window.__e2eOld = true');
      await cdp.send('Page.navigate', { url });
      await waitFor(
        () =>
          evalJs(
            "window.__e2eOld !== true && document.readyState === 'complete' && !!document.getElementById('lang-select')",
          ),
        20000,
        label,
      );
      await waitLoaded();
    };
    const readLocale = () =>
      evalJs(`(() => {
        const panel = document.getElementById('panel')?.getBoundingClientRect();
        const data = document.getElementById('data-panel')?.getBoundingClientRect();
        return {
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          select: document.getElementById('lang-select')?.value,
          title: document.title,
          hud: document.getElementById('hud')?.innerText || '',
          stored: localStorage.getItem('planetarium.locale'),
          url: location.search,
          panelLeft: panel?.left ?? 0,
          dataLeft: data?.left ?? 0,
          width: window.innerWidth,
        };
      })()`);

    await nav(`${APP_URL}?lang=en`, 'navigazione ?lang=en');
    const enLocale = await readLocale();
    if (
      enLocale.lang !== 'en' ||
      enLocale.dir !== 'ltr' ||
      enLocale.select !== 'en' ||
      !enLocale.title.includes('3D Solar System') ||
      !enLocale.hud.includes('Sun')
    ) {
      throw new Error(`Locale inglese non applicato: ${JSON.stringify(enLocale)}`);
    }

    await evalJs(`(() => {
      window.__e2eOld = true;
      const s = document.getElementById('lang-select');
      s.value = 'ar';
      s.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await waitFor(
      () =>
        evalJs(
          "window.__e2eOld !== true && location.search.includes('lang=ar') && document.documentElement.lang === 'ar' && document.readyState === 'complete'",
        ),
      20000,
      'cambio lingua arabo',
    );
    await waitLoaded();
    const arLocale = await readLocale();
    if (
      arLocale.lang !== 'ar' ||
      arLocale.dir !== 'rtl' ||
      arLocale.select !== 'ar' ||
      arLocale.stored !== 'ar' ||
      !arLocale.url.includes('lang=ar') ||
      arLocale.title === enLocale.title ||
      !arLocale.hud.includes('الشمس') ||
      !(arLocale.panelLeft > arLocale.width / 2) ||
      !(arLocale.dataLeft < arLocale.width / 2)
    ) {
      throw new Error(`Arabo RTL non applicato: ${JSON.stringify(arLocale)}`);
    }

    await nav(APP_URL, 'ricarica con locale da localStorage');
    const persisted = await readLocale();
    if (
      persisted.lang !== 'ar' ||
      persisted.dir !== 'rtl' ||
      persisted.select !== 'ar' ||
      persisted.stored !== 'ar'
    ) {
      throw new Error(`Locale non persistito: ${JSON.stringify(persisted)}`);
    }

    await nav(`${APP_URL}?lang=en`, 'priorità ?lang su localStorage');
    const override = await readLocale();
    if (
      override.lang !== 'en' ||
      override.dir !== 'ltr' ||
      override.select !== 'en' ||
      override.stored !== 'ar'
    ) {
      throw new Error(`?lang non prioritario: ${JSON.stringify(override)}`);
    }

    if (errors.length > 0 || consoleErrors.length > 0) {
      throw new Error(
        `Errori runtime: ${JSON.stringify({ errors, consoleErrors })}`,
      );
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          canvas: loaded.canvas,
          focus: 'Terra + ISS',
          freeFly: 'look+pan+tuning ok',
          dataPanel: dataPanel.labels,
          mobile: { before: mobileBefore, after: mobileAfter, layout: mobileLayout },
          locales: { en: 'ok', ar: 'RTL + persistenza ok', priority: 'ok' },
          offline: 'fallback ok',
          runtimeErrors: 0,
        },
        null,
        2,
      ),
    );
  } finally {
    cdp?.close();
    chrome?.kill('SIGTERM');
    vite.kill('SIGTERM');
    await sleep(150);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
