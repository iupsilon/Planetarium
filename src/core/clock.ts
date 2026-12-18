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

  constructor(start: Date = new Date()) {
    this.simMs = start.getTime();
    this.rate = 1;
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
    if (Number.isNaN(date.getTime())) throw new Error('data non valida');
    this.simMs = date.getTime();
    this.emit();
  }

  /** Avanza di `deltaWallMs` millisecondi reali. */
  tick(deltaWallMs: number): void {
    if (this.paused) return;
    const d = Math.max(0, Math.min(deltaWallMs, 1000)); // evita salti dopo tab in background
    this.simMs += d * this.rate;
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
