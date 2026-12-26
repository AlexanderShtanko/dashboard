import {tk} from './i18n.js';
// Colour choices for cards and for the board background. Only the key is saved with the board;
// the actual tones live in style.css ([data-color] on a card, [data-bg] on <html>).
export const CARD_COLORS=[
  ['',tk('Белый')],['yellow',tk('Жёлтый')],['peach',tk('Персиковый')],['pink',tk('Розовый')],
  ['purple',tk('Сиреневый')],['blue',tk('Голубой')],['green',tk('Зелёный')],['grey',tk('Серый')]
];
export const BOARD_BACKGROUNDS=[
  ['wallpaper',tk('Обои')],['blue',tk('Голубой')],['green',tk('Зелёный')],['yellow',tk('Песочный')],
  ['peach',tk('Персиковый')],['pink',tk('Розовый')],['purple',tk('Сиреневый')],['grey',tk('Серый')],['white',tk('Светлый')]
];
// Backgrounds with an ornament: a quiet repeating pattern over a soft base colour.
// The patterns are generated into style.css by ornaments.mjs (npm run ornaments:build).
export const BOARD_ORNAMENTS=[
  ['moroccan',tk('Марокко')],['hexagram',tk('Маген Давид')],['waves',tk('Волны')],['fans',tk('Ар-деко')],
  ['flowers',tk('Цветы')],['quatrefoil',tk('Изразцы')],['stitch',tk('Вышивка')],['trellis',tk('Решётка')]
];
// Doodle backgrounds: little line drawings scattered over a colour gradient, as in chat wallpapers.
export const BOARD_DOODLES=[
  ['doodles',tk('Всё сразу')],['space',tk('Космос')],['coffee',tk('Кофейня')],['cats',tk('Котики')],['nature',tk('Природа')],
  ['travel',tk('Путешествия')],['music',tk('Музыка')],['sea',tk('Море')],['study',tk('Учёба')],['love',tk('Нежность')],
  ['holidays',tk('Праздники')],['fruit',tk('Фрукты')],['weather',tk('Погода')]
];
// Live backgrounds: rendered scenes brought to life by a shader, except rain.js and aquarium.js, which are drawn (core/snow.js, rain.js, aquarium.js, aurora.js, stars.js, fireflies.js, clouds.js, fireplace.js, newyear.js).
export const BOARD_LIVE=[['snow',tk('Снегопад')],['rain',tk('Дождь на стекле')],['aquarium',tk('Аквариум')],['aurora',tk('Северное сияние')],['stars',tk('Звёздное небо')],['fireflies',tk('Светлячки')],['clouds',tk('Облака')],['fireplace',tk('Камин')],['newyear',tk('Новогодняя комната')]];
// Page colour for the browser toolbar (theme-color), per background; also the base under an ornament.
// Your own photo: the picture itself stays on this device (core/photo.js); only the choice syncs.
export const BOARD_PHOTO=[['photo',tk('Своё фото')]];
export const BACKGROUND_THEME={photo:'#3c4043',wallpaper:'#e8eef7',blue:'#dbe7fb',green:'#dcefe3',yellow:'#f4ecd2',peach:'#f9e4d8',pink:'#f6e0e9',purple:'#e8e1f7',grey:'#e4e7ec',white:'#f8fafd',
  moroccan:'#f3ebdc',hexagram:'#e1e9f6',waves:'#dceaf0',fans:'#f4e6da',flowers:'#f6e5ec',quatrefoil:'#dfeee9',stitch:'#f6ede6',trellis:'#e6e8ec',
  doodles:'#dcebd6',space:'#dcdcfa',coffee:'#f4e0cb',cats:'#f9e0e3',nature:'#dcefd2',travel:'#d2e8f2',music:'#ead9f8',sea:'#cdebf2',study:'#f2ecd0',love:'#fadce5',holidays:'#dfe4f4',fruit:'#f7e7cb',weather:'#d6e6fa',
  snow:'#c8ced5',rain:'#8ea4bc',aquarium:'#3bb3cc',aurora:'#4b6e99',stars:'#7385b3',fireflies:'#94787d',clouds:'#6a8fc3',fireplace:'#cfc7ba',newyear:'#8c826a'};
export const BACKGROUND_THEME_DARK={photo:'#202124',wallpaper:'#14161a',blue:'#111a2b',green:'#101f18',yellow:'#211d0e',peach:'#241812',pink:'#23141b',purple:'#1a1629',grey:'#17181a',white:'#2a2c30',
  moroccan:'#1d1913',hexagram:'#121a29',waves:'#0f1c22',fans:'#201813',flowers:'#22161c',quatrefoil:'#0f1f1b',stitch:'#211819',trellis:'#18191c',
  doodles:'#15261d',space:'#1b1b3a',coffee:'#291c14',cats:'#2d1820',nature:'#162816',travel:'#11252f',music:'#241838',sea:'#0d2530',study:'#25220f',love:'#301820',holidays:'#161c33',fruit:'#2b2310',weather:'#131f36',
  snow:'#1c2c50',rain:'#070b1a',aquarium:'#0a2647',aurora:'#2c5642',stars:'#4a464c',fireflies:'#212f4b',clouds:'#424e69',fireplace:'#1d110c',newyear:'#5c4327'};
export const isColorKey=value=>typeof value==='string'&&/^[a-z]{1,20}$/.test(value);
const known=list=>new Set(list.map(([key])=>key));
const cards=known(CARD_COLORS),backgrounds=known([...BOARD_BACKGROUNDS,...BOARD_ORNAMENTS,...BOARD_DOODLES,...BOARD_LIVE,...BOARD_PHOTO]);
export const cardColor=value=>cards.has(value)?value:'';
// A board with no saved choice is grey; the wallpaper is a choice like any other.
export const DEFAULT_BACKGROUND='grey';
export const boardBackground=value=>backgrounds.has(value)?value:DEFAULT_BACKGROUND;
