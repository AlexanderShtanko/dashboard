// Pure helpers for the analog clock widget: data check, hand angles and dial numbers. No DOM here.
// Data format v1: {seconds:boolean, numbers:'none'|'quarters'|'arabic'|'roman', zone:null|{tz,label}}.
// Without a zone the clock shows the device's own time.
import {isZone} from './clock-data.js';

export const NUMBER_STYLES = ['none', 'quarters', 'arabic', 'roman'];
export const isAnalog = data => !!data && typeof data.seconds === 'boolean' && NUMBER_STYLES.includes(data.numbers)
  && (data.zone === null || isZone(data.zone));

/** Hours, minutes, seconds and milliseconds of the wall clock in a zone; without tz, of the device. */
export function wallTime(date, tz) {
  if (!tz) return {h:date.getHours(), m:date.getMinutes(), s:date.getSeconds(), ms:date.getMilliseconds()};
  const format = new Intl.DateTimeFormat('en-GB', {timeZone:tz, hourCycle:'h23', hour:'2-digit', minute:'2-digit', second:'2-digit'});
  const p = Object.fromEntries(format.formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
  return {h:p.hour % 24, m:p.minute, s:p.second, ms:date.getMilliseconds()};
}

/** Angles of the hands in degrees, clockwise from 12. The hour and minute hands move smoothly; the second hand ticks. */
export function handAngles(date, tz) {
  const {h, m, s} = wallTime(date, tz);
  return {hour:((h % 12) + m / 60 + s / 3600) * 30, minute:(m + s / 60) * 6, second:s * 6};
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
/** The numbers on the dial: [{hour (0 = 12 o'clock), text}] for the chosen style. */
export function dialNumbers(style) {
  const hours = style === 'quarters' ? [0, 3, 6, 9] : style === 'arabic' || style === 'roman' ? [...Array(12).keys()] : [];
  return hours.map(hour => ({hour, text:style === 'roman' ? ROMAN[hour] : String(hour || 12)}));
}

/** Milliseconds until the next whole second, so the second hand moves with the clock. */
export const untilNextSecond = date => 1000 - date.getMilliseconds();
