// HUD superiore: titolo, fuoco, data, rate, scala e distanza camera.

import { formatRate } from '../core/scale';
import { formatDateHud, formatNumber, formatSig, t, tf } from '../i18n';

export interface HudData {
  date: Date;
  rate: number;
  paused: boolean;
  focusName: string;
  realScale: boolean;
  camDist: number;
}

export class HudView {
  private focusEl: HTMLElement | null;
  private dateEl: HTMLElement | null;
  private rateEl: HTMLElement | null;
  private scaleEl: HTMLElement | null;
  private camEl: HTMLElement | null;

  constructor(el: HTMLElement) {
    el.innerHTML = `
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
    this.focusEl = el.querySelector('#hud-focus');
    this.dateEl = el.querySelector('#hud-date');
    this.rateEl = el.querySelector('#hud-rate');
    this.scaleEl = el.querySelector('#hud-scale');
    this.camEl = el.querySelector('#hud-cam');
  }

  private setText(el: HTMLElement | null, value: string): void {
    if (el && el.textContent !== value) el.textContent = value;
  }

  update(d: HudData): void {
    this.setText(this.focusEl, d.focusName);
    this.setText(this.dateEl, formatDateHud(d.date));
    this.setText(
      this.rateEl,
      d.paused ? `⏸ ${t('hudPaused')} · ${formatRate(d.rate)}` : `▶ ${formatRate(d.rate)}`,
    );
    this.setText(
      this.scaleEl,
      d.realScale ? t('scaleReal') : t('scaleCompressed'),
    );
    const dist =
      d.camDist > 0 && d.camDist < 0.01
        ? formatSig(d.camDist)
        : formatNumber(d.camDist);
    this.setText(this.camEl, `${t('hudDistance')}: ${tf('fmtSceneUnits', { v: dist })}`);
  }
}
