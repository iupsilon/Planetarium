// Interfaccia DOM: pannello sinistro (lista corpi + opzioni + scheda),
// HUD in alto, timeline in basso (data/ora UTC, play, time-lapse), etichette 3D.

import * as THREE from 'three';
import { BODIES, getBody, type BodyDef } from '../core/bodies';
import { COMETS } from '../core/comets';
import type { EclipseKind } from '../core/eclipses';
import type { TimelineEvent } from '../core/events';
import type { QualityMode } from '../core/quality';
import { SATELLITES } from '../core/satellites';
import {
  bodyName,
  formatInt,
  formatValue,
  getLocale,
  LOCALES,
  t,
  type LocaleCode,
  type StringKey,
} from '../i18n';
import { fmtDistance, fmtDistanceAU, fmtPeriod, fmtPeriodYearsDays, fmtRotation } from '../format';
import { HudView, type HudData } from './hud';
import { TimelineView } from './timeline';
import { DataPanel, type DataPanelData } from './dataPanel';
export { sliderToRate, rateToSlider } from './timeline';
export type { HudData } from './hud';
export type { DataPanelData, DataMetric } from './dataPanel';

export type ToggleKey =
  | 'orbits'
  | 'labels'
  | 'realScale'
  | 'clouds'
  | 'nightLights'
  | 'moonLight'
  | 'satellites'
  | 'comets'
  | 'minorBelts'
  | 'freeFly';

export interface UiCallbacks {
  onFocus(id: string): void;
  onSeek(date: Date): void;
  onScrub(date: Date): void;
  onPlayPause(): void;
  onNow(): void;
  onRate(rate: number): void;
  onToggle(key: ToggleKey, on: boolean): void;
  onResetView(): void;
  onFreeFly(on: boolean): void;
  onEclipse(kind: EclipseKind): void;
  onTimelineEvent(event: TimelineEvent): void;
  onLookSensitivity(v: number): void;
  onZoomSensitivity(v: number): void;
  onQuality(mode: QualityMode): void;
  onLocale(code: LocaleCode): void;
}

export interface UiState {
  focusedId: string;
  paused: boolean;
  rate: number;
  realScale: boolean;
  freeFly: boolean;
  orbits: boolean;
  labels: boolean;
  clouds: boolean;
  nightLights: boolean;
  moonLight: boolean;
  satellites: boolean;
  comets: boolean;
  minorBelts: boolean;
  lookSensitivity: number;
  zoomSensitivity: number;
  quality: QualityMode;
}

export interface InfoRow {
  label: string;
  value: string;
}

export interface InfoData {
  id?: string;
  name: string;
  description: string;
  approximate?: boolean;
  /** righe generiche (satelliti/comete) */
  rows?: InfoRow[];
  /** campi dei corpi naturali */
  radiusKm?: number;
  sunDistAU?: number;
  earthDistAU?: number | null;
  periodDays?: number;
  rotationHours?: number | null;
  obliquityDeg?: number;
}

export interface LabelItem {
  id: string;
  name: string;
  pos: THREE.Vector3;
  kind: string;
}

const normalizeText = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const ORBIT_DOT: Record<string, string> = {
  sun: '#ffcc66',
  mercury: '#9ca3af',
  venus: '#e2c58a',
  earth: '#4da3ff',
  mars: '#e27a55',
  jupiter: '#e0b17c',
  saturn: '#e6d08f',
  uranus: '#7fd9e6',
  neptune: '#5c8dff',
  pluto: '#b79bd6',
  ceres: '#9fb3a1',
  eris: '#a69bcf',
  makemake: '#d69eb0',
  haumea: '#9bc4c9',
  vesta: '#b9aa96',
  pallas: '#9fa6ad',
  hygiea: '#8f969c',
  juno: '#b0a79a',
  eros: '#a8957e',
  psyche: '#a6a2a0',
  ida: '#91867a',
  bennu: '#77706a',
  arrokoth: '#a9b4c2',
  quaoar: '#b8b1a8',
  orcus: '#9fa8b5',
  apophis: '#8f877c',
  itokawa: '#8f8b84',
  ryugu: '#77736e',
  mathilde: '#7f7872',
  eunomia: '#98958d',
  sedna: '#9da9b8',
  gonggong: '#a98b82',
  salacia: '#9aa8b7',
  varuna: '#8f9fb1',
};

