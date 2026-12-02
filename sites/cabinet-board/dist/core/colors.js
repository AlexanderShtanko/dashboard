// Colour choices for cards and for the board background. Only the key is saved with the board;
// the actual tones live in style.css ([data-color] on a card, [data-bg] on <html>).
export const CARD_COLORS=[
  ['','Белый'],['yellow','Жёлтый'],['peach','Персиковый'],['pink','Розовый'],
  ['purple','Сиреневый'],['blue','Голубой'],['green','Зелёный'],['grey','Серый']
];
export const BOARD_BACKGROUNDS=[
  ['wallpaper','Обои'],['blue','Голубой'],['green','Зелёный'],['yellow','Песочный'],
  ['peach','Персиковый'],['pink','Розовый'],['purple','Сиреневый'],['grey','Серый'],['white','Светлый']
];
// Backgrounds with an ornament: a quiet repeating pattern over a soft base colour.
// The patterns are generated into style.css by ornaments.mjs (npm run ornaments:build).
export const BOARD_ORNAMENTS=[
  ['moroccan','Марокко'],['hexagram','Маген Давид'],['waves','Волны'],['fans','Ар-деко'],
  ['flowers','Цветы'],['quatrefoil','Изразцы'],['stitch','Вышивка'],['trellis','Решётка']
];
// Doodle backgrounds: little line drawings scattered over a colour gradient, as in chat wallpapers.
export const BOARD_DOODLES=[
  ['doodles','Всё сразу'],['space','Космос'],['coffee','Кофейня'],['cats','Котики'],['nature','Природа'],
  ['travel','Путешествия'],['music','Музыка'],['sea','Море'],['study','Учёба'],['love','Нежность'],
  ['holidays','Праздники'],['fruit','Фрукты'],['weather','Погода']
];
// Live backgrounds: drawn and animated by a script (core/snow.js) over a CSS sky.
export const BOARD_LIVE=[['snow','Снегопад']];
// Page colour for the browser toolbar (theme-color), per background; also the base under an ornament.
export const BACKGROUND_THEME={wallpaper:'#e8eef7',blue:'#dbe7fb',green:'#dcefe3',yellow:'#f4ecd2',peach:'#f9e4d8',pink:'#f6e0e9',purple:'#e8e1f7',grey:'#e4e7ec',white:'#f8fafd',
  moroccan:'#f3ebdc',hexagram:'#e1e9f6',waves:'#dceaf0',fans:'#f4e6da',flowers:'#f6e5ec',quatrefoil:'#dfeee9',stitch:'#f6ede6',trellis:'#e6e8ec',
  doodles:'#dcebd6',space:'#dcdcfa',coffee:'#f4e0cb',cats:'#f9e0e3',nature:'#dcefd2',travel:'#d2e8f2',music:'#ead9f8',sea:'#cdebf2',study:'#f2ecd0',love:'#fadce5',holidays:'#dfe4f4',fruit:'#f7e7cb',weather:'#d6e6fa',
  snow:'#6f8ab6'};
export const BACKGROUND_THEME_DARK={wallpaper:'#14161a',blue:'#111a2b',green:'#101f18',yellow:'#211d0e',peach:'#241812',pink:'#23141b',purple:'#1a1629',grey:'#17181a',white:'#2a2c30',
  moroccan:'#1d1913',hexagram:'#121a29',waves:'#0f1c22',fans:'#201813',flowers:'#22161c',quatrefoil:'#0f1f1b',stitch:'#211819',trellis:'#18191c',
  doodles:'#15261d',space:'#1b1b3a',coffee:'#291c14',cats:'#2d1820',nature:'#162816',travel:'#11252f',music:'#241838',sea:'#0d2530',study:'#25220f',love:'#301820',holidays:'#161c33',fruit:'#2b2310',weather:'#131f36',
  snow:'#050a17'};
export const isColorKey=value=>typeof value==='string'&&/^[a-z]{1,20}$/.test(value);
const known=list=>new Set(list.map(([key])=>key));
const cards=known(CARD_COLORS),backgrounds=known([...BOARD_BACKGROUNDS,...BOARD_ORNAMENTS,...BOARD_DOODLES,...BOARD_LIVE]);
export const cardColor=value=>cards.has(value)?value:'';
// A board with no saved choice is grey; the wallpaper is a choice like any other.
export const DEFAULT_BACKGROUND='grey';
export const boardBackground=value=>backgrounds.has(value)?value:DEFAULT_BACKGROUND;
