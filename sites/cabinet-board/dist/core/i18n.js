/**
 * Interface language: Russian (the source language of the code) or English.
 *
 * Strings stay in Russian in the code and are looked up in the English dictionary (i18n-en.js):
 *   t('Удалить')                       → 'Delete' in English
 *   t('Удалено: {n}.', {n: 3})         → placeholders in braces
 *   plural(5, 'карточка|карточки|карточек') → 'cards' (dictionary holds 'card|cards')
 *   tk('Белый')                         → only marks a key for a list defined at load time; translate it with t() where it is shown.
 * The choice is saved with the board (field `lang`), so it follows sync. Nothing saved: the browser language.
 */
import {EN} from './i18n-en.js';

export const LANGS = [['en', 'English'], ['ru', 'Русский']];
export const isLang = value => value === 'en' || value === 'ru';

let current = 'ru';
const listeners = new Set();

/** The language of the browser: Russian for ru / uk / be, English otherwise. */
export function browserLang() {
  const list = globalThis.navigator?.languages?.length ? navigator.languages : [globalThis.navigator?.language || ''];
  for (const tag of list) {
    const code = String(tag).toLowerCase().split(/[-_]/)[0];
    if (['ru', 'uk', 'be'].includes(code)) return 'ru';
    if (code) return 'en';
  }
  return 'ru';
}
export const getLang = () => current;
/** BCP 47 tag for Intl formatters. */
export const locale = () => current === 'ru' ? 'ru-RU' : 'en-GB';
export function setLang(next) {
  next = isLang(next) ? next : browserLang();
  if (next === current) return false;
  current = next;
  if (globalThis.document?.documentElement) document.documentElement.lang = current;
  for (const listener of listeners) listener(current);
  return true;
}
export function onLangChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }

const fill = (text, vars) => vars ? text.replace(/\{(\w+)\}/g, (all, key) => key in vars ? String(vars[key]) : all) : text;
export function t(text, vars) {
  return fill(current === 'en' && Object.hasOwn(EN, text) ? EN[text] : text, vars);
}
export const tk = text => text;

const ruRules = new Intl.PluralRules('ru'), enRules = new Intl.PluralRules('en');
/** The word for a count: forms are 'one|few|many' in Russian and 'one|other' in English. */
export function plural(n, forms) {
  if (current === 'en') {
    const [one, other = one] = (Object.hasOwn(EN, forms) ? EN[forms] : forms).split('|');
    return enRules.select(n) === 'one' ? one : other;
  }
  const [one, few = one, many = few] = forms.split('|');
  const rule = ruRules.select(n);
  return rule === 'one' ? one : rule === 'few' ? few : many;
}

/** An Intl formatter that is rebuilt when the language changes: fmt(o => new Intl.DateTimeFormat(locale(), o), {...}). */
export function formatter(make) {
  let lang, value;
  return () => { if (lang !== current) { lang = current; value = make(locale()); } return value; };
}
/** First letter up, in the current language. */
export const capitalize = text => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);

/**
 * Translates the static page (index.html): text nodes and the title / aria-label / placeholder attributes.
 * The first call, made before the app draws anything, records the Russian originals; later calls only
 * revisit those, so cards and other things people typed are never looked up in the dictionary.
 * A value the code has changed since the last pass is left alone: the code writes it already translated.
 */
const ATTRS = ['title', 'aria-label', 'placeholder'];
const cyrillic = /[А-Яа-яЁё]/;
let staticEntries = null;
export function localizeDom(root = globalThis.document?.body) {
  if (!root) return;
  if (!staticEntries) {
    staticEntries = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === 3) { if (cyrillic.test(node.nodeValue)) staticEntries.push({node, raw: node.nodeValue, applied: node.nodeValue}); continue; }
      if (node.nodeType !== 1) continue;
      for (const name of ATTRS) {
        const value = node.getAttribute(name);
        if (value && cyrillic.test(value)) staticEntries.push({node, name, raw: value, applied: value});
      }
    }
    const title = document.querySelector('title');
    if (title) staticEntries.push({node: title.firstChild, raw: title.textContent, applied: title.textContent});
  }
  for (const entry of staticEntries) {
    const {node, name} = entry;
    if (!node || entry.skip) continue;
    const value = name ? node.getAttribute(name) : node.nodeValue;
    if (value !== entry.applied) { entry.skip = true; continue; }
    const key = entry.raw.trim(), next = entry.raw.replace(key, t(key));
    if (name) node.setAttribute(name, next); else node.nodeValue = next;
    entry.applied = next;
  }
}
