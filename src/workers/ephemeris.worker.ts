// Worker effemeridi: calcola uno snapshot completo per la data richiesta.
// Il main thread riceve il risultato e lo usa al frame successivo; se il worker
// non è disponibile resta il fallback sincrono.

import { buildEphemerisFrame, type EphemerisFrame } from '../core/frame';

export interface WorkerRequest {
  dateMs: number;
}

export interface WorkerResponse {
  frame?: EphemerisFrame;
  error?: string;
}

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (msg: WorkerResponse) => void;
};

ctx.onmessage = (ev) => {
  try {
    const date = new Date(ev.data.dateMs);
    const frame = buildEphemerisFrame(date);
    ctx.postMessage({ frame });
  } catch (err) {
    ctx.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
