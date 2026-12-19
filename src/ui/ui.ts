// Interfaccia DOM: pannello sinistro (lista corpi + opzioni + scheda),
// HUD in alto, timeline in basso (data/ora UTC, play, time-lapse), etichette 3D.

import * as THREE from 'three';
import { BODIES, getBody, type BodyDef } from '../core/bodies';
import { COMETS } from '../core/comets';
import { RATE_PRESETS, SimClock } from '../core/clock';
import type { EclipseKind } from '../core/eclipses';
import { timelineEventsInRange, type TimelineEvent } from '../core/events';
import { SATELLITES } from '../core/satellites';
import { formatRate } from '../core/scale';
import { t, type StringKey } from '../i18n';
import type { EventsRequest, EventsResponse } from '../workers/events.worker';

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
}

export interface InfoRow {
  label: string;
  value: string;
}

export interface InfoData {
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
}

export interface HudData {
  date: Date;
  rate: number;
  paused: boolean;
  focusName: string;
  realScale: boolean;
  camDist: number;
}

export interface LabelItem {
  id: string;
  name: string;
  pos: THREE.Vector3;
  kind: string;
}

const IT_NUM = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const IT_INT = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const IT_SMALL = new Intl.NumberFormat('it-IT', { maximumSignificantDigits: 3 });
const DATE_FMT = new Intl.DateTimeFormat('it-IT', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
});

const SLIDER_MAX_LOG = Math.log10(SimClock.MAX_RATE);

export function sliderToRate(v: number): number {
  const clamped = Math.max(0, Math.min(1000, v));
  return Math.min(SimClock.MAX_RATE, Math.pow(10, (clamped / 1000) * SLIDER_MAX_LOG));
}
export function rateToSlider(rate: number): number {
  return Math.min(1000, Math.max(0, (Math.log10(Math.max(1, rate)) / SLIDER_MAX_LOG) * 1000));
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
  varuna: '#8f9fb1',
};

const DAY_MS = 86400000;
const SCRUB_WINDOWS: { days: number; key: StringKey }[] = [
  { days: 30, key: 'tlWindow1m' },
  { days: 182.625, key: 'tlWindow6m' },
  { days: 365.25, key: 'tlWindow1y' },
  { days: 1826.25, key: 'tlWindow5y' },
  { days: 7305, key: 'tlWindow20y' },
];