interface PanelBody {
  id: string;
  name: string;
  approximate?: boolean;
  color?: string;
}

interface PanelGroup {
  key: string;
  title?: string;
  wrapper: HTMLElement;
  header?: HTMLButtonElement;
  countEl?: HTMLSpanElement;
  itemsEl: HTMLElement;
  buttons: HTMLButtonElement[];
  expanded: boolean;
}

interface LabelView {
  el: HTMLDivElement;
  x: string;
  y: string;
  visible: boolean;
}

export class Ui {
  private bodyButtons = new Map<string, HTMLButtonElement>();
  private bodyGroups = new Map<string, PanelGroup>();
  private groupViews: PanelGroup[] = [];
  private searchText = new Map<string, string>();
  private searching = false;
  private bodyListEl!: HTMLElement;
  private searchInput!: HTMLInputElement;
  private searchWrap!: HTMLElement;
  private emptyEl!: HTMLElement;
  private focusId = 'sun';
  private labelEls = new Map<string, LabelView>();
  private labelSeen = new Set<string>();
  private hudEl: HTMLElement;
  private lastInfoHtml = '';
  private panelEl: HTMLElement;
  private panelToggleEl: HTMLButtonElement | null = null;
  private timelineEl: HTMLElement;
  private timeline!: TimelineView;
  private dataPanel!: DataPanel;
  private hud!: HudView;
  private labelsEl: HTMLElement;
  private infoEl!: HTMLElement;
  private toggleInputs = new Map<ToggleKey, HTMLInputElement>();
  private qualitySelect: HTMLSelectElement | null = null;

