import {el} from '../core/dom.js';
import {icon} from '../core/icons.js';
import {openDialog, moreButton, contextMenu, openMenu, sortable} from '../core/ui.js';
import {maxAccounts, maxBalances, localDate, isCurrency, isBalanceDate, isBalanceAmount, isRate, parseDecimal, validateSavings, balanceOn, savingsTotal, rebaseRates, neededRateCodes, reorderAccounts, shiftAccount} from './savings-data.js';
import {rateSnapshot, fetchRates} from './savings-rates.js';
import {t, tk, formatter, locale} from '../core/i18n.js';

const commonCurrencies = ['EUR', 'USD', 'RUB', 'GBP', 'CHF', 'JPY', 'CNY', 'CAD', 'AUD', 'AED', 'TRY', 'PLN', 'UAH', 'KZT', 'GEL'];
const defaultColors = ['#1a73e8', '#188038', '#e37400', '#9334e6', '#007b83'];
const dateFormat = formatter(lang => new Intl.DateTimeFormat(lang, {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}));
const showDate = day => dateFormat().format(new Date(`${day}T00:00:00Z`));
const money = (amount, currency) => new Intl.NumberFormat(locale(), {
  style:'currency', currency, currencyDisplay:'code', minimumFractionDigits:0,
}).format(amount);

function field(label, input) {
  return el('label', {class:'field'}, el('span', {}, label), input);
}

function currencyInput(value, id) {
  return el('input', {value, maxlength:3, pattern:'[A-Za-z]{3}', list:id, required:true, placeholder:'EUR', autocapitalize:'characters', spellcheck:'false'});
}


function totalMessage(data, result) {
  if (result.missing.length) return t('Укажите курс для {codes} в «Валюта и курсы».', {codes: result.missing.join(', ')});
  if (!data.accounts.length) return '';
  if (!result.recorded) return t('Нет остатков на эту дату.');
  const ignored = data.accounts.length - result.recorded;
  return ignored ? t('Счетов без записей на эту дату: {n}.', {n: ignored}) : '';
}

function showTotal(data, day, amount, message, source, refresh) {
  let active = true;
  const today = localDate();
  const rateDay = day > today ? today : day;
  const codes = neededRateCodes(data, day);
  const cached = codes.length ? rateSnapshot(data.totalCurrency, rateDay) : {rates:{},fresh:true};
  let rates = cached.rates;

  function paint(state = '') {
    const result = savingsTotal(data, day, rates);
    amount.textContent = result.amount === null ? '—' : money(result.amount, data.totalCurrency);
    message.textContent = result.missing.length && state === 'loading'
      ? t('Загружаем курсы…') : totalMessage(data, result);
    const online = codes.filter(code => rates[code]);
    const manual = codes.filter(code => !rates[code] && isRate(data.rates[code]));
    const dates = [...new Set(online.map(code => rates[code].date))].sort();
    const dateLabel = dates.length === 1 ? showDate(dates[0])
      : dates.length > 1 ? `${showDate(dates[0])} — ${showDate(dates.at(-1))}` : '';
    const labels = [];
    if (online.length) labels.push(`${state === 'failed' || state === 'reload' ? t('Сохранённые курсы Frankfurter') : 'Frankfurter'} · ${dateLabel}`);
    if (manual.length) labels.push(`${t('Ручной курс')} · ${manual.join(', ')}`);
    if (state === 'failed' && !online.length) labels.push(t('Не удалось загрузить курсы.'));
    if (state === 'reload') labels.push(t('Перезагрузи «Personal board» на странице chrome://extensions/ и открой новую вкладку.'));
    source.textContent = labels.join(' · ');
    if (refresh) refresh.disabled = state === 'loading';
  }

  function load(force = false) {
    paint('loading');
    fetchRates(data.totalCurrency, rateDay, {force}).then(result => {
      if (!active) return;
      rates = result;
      paint();
    }, error => {if (active) paint(error?.code === 'EXTENSION_RELOAD_REQUIRED' ? 'reload' : 'failed');});
  }

  if (refresh) {
    refresh.hidden = !codes.length;
    refresh.onclick = () => load(true);
  }
  if (!cached.fresh) load();
  else paint();
  return () => {active = false;};
}

