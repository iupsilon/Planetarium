// Orologio di simulazione: tempo assoluto, velocità time-lapse, pausa, seek.
// Le posizioni non vengono mai integrate: si calcolano sempre dall'istante assoluto,
// così il time-lapse non accumula deriva.

export type ClockListener = () => void;

export class SimClock {
  private simMs: number;
  private rate: number; // secondi simulati per secondo reale
  private paused = false;
  private listeners = new Set<ClockListener>();

  /** Limite massimo: ~1 secolo al secondo (time-lapse fino a secoli). */
  static readonly MAX_RATE = 3.15576e9;
  /** Limite minimo simulabile: anno 1 UTC (compatibile con input e effemeridi). */
  static readonly MIN_MS = Date.parse('0001-01-01T00:00:00.000Z');
  /** Limite massimo simulabile: anno 4000 UTC (tabelle Pluto fino al 4000). */
  static readonly MAX_MS = Date.parse('4000-12-31T23:59:59.999Z');

  constructor(start: Date = new Date()) {
    const t = start.getTime();
    this.simMs = Number.isNaN(t) ? Date.now() : SimClock.clamp(t);
    this.rate = 1;
  }

  private static clamp(ms: number): number {
    return Math.max(SimClock.MIN_MS, Math.min(SimClock.MAX_MS, ms));
  }

  now(): Date {
    return new Date(this.simMs);
  }

  timeMs(): number {
    return this.simMs;
  }

  getRate(): number {
    return this.rate;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setRate(secondsPerSecond: number): void {
    if (!Number.isFinite(secondsPerSecond)) throw new Error('rate non valido');
    this.rate = Math.max(0, Math.min(SimClock.MAX_RATE, secondsPerSecond));
    this.emit();
  }

  pause(): void {
    this.paused = true;
    this.emit();
  }

  play(): void {
    this.paused = false;
    this.emit();
  }

  toggle(): void {
    this.paused = !this.paused;
    this.emit();
  }

  seek(date: Date): void {
    const t = date.getTime();
    if (Number.isNaN(t)) throw new Error('data non valida');
    this.simMs = SimClock.clamp(t);
    this.emit();
  }

  /** Avanza di `deltaWallMs` millisecondi reali. */
  tick(deltaWallMs: number): void {
    if (this.paused) return;
    const d = Math.max(0, Math.min(deltaWallMs, 1000)); // evita salti dopo tab in background
    this.simMs = SimClock.clamp(this.simMs + d * this.rate);
  }

  onChange(fn: ClockListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}

/** Velocità pronte per la timeline (secondi simulati / secondo reale). */
export const RATE_PRESETS: { key: string; labelKey: string; rate: number }[] = [
  { key: '1x', labelKey: 'tlRate1', rate: 1 },
  { key: 'min', labelKey: 'tlRate60', rate: 60 },
  { key: 'hour', labelKey: 'tlRate3600', rate: 3600 },
  { key: 'day', labelKey: 'tlRate86400', rate: 86400 },
  { key: 'month', labelKey: 'tlRateMonth', rate: 86400 * 30.4375 },
  { key: 'year', labelKey: 'tlRateYear', rate: 86400 * 365.25 },
  { key: 'century', labelKey: 'tlRateCentury', rate: 86400 * 365.25 * 100 },
];
