// Formattazione locale di distanze, periodi, angoli e durate.

import {
  formatInt,
  formatNumber,
  formatSig,
  t,
  tf,
} from './i18n';
import { AU_KM } from './core/scale';

export const fmtDistance = (au: number): string =>
  tf('fmtDistance', {
    au: au < 0.01 ? formatSig(au) : formatNumber(au),
    unitAU: t('unitAU'),
    km: formatInt(au * AU_KM),
  });

export const fmtDistanceAU = (au: number): string =>
  tf('fmtDistanceAU', {
    au: au < 0.01 ? formatSig(au) : formatNumber(au),
    unitAU: t('unitAU'),
  });

export const fmtLightTime = (sec: number): string => {
  if (sec < 60) return tf('fmtSeconds', { v: formatNumber(sec) });
  if (sec < 3600) return tf('fmtMinutes', { v: formatNumber(sec / 60) });
  return tf('fmtHours', { v: formatNumber(sec / 3600) });
};

export const fmtPeriod = (days: number): string => {
  if (days >= 365) {
    const years = days / 365.25;
    return Math.abs(years - 1) < 0.05
      ? tf('fmtYearOne', { v: formatNumber(years) })
      : tf('fmtYears', { v: formatNumber(years) });
  }
  if (days >= 1) return tf('fmtDays', { v: formatNumber(days) });
  const totalMinutes = Math.round(days * 1440);
  if (totalMinutes < 60) return tf('fmtMinutes', { v: formatNumber(days * 1440) });
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return tf('fmtDurationHM', {
    hours: formatNumber(hours),
    minutes: formatNumber(minutes),
  });
};

export const fmtPeriodYearsDays = (days: number): string => {
  const years = days / 365.25;
  const vals = { v: formatNumber(years), days: formatNumber(days) };
  return Math.abs(years - 1) < 0.05 ? tf('fmtYearDaysOne', vals) : tf('fmtYearsDays', vals);
};

export const fmtAngle = (deg: number): string => {
  if (deg >= 1) return `${formatNumber(deg)}°`;
  const arcsec = deg * 3600;
  return arcsec >= 1 ? `${formatNumber(arcsec)}″` : `${formatSig(arcsec)}″`;
};

export const fmtRotation = (hours: number): string => {
  const abs = Math.abs(hours);
  const suffix = hours < 0 ? ` (${t('dpRetrograde')})` : '';
  return abs >= 48
    ? `${tf('fmtDays', { v: formatNumber(abs / 24) })}${suffix}`
    : `${tf('fmtHours', { v: formatNumber(abs) })}${suffix}`;
};