const shortDate = formatter(lang => new Intl.DateTimeFormat(lang, {day:'numeric', month:'short', timeZone:'UTC'}));
const showShort = day => shortDate().format(new Date(`${day}T00:00:00Z`));
const amountText = value => String(value).replace('.', ',');

/** Screen actions. Every dialog follows the same pattern as Chrome's «Добавить ярлык». */
function savingsActions(ctx, render, getDay) {
  const data = () => ctx.latest().data;
  function save(patch, message, undo) {
    ctx.update({...data(), ...patch}, {render:false, silent:true});
    render();
    if (message) ctx.feedback?.(message, undo ? {label:t('Отменить'), run:undo} : undefined);
  }
  const patchAccount = (id, fields) => data().accounts.map(item => item.id === id ? {...item, ...fields} : item);
  const account = id => data().accounts.find(item => item.id === id);

  function editAccount(existing = null) {
    const current = data();
    const listId = 'savings-currencies-dialog';
    const name = el('input', {value:existing?.name ?? '', maxlength:80, autocomplete:'off'});
    const currency = el('input', {value:existing?.currency ?? current.totalCurrency, maxlength:3, list:listId, placeholder:'EUR', autocapitalize:'characters', spellcheck:'false'});
    const color = el('input', {type:'color', value:existing?.color ?? defaultColors[current.accounts.length % defaultColors.length]});
    if (existing?.balances.length) currency.readOnly = true;
    openDialog({
      title:existing ? t('Изменить счёт') : t('Новый счёт'),
      body:[el('datalist', {id:listId}, commonCurrencies.map(code => el('option', {value:code}))),
        field(t('Название'), name),
        el('div', {class:'savings-dialog-row'}, field(t('Валюта'), currency), field(t('Цвет'), color)),
        existing?.balances.length ? el('p', {class:'muted'}, t('Валюту нельзя поменять, пока у счёта есть записи.')) : null],
      submitLabel:existing ? t('Сохранить') : t('Добавить'),
      remove:existing ? {label:t('Удалить счёт'), run:() => removeAccount(existing.id)} : null,
      onSubmit:() => {
        const code = currency.value.trim().toUpperCase();
        if (!name.value.trim()) return t('Введите название счёта.');
        if (!isCurrency(code)) return t('Укажите трёхбуквенный код валюты, например EUR.');
        const fields = {name:name.value.trim(), currency:code, color:color.value};
        if (existing) {save({accounts:patchAccount(existing.id, fields)});return;}
        if (data().accounts.length >= maxAccounts) return t('Можно завести до {n} счетов.', {n: maxAccounts});
        const id = crypto.randomUUID();
        save({accounts:[...data().accounts, {...fields, id, balances:[]}]});
        record(id);
      },
    });
  }

  function removeAccount(id) {
    const list = data().accounts, index = list.findIndex(item => item.id === id);
    if (index < 0) return;
    const removed = list[index];
    save({accounts:list.filter(item => item.id !== id)}, t('Счёт «{name}» удалён вместе с записями.', {name: removed.name}), () => {
      const current = data().accounts;
      if (current.some(item => item.id === id) || current.length >= maxAccounts) return;
      const next = current.slice();next.splice(Math.min(index, next.length), 0, removed);save({accounts:next});
    });
  }

  function record(id, preset = {}) {
    const target = account(id);
    if (!target) return;
    const today = localDate();
    const day = preset.date ?? (getDay() > today ? today : getDay());
    const latest = balanceOn(target, '9999-12-31');
    const date = el('input', {type:'date', value:day, required:true});
    const amount = el('input', {inputmode:'decimal', maxlength:30, placeholder:latest ? amountText(latest.amount) : '0', value:preset.amount === undefined ? '' : amountText(preset.amount), autocomplete:'off'});
    const note = el('p', {class:'muted savings-replace'});
    const check = () => {
      const existing = account(id)?.balances.find(entry => entry.date === date.value);
      note.textContent = existing && preset.date !== date.value ? t('За {date} уже записано {amount}. Запись будет заменена.', {date: showDate(date.value), amount: money(existing.amount, target.currency)}) : '';
    };
    date.addEventListener('input', check);check();
    openDialog({
      title:preset.date ? t('Изменить запись') : t('Записать остаток'),
      className:'savings-record-dialog',
      body:[el('p', {class:'savings-dialog-account'}, el('span', {class:'savings-dot', style:`--account-color:${target.color}`}), target.name, el('span', {class:'muted'}, ' · ' + target.currency)),
        el('div', {class:'savings-dialog-row'}, field(t('Дата'), date), field(t('Сумма, {currency}', {currency: target.currency}), amount)), note],
      submitLabel:t('Сохранить'),
      focus:amount,
      onSubmit:() => {
        const value = parseDecimal(amount.value);
        if (!isBalanceDate(date.value)) return t('Укажите дату.');
        if (!isBalanceAmount(value)) return t('Введите сумму, например 1200 или 1200,50.');
        const current = account(id);
        if (!current) return;
        let balances = current.balances.filter(entry => entry.date !== date.value && entry.date !== preset.date);
        if (balances.length >= maxBalances) return t('Достигнут лимит записей: {n}.', {n: maxBalances});
        balances = [...balances, {date:date.value, amount:value}];
        save({accounts:patchAccount(id, {balances})});
      },
    });
  }

  function history(id) {
    const target = account(id);
    if (!target) return;
    const list = el('ul', {class:'savings-history'});
    const paint = () => {
      const current = account(id);
      if (!current) {view.close();return;}
      const rows = [...current.balances].sort((a, b) => b.date.localeCompare(a.date));
      list.replaceChildren(...(rows.length ? rows.map(entry => el('li', {},
        el('time', {datetime:entry.date}, showDate(entry.date)),
        el('span', {}, money(entry.amount, current.currency)),
        el('span', {class:'savings-history-actions'},
          el('button', {type:'button', class:'icon-button', 'aria-label':t('Изменить запись за {date}', {date: showDate(entry.date)}), title:t('Изменить'),
            onClick:() => {view.close();record(id, entry);}}, icon('edit')),
          el('button', {type:'button', class:'icon-button danger', 'aria-label':t('Удалить запись за {date}', {date: showDate(entry.date)}), title:t('Удалить'),
            onClick:() => {
              save({accounts:patchAccount(id, {balances:account(id).balances.filter(item => item.date !== entry.date)})},
                t('Запись за {date} удалена.', {date: showDate(entry.date)}), () => {
                  const now = account(id);
                  if (!now || now.balances.some(item => item.date === entry.date) || now.balances.length >= maxBalances) return;
                  save({accounts:patchAccount(id, {balances:[...now.balances, entry]})});
                  paint();
                });
              paint();
            }}, icon('trash'))))) : [el('li', {class:'muted savings-history-empty'}, t('Записей пока нет.'))]));
    };
    const view = openDialog({title:t('История') + ' · ' + target.name, body:[list,
      el('button', {type:'button', class:'add-row-button', onClick:() => {view.close();record(id);}}, el('span', {class:'add-row-icon', 'aria-hidden':'true'}, icon('plus')), t('Записать остаток'))],
      submitLabel:null, className:'savings-history-dialog'});
    paint();
  }

  function rates() {
    const current = data();
    const listId = 'savings-currencies-rates';
    const currency = el('input', {value:current.totalCurrency, maxlength:3, list:listId, placeholder:'EUR', autocapitalize:'characters', spellcheck:'false'});
    const codes = [...new Set(current.accounts.map(item => item.currency))].sort().filter(code => code !== current.totalCurrency);
    const inputs = codes.map(code => ({code, input:el('input', {inputmode:'decimal', maxlength:28, value:current.rates[code] === undefined ? '' : amountText(current.rates[code]), placeholder:t('авто')})}));
    openDialog({
      title:tk('Валюта и курсы'),
      body:[el('datalist', {id:listId}, commonCurrencies.map(code => el('option', {value:code}))),
        field(t('Валюта итога'), currency),
        inputs.length ? el('div', {class:'savings-rate-fields'}, inputs.map(({code, input}) => field(t('1 {code} в {total}', {code, total: current.totalCurrency}), input))) : null],
      submitLabel:t('Сохранить'),
      onSubmit:() => {
        const totalCurrency = currency.value.trim().toUpperCase();
        if (!isCurrency(totalCurrency)) return t('Укажите трёхбуквенный код валюты.');
        const next = {...data().rates};
        for (const {code, input} of inputs) {
          if (!input.value.trim()) {delete next[code];continue;}
          const rate = parseDecimal(input.value);
          if (!isRate(rate)) return t('Укажите положительный курс для {code}.', {code});
          next[code] = rate;
        }
        save({totalCurrency, rates:rebaseRates(next, data().totalCurrency, totalCurrency)});
      },
    });
  }

  function reorder(order) {
    const before = data().accounts, next = reorderAccounts(before, order);
    if (next === before) {render();return;}
    save({accounts:next}, t('Порядок счетов изменён.'), () => restoreOrder(before));
  }

  function shift(id, step) {
    const before = data().accounts, next = shiftAccount(before, id, step);
    if (next !== before) save({accounts:next});
  }

  // Undo puts the accounts back in the old order, keeping any changes made since.
  function restoreOrder(before) {
    const current = data().accounts, rank = new Map(before.map((item, i) => [item.id, i]));
    const next = current.slice().sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
    save({accounts:next});
  }

  function menu(item) {
    const list = data().accounts, index = list.findIndex(other => other.id === item.id);
    return {title:item.name, items:[
      {label:t('Записать остаток'), icon:'plus', run:() => record(item.id)},
      {label:t('История'), icon:'history', disabled:!item.balances.length, run:() => history(item.id)},
      {label:t('Изменить'), icon:'edit', run:() => editAccount(item)},
      ...(list.length > 1 ? [
        {label:t('Выше'), icon:'arrow-up', disabled:index <= 0, run:() => shift(item.id, -1)},
        {label:t('Ниже'), icon:'arrow-down', disabled:index < 0 || index >= list.length - 1, run:() => shift(item.id, 1)},
      ] : []),
      {label:t('Удалить'), icon:'trash', danger:true, run:() => removeAccount(item.id)},
    ]};
  }
  return {editAccount, record, history, rates, menu, reorder};
}

