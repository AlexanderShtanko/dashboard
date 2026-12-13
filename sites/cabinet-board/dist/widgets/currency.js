import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {t,tk,getLang,locale} from '../core/i18n.js';
import {localDate} from './savings-data.js';
import {fetchRates, rateSnapshot} from './savings-rates.js';
import {MAX_QUOTES, validateCurrency, defaultCurrencies, dayBefore, changeOf, latestDate, convert, rateDigits, moveQuote} from './currency-data.js';

// Exchange rates against one base currency, with the change since the previous rate and a converter.
// Rates come from Frankfurter (central bank data); only the chosen currencies are saved with the board.

const HOUR = 60 * 60 * 1000;
const fill = (node, ...children) => node.replaceChildren(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
const failure = problem => problem?.code === 'EXTENSION_RELOAD_REQUIRED' ? problem.message
  : problem?.name === 'TimeoutError' || problem instanceof TypeError ? t('Нет связи с сервисом курсов.') : problem?.message || t('Не удалось загрузить курсы.');

let names = null, namesLang = null;
/** The currency's name in the interface language ("US Dollar"), or the code itself. */
function currencyName(code) {
  if (namesLang !== getLang()) { namesLang = getLang(); try { names = new Intl.DisplayNames([locale()], {type:'currency'}); } catch { names = null; } }
  try { return names?.of(code) || code; } catch { return code; }
}
function money(value, code) {
  const digits = rateDigits(value);
  try { return new Intl.NumberFormat(locale(), {style:'currency', currency:code, minimumFractionDigits:Math.min(2, digits), maximumFractionDigits:digits}).format(value); }
  catch { return value.toFixed(digits) + ' ' + code; }
}
function percent(change) {
  return new Intl.NumberFormat(locale(), {style:'percent', signDisplay:'exceptZero', minimumFractionDigits:2, maximumFractionDigits:2}).format(change);
}
function changeBadge(change) {
  if (change === null) return el('span', {class:'currency-change'});
  const side = Math.abs(change) < 0.00005 ? 'flat' : change > 0 ? 'up' : 'down';
  return el('span', {class:'currency-change ' + side, title:t('С прошлого курса')}, (side === 'up' ? '▲ ' : side === 'down' ? '▼ ' : '') + percent(change));
}

/** Today's rates and the ones of the day before, kept fresh while the card or the screen is visible. */
function loader(ctx, paint) {
  let disposed = false, loading = false;
  async function load(force = false) {
    const {base, quotes} = ctx.latest().data;
    if (loading) return;
    const today = localDate(), cached = rateSnapshot(base, today);
    const cachedBefore = () => { const date = latestDate(cached.rates, quotes); return date ? rateSnapshot(base, dayBefore(date)).rates : {}; };
    paint({base, quotes, rates:cached.rates, before:cachedBefore(), loading:!cached.fresh || force});
    if (cached.fresh && !force && Object.keys(cachedBefore()).length) return;
    loading = true;
    try {
      const rates = await fetchRates(base, today, {force});
      const date = latestDate(rates, quotes);
      let before = {};
      if (date) try { before = await fetchRates(base, dayBefore(date)); } catch { /* No change shown; the rates still are. */ }
      const now = ctx.latest().data;
      if (!disposed && now.base === base) paint({base, quotes:now.quotes, rates, before});
    } catch (problem) {
      if (!disposed) paint({base, quotes, rates:cached.rates, before:cachedBefore(), error:failure(problem)});
    } finally { loading = false; }
  }
  const interval = setInterval(() => { if (document.visibilityState === 'visible') load(); }, HOUR);
  const visible = () => { if (document.visibilityState === 'visible') load(); };
  document.addEventListener('visibilitychange', visible);
  return {load, dispose() { disposed = true;clearInterval(interval);document.removeEventListener('visibilitychange', visible); }};
}

function rateRow(code, base, rates, before, extra = null) {
  const now = rates[code]?.rate;
  return el('li', {class:'currency-row'},
    el('span', {class:'currency-code'}, code),
    el('span', {class:'currency-name muted'}, currencyName(code)),
    el('span', {class:'currency-rate'}, Number.isFinite(now) ? money(now, base) : '—'),
    changeBadge(changeOf(now, before[code]?.rate)), extra);
}

function currencySelect(codes, value, label, onChange) {
  const select = el('select', {'aria-label':label, onChange:event => onChange(event.target.value)},
    codes.map(code => el('option', {value:code}, code + ' · ' + currencyName(code))));
  select.value = value;
  return select;
}

export const currency = {
  type:'currency', version:1, title:tk('Курсы валют'),
  description:tk('Курсы валют по данным центробанков и конвертер.'),
  icon:'currency', size:{w:300,h:280}, minSize:{w:220,h:170},
  createData:() => defaultCurrencies(getLang()),
  validate:validateCurrency,
  renderCard(ctx) {
    const element = el('div', {class:'currency-card'});
    const data = loader(ctx, ({base, quotes, rates, before, error, loading}) => {
      const date = latestDate(rates, quotes);
      fill(element, 
        el('div', {class:'currency-base muted'}, t('За 1 единицу, в {code}', {code:base})),
        quotes.length ? el('ul', {class:'currency-list card-scroll'}, quotes.map(code => rateRow(code, base, rates, before)))
          : el('button', {type:'button', class:'text-button', onClick:ctx.open}, t('Добавить валюту')),
        el('p', {class:'muted currency-note', role:'status'}, error ? (date ? t('Не обновилось: {error}', {error}) : error)
          : date ? t('Курс на {date}', {date:new Intl.DateTimeFormat(locale(), {day:'numeric', month:'short'}).format(new Date(date + 'T12:00:00Z'))})
          : loading ? t('Загружаем курсы…') : ''),
        error && !date ? el('button', {type:'button', class:'text-button', onClick:() => data.load(true)}, t('Повторить')) : null);
    });
    data.load();
    return {element, dispose:data.dispose};
  },
  renderScreen(ctx) {
    const root = el('div', {class:'currency-layout'});
    let amount = 100, from = null, to = null, latest = {rates:{}, before:{}};
    const save = next => { ctx.update({...ctx.latest().data, ...next}, {render:false}); data.load(); };
    const data = loader(ctx, state => { latest = state; paint(); });
    function paint() {
      const {base, quotes, rates, before, error, loading} = latest;
      if (!base) return;
      const known = [...new Set([base, ...quotes, ...Object.keys(rates)])].sort();
      if (!known.includes(from)) from = quotes[0] ?? base;
      if (!known.includes(to)) to = base;
      const result = convert(amount, from, to, base, rates);
      const amountInput = el('input', {type:'number', inputmode:'decimal', min:'0', step:'any', value:String(amount), 'aria-label':t('Сумма'),
        onInput:event => { amount = Number(event.target.value.replace(',', '.'));out.textContent = shown(); }});
      const shown = () => { const value = convert(amount, from, to, base, rates); return value === null ? '—' : money(value, to); };
      const out = el('output', {class:'currency-result'}, result === null ? '—' : money(result, to));
      const swap = el('button', {type:'button', class:'icon-button', 'aria-label':t('Поменять местами'), title:t('Поменять местами'),
        onClick:() => { [from, to] = [to, from];paint(); }}, icon('swap'));
      const converter = el('section', {class:'currency-converter'},
        el('h2', {}, t('Конвертер')),
        el('div', {class:'currency-convert-row'}, amountInput, currencySelect(known, from, t('Из валюты'), code => { from = code;paint(); }), swap,
          currencySelect(known, to, t('В валюту'), code => { to = code;paint(); })),
        out);
      const rows = quotes.map((code, index) => rateRow(code, base, rates, before, el('span', {class:'currency-row-actions'},
        el('button', {type:'button', class:'icon-button', 'aria-label':t('Выше'), title:t('Выше'), disabled:index === 0, onClick:() => save({quotes:moveQuote(quotes, code, -1)})}, icon('up')),
        el('button', {type:'button', class:'icon-button', 'aria-label':t('Убрать {code}', {code}), title:t('Убрать'), onClick:() => save({quotes:quotes.filter(q => q !== code)})}, icon('close')))));
      const addable = known.filter(code => code !== base && !quotes.includes(code));
      const adder = addable.length && quotes.length < MAX_QUOTES ? currencySelect(['', ...addable], '', t('Добавить валюту'), code => { if (code) save({quotes:[...quotes, code]}); }) : null;
      if (adder) adder.firstChild.textContent = t('Добавить валюту…');
      const baseSelect = currencySelect(known, base, t('Базовая валюта'), code => save({base:code, quotes:quotes.filter(q => q !== code)}));
      fill(root, converter,
        el('section', {class:'currency-rates'},
          el('div', {class:'currency-rates-head'}, el('h2', {}, t('Курсы')), el('label', {class:'currency-base-pick'}, el('span', {class:'muted'}, t('Базовая валюта')), baseSelect)),
          el('ul', {class:'currency-list currency-list-screen'}, rows),
          adder,
          el('p', {class:'muted currency-note', role:'status'}, error ? t('Не обновилось: {error}', {error}) : loading ? t('Обновляем…') : ''),
          el('button', {type:'button', class:'text-button', onClick:() => data.load(true)}, t('Обновить'))),
        el('p', {class:'muted weather-credit'}, t('Курсы: '), el('a', {href:'https://frankfurter.dev/', target:'_blank', rel:'noopener noreferrer'}, 'Frankfurter')));
    }
    data.load();
    return {element:root, dispose:data.dispose};
  },
};
