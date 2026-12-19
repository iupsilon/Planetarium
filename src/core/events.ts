// Eventi per la timeline scrubbabile: eclissi solari/lunari e periheli
// delle comete periodiche. Tutto viene calcolato con astronomy-engine e con
// gli elementi cometari già usati dalla scena.

import { COMETS, cometPeriodDays, nextPerihelionDate } from './comets';
import {
  followingLunarEclipse,
  followingSolarEclipse,
  nextLunarEclipse,
  nextSolarEclipse,
  type EclipseInfo,
  type EclipseKind,
} from './eclipses';

export type TimelineEventKind = EclipseKind | 'perihelion';

export interface TimelineEvent {
  timeMs: number;
  date: Date;
  kind: TimelineEventKind;
  label: string;
  /** Dati strutturati per la localizzazione a runtime. */
  eclipseKind?: EclipseKind;
  eclipseType?: string;
  cometId?: string;
  /** Corpo da focalizzare saltando all'evento. */
  focusId: string;
}

const DAY_MS = 86400000;

function eclipseEvents(
  kind: EclipseKind,
  startMs: number,
  endMs: number,
  first: EclipseInfo,
  following: (prevPeak: Date) => EclipseInfo,
  maxIterations: number,
): TimelineEvent[] {
  const out: TimelineEvent[] = [];
  let e = first;
  let prevMs = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < maxIterations; i++) {
    const t = e.peak.getTime();
    if (!Number.isFinite(t) || t > endMs || t <= prevMs) break;
    prevMs = t;
    if (t >= startMs) {
      out.push({
        timeMs: t,
        date: e.peak,
        kind,
        label: `Eclissi ${kind === 'solar' ? 'solare' : 'lunare'} ${e.type}`,
        eclipseKind: kind,
        eclipseType: e.type,
        focusId: kind === 'solar' ? 'earth' : 'moon',
      });
    }
    try {
      e = following(e.peak);
    } catch {
      break;
    }
  }
  return out;
}

function solarEvents(startMs: number, endMs: number): TimelineEvent[] {
  try {
    return eclipseEvents(
      'solar',
      startMs,
      endMs,
      nextSolarEclipse(new Date(startMs)),
      followingSolarEclipse,
      400,
    );
  } catch {
    return [];
  }
}

function lunarEvents(startMs: number, endMs: number): TimelineEvent[] {
  try {
    return eclipseEvents(
      'lunar',
      startMs,
      endMs,
      nextLunarEclipse(new Date(startMs)),
      followingLunarEclipse,
      400,
    );
  } catch {
    return [];
  }
}

function perihelionEvents(startMs: number, endMs: number): TimelineEvent[] {
  const out: TimelineEvent[] = [];
  const start = new Date(startMs);
  for (const comet of COMETS) {
    const period = cometPeriodDays(comet);
    if (!(period > 0)) continue;
    const periodMs = period * DAY_MS;
    let next = nextPerihelionDate(comet, start);
    for (let guard = 0; next && next.getTime() < startMs && guard < 8; guard++) {
      next = new Date(next.getTime() + periodMs);
    }
    let count = 0;
    while (next && next.getTime() <= endMs && count < 120) {
      out.push({
        timeMs: next.getTime(),
        date: next,
        kind: 'perihelion',
        label: `${comet.name}: perielio`,
        cometId: comet.id,
        focusId: comet.id,
      });
      next = new Date(next.getTime() + periodMs);
      count++;
    }
  }
  return out;
}

/** Eventi ordinati nell'intervallo [start, end]. */
export function timelineEventsInRange(
  start: Date,
  end: Date,
  maxEvents = 400,
): TimelineEvent[] {
  const startMs = start.getTime();
  const endMs = end.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];
  const events = [
    ...solarEvents(startMs, endMs),
    ...lunarEvents(startMs, endMs),
    ...perihelionEvents(startMs, endMs),
  ].sort((a, b) => a.timeMs - b.timeMs);
  if (events.length <= maxEvents || maxEvents <= 1) {
    return events.length > maxEvents ? events.slice(0, Math.max(0, maxEvents)) : events;
  }
  // Se troppi eventi, campiona in modo uniforme includendo primo e ultimo.
  const out: TimelineEvent[] = [];
  const last = events.length - 1;
  for (let i = 0; i < maxEvents; i++) {
    out.push(events[Math.round((i * last) / (maxEvents - 1))]);
  }
  return out;
}