const EVENT_DATE_FMT = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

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
  private hudFocusEl: HTMLElement | null = null;
  private hudDateEl: HTMLElement | null = null;
  private hudRateEl: HTMLElement | null = null;
  private hudScaleEl: HTMLElement | null = null;
  private hudCamEl: HTMLElement | null = null;
  private lastInfoHtml = '';
  private panelEl: HTMLElement;
  private timelineEl: HTMLElement;
  private labelsEl: HTMLElement;
  private dateInput!: HTMLInputElement;
  private playBtn!: HTMLButtonElement;
  private rateLabel!: HTMLElement;
  private slider!: HTMLInputElement;
  private rateBtns = new Map<number, HTMLButtonElement>();
  private infoEl!: HTMLElement;
  private toggleInputs = new Map<ToggleKey, HTMLInputElement>();
  private scrubInput!: HTMLInputElement;
  private scrubFill!: HTMLElement;
  private scrubMarkersEl!: HTMLElement;
  private scrubPrevBtn!: HTMLButtonElement;
  private scrubNextBtn!: HTMLButtonElement;
  private scrubStartMs = 0;
  private scrubEndMs = 0;
  private scrubCurrentMs = Date.now();
  private scrubWindowDays = 365.25;
  private scrubDragging = false;
  private scrubEvents: TimelineEvent[] = [];
  private scrubEventsKey = '';
  private scrubEventsDirty = false;
  private scrubRefreshTimer: number | undefined;
  private eventsWorker: Worker | null = null;
  private eventsWorkerFailed = false;
  private eventsReqId = 0;

  constructor(
    private cb: UiCallbacks,
    state: UiState,
  ) {
    this.hudEl = document.getElementById('hud')!;
    this.panelEl = document.getElementById('panel')!;
    this.timelineEl = document.getElementById('timeline')!;
    this.labelsEl = document.getElementById('labels')!;
    this.buildHud();
    this.buildPanel(state);
    this.initEventsWorker();
    this.buildTimeline(state);
    this.syncPanelClearance();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.syncPanelClearance());
      ro.observe(this.timelineEl);
      ro.observe(this.hudEl);
    }
    window.addEventListener('resize', () => this.syncPanelClearance());
    this.setFocus(state.focusedId);
    this.setPaused(state.paused);
    this.setRate(state.rate);
    this.setFreeFly(state.freeFly);
  }

  /** Spazio inferiore del pannello = altezza reale della timeline e dell'HUD. */
  private syncPanelClearance(): void {
    const rect = this.timelineEl.getBoundingClientRect();
    const clearance = Math.max(96, Math.round(window.innerHeight - rect.top + 12));
    document.documentElement.style.setProperty('--tl-clearance', `${clearance}px`);
    const hudRect = this.hudEl.getBoundingClientRect();
    document.documentElement.style.setProperty('--hud-clearance', `${Math.round(hudRect.bottom + 8)}px`);
  }

  private buildHud(): void {
    this.hudEl.innerHTML = `
      <div class="hud-row">
        <span class="hud-title">${t('appTitle')}</span>
        <span class="hud-sub">${t('appSubtitle')}</span>
        <span class="hud-sep">·</span>
        <span id="hud-focus" class="hud-focus"></span>
        <span class="hud-sep">·</span>
        <span id="hud-date" class="hud-date"></span>
      </div>
      <div class="hud-row hud-row2">
        <span id="hud-rate"></span>
        <span class="hud-sep">·</span>
        <span id="hud-scale"></span>
        <span class="hud-sep">·</span>
        <span id="hud-cam"></span>
      </div>
    `;
    this.hudFocusEl = this.hudEl.querySelector('#hud-focus');
    this.hudDateEl = this.hudEl.querySelector('#hud-date');
    this.hudRateEl = this.hudEl.querySelector('#hud-rate');
    this.hudScaleEl = this.hudEl.querySelector('#hud-scale');
    this.hudCamEl = this.hudEl.querySelector('#hud-cam');
  }

  private setText(el: HTMLElement | null, value: string): void {
    if (el && el.textContent !== value) el.textContent = value;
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
    btn.addEventListener('click', () => this.cb.onFocus(def.id));
    this.bodyButtons.set(def.id, btn);
    return btn;
  }

  private buildPanel(state: UiState): void {
    this.panelEl.innerHTML = '';

    const listTitle = document.createElement('div');
    listTitle.className = 'panel-title';
    listTitle.textContent = t('panelBodies');
    this.panelEl.appendChild(listTitle);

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
      name: b.name,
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
        title: `${t('groupMoonsPrefix')} ${getBody(pid).name}`,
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

  private buildTimeline(state: UiState): void {
    this.timelineEl.innerHTML = '';
    const row1 = document.createElement('div');
    row1.className = 'tl-row';

    this.playBtn = document.createElement('button');
    this.playBtn.className = 'tl-btn play';
    this.playBtn.addEventListener('click', () => this.cb.onPlayPause());
    row1.appendChild(this.playBtn);

    const dateLabel = document.createElement('label');
    dateLabel.className = 'tl-field';
    const span = document.createElement('span');
    span.textContent = t('tlDateLabel');
    dateLabel.appendChild(span);
    this.dateInput = document.createElement('input');
    this.dateInput.type = 'datetime-local';
    this.dateInput.step = '1';
    this.dateInput.min = '0001-01-01T00:00:00';
    this.dateInput.max = '4000-12-31T23:59:59';
    this.dateInput.className = 'date-input';
    this.dateInput.setAttribute('aria-label', t('tlDateLabel'));
    dateLabel.appendChild(this.dateInput);
    row1.appendChild(dateLabel);

    const applyBtn = document.createElement('button');
    applyBtn.className = 'tl-btn';
    applyBtn.textContent = t('tlGo');
    applyBtn.addEventListener('click', () => this.applyDate());
    row1.appendChild(applyBtn);
    this.dateInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') this.applyDate();
    });

    const nowBtn = document.createElement('button');
    nowBtn.className = 'tl-btn';
    nowBtn.textContent = t('tlNow');
    nowBtn.addEventListener('click', () => this.cb.onNow());
    row1.appendChild(nowBtn);

    const rateWrap = document.createElement('div');
    rateWrap.className = 'tl-rate';
    this.slider = document.createElement('input');
    this.slider.type = 'range';
    this.slider.min = '0';
    this.slider.max = '1000';
    this.slider.step = '1';
    this.slider.className = 'rate-slider';
    this.slider.value = String(rateToSlider(state.rate));
    this.slider.addEventListener('input', () => {
      const rate = sliderToRate(Number(this.slider.value));
      this.setRate(rate);
      this.cb.onRate(rate);
    });
    this.rateLabel = document.createElement('span');
    this.rateLabel.className = 'rate-label';
    rateWrap.appendChild(this.slider);
    rateWrap.appendChild(this.rateLabel);
    row1.appendChild(rateWrap);
    this.timelineEl.appendChild(row1);
    this.buildScrubber();

    const row2 = document.createElement('div');
    row2.className = 'tl-row tl-row2';
    const presetsLabel = document.createElement('span');
    presetsLabel.className = 'tl-hint';
    presetsLabel.textContent = `${t('tlRateLabel')}:`;
    row2.appendChild(presetsLabel);
    for (const p of RATE_PRESETS) {
      const b = document.createElement('button');
      b.className = 'tl-btn preset';
      b.textContent = t(p.labelKey as StringKey);
      b.dataset.rate = String(p.rate);
      b.addEventListener('click', () => {
        this.setRate(p.rate);
        this.cb.onRate(p.rate);
      });
      row2.appendChild(b);
      this.rateBtns.set(p.rate, b);
    }

    const eventsLabel = document.createElement('span');
    eventsLabel.className = 'tl-hint tl-events-label';
    eventsLabel.textContent = `${t('tlEvents')}:`;
    row2.appendChild(eventsLabel);
    for (const [kind, label] of [
      ['solar', t('tlNextSolarEclipse')],
      ['lunar', t('tlNextLunarEclipse')],
    ] as const) {
      const b = document.createElement('button');
      b.className = 'tl-btn eclipse';
      b.textContent = label;
      b.addEventListener('click', () => this.cb.onEclipse(kind));
      row2.appendChild(b);
    }
    this.timelineEl.appendChild(row2);
  }

  private buildScrubber(): void {
    const row = document.createElement('div');
    row.className = 'tl-row tl-row-scrub';

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'tl-btn tl-step';
    prev.textContent = '⏮';
    prev.title = t('tlPrevEvent');
    prev.setAttribute('aria-label', t('tlPrevEvent'));
    prev.addEventListener('click', () => this.stepEvent(-1));
    this.scrubPrevBtn = prev;
    row.appendChild(prev);

    const wrap = document.createElement('div');
    wrap.className = 'scrub-wrap';
    const track = document.createElement('div');
    track.className = 'scrub-track';
    const fill = document.createElement('div');
    fill.className = 'scrub-fill';
    track.appendChild(fill);
    wrap.appendChild(track);

    const markers = document.createElement('div');
    markers.className = 'scrub-markers';
    wrap.appendChild(markers);
    this.scrubMarkersEl = markers;
    this.scrubFill = fill;

    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'scrub-input';
    input.min = '0';
    input.max = '1000';
    input.step = '1';
    input.title = t('tlScrubTitle');
    input.setAttribute('aria-label', 'Posizione nella finestra temporale');
    input.setAttribute('aria-describedby', 'scrub-help');
    const endDrag = () => {
      if (!this.scrubDragging) return;
      this.scrubDragging = false;
      if (this.scrubEventsDirty) {
        this.scrubEventsDirty = false;
        this.refreshScrubEvents(true);
      }
    };
    input.addEventListener('pointerdown', () => {
      this.scrubDragging = true;
    });
    input.addEventListener('pointerup', endDrag);
    input.addEventListener('pointercancel', endDrag);
    input.addEventListener('blur', endDrag);
    window.addEventListener('pointerup', endDrag);
    input.addEventListener('input', () => {
      const span = this.scrubEndMs - this.scrubStartMs;
      const frac = Number(input.value) / 1000;
      const raw = this.scrubStartMs + frac * span;
      const snapped = this.snapScrub(raw);
      // Trascinando oltre il bordo la finestra scorre con la data.
      if (this.scrubDragging && (frac <= 0.02 || frac >= 0.98)) {
        this.recenterScrub(snapped, true);
      } else {
        this.paintScrub(snapped);
      }
      this.cb.onScrub(new Date(snapped));
    });
    wrap.appendChild(input);
    this.scrubInput = input;
    row.appendChild(wrap);

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'tl-btn tl-step';
    next.textContent = '⏭';
    next.title = t('tlNextEvent');
    next.setAttribute('aria-label', t('tlNextEvent'));
    next.addEventListener('click', () => this.stepEvent(1));
    this.scrubNextBtn = next;
    row.appendChild(next);

    const winLabel = document.createElement('label');
    winLabel.className = 'tl-field tl-window';
    const winText = document.createElement('span');
    winText.textContent = t('tlWindow');
    winLabel.appendChild(winText);
    const sel = document.createElement('select');
    sel.className = 'tl-select';
    sel.setAttribute('aria-label', t('tlWindow'));
    for (const w of SCRUB_WINDOWS) {
      const opt = document.createElement('option');
      opt.value = String(w.days);
      opt.textContent = t(w.key);
      sel.appendChild(opt);
    }
    sel.value = String(this.scrubWindowDays);
    sel.addEventListener('change', () => {
      this.scrubWindowDays = Number(sel.value) || 365.25;
      this.recenterScrub(this.scrubCurrentMs, true);
    });
    winLabel.appendChild(sel);
    row.appendChild(winLabel);

    const help = document.createElement('span');
    help.id = 'scrub-help';
    help.className = 'sr-only';
    help.textContent = t('tlScrubTitle');
    row.appendChild(help);

    this.timelineEl.appendChild(row);
    this.recenterScrub(Date.now(), true);
  }

  private recenterScrub(centerMs: number, force: boolean): void {
    const span = this.scrubWindowDays * 2 * DAY_MS;
    let start = centerMs - span / 2;
    let end = centerMs + span / 2;
    if (start < SimClock.MIN_MS) {
      start = SimClock.MIN_MS;
      end = Math.min(SimClock.MAX_MS, start + span);
    }
    if (end > SimClock.MAX_MS) {
      end = SimClock.MAX_MS;
      start = Math.max(SimClock.MIN_MS, end - span);
    }
    this.scrubStartMs = start;
    this.scrubEndMs = end;
    this.paintScrub(centerMs);
    this.refreshScrubEvents(force);
  }

  private paintScrub(ms: number): void {
    const span = this.scrubEndMs - this.scrubStartMs;
    const frac = span > 0 ? Math.max(0, Math.min(1, (ms - this.scrubStartMs) / span)) : 0;
    this.scrubCurrentMs = ms;
    const width = `${(frac * 100).toFixed(2)}%`;
    if (this.scrubFill.style.width !== width) this.scrubFill.style.width = width;
    const val = String(Math.round(frac * 1000));
    if (this.scrubInput.value !== val) this.scrubInput.value = val;
    const aria = `${EVENT_DATE_FMT.format(new Date(ms))} UTC`;
    if (this.scrubInput.getAttribute('aria-valuetext') !== aria) {
      this.scrubInput.setAttribute('aria-valuetext', aria);
    }
    this.updateStepButtons();
  }

  private updateStepButtons(): void {
    if (!this.scrubPrevBtn || !this.scrubNextBtn) return;
    const t = this.scrubCurrentMs;
    let hasPrev = false;
    let hasNext = false;
    for (const ev of this.scrubEvents) {
      if (ev.timeMs < t - 1000) hasPrev = true;
      else if (ev.timeMs > t + 1000) hasNext = true;
    }
    if (this.scrubPrevBtn.disabled !== !hasPrev) this.scrubPrevBtn.disabled = !hasPrev;
    if (this.scrubNextBtn.disabled !== !hasNext) this.scrubNextBtn.disabled = !hasNext;
  }

  private initEventsWorker(): void {
    if (typeof Worker === 'undefined') {
      this.eventsWorkerFailed = true;
      return;
    }
    try {
      this.eventsWorker = new Worker(new URL('../workers/events.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.eventsWorker.onmessage = (ev: MessageEvent<EventsResponse>) => {
        const data = ev.data;
        if (!data || data.id !== this.eventsReqId) return;
        if (data.error || !data.events) {
          this.disableEventsWorker();
          return;
        }
        this.scrubEvents = data.events;
        this.renderScrubMarkers();
      };
      this.eventsWorker.onerror = () => this.disableEventsWorker();
    } catch {
      this.eventsWorkerFailed = true;
    }
  }

  private disableEventsWorker(): void {
    this.eventsWorkerFailed = true;
    this.eventsWorker?.terminate();
    this.eventsWorker = null;
    // Riprova in modo sincrono sulla finestra corrente.
    if (this.scrubStartMs < this.scrubEndMs) this.refreshScrubEvents(true);
  }

  private refreshScrubEvents(force: boolean): void {
    const start = this.scrubStartMs;
    const end = this.scrubEndMs;
    const key = `${Math.round(start)}:${Math.round(end)}`;
    if (!force && key === this.scrubEventsKey) return;
    if (this.scrubDragging) {
      this.scrubEventsDirty = true;
      return;
    }
    this.scrubEventsKey = key;
    const reqId = ++this.eventsReqId;
    window.clearTimeout(this.scrubRefreshTimer);
    if (this.eventsWorker && !this.eventsWorkerFailed) {
      const req: EventsRequest = { id: reqId, startMs: start, endMs: end, maxEvents: 400 };
      this.eventsWorker.postMessage(req);
      return;
    }
    this.scrubRefreshTimer = window.setTimeout(() => {
      if (reqId !== this.eventsReqId || this.scrubStartMs !== start || this.scrubEndMs !== end) return;
      try {
        this.scrubEvents = timelineEventsInRange(new Date(start), new Date(end), 400);
      } catch {
        this.scrubEvents = [];
      }
      this.renderScrubMarkers();
    }, 0);
  }

  private renderScrubMarkers(): void {
    this.scrubMarkersEl.textContent = '';
    this.updateStepButtons();
    const span = this.scrubEndMs - this.scrubStartMs;
    if (!(span > 0)) return;
    const buttons: HTMLButtonElement[] = [];
    for (const ev of this.scrubEvents) {
      if (ev.timeMs < this.scrubStartMs || ev.timeMs > this.scrubEndMs) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `scrub-marker ${ev.kind}`;
      b.style.left = `${(((ev.timeMs - this.scrubStartMs) / span) * 100).toFixed(3)}%`;
      const label = `${ev.label} · ${EVENT_DATE_FMT.format(ev.date)} UTC`;
      b.title = label;
      b.setAttribute('aria-label', label);
      b.tabIndex = buttons.length === 0 ? 0 : -1;
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.paintScrub(ev.timeMs);
        this.cb.onTimelineEvent(ev);
      });
      b.addEventListener('focus', () => {
        for (const other of buttons) other.tabIndex = other === b ? 0 : -1;
      });
      this.scrubMarkersEl.appendChild(b);
      buttons.push(b);
    }
    this.scrubMarkersEl.onkeydown = (e) => {
      if (!buttons.length) return;
      const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (idx < 0) return;
      let next = idx;
      if (e.key === 'ArrowRight') next = Math.min(buttons.length - 1, idx + 1);
      else if (e.key === 'ArrowLeft') next = Math.max(0, idx - 1);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      else return;
      e.preventDefault();
      buttons[next].focus();
    };
  }

  private snapScrub(rawMs: number): number {
    const span = this.scrubEndMs - this.scrubStartMs;
    const tolerance = Math.min(7 * DAY_MS, span * 0.008);
    let best = rawMs;
    let bestDelta = tolerance;
    for (const ev of this.scrubEvents) {
      const d = Math.abs(ev.timeMs - rawMs);
      if (d < bestDelta) {
        best = ev.timeMs;
        bestDelta = d;
      }
    }
    return best;
  }

  private stepEvent(dir: -1 | 1): void {
    const t = this.scrubCurrentMs;
    let best: TimelineEvent | null = null;
    for (const ev of this.scrubEvents) {
      if (dir > 0 ? ev.timeMs > t + 1000 : ev.timeMs < t - 1000) {
        if (!best || (dir > 0 ? ev.timeMs < best.timeMs : ev.timeMs > best.timeMs)) {
          best = ev;
        }
      }
    }
    if (!best) return;
    this.paintScrub(best.timeMs);
    this.cb.onTimelineEvent(best);
  }

  private applyDate(): void {
    const v = this.dateInput.value;
    if (!v) return;
    const iso = v.length === 16 ? `${v}:00Z` : `${v}Z`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    this.cb.onSeek(d);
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

  setPaused(paused: boolean): void {
    this.setText(this.playBtn, paused ? `▶ ${t('tlPlay')}` : `⏸ ${t('tlPause')}`);
    this.playBtn.classList.toggle('paused', paused);
  }

  setRate(rate: number): void {
    if (document.activeElement !== this.slider) this.slider.value = String(rateToSlider(rate));
    this.setText(this.rateLabel, formatRate(rate));
    for (const [r, b] of this.rateBtns) {
      b.classList.toggle('active', Math.abs(r - rate) / Math.max(r, 1) < 0.005);
    }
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

  setDate(date: Date): void {
    const t = date.getTime();
    this.scrubCurrentMs = t;
    if (this.scrubInput && !this.scrubDragging) {
      if (t < this.scrubStartMs || t > this.scrubEndMs) {
        this.recenterScrub(t, false);
      } else {
        this.paintScrub(t);
      }
    }
    if (document.activeElement === this.dateInput) return;
    const v = date.toISOString().slice(0, 19);
    if (this.dateInput.value !== v) this.dateInput.value = v;
  }

  updateHud(d: HudData): void {
    this.setText(this.hudFocusEl, d.focusName);
    this.setText(this.hudDateEl, `${DATE_FMT.format(d.date)} UTC`);
    this.setText(
      this.hudRateEl,
      d.paused ? `⏸ ${t('hudPaused')} · ${formatRate(d.rate)}` : `▶ ${formatRate(d.rate)}`,
    );
    this.setText(
      this.hudScaleEl,
      d.realScale ? t('scaleReal') : t('scaleCompressed'),
    );
    const dist = d.camDist > 0 && d.camDist < 0.01 ? IT_SMALL.format(d.camDist) : IT_NUM.format(d.camDist);
    this.setText(this.hudCamEl, `${t('hudDistance')}: ${dist} u`);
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
        rows.push(`<div class="info-row"><span>${t('hudSunDistance')}</span><b>${IT_NUM.format(d.sunDistAU)} UA · ${IT_INT.format(d.sunDistAU * 149597870.7)} km</b></div>`);
      }
      if (d.earthDistAU !== undefined && d.earthDistAU !== null && d.name !== 'Terra') {
        const dist = d.earthDistAU < 0.01
          ? `${IT_INT.format(d.earthDistAU * 149597870.7)} km`
          : `${IT_NUM.format(d.earthDistAU)} UA`;
        rows.push(`<div class="info-row"><span>${t('infoEarthDistance')}</span><b>${dist}</b></div>`);
      }
      if (d.radiusKm !== undefined) {
        rows.push(`<div class="info-row"><span>${t('infoRadius')}</span><b>${IT_INT.format(d.radiusKm)} km</b></div>`);
      }
      if (d.periodDays !== undefined && d.periodDays > 0) {
        const years = d.periodDays / 365.25;
        const per =
          d.periodDays >= 365
            ? `${IT_NUM.format(years)} anni (${IT_NUM.format(d.periodDays)} g)`
            : `${IT_NUM.format(d.periodDays)} g`;
        rows.push(`<div class="info-row"><span>${t('infoPeriod')}</span><b>${per}</b></div>`);
      }
      if (d.rotationHours) {
        rows.push(`<div class="info-row"><span>${t('infoRotation')}</span><b>${IT_NUM.format(d.rotationHours)} h</b></div>`);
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
