// Client del worker effemeridi: al massimo una richiesta in volo e nuovo frame
// richiesto solo quando il tempo simulato si è spostato oltre la soglia
// (100 ms simulati), così a 1× il worker lavora ~10 volte/s invece che a ogni
// frame. Il main thread usa l'ultimo frame disponibile e il callback onUpdate
// segnala al loop quando può ridisegnare. Fallback sincrono se il worker non parte.

import { buildEphemerisFrame, type EphemerisFrame } from './frame';
import type { WorkerRequest, WorkerResponse } from '../workers/ephemeris.worker';

/** Soglia (ms simulati) oltre la quale si richiede un nuovo frame effemeridi. */
export const EPHEMERIS_REFRESH_MS = 100;

export class EphemerisClient {
  private worker: Worker | null = null;
  private latest: EphemerisFrame | null = null;
  private syncCache: EphemerisFrame | null = null;
  private pending = false;
  private desiredMs = 0;
  private workerFailed = false;
  private primeResolve: (() => void) | null = null;
  private primeTimer: number | undefined;

  constructor(private onUpdate?: () => void) {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('../workers/ephemeris.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        this.pending = false;
        if (ev.data.frame) {
          this.latest = ev.data.frame;
          if (Math.abs(this.desiredMs - this.latest.timeMs) > EPHEMERIS_REFRESH_MS) {
            // L'orologio è avanzato (o è stato spostato in pausa) mentre il
            // worker calcolava: chiedi subito il frame per la data corrente.
            this.request(this.desiredMs);
            return;
          }
          this.finishPrime();
          this.onUpdate?.();
        } else {
          this.disableWorker(`risposta vuota: ${ev.data.error ?? 'errore sconosciuto'}`);
        }
      };
      this.worker.onerror = (ev) => {
        this.disableWorker(ev.message || 'errore worker');
      };
    } catch (err) {
      this.disableWorker(err instanceof Error ? err.message : String(err));
    }
  }

  get usingWorker(): boolean {
    return this.worker !== null && !this.workerFailed;
  }

  /**
   * Precalcola il primo frame nel worker mentre il main thread carica le
   * texture: il primo render evita il calcolo sincrono. Risolve anche se il
   * worker non risponde entro 1,5 s (il fallback sincrono resta disponibile).
   */
  prime(date: Date): Promise<void> {
    const t = date.getTime();
    this.desiredMs = t;
    if (!this.worker || this.workerFailed) return Promise.resolve();
    if (this.latest && Math.abs(t - this.latest.timeMs) <= EPHEMERIS_REFRESH_MS) {
      return Promise.resolve();
    }
    if (!this.pending) this.request(t);
    return new Promise((resolve) => {
      this.primeResolve = resolve;
      if (typeof window !== 'undefined') {
        this.primeTimer = window.setTimeout(() => this.finishPrime(), 1500);
      } else {
        this.finishPrime();
      }
    });
  }

  private finishPrime(): void {
    if (this.primeTimer !== undefined) {
      window.clearTimeout(this.primeTimer);
      this.primeTimer = undefined;
    }
    const resolve = this.primeResolve;
    this.primeResolve = null;
    resolve?.();
  }

  /** Frame più recente per la data richiesta (o calcolo sincrono di riserva). */
  sample(date: Date): EphemerisFrame {
    const t = date.getTime();
    this.desiredMs = t;
    if (this.worker && !this.workerFailed) {
      if (this.latest) {
        if (Math.abs(t - this.latest.timeMs) > EPHEMERIS_REFRESH_MS && !this.pending) {
          this.request(t);
        }
        return this.latest;
      }
      if (!this.pending) this.request(t);
      // Primo frame immediato mentre il worker si avvia: fallback sincrono
      // aggiornato con la stessa soglia, poi si passa al frame del worker.
      if (!this.syncCache || Math.abs(t - this.syncCache.timeMs) > EPHEMERIS_REFRESH_MS) {
        this.syncCache = buildEphemerisFrame(date);
      }
      return this.syncCache;
    }
    // Fallback sincrono: riusa il frame finché la data non si sposta oltre soglia.
    if (!this.syncCache || Math.abs(t - this.syncCache.timeMs) > EPHEMERIS_REFRESH_MS) {
      this.syncCache = buildEphemerisFrame(date);
    }
    return this.syncCache;
  }

  dispose(): void {
    this.finishPrime();
    this.worker?.terminate();
    this.worker = null;
    this.onUpdate = undefined;
  }

  private request(dateMs: number): void {
    if (!this.worker || this.pending) return;
    this.pending = true;
    const req: WorkerRequest = { dateMs };
    this.worker.postMessage(req);
  }

  private disableWorker(reason: string): void {
    if (!this.workerFailed) {
      console.warn(`Worker effemeridi non disponibile, uso il fallback sincrono: ${reason}`);
    }
    this.workerFailed = true;
    this.pending = false;
    this.worker?.terminate();
    this.worker = null;
    this.latest = null;
    this.finishPrime();
    this.onUpdate?.();
  }
}
