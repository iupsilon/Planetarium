// Worker per gli eventi della timeline: eclissi e periheli richiedono
// molte ricerche astronomy-engine, quindi vengono calcolati fuori dal main
// thread per non bloccare l'interfaccia durante il cambio finestra.

import { timelineEventsInRange, type TimelineEvent } from '../core/events';

export interface EventsRequest {
  id: number;
  startMs: number;
  endMs: number;
  maxEvents: number;
}

export interface EventsResponse {
  id: number;
  events?: TimelineEvent[];
  error?: string;
}

self.onmessage = (ev: MessageEvent<EventsRequest>) => {
  const { id, startMs, endMs, maxEvents } = ev.data;
  try {
    const events = timelineEventsInRange(new Date(startMs), new Date(endMs), maxEvents);
    (self as unknown as Worker).postMessage({ id, events } satisfies EventsResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
    } satisfies EventsResponse);
  }
};
