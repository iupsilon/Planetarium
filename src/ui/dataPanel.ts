// Pannellino live "Dati orbitali": chiuso mostra nome e due valori chiave,
// aperto mostra tutte le metriche del corpo seguito.

import { t } from '../i18n';

export interface DataMetric {
  label: string;
  value: string;
}

export interface DataPanelData {
  name: string;
  metrics: DataMetric[];
}

const STORAGE_KEY = 'planetarium.dataPanelOpen';

export class DataPanel {
  private root: HTMLElement;
  private toggleBtn: HTMLButtonElement;
  private nameEl: HTMLElement;
  private summaryEl: HTMLElement;
  private metricsEl: HTMLElement;
  private open = false;

  constructor() {
    this.root = document.createElement('aside');
    this.root.id = 'data-panel';
    this.root.className = 'collapsed';
    this.root.setAttribute('aria-label', t('dataPanelTitle'));

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.id = 'data-panel-toggle';
    this.toggleBtn.setAttribute('aria-expanded', 'false');
    this.toggleBtn.title = t('dataPanelToggle');

    const titleEl = document.createElement('span');
    titleEl.className = 'dp-title';
    titleEl.textContent = t('dataPanelTitle');
    this.nameEl = document.createElement('span');
    this.nameEl.className = 'dp-name';
    this.nameEl.textContent = '—';
    const chev = document.createElement('span');
    chev.className = 'dp-chev';
    chev.textContent = '▾';
    chev.setAttribute('aria-hidden', 'true');

    this.toggleBtn.append(titleEl, this.nameEl, chev);
    this.toggleBtn.addEventListener('click', () => this.setOpen(!this.open));

    this.summaryEl = document.createElement('div');
    this.summaryEl.className = 'dp-summary';
    this.metricsEl = document.createElement('div');
    this.metricsEl.className = 'dp-metrics';

    this.root.append(this.toggleBtn, this.summaryEl, this.metricsEl);
    document.getElementById('app')?.appendChild(this.root);

    try {
      this.setOpen(localStorage.getItem(STORAGE_KEY) === '1');
    } catch {
      this.setOpen(false);
    }
  }

  private setOpen(open: boolean): void {
    this.open = open;
    this.root.classList.toggle('open', open);
    this.root.classList.toggle('collapsed', !open);
    this.toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    try {
      localStorage.setItem(STORAGE_KEY, open ? '1' : '0');
    } catch {
      /* storage non disponibile */
    }
  }

  private fill(target: HTMLElement, metrics: DataMetric[]): void {
    target.textContent = '';
    for (const m of metrics) {
      const row = document.createElement('div');
      row.className = 'dp-row';
      const label = document.createElement('span');
      label.className = 'dp-label';
      label.textContent = m.label;
      const value = document.createElement('b');
      value.className = 'dp-value';
      value.textContent = m.value;
      row.append(label, value);
      target.appendChild(row);
    }
  }

  update(data: DataPanelData): void {
    this.nameEl.textContent = data.name;
    this.fill(this.summaryEl, data.metrics.slice(0, 2));
    this.fill(this.metricsEl, data.metrics);
  }
}
