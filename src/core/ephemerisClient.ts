// Client del worker effemeridi: al massimo una richiesta in volo, il main
// thread usa l'ultimo frame disponibile e ripete subito l'ultima data se nel
// frattempo l'orologio è avanzato. Fallback sincrono se il worker non parte.

import { buildEphemerisFrame, type EphemerisFrame } from './frame';
import type { WorkerRequest, WorkerResponse } from '../workers/ephemeris.worker';

export class EphemerisClient {
  private worker: Worker | null = null;
  private latest: EphemerisFrame | null = null;
  private syncCache: EphemerisFrame | null = null;
  private pending = false;
  private desiredMs = 0;
  private workerFailed = false;

  constructor() {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('../workers/ephemeris.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        this.pending = false;
        if (ev.data.frame) {
          this.latest = ev.data.frame;
          if (Math.abs(this.desiredMs - this.latest.timeMs) > 0.5) {
            this.request(this.desiredMs);
          }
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

  /** Frame più recente per la data richiesta (o calcolo sincrono di riserva). */
  sample(date: Date): EphemerisFrame {
    const t = date.getTime();
    this.desiredMs = t;
    if (this.worker && !this.workerFailed) {
      const due = !this.latest || Math.abs(t - this.latest.timeMs) > 0.5;
      if (due && !this.pending) this.request(t);
      if (this.latest) return this.latest;
    }
    // Fallback sincrono: riusa il frame se la data non è cambiata (es. in pausa).
    if (!this.syncCache || Math.abs(t - this.syncCache.timeMs) > 0.5) {
      this.syncCache = buildEphemerisFrame(date);
    }
    return this.syncCache;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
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
  }
}
