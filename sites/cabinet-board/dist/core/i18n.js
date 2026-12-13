/**
 * Interface language: Russian (the source language of the code), English, French, German, Greek or Hebrew.
 *
 * Strings stay in Russian in the code and are looked up in the English dictionary (i18n-en.js):
 *   t('Удалить')                       → 'Delete' in English
 *   t('Удалено: {n}.', {n: 3})         → placeholders in braces
 *   plural(5, 'карточка|карточки|карточек') → 'cards' (dictionary holds 'card|cards')
 *   tk('Белый')                         → only marks a key for a list defined at load time; translate it with t() where it is shown.
 * The other languages (i18n-fr.js, i18n-de.js, i18n-el.js, i18n-he.js) translate the English text:
 *   FR['Delete'] = 'Supprimer'. Where one English word stands for two Russian ones, the dictionary
 *   also holds the Russian key: FR['Ясно'] = 'Dégagé' (the weather), while FR['Clear'] = 'Effacer'.
 *   A string missing there falls back to English.
 * Hebrew is written right to left: the page gets dir="rtl".
 * The choice is saved with the board (field `lang`), so it follows sync. Nothing saved: the browser language.
 */
import {EN} from './i18n-en.js';
import {FR} from './i18n-fr.js';
import {DE} from './i18n-de.js';
import {EL} from './i18n-el.js';
import {HE} from './i18n-he.js';

export const LANGS = [['en', 'English'], ['ru', 'Русский'], ['fr', 'Français'], ['de', 'Deutsch'], ['el', 'Ελληνικά'], ['he', 'עברית']];
const DICTS = {fr: FR, de: DE, el: EL, he: HE};
const LOCALES = {ru: 'ru-RU', en: 'en-GB', fr: 'fr-FR', de: 'de-DE', el: 'el-GR', he: 'he-IL'};
export const isLang = value => Object.hasOwn(LOCALES, value ?? '');
/** Text direction of a language. */
export const dirOf = lang => lang === 'he' ? 'rtl' : 'ltr';

let current = 'ru';
const listeners = new Set();

/** The language of the browser: Russian for ru / uk / be, one of the others when it matches, English otherwise. */
export function browserLang() {
  const list = globalThis.navigator?.languages?.length ? navigator.languages : [globalThis.navigator?.language || ''];
  for (const tag of list) {
    const code = String(tag).toLowerCase().split(/[-_]/)[0];
    if (['ru', 'uk', 'be'].includes(code)) return 'ru';
    if (code === 'iw') return 'he';
    if (isLang(code)) return code;
    if (code) return 'en';
  }
  return 'ru';
}
export const getLang = () => current;
/** BCP 47 tag for Intl formatters. */
export const locale = () => LOCALES[current];
/** Puts the language and its direction on the page. */
function markPage() {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  root.lang = current;
  root.dir = dirOf(current);
}
export function setLang(next) {
  next = isLang(next) ? next : browserLang();
  if (next === current) return false;
  current = next;
  markPage();
  for (const listener of listeners) listener(current);
  return true;
}
export function onLangChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }

const fill = (text, vars) => vars ? text.replace(/\{(\w+)\}/g, (all, key) => key in vars ? String(vars[key]) : all) : text;
/** The text in the current language; a string with no translation stays as it is (or English, for the dictionaries built on it). */
function translate(text, lang = current) {
  if (lang === 'ru') return text;
  const en = Object.hasOwn(EN, text) ? EN[text] : text;
  const dict = DICTS[lang];
  if (!dict) return en;
  if (Object.hasOwn(dict, text)) return dict[text];
  return Object.hasOwn(dict, en) ? dict[en] : en;
}
export function t(text, vars) {
  return fill(translate(text), vars);
}
export const tk = text => text;

// Default texts a board was made with (template titles, seed tasks and notes) follow a language switch; anything
// the person wrote stays as it is. A text counts as a default when it is exactly a string of the interface in the
// old language.
const reverse = {};
function reverseOf(lang) {
  if (reverse[lang]) return reverse[lang];
  const map = new Map();
  for (const key of Object.keys(EN)) { const text = translate(key, lang); if (!map.has(text)) map.set(text, key); }
  return reverse[lang] = map;
}
/** The same text in another language when it is one of the interface's own strings in `from`; otherwise unchanged. */
export function retranslate(text, from, to) {
  if (typeof text !== 'string' || !text || from === to || !isLang(from) || !isLang(to)) return text;
  const key = reverseOf(from).get(text);
  return key === undefined ? text : translate(key, to);
}
const TEXT_FIELDS = new Set(['title', 'text', 'body', 'task', 'description']);
function retranslateData(value, from, to) {
  if (Array.isArray(value)) { value.forEach(item => retranslateData(item, from, to)); return; }
  if (!value || typeof value !== 'object') return;
  for (const [field, inner] of Object.entries(value)) {
    if (typeof inner === 'string') { if (TEXT_FIELDS.has(field)) value[field] = retranslate(inner, from, to); }
    else retranslateData(inner, from, to);
  }
}
/** Rewrites the default texts of board nodes (in place) from one language into another. */
export function retranslateNodes(nodes, from, to) {
  if (from === to || !isLang(from) || !isLang(to)) return;
  for (const node of nodes) { node.title = retranslate(node.title, from, to); retranslateData(node.data, from, to); }
}

const rules = {};
const rulesOf = lang => rules[lang] ??= new Intl.PluralRules(lang);
/** The word for a count: forms are 'one|few|many' in Russian and 'one|other' in the other languages. */
export function plural(n, forms) {
  if (current !== 'ru') {
    const [one, other = one] = translate(forms).split('|');
    return rulesOf(current).select(n) === 'one' ? one : other;
  }
  const ruRules = rulesOf('ru');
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
