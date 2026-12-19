// Timeline inferiore: data/ora UTC, play, time-lapse, scrubber ed eventi.

import { RATE_PRESETS, SimClock } from '../core/clock';
import { timelineEventsInRange, type TimelineEvent } from '../core/events';
import { formatRate } from '../core/scale';
import { formatDateEvent, t, tf, type StringKey } from '../i18n';
import { COMET_BY_ID } from '../core/comets';
import type { EventsRequest, EventsResponse } from '../workers/events.worker';
import type { EclipseKind } from '../core/eclipses';

export interface TimelineCallbacks {
  onSeek(date: Date): void;
  onScrub(date: Date): void;
  onPlayPause(): void;
  onNow(): void;
  onRate(rate: number): void;
  onEclipse(kind: EclipseKind): void;
  onTimelineEvent(event: TimelineEvent): void;
}

export interface TimelineState {
  paused: boolean;
  rate: number;
}

const SLIDER_MAX_LOG = Math.log10(SimClock.MAX_RATE);

export function sliderToRate(v: number): number {
  const clamped = Math.max(0, Math.min(1000, v));
  return Math.min(SimClock.MAX_RATE, Math.pow(10, (clamped / 1000) * SLIDER_MAX_LOG));
}
export function rateToSlider(rate: number): number {
  return Math.min(1000, Math.max(0, (Math.log10(Math.max(1, rate)) / SLIDER_MAX_LOG) * 1000));
}

const DAY_MS = 86400000;
const SCRUB_WINDOWS: { days: number; key: StringKey }[] = [
  { days: 30, key: 'tlWindow1m' },
  { days: 182.625, key: 'tlWindow6m' },
  { days: 365.25, key: 'tlWindow1y' },
  { days: 1826.25, key: 'tlWindow5y' },
  { days: 7305, key: 'tlWindow20y' },
];

const ECLIPSE_TYPES: Record<string, StringKey> = {
  totale: 'eclipseTotal',
  anulare: 'eclipseAnnular',
  parziale: 'eclipsePartial',
  penombrale: 'eclipsePenumbral',
};

function eventLabel(ev: TimelineEvent): string {
  if (ev.eclipseKind) {
    const typeKey = ev.eclipseType ? ECLIPSE_TYPES[ev.eclipseType] : undefined;
    return tf(ev.eclipseKind === 'solar' ? 'eventEclipseSolar' : 'eventEclipseLunar', {
      type: typeKey ? t(typeKey) : (ev.eclipseType ?? ''),
    });
  }
  if (ev.cometId) {
    const name = COMET_BY_ID.get(ev.cometId)?.name ?? ev.cometId;
    return tf('eventPerihelion', { name });
  }
  return ev.label;
}



export class TimelineView {
  private playBtn!: HTMLButtonElement;
  private dateInput!: HTMLInputElement;
  private rateLabel!: HTMLElement;
  private slider!: HTMLInputElement;
  private rateBtns = new Map<number, HTMLButtonElement>();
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
    private timelineEl: HTMLElement,
    private cb: TimelineCallbacks,
    state: TimelineState,
  ) {
    this.initEventsWorker();
    this.buildTimeline(state);
  }

  private setText(el: HTMLElement | null, value: string): void {
    if (el && el.textContent !== value) el.textContent = value;
  }

  private buildTimeline(state: TimelineState): void {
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
    input.setAttribute('aria-label', t('tlScrubLabel'));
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
    const aria = formatDateEvent(new Date(ms));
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
      const label = `${eventLabel(ev)} · ${formatDateEvent(ev.date)}`;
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
}