export const savings = {
  type:'savings', version:1, title:tk('Накопления'), icon:'savings', tone:'sage', size:{w:320,h:220},
  minSize:{w:240,h:185},
  description:tk('Остатки по счетам на разные даты и общий итог в выбранной валюте.'),
  createData:()=>({totalCurrency:'EUR', accounts:[], rates:{}}),
  validate:validateSavings,
  renderCard({node,open}) {
    const data = node.data, today = localDate();
    const amount = el('strong', {class:'savings-total'});
    const message = el('span', {class:'muted savings-rate-message'});
    const source = el('span', {class:'muted savings-rate-message savings-rate-source'});
    const accounts = data.accounts.slice(0, 3).map(item => {
      const balance = balanceOn(item, today);
      return el('span', {class:'savings-mini'}, el('span', {class:'savings-dot', style:`--account-color:${item.color}`}),
        el('span', {class:'savings-mini-name'}, item.name), el('span', {class:'savings-mini-amount'}, balance ? money(balance.amount, item.currency) : '—'));
    });
    const element = el('button', {class:'savings-preview', onClick:open, 'aria-label':t('Открыть накопления: {title}', {title: node.title})},
      el('span', {class:'muted'}, t('Итого') + ' · ' + data.totalCurrency), amount, message,
      accounts.length ? el('span', {class:'savings-mini-list'}, accounts, data.accounts.length > 3 ? el('span', {class:'muted savings-mini-more'}, t('и ещё {n}', {n: data.accounts.length - 3})) : null) : null,
      source);
    const dispose = showTotal(data, today, amount, message, source);
    return {element, dispose};
  },
  renderScreen(ctx) {
    const root = el('div', {class:'savings-screen'});
    let day = localDate(), stopRates, stopSort;
    const api = savingsActions(ctx, () => render(), () => day);
    function render() {
      stopRates?.();stopSort?.();stopSort = null;
      const data = ctx.latest().data, today = localDate();
      const amount = el('p', {class:'savings-total', 'aria-live':'polite'});
      const message = el('p', {class:'muted savings-rate-message', role:'status'});
      const source = el('p', {class:'muted savings-rate-message savings-rate-source'});
      const refresh = el('button', {type:'button', class:'text-button'}, t('Обновить курсы'));
      const asOf = el('input', {type:'date', value:day, 'aria-label':t('Итог на дату'), onChange:event => {
        if (!isBalanceDate(event.target.value)) {event.target.value = day;return;}
        day = event.target.value;render();root.querySelector('.savings-asof input')?.focus({preventScroll:true});
      }});
      const summary = el('section', {class:'savings-summary', 'aria-label':t('Общий итог')},
        el('div', {}, el('h2', {}, t('Итого') + ' · ' + data.totalCurrency), amount, message, source, refresh),
        el('div', {class:'savings-summary-side'},
          data.accounts.length ? el('label', {class:'field savings-asof'}, el('span', {}, t('На дату')), asOf) : null,
          day !== today ? el('button', {type:'button', class:'text-button', onClick:() => {day = today;render();}}, t('Сегодня')) : null,
          el('button', {type:'button', class:'button', onClick:api.rates}, icon('sliders'), t('Валюта и курсы'))));
      stopRates = showTotal(data, day, amount, message, source, refresh);
      const list = el('ul', {class:'savings-list', 'aria-label':t('Счета')}, data.accounts.map((item, index) => {
        const balance = balanceOn(item, day);
        const more = moreButton(t('Действия со счётом: {name}', {name: item.name}), () => api.menu(item));
        const row = el('li', {class:'savings-row', 'data-index':index, 'data-account':item.id},
          el('span', {class:'savings-dot', style:`--account-color:${item.color}`, 'aria-hidden':'true'}),
          el('button', {type:'button', class:'savings-row-main', onClick:() => item.balances.length ? api.history(item.id) : api.record(item.id)},
            el('strong', {}, item.name),
            el('small', {class:'muted'}, item.currency + ' · ' + (balance ? (balance.date === day ? (day === today ? t('запись сегодня') : t('запись на эту дату')) : t('запись от {date}', {date: showShort(balance.date)})) : t('нет записей')))),
          el('span', {class:'savings-row-amount'}, balance ? money(balance.amount, item.currency) : '—'),
          el('button', {type:'button', class:'button savings-row-record', onClick:() => api.record(item.id), 'aria-label':t('Записать остаток: {name}', {name: item.name})}, icon('plus'), el('span', {}, t('Записать'))),
          more);
        // On touch a hold belongs to sortable: hold and drag moves the row, hold and let go opens the menu.
        contextMenu(row, more, () => api.menu(item), {touch:false});
        return row;
      }));
      if (data.accounts.length > 1) stopSort = sortable(list, {onDrop:api.reorder, onCancel:render, touch:{onMenu:node => {
        const item = ctx.latest().data.accounts.find(other => other.id === node.dataset.account);
        const more = node.querySelector('.item-more');
        if (item && more) openMenu(more, api.menu(item));
      }}}).dispose;
      root.replaceChildren(summary,
        ...(data.accounts.length ? [list] : []),
        data.accounts.length < maxAccounts ? el('button', {type:'button', class:'add-row-button savings-add', onClick:() => api.editAccount()},
          el('span', {class:'add-row-icon', 'aria-hidden':'true'}, icon('plus')), t('Добавить счёт')) : el('p', {class:'muted'}, t('Можно завести до {n} счетов.', {n: maxAccounts})));
    }
    render();
    return {element:root, dispose:() => {stopRates?.();stopSort?.();}};
  },
};
