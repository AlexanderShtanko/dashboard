// Pure helpers for the weather widget: reading Open-Meteo answers and wording them. No DOM, no network.
// Data format v1: {place:null | {name,region,lat,lon}}. The forecast itself is never saved with the board.
import {t,tk} from '../core/i18n.js';

export const isPlace = place => !!place && typeof place === 'object' &&
  typeof place.name === 'string' && place.name.length >= 1 && place.name.length <= 80 &&
  typeof place.region === 'string' && place.region.length <= 120 &&
  Number.isFinite(place.lat) && Math.abs(place.lat) <= 90 && Number.isFinite(place.lon) && Math.abs(place.lon) <= 180;
export const isWeather = data => !!data && (data.place === null || isPlace(data.place));

// WMO weather codes, as Open-Meteo returns them.
const CODES = [
  [[0], tk('Ясно'), 'sun'], [[1], tk('Малооблачно'), 'partly'], [[2], tk('Переменная облачность'), 'partly'], [[3], tk('Пасмурно'), 'cloud'],
  [[45, 48], tk('Туман'), 'fog'], [[51, 53, 55], tk('Морось'), 'drizzle'], [[56, 57], tk('Ледяная морось'), 'drizzle'],
  [[61], tk('Небольшой дождь'), 'rain'], [[63], tk('Дождь'), 'rain'], [[65], tk('Сильный дождь'), 'rain'], [[66, 67], tk('Ледяной дождь'), 'rain'],
  [[71], tk('Небольшой снег'), 'snow'], [[73], tk('Снег'), 'snow'], [[75], tk('Сильный снег'), 'snow'], [[77], tk('Снежная крупа'), 'snow'],
  [[80, 81], tk('Ливень'), 'rain'], [[82], tk('Сильный ливень'), 'rain'], [[85, 86], tk('Снегопад'), 'snow'],
  [[95], tk('Гроза'), 'thunder'], [[96, 99], tk('Гроза с градом'), 'thunder'],
];
/** Words and an icon name for a weather code. Clear nights get a moon. */
export function describe(code, isDay = true) {
  const found = CODES.find(([codes]) => codes.includes(code));
  if (!found) return {text:t('Нет данных'), icon:'cloud'};
  return {text:t(found[1]), icon:found[2] === 'sun' && !isDay ? 'moon' : found[2]};
}
/** "+3°", "−12°", "0°". */
export function temperature(value) {
  const rounded = Math.round(value);
  return (rounded > 0 ? '+' : rounded < 0 ? '−' : '') + Math.abs(rounded) + '°';
}
const WEEKDAYS = [tk('вс'), tk('пн'), tk('вт'), tk('ср'), tk('чт'), tk('пт'), tk('сб')];
/** "Сегодня", "Завтра", then short weekdays. Dates are YYYY-MM-DD in the place's own time zone. */
export function dayLabel(date, today) {
  const diff = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
  return diff === 0 ? t('Сегодня') : diff === 1 ? t('Завтра') : t(WEEKDAYS[new Date(date + 'T00:00:00Z').getUTCDay()]);
}

const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const num = value => (Number.isFinite(value) ? value : null);
const clock = value => (typeof value === 'string' && /T\d{2}:\d{2}/.test(value) ? value.slice(11, 16) : null);
/** The next 24 hours in the place's own time: [{time:'YYYY-MM-DDTHH:MM', temp, rain, code, isDay}], from the current hour. */
function parseHours(hourly, now) {
  if (!Array.isArray(hourly?.time)) return [];
  const from = typeof now === 'string' ? now.slice(0, 13) : '';
  return hourly.time.map((time, index) => ({time, temp:hourly.temperature_2m?.[index], rain:num(hourly.precipitation_probability?.[index]), code:num(hourly.weather_code?.[index]), isDay:hourly.is_day?.[index] !== 0}))
    .filter(hour => clock(hour.time) && Number.isFinite(hour.temp) && hour.time.slice(0, 13) >= from).slice(0, 25);
}
/** Even steps over the values for the chart: a scale at least 4° high, so a calm day is not drawn as a mountain. */
export function temperatureScale(hours) {
  const values = hours.map(hour => hour.temp), low = Math.min(...values), high = Math.max(...values), spare = Math.max(0, 4 - (high - low)) / 2;
  return {low:low - spare, high:high + spare};
}
/** A smooth line through the points that never overshoots them (monotone cubic), as an SVG path. */
export function smoothPath(points) {
  if (points.length < 2) return '';
  const slope = points.slice(1).map((point, i) => (point[1] - points[i][1]) / (point[0] - points[i][0]));
  const tangent = points.map((_, i) => i === 0 ? slope[0] : i === points.length - 1 ? slope[i - 1] : slope[i - 1] * slope[i] <= 0 ? 0 : 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]));
  const f = value => Number(value.toFixed(1));
  return points.slice(1).reduce((path, [x, y], i) => {
    const [px, py] = points[i], third = (x - px) / 3;
    return path + `C${f(px + third)},${f(py + tangent[i] * third)} ${f(x - third)},${f(y - tangent[i + 1] * third)} ${f(x)},${f(y)}`;
  }, `M${f(points[0][0])},${f(points[0][1])}`);
}
/** Open-Meteo forecast answer → {today, current:{temp,feels,code,isDay,wind,humidity}, days:[{date,code,max,min,rain,sunrise,sunset}], hours}. */
export function parseForecast(json) {
  const current = json?.current, daily = json?.daily;
  if (!current || !Number.isFinite(current.temperature_2m) || !Number.isFinite(current.weather_code) || !Array.isArray(daily?.time)) {
    throw new Error(t('Не удалось прочитать прогноз.'));
  }
  const days = daily.time.map((date, index) => ({date, code:daily.weather_code?.[index], max:daily.temperature_2m_max?.[index],
    min:daily.temperature_2m_min?.[index], rain:num(daily.precipitation_probability_max?.[index]),
    sunrise:clock(daily.sunrise?.[index]), sunset:clock(daily.sunset?.[index])}))
    .filter(day => isDate(day.date) && Number.isFinite(day.code) && Number.isFinite(day.max) && Number.isFinite(day.min)).slice(0, 7);
  const today = typeof current.time === 'string' && isDate(current.time.slice(0, 10)) ? current.time.slice(0, 10) : days[0]?.date ?? null;
  return {today, days, hours:parseHours(json?.hourly, current.time),
    current:{temp:current.temperature_2m, feels:num(current.apparent_temperature), code:current.weather_code, isDay:current.is_day !== 0,
      wind:num(current.wind_speed_10m), humidity:num(current.relative_humidity_2m)}};
}
/** Open-Meteo geocoding answer → [{name,region,lat,lon}]. */
export function parsePlaces(json) {
  if (!Array.isArray(json?.results)) return [];
  return json.results.map(row => ({name:String(row?.name ?? '').slice(0, 80),
    region:[row?.admin1, row?.country].filter(part => typeof part === 'string' && part && part !== row.name).join(', ').slice(0, 120),
    lat:row?.latitude, lon:row?.longitude})).filter(isPlace).slice(0, 6);
}
/** Coordinates rounded to ~1 km: enough for a forecast, and the cache key. */
export const placeKey = place => place.lat.toFixed(2) + ',' + place.lon.toFixed(2);
