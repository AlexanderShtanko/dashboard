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
// Page colour for the browser toolbar (theme-color), per background; also the base under an ornament.
export const BACKGROUND_THEME={wallpaper:'#e8eef7',blue:'#dbe7fb',green:'#dcefe3',yellow:'#f4ecd2',peach:'#f9e4d8',pink:'#f6e0e9',purple:'#e8e1f7',grey:'#e4e7ec',white:'#f8fafd',
  moroccan:'#f3ebdc',hexagram:'#e1e9f6',waves:'#dceaf0',fans:'#f4e6da',flowers:'#f6e5ec',quatrefoil:'#dfeee9',stitch:'#f6ede6',trellis:'#e6e8ec'};
export const BACKGROUND_THEME_DARK={wallpaper:'#14161a',blue:'#111a2b',green:'#101f18',yellow:'#211d0e',peach:'#241812',pink:'#23141b',purple:'#1a1629',grey:'#17181a',white:'#2a2c30',
  moroccan:'#1d1913',hexagram:'#121a29',waves:'#0f1c22',fans:'#201813',flowers:'#22161c',quatrefoil:'#0f1f1b',stitch:'#211819',trellis:'#18191c'};
export const isColorKey=value=>typeof value==='string'&&/^[a-z]{1,20}$/.test(value);
const known=list=>new Set(list.map(([key])=>key));
const cards=known(CARD_COLORS),backgrounds=known([...BOARD_BACKGROUNDS,...BOARD_ORNAMENTS]);
export const cardColor=value=>cards.has(value)?value:'';
// A board with no saved choice is grey; the wallpaper is a choice like any other.
export const DEFAULT_BACKGROUND='grey';
export const boardBackground=value=>backgrounds.has(value)?value:DEFAULT_BACKGROUND;