  constructor(
    private cb: UiCallbacks,
    state: UiState,
  ) {
    this.hudEl = document.getElementById('hud')!;
    this.panelEl = document.getElementById('panel')!;
    this.timelineEl = document.getElementById('timeline')!;
    this.labelsEl = document.getElementById('labels')!;
    this.hud = new HudView(this.hudEl);
    this.dataPanel = new DataPanel();
    this.buildPanel(state);
    this.buildPanelToggle();
    this.timeline = new TimelineView(this.timelineEl, this.cb, state);
    this.syncPanelClearance();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.syncPanelClearance());
      ro.observe(this.timelineEl);
      ro.observe(this.hudEl);
    }
    window.addEventListener('resize', () => {
      this.syncPanelClearance();
      this.syncMobilePanelState();
    });
    this.setFocus(state.focusedId);
    this.setPaused(state.paused);
    this.setRate(state.rate);
    this.setFreeFly(state.freeFly);
    this.setQualityMode(state.quality);
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Tab') {
        this.trapMobileFocus(ev);
        return;
      }
      if (ev.defaultPrevented || ev.key !== 'Escape') return;
      if (!document.body.classList.contains('mobile-panel-open')) return;
      this.setMobilePanel(false);
    });
  }

  /** Spazio inferiore del pannello = altezza reale della timeline e dell'HUD. */
  private syncPanelClearance(): void {
    const rect = this.timelineEl.getBoundingClientRect();
    const clearance = Math.max(96, Math.round(window.innerHeight - rect.top + 12));
    document.documentElement.style.setProperty('--tl-clearance', `${clearance}px`);
    const hudRect = this.hudEl.getBoundingClientRect();
    document.documentElement.style.setProperty('--hud-clearance', `${Math.round(hudRect.bottom + 8)}px`);
  }

  private buildPanelToggle(): void {
    const backdrop = document.createElement('button');
    backdrop.type = 'button';
    backdrop.id = 'panel-backdrop';
    backdrop.className = 'panel-backdrop';
    backdrop.tabIndex = -1;
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.setAttribute('aria-label', t('panelToggle'));
    backdrop.addEventListener('click', () => this.setMobilePanel(false));
    document.getElementById('app')?.appendChild(backdrop);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'panel-toggle';
    btn.className = 'mobile-only';
    btn.textContent = t('panelToggle');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'panel');
    btn.addEventListener('click', () => {
      const open = !document.body.classList.contains('mobile-panel-open');
      this.setMobilePanel(open);
    });
    document.getElementById('app')?.appendChild(btn);
    this.panelToggleEl = btn;
    this.syncMobilePanelState();
  }

  private isMobileLayout(): boolean {
    return typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 700px)').matches
      : window.innerWidth <= 700;
  }

  private setMobileBackgroundInert(inert: boolean): void {
    for (const id of ['timeline', 'data-panel', 'labels']) {
      const el = document.getElementById(id);
      if (el) el.inert = inert;
    }
  }

  private mobileFocusables(): HTMLElement[] {
    const nodes = this.panelEl.querySelectorAll<HTMLElement>(
      'button, select, input, a[href], [tabindex]:not([tabindex="-1"])',
    );
    return [...nodes].filter(
      (el) =>
        !el.hasAttribute('disabled') &&
        el.tabIndex >= 0 &&
        el.getClientRects().length > 0 &&
        !el.closest('[hidden]'),
    );
  }

  private trapMobileFocus(ev: KeyboardEvent): void {
    if (!this.isMobileLayout() || !document.body.classList.contains('mobile-panel-open')) return;
    const focusables = this.mobileFocusables();
    if (focusables.length === 0) {
      ev.preventDefault();
      this.panelEl.focus({ preventScroll: true });
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!active || !this.panelEl.contains(active) || active === this.panelEl) {
      ev.preventDefault();
      (ev.shiftKey ? last : first).focus();
    } else if (ev.shiftKey && active === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && active === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  private setMobilePanel(open: boolean): void {
    const mobile = this.isMobileLayout();
    const wasOpen = document.body.classList.contains('mobile-panel-open');
    if (mobile && open) this.syncPanelClearance();
    const actual = mobile && open;
    document.body.classList.toggle('mobile-panel-open', actual);
    this.panelToggleEl?.setAttribute('aria-expanded', actual ? 'true' : 'false');
    if (mobile) {
      this.panelEl.setAttribute('role', 'dialog');
      this.panelEl.setAttribute('aria-label', t('panelBodies'));
      if (actual) this.panelEl.setAttribute('aria-modal', 'true');
      else this.panelEl.removeAttribute('aria-modal');
      this.panelEl.setAttribute('aria-hidden', actual ? 'false' : 'true');
      this.panelEl.inert = !actual;
      if (this.panelToggleEl) this.panelToggleEl.inert = actual;
      this.setMobileBackgroundInert(actual);
      if (actual) {
        this.panelEl.focus({ preventScroll: true });
      } else if (wasOpen) {
        this.panelToggleEl?.focus({ preventScroll: true });
      }
    } else {
      this.panelEl.removeAttribute('role');
      this.panelEl.removeAttribute('aria-modal');
      this.panelEl.removeAttribute('aria-label');
      this.panelEl.removeAttribute('aria-hidden');
      this.panelEl.inert = false;
      if (this.panelToggleEl) this.panelToggleEl.inert = false;
      this.setMobileBackgroundInert(false);
    }
  }

  private syncMobilePanelState(): void {
    this.setMobilePanel(document.body.classList.contains('mobile-panel-open'));
  }

  private makeBodyButton(def: PanelBody): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = 'body-item';
    btn.dataset.id = def.id;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = def.color ?? ORBIT_DOT[def.id] ?? '#9fb0c8';
    const name = document.createElement('span');
    name.className = 'body-name';
    name.textContent = def.name;
    btn.appendChild(dot);
    btn.appendChild(name);
    if (def.approximate) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = '≈';
      badge.title = t('approxOrbit');
      btn.appendChild(badge);
    }
    btn.addEventListener('click', () => {
      this.setMobilePanel(false);
      this.cb.onFocus(def.id);
    });
    this.bodyButtons.set(def.id, btn);
    return btn;
  }

  private buildPanel(state: UiState): void {
    this.panelEl.innerHTML = '';
    this.panelEl.tabIndex = -1;

    const listTitle = document.createElement('div');
    listTitle.className = 'panel-title';
    listTitle.textContent = t('panelBodies');
    this.panelEl.appendChild(listTitle);

    const langRow = document.createElement('label');
    langRow.className = 'lang-row';
    const langText = document.createElement('span');
    langText.textContent = t('langLabel');
    const langSel = document.createElement('select');
    langSel.id = 'lang-select';
    langSel.className = 'lang-select';
    langSel.setAttribute('aria-label', t('langLabel'));
    for (const loc of LOCALES) {
      const opt = document.createElement('option');
      opt.value = loc.code;
      opt.textContent = loc.nativeName;
      langSel.appendChild(opt);
    }
    const activeLocale = getLocale();
    if ([...langSel.options].some((o) => o.value === activeLocale)) langSel.value = activeLocale;
    langSel.addEventListener('change', () => this.cb.onLocale(langSel.value as LocaleCode));
    langRow.append(langText, langSel);
    this.panelEl.appendChild(langRow);

    const searchWrap = document.createElement('div');
    searchWrap.className = 'body-search-wrap';
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'body-search';
    search.placeholder = t('searchBodies');
    search.setAttribute('aria-label', t('searchBodies'));
    const kbd = document.createElement('span');
    kbd.className = 'search-kbd';
    kbd.textContent = '/';
    kbd.setAttribute('aria-hidden', 'true');
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'search-clear';
    clear.textContent = '×';
    clear.setAttribute('aria-label', t('searchClear'));
    clear.title = t('searchClear');
    searchWrap.appendChild(search);
    searchWrap.appendChild(kbd);
    searchWrap.appendChild(clear);
    this.panelEl.appendChild(searchWrap);
    this.searchWrap = searchWrap;
    this.searchInput = search;

    const list = document.createElement('div');
    list.className = 'body-list';
    this.bodyListEl = list;

    const toPanel = (b: BodyDef): PanelBody => ({
      id: b.id,
      name: bodyName(b.id, b.name),
      approximate: b.approximate,
    });
    const groups: { key: string; title?: string; extra: string; expanded?: boolean; defs: PanelBody[] }[] = [
      { key: 'star', extra: 'sole stella sun star', expanded: true, defs: BODIES.filter((b) => b.kind === 'star').map(toPanel) },
      {
        key: 'planets',
        title: t('groupPlanets'),
        extra: 'pianeti planet',
        expanded: true,
        defs: BODIES.filter((b) => b.kind === 'planet').map(toPanel),
      },
      {
        key: 'dwarfs',
        title: t('groupDwarfs'),
        extra: 'pianeti nani dwarf',
        defs: BODIES.filter((b) => b.kind === 'dwarf').map(toPanel),
      },
      {
        key: 'asteroids',
        title: t('groupAsteroids'),
        extra: 'fascia asteroidi asteroid belt',
        defs: BODIES.filter((b) => b.kind === 'asteroid').map(toPanel),
      },
      {
        key: 'kuiper',
        title: t('groupKuiper'),
        extra: 'fascia di kuiper kuiper belt oggetti transnettuniani',
        defs: BODIES.filter((b) => b.kind === 'kuiper').map(toPanel),
      },
    ];
    const parentIds = [...new Set(BODIES.filter((b) => b.kind === 'moon').map((b) => b.parent!))];
    for (const pid of parentIds) {
      groups.push({
        key: `moons-${pid}`,
        title: `${t('groupMoonsPrefix')} ${bodyName(pid, getBody(pid).name)}`,
        extra: 'lune luna satellite naturali moons',
        defs: BODIES.filter((b) => b.parent === pid).map(toPanel),
      });
    }
    groups.push({
      key: 'satellites',
      title: t('groupSatellites'),
      extra: 'satelliti artificiali satellite tle sgp4',
      defs: SATELLITES.map((s) => ({
        id: s.id,
        name: s.name,
        approximate: s.approximate,
        color: s.color,
      })),
    });
    groups.push({
      key: 'comets',
      title: t('groupComets'),
      extra: 'comete comet',
      defs: COMETS.map((c) => ({
        id: c.id,
        name: c.name,
        approximate: c.approximate,
        color: c.color,
      })),
    });

    for (const g of groups) {
      const wrapper = document.createElement('div');
      wrapper.className = 'body-group';
      wrapper.dataset.group = g.key;
      let header: HTMLButtonElement | undefined;
      let countEl: HTMLSpanElement | undefined;
      if (g.title) {
        header = document.createElement('button');
        header.type = 'button';
        header.className = 'group-head';
        header.setAttribute('aria-expanded', g.expanded ? 'true' : 'false');
        const chev = document.createElement('span');
        chev.className = 'chev';
        chev.textContent = '▸';
        chev.setAttribute('aria-hidden', 'true');
        const title = document.createElement('span');
        title.className = 'group-title';
        title.textContent = g.title;
        countEl = document.createElement('span');
        countEl.className = 'group-count';
        countEl.textContent = String(g.defs.length);
        header.appendChild(chev);
        header.appendChild(title);
        header.appendChild(countEl);
        wrapper.appendChild(header);
      }
      const itemsEl = document.createElement('div');
      itemsEl.className = 'group-items';
      wrapper.appendChild(itemsEl);

      const view: PanelGroup = {
        key: g.key,
        title: g.title,
        wrapper,
        header,
        countEl,
        itemsEl,
        buttons: [],
        expanded: g.expanded ?? false,
      };
      const haystack = normalizeText(`${g.key.replace(/-/g, ' ')} ${g.title ?? ''} ${g.extra}`);
      for (const def of g.defs) {
        const btn = this.makeBodyButton(def);
        view.buttons.push(btn);
        this.bodyGroups.set(def.id, view);
        this.searchText.set(
          def.id,
          `${normalizeText(`${def.name} ${def.id}`)} ${haystack}`,
        );
        itemsEl.appendChild(btn);
      }
      if (header) {
        header.addEventListener('click', () => {
          if (this.searching) return;
          this.setGroupExpanded(view, !view.expanded);
          if (view.expanded) this.ensureButtonVisible(header);
        });
        this.setGroupExpanded(view, view.expanded);
      }
      this.groupViews.push(view);
      list.appendChild(wrapper);
    }

    const empty = document.createElement('div');
    empty.className = 'list-empty';
    empty.textContent = t('searchEmpty');
    empty.setAttribute('role', 'status');
    empty.hidden = true;
    list.appendChild(empty);
    this.emptyEl = empty;

    search.addEventListener('input', () => {
      this.applySearch(search.value);
      list.scrollTop = 0;
    });
    search.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === 'ArrowDown') {
        const first = this.visibleBodyButtons()[0];
        if (!first) return;
        ev.preventDefault();
        first.focus();
        this.ensureButtonVisible(first);
        if (ev.key === 'Enter') first.click();
      } else if (ev.key === 'Escape') {
        if (search.value) {
          ev.preventDefault();
          search.value = '';
          this.applySearch('');
          this.ensureActiveVisible();
        } else {
          search.blur();
        }
      }
    });
    clear.addEventListener('click', () => {
      search.value = '';
      this.applySearch('');
      search.focus();
      this.ensureActiveVisible();
    });
    list.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp' && ev.key !== 'Home' && ev.key !== 'End') return;
      const btns = this.visibleBodyButtons();
      if (btns.length === 0) return;
      const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
      let next = idx;
      if (ev.key === 'ArrowDown') next = idx < 0 ? 0 : Math.min(btns.length - 1, idx + 1);
      else if (ev.key === 'ArrowUp') next = idx < 0 ? btns.length - 1 : Math.max(0, idx - 1);
      else if (ev.key === 'Home') next = 0;
      else next = btns.length - 1;
      if (next === idx) return;
      ev.preventDefault();
      btns[next].focus();
      this.ensureButtonVisible(btns[next]);
    });
    this.panelEl.appendChild(list);

    // opzioni
    const optTitle = document.createElement('div');
    optTitle.className = 'panel-title';
    optTitle.textContent = t('panelOptions');
    this.panelEl.appendChild(optTitle);

    const opts = document.createElement('div');
    opts.className = 'options';
    const toggleDefs: { key: ToggleKey; label: StringKey; checked: boolean }[] = [
      { key: 'orbits', label: 'optOrbits', checked: state.orbits },
      { key: 'labels', label: 'optLabels', checked: state.labels },
      { key: 'realScale', label: 'optRealScale', checked: state.realScale },
      { key: 'clouds', label: 'optClouds', checked: state.clouds },
      { key: 'nightLights', label: 'optNightLights', checked: state.nightLights },
      { key: 'moonLight', label: 'optMoonLight', checked: state.moonLight },
      { key: 'satellites', label: 'optSatellites', checked: state.satellites },
      { key: 'comets', label: 'optComets', checked: state.comets },
      { key: 'minorBelts', label: 'optMinorBelts', checked: state.minorBelts },
      { key: 'freeFly', label: 'optFreeFly', checked: state.freeFly },
    ];
    for (const td of toggleDefs) {
      const lab = document.createElement('label');
      lab.className = 'toggle';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = td.checked;
      input.addEventListener('change', () => {
        if (td.key === 'freeFly') this.cb.onFreeFly(input.checked);
        else this.cb.onToggle(td.key, input.checked);
      });
      const span = document.createElement('span');
      span.textContent = t(td.label);
      lab.appendChild(input);
      lab.appendChild(span);
      opts.appendChild(lab);
      this.toggleInputs.set(td.key, input);
    }
    this.panelEl.appendChild(opts);

    const qualityRow = document.createElement('label');
    qualityRow.className = 'quality-row';
    const qualityText = document.createElement('span');
    qualityText.textContent = t('optQuality');
    const qualitySel = document.createElement('select');
    qualitySel.id = 'quality-select';
    qualitySel.className = 'quality-select';
    qualitySel.setAttribute('aria-label', t('optQuality'));
    for (const [value, labelKey] of [
      ['auto', 'qualityAuto'],
      ['high', 'qualityHigh'],
      ['medium', 'qualityMedium'],
      ['low', 'qualityLow'],
    ] as const) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = t(labelKey);
      qualitySel.appendChild(opt);
    }
    qualitySel.value = state.quality;
    qualitySel.addEventListener('change', () => {
      this.cb.onQuality(qualitySel.value as QualityMode);
    });
    qualityRow.append(qualityText, qualitySel);
    this.panelEl.appendChild(qualityRow);
    this.qualitySelect = qualitySel;

    const tuning = document.createElement('div');
    tuning.className = 'tuning';
    const addTune = (
      label: string,
      value: number,
      onInput: (v: number) => void,
    ) => {
      const row = document.createElement('label');
      row.className = 'tune-row';
      const span = document.createElement('span');
      span.textContent = label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0.2';
      input.max = '3';
      input.step = '0.1';
      input.value = String(value);
      input.addEventListener('input', () => onInput(Number(input.value)));
      row.appendChild(span);
      row.appendChild(input);
      tuning.appendChild(row);
    };
    addTune(t('optLookSens'), state.lookSensitivity, (v) => this.cb.onLookSensitivity(v));
    addTune(t('optZoomSens'), state.zoomSensitivity, (v) => this.cb.onZoomSensitivity(v));
    this.panelEl.appendChild(tuning);

    // scheda corpo
    this.infoEl = document.createElement('div');
    this.infoEl.className = 'info-card';
    this.panelEl.appendChild(this.infoEl);

    // piede
    const foot = document.createElement('div');
    foot.className = 'panel-foot';
    const reset = document.createElement('button');
    reset.className = 'mini-btn';
    reset.textContent = t('backToSystem');
    reset.addEventListener('click', () => this.cb.onResetView());
    foot.appendChild(reset);
    const credits = document.createElement('div');
    credits.className = 'credits';
    credits.textContent = t('credits');
    foot.appendChild(credits);
    this.panelEl.appendChild(foot);
  }

  private setGroupExpanded(group: PanelGroup, expanded: boolean): void {
    group.expanded = expanded;
    if (!group.header) return;
    group.header.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    group.wrapper.classList.toggle('collapsed', !expanded);
    group.itemsEl.hidden = !expanded;
  }

  private visibleBodyButtons(): HTMLButtonElement[] {
    const out: HTMLButtonElement[] = [];
    for (const btn of this.bodyButtons.values()) {
      if (btn.getClientRects().length > 0) out.push(btn);
    }
    return out;
  }

  private applySearch(raw: string): void {
    const tokens = normalizeText(raw.trim()).split(/\s+/).filter(Boolean);
    this.searching = tokens.length > 0;
    this.searchWrap.classList.toggle('has-query', tokens.length > 0);
    this.bodyListEl.classList.toggle('searching', this.searching);

    let total = 0;
    for (const group of this.groupViews) {
      if (!this.searching) {
        for (const btn of group.buttons) btn.hidden = false;
        group.wrapper.hidden = false;
        if (group.countEl) group.countEl.textContent = String(group.buttons.length);
        if (group.header) {
          this.setGroupExpanded(group, group.expanded);
        } else {
          group.itemsEl.hidden = false;
        }
        total += group.buttons.length;
        continue;
      }

      let shown = 0;
      for (const btn of group.buttons) {
        const id = btn.dataset.id!;
        const hay = this.searchText.get(id) ?? normalizeText(id);
        const match = tokens.every((tok) => hay.includes(tok));
        btn.hidden = !match;
        if (match) shown++;
      }
      total += shown;
      group.wrapper.hidden = shown === 0;
      group.itemsEl.hidden = shown === 0;
      if (group.header) {
        group.header.setAttribute('aria-expanded', shown > 0 ? 'true' : 'false');
        if (group.countEl) group.countEl.textContent = `${shown}/${group.buttons.length}`;
      }
    }
    this.emptyEl.hidden = !(this.searching && total === 0);
  }

  private ensureButtonVisible(btn: HTMLElement): void {
    if (btn.getClientRects().length === 0) return;
    const listRect = this.bodyListEl.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const group = btn.closest('.body-group');
    const head = group?.querySelector('.group-head') as HTMLElement | null;
    const sticky = head && head !== btn ? head.getBoundingClientRect().height : 0;
    const top = listRect.top + sticky + 2;
    const bottom = listRect.bottom - 2;
    if (btnRect.top < top) this.bodyListEl.scrollTop -= top - btnRect.top;
    else if (btnRect.bottom > bottom) this.bodyListEl.scrollTop += btnRect.bottom - bottom;
  }

  private ensureActiveVisible(): void {
    const active = this.bodyButtons.get(this.focusId);
    if (active) this.ensureButtonVisible(active);
  }

  focusSearch(): void {
    this.searchInput.focus();
    this.searchInput.select();
  }

  setFocus(id: string): void {
    this.focusId = id;
    for (const [bid, btn] of this.bodyButtons) {
      btn.classList.toggle('active', bid === id);
    }
    for (const group of this.groupViews) {
      group.header?.classList.toggle(
        'has-active',
        group.buttons.some((b) => b.dataset.id === id),
      );
    }
    const active = this.bodyButtons.get(id);
    if (!active) return;
    const group = this.bodyGroups.get(id);
    if (group?.header && !group.expanded) {
      this.setGroupExpanded(group, true);
    }
    this.ensureButtonVisible(active);
  }

  setDate(date: Date): void {
    this.timeline.setDate(date);
  }

  setPaused(paused: boolean): void {
    this.timeline.setPaused(paused);
  }

  setRate(rate: number): void {
    this.timeline.setRate(rate);
  }

  setFreeFly(on: boolean): void {
    const input = this.toggleInputs.get('freeFly');
    if (input) input.checked = on;
    document.body.classList.toggle('freefly', on);
    if (on) {
      if (!document.getElementById('freefly-hint')) {
        const hint = document.createElement('div');
        hint.id = 'freefly-hint';
        hint.textContent = t('freeFlyHelp');
        document.getElementById('app')?.appendChild(hint);
      }
    } else {
      document.getElementById('freefly-hint')?.remove();
    }
  }

  setRealScale(on: boolean): void {
    const input = this.toggleInputs.get('realScale');
    if (input) input.checked = on;
  }

  setToggleChecked(key: ToggleKey, on: boolean): void {
    const input = this.toggleInputs.get(key);
    if (input) input.checked = on;
  }

  setQualityMode(mode: QualityMode): void {
    if (this.qualitySelect) this.qualitySelect.value = mode;
  }

  updateHud(d: HudData): void {
    this.hud.update(d);
  }

  updateDataPanel(d: DataPanelData): void {
    this.dataPanel.update(d);
  }

  updateInfo(d: InfoData): void {
    const rows: string[] = [];
    if (d.rows) {
      for (const r of d.rows) {
        rows.push(
          `<div class="info-row"><span>${r.label}</span><b>${r.value}</b></div>`,
        );
      }
    } else {
      if (d.sunDistAU !== undefined) {
        rows.push(`<div class="info-row"><span>${t('hudSunDistance')}</span><b>${fmtDistance(d.sunDistAU)}</b></div>`);
      }
      if (d.earthDistAU !== undefined && d.earthDistAU !== null && d.id !== 'earth') {
        const dist =
          d.earthDistAU < 0.01
            ? `${formatInt(d.earthDistAU * 149597870.7)} km`
            : fmtDistanceAU(d.earthDistAU);
        rows.push(`<div class="info-row"><span>${t('infoEarthDistance')}</span><b>${dist}</b></div>`);
      }
      if (d.radiusKm !== undefined) {
        rows.push(`<div class="info-row"><span>${t('infoRadius')}</span><b>${formatInt(d.radiusKm)} km</b></div>`);
      }
      if (d.periodDays !== undefined && d.periodDays > 0) {
        const per = d.periodDays >= 365 ? fmtPeriodYearsDays(d.periodDays) : fmtPeriod(d.periodDays);
        rows.push(`<div class="info-row"><span>${t('infoPeriod')}</span><b>${per}</b></div>`);
      }
      if (d.rotationHours) {
        rows.push(`<div class="info-row"><span>${t('infoRotation')}</span><b>${fmtRotation(d.rotationHours)}</b></div>`);
      }
      if (d.obliquityDeg !== undefined) {
        rows.push(`<div class="info-row"><span>${t('dpObliquity')}</span><b>${formatValue(d.obliquityDeg)}°</b></div>`);
      }
    }
    const html = `
      <div class="info-head">
        <span class="info-name">${d.name}</span>
        ${d.approximate ? `<span class="badge" title="${t('approxOrbit')}">≈ ${t('approxOrbit')}</span>` : ''}
      </div>
      <div class="info-desc">${d.description}</div>
      ${rows.join('')}
    `;
    if (this.lastInfoHtml === html) return;
    this.lastInfoHtml = html;
    this.infoEl.innerHTML = html;
  }

  updateLabels(items: LabelItem[], camera: THREE.Camera, width: number, height: number): void {
    const seen = this.labelSeen;
    seen.clear();
    const v = new THREE.Vector3();
    for (const it of items) {
      seen.add(it.id);
      let view = this.labelEls.get(it.id);
      if (!view) {
        const el = document.createElement('div');
        el.className = 'label';
        el.dataset.id = it.id;
        el.textContent = it.name;
        el.style.display = 'none';
        el.addEventListener('click', () => this.cb.onFocus(it.id));
        this.labelsEl.appendChild(el);
        view = { el, x: '', y: '', visible: false };
        this.labelEls.set(it.id, view);
      }
      v.copy(it.pos).project(camera);
      const visible = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      if (!visible) {
        if (view.visible) {
          view.visible = false;
          view.el.style.display = 'none';
        }
        continue;
      }
      const x = ((v.x * 0.5 + 0.5) * width).toFixed(1);
      const y = ((-v.y * 0.5 + 0.5) * height).toFixed(1);
      if (!view.visible) {
        view.visible = true;
        view.el.style.display = 'block';
      }
      if (view.x !== x || view.y !== y) {
        view.x = x;
        view.y = y;
        view.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      }
    }
    for (const [id, view] of this.labelEls) {
      if (!seen.has(id) && view.visible) {
        view.visible = false;
        view.el.style.display = 'none';
      }
    }
  }

  /** Nasconde tutte le etichette (toggle spento). */
  hideLabels(): void {
    for (const view of this.labelEls.values()) {
      if (view.visible) {
        view.visible = false;
        view.el.style.display = 'none';
      }
    }
  }
}
