import {t,tk} from './i18n.js';
import {makeSeed} from '../seed.js';

// Ready-made boards for the first start (and Menu → Data → Board templates). Each one is built at the moment it is
// chosen, in the language of that moment, from the widgets' own empty data, so it stays valid as widgets change.

// Boxes are given as left, top, width, height; the board keeps the centre of a card.
const card = (registry, id, type, title, [x, y, w, h], data = {}, parentId = null) => {
  const def = registry.get(type);
  if (!def) return null; // a widget missing from this build is simply left out
  return {id, type, version:def.version, parentId, title:t(title), data:{...def.createData(), ...data}, layout:{x:x + w / 2, y:y + h / 2, w, h, rotation:0}};
};
const items = texts => ({items:texts.map((text, index) => ({id:'i' + index, text:t(text), done:false}))});

export const TEMPLATES = [
  {id:'start', icon:'note', title:tk('Для начала'), description:tk('Задачи, заметка, таймер и две папки.'), build:() => makeSeed().nodes},
  {id:'home', icon:'sun', title:tk('Дом'), description:tk('Поиск, погода, дела, курсы валют и новости.'), build:registry => [
    card(registry, 'search', 'search', 'Поиск', [190, 90, 660, 150]),
    card(registry, 'today', 'today', 'Сегодня', [190, 270, 300, 250]),
    card(registry, 'weather', 'weather', 'Погода', [520, 270, 330, 250]),
    card(registry, 'tasks', 'tasks', 'Дела по дому', [880, 90, 320, 430], items(['Купить продукты', 'Оплатить счета'])),
    card(registry, 'currency', 'currency', 'Курсы валют', [190, 550, 300, 290]),
    card(registry, 'rss', 'rss', 'Новости', [520, 550, 330, 300]),
    card(registry, 'note', 'note', 'Заметка', [880, 550, 320, 250], {body:''}),
  ]},
  {id:'work', icon:'kanban', title:tk('Работа'), description:tk('Скрам-доска, календарь, фокус и ярлыки.'), build:registry => [
    card(registry, 'search', 'search', 'Поиск', [190, 90, 700, 150]),
    card(registry, 'kanban', 'kanban', 'Проекты', [190, 270, 700, 340]),
    card(registry, 'calendar', 'calendar', 'Календарь', [920, 90, 300, 300]),
    card(registry, 'focus', 'focus', 'Время для главного', [920, 420, 300, 250]),
    card(registry, 'links', 'links', 'Рабочие сайты', [190, 640, 340, 230]),
    card(registry, 'note', 'note', 'Встречи', [560, 640, 330, 230], {body:''}),
    card(registry, 'rss', 'rss', 'Новости', [920, 700, 300, 300]),
  ]},
  {id:'study', icon:'daily', title:tk('Учёба'), description:tk('Задания, привычки, таймер и конспект.'), build:registry => [
    card(registry, 'tasks', 'tasks', 'Задания', [190, 90, 330, 330], items(['Прочитать главу', 'Сделать упражнения'])),
    card(registry, 'focus', 'focus', 'Помодоро', [550, 90, 290, 250]),
    card(registry, 'calendar', 'calendar', 'Календарь', [870, 90, 300, 300]),
    card(registry, 'daily', 'daily', 'Привычки', [550, 370, 290, 280]),
    card(registry, 'note', 'note', 'Конспект', [190, 450, 330, 300], {body:''}),
    card(registry, 'links', 'links', 'Материалы', [870, 420, 300, 230]),
  ]},
  {id:'empty', icon:'plus', title:tk('Пустая доска'), description:tk('Ничего лишнего: добавите всё сами.'), build:() => []},
];

/** The whole board of a template, ready for store.import(). */
export function buildTemplate(id, registry, lang) {
  const template = TEMPLATES.find(entry => entry.id === id) ?? TEMPLATES[0];
  const board = {schemaVersion:1, nodes:template.build(registry).filter(Boolean)};
  if (lang) board.lang = lang;
  return board;
}
