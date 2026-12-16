import {validateRss} from './rss-data.js';

// The news ticker keeps the same feed list as the RSS card, plus how fast the line runs and whether each
// headline names its feed (source: true); by default only the headlines run.
export const SPEEDS = {slow:35, normal:60, fast:95}; // screen pixels per second
export const MAX_TICKER_ITEMS = 30;

export function validateTicker(data) {
  return validateRss(data) && (data.speed === undefined || Object.hasOwn(SPEEDS, data.speed)) &&
    (data.source === undefined || typeof data.source === 'boolean');
}

/** Seconds for one lap of the line: half the track (it holds two copies) at the chosen speed; at least 8 s. */
export function lapSeconds(trackWidth, speed = 'normal') {
  const pixels = Math.max(0, Number(trackWidth) || 0) / 2;
  return Math.max(8, Math.round(pixels / (SPEEDS[speed] ?? SPEEDS.normal) * 10) / 10);
}
