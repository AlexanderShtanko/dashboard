import {isCurrency} from './savings-data.js';

// Exchange rates card: one base currency and the currencies to show against it. Rates themselves are
// fetched from Frankfurter (see savings-rates.js) and kept only in this device's cache.
export const MAX_QUOTES = 12;

export function validateCurrency(data) {
  return !!data && typeof data === 'object' && isCurrency(data.base) && Array.isArray(data.quotes) &&
    data.quotes.length <= MAX_QUOTES && data.quotes.every(code => isCurrency(code) && code !== data.base) &&
    new Set(data.quotes).size === data.quotes.length;
}

const DEFAULTS = {
  ru:{base:'RUB', quotes:['USD','EUR','CNY']},
  he:{base:'ILS', quotes:['USD','EUR','GBP']},
  fr:{base:'EUR', quotes:['USD','GBP','CHF']},
  de:{base:'EUR', quotes:['USD','GBP','CHF']},
  el:{base:'EUR', quotes:['USD','GBP','CHF']},
  en:{base:'USD', quotes:['EUR','GBP','JPY','CNY']},
};
/** The first set of currencies, by interface language. */
export const defaultCurrencies = lang => structuredClone(DEFAULTS[lang] ?? DEFAULTS.en);

/** The calendar day before an ISO date (YYYY-MM-DD), for the "since the previous rate" change. */
export function dayBefore(date) {
  const day = new Date(date + 'T12:00:00Z');
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}
/** Relative change from before to now, or null when it cannot be told. */
export function changeOf(now, before) {
  if (!Number.isFinite(now) || !Number.isFinite(before) || before <= 0) return null;
  return (now - before) / before;
}
/** The newest rate date among the shown currencies. */
export function latestDate(rates, quotes) {
  return quotes.map(code => rates[code]?.date).filter(Boolean).sort().at(-1) ?? null;
}
/** How much of `to` one gets for `amount` of `from`, with rates given in base units per unit of each currency. */
export function convert(amount, from, to, base, rates) {
  const inBase = code => code === base ? 1 : rates[code]?.rate;
  const a = inBase(from), b = inBase(to);
  if (!Number.isFinite(amount) || !a || !b) return null;
  return amount * a / b;
}
/** Digits enough to tell small rates apart (0.0067) without long tails on big ones (92.41). */
export function rateDigits(value) {
  const size = Math.abs(value);
  return size >= 10 ? 2 : size >= 1 ? 3 : size >= 0.01 ? 4 : 6;
}
export function moveQuote(quotes, code, step) {
  const index = quotes.indexOf(code), target = index + step;
  if (index < 0 || target < 0 || target >= quotes.length) return quotes;
  const next = [...quotes];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
