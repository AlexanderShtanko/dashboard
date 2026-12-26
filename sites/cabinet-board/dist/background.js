// Extension service worker: keeps chrome.storage.sync and (when connected) Google Drive
// in step with the board saved in chrome.storage.local.
import {createSync} from './core/sync.js';
import {driveRemote, DRIVE_STATE_KEY, DRIVE_STATUS_KEY, DRIVE_SETTINGS_KEY} from './core/drive.js';
import {extensionAuth} from './core/google-auth.js';
import {GOOGLE_CLIENT_ID} from './config.js';
import {KEY} from './core/store.js';
import {PIN_KEY} from './core/pin.js';
import {registry} from './widgets/index.js';
import {setLang, getLang, t, tk} from './core/i18n.js';
import {saveToBoard} from './core/capture.js';
import {scheduleReminders, ringReminder, openFromNotification} from './core/reminders.js';
import {BACKUP_KEY, HOUR, parseBackups, withBackup, storeBackups} from './core/backups.js';

const local = chrome.storage.local;
const chromeSync = createSync({local, sync: chrome.storage.sync, registry});
const drive = createSync({local, registry, remote: driveRemote({getToken: options => extensionAuth.getToken(options)}),
  stateKey: DRIVE_STATE_KEY, statusKey: DRIVE_STATUS_KEY, minGap: 5000});

async function driveEnabled() {
  if (!GOOGLE_CLIENT_ID) return false;
  const {[DRIVE_SETTINGS_KEY]: raw} = await local.get(DRIVE_SETTINGS_KEY);
  try { return JSON.parse(raw)?.enabled === true; } catch { return false; }
}
// Status messages are written in the board's language (Russian until the board says otherwise).
async function followLang() {
  const {[KEY]: raw} = await local.get(KEY);
  // No board yet: the browser's language; a board saved before languages existed: Russian.
  try { setLang(raw ? JSON.parse(raw)?.lang ?? 'ru' : undefined); } catch { setLang('ru'); }
}
async function syncAll(delay) {
  await followLang().catch(() => {});
  chromeSync.schedule(delay);
  if (await driveEnabled()) drive.schedule(delay);
}

// An automatic copy of the board as it was before a change, at most once an hour (core/backups.js).
// Changes from the page and from sync both pass here, so a bad merge can be taken back too.
let backupQueue = Promise.resolve();
function backupBefore(oldValue) {
  if (typeof oldValue !== 'string' || !oldValue) return;
  backupQueue = backupQueue.then(async () => {
    const {[BACKUP_KEY]: raw} = await local.get(BACKUP_KEY);
    const list = parseBackups(raw), next = withBackup(list, oldValue, {reason: 'auto', gap: HOUR});
    if (next === list) return;
    const pending = {};
    storeBackups({setItem: (key, value) => { pending.set = value; }, removeItem: () => { pending.set = null; }}, next);
    if (pending.set) await local.set({[BACKUP_KEY]: pending.set});
  }).catch(() => {});
}

// Task reminders (core/reminders.js): alarms follow the board; a rung alarm becomes a notification.
const BOARD_URL = chrome.runtime.getURL('board/index.html');
async function boardNodes() {
  const {[KEY]: raw} = await local.get(KEY);
  try { return JSON.parse(raw || 'null')?.nodes || []; } catch { return []; }
}
let reminderQueue = Promise.resolve();
const planReminders = () => { reminderQueue = reminderQueue.then(async () => scheduleReminders(await boardNodes())).catch(() => {}); };
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name.startsWith('task|')) followLang().catch(() => {}).then(async () => ringReminder(alarm.name, await boardNodes(), {local, boardUrl: BOARD_URL})).catch(() => {});
});
// chrome.notifications appears only once its optional permission is granted.
let clicksHeard = false;
function hearClicks() {
  if (clicksHeard || !chrome.notifications?.onClicked) return;
  clicksHeard = true;
  chrome.notifications.onClicked.addListener(id => openFromNotification(id, BOARD_URL));
}
hearClicks();
chrome.permissions?.onAdded?.addListener(() => { hearClicks(); planReminders(); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && KEY in changes) { backupBefore(changes[KEY].oldValue); planReminders(); buildMenu(); }
  if (area === 'local' && (KEY in changes || PIN_KEY in changes)) syncAll(3000);
  if (area === 'local' && DRIVE_SETTINGS_KEY in changes) driveEnabled().then(on => on && drive.schedule(0));
  if (area === 'sync') chromeSync.schedule(1000);
});
// Google Drive has no push notifications: check it every minute, and whenever a new tab opens.
chrome.alarms.create('drive-poll', {periodInMinutes: 1});
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === 'drive-poll') driveEnabled().then(on => on && drive.schedule(0)); });
chrome.runtime.onMessage.addListener(message => { if (message === 'sync-now') syncAll(0); });
chrome.runtime.onStartup.addListener(() => syncAll(0));
chrome.runtime.onInstalled.addListener(() => syncAll(0));
syncAll(0);
planReminders();

// The context menu of any page (0.65.0): a page or a link joins the shortcuts, selected text becomes a note or a task.
const MENU = [
  ['page', tk('Сохранить страницу на доску'), ['page']],
  ['link', tk('Сохранить ссылку на доску'), ['link']],
  ['note', tk('Сохранить как заметку'), ['selection']],
  ['task', tk('Сохранить как задачу'), ['selection']],
];
let menuLang = null, menuQueue = Promise.resolve();
function buildMenu() {
  menuQueue = menuQueue.then(async () => {
    await followLang();
    if (menuLang === getLang()) return;
    await chrome.contextMenus.removeAll();
    for (const [id, title, contexts] of MENU) await new Promise(done => chrome.contextMenus.create({id, title: t(title), contexts}, () => done(chrome.runtime.lastError)));
    await chrome.action.setTitle({title: t('Сохранить на доску')});
    menuLang = getLang();
  }).catch(() => {});
}
function whatOf({menuItemId, linkUrl, selectionText, pageUrl}, tab) {
  const page = {title: tab?.title ?? '', url: tab?.url ?? pageUrl ?? ''};
  if (menuItemId === 'page') return {kind: 'links', ...page};
  if (menuItemId === 'link') return {kind: 'links', title: selectionText ?? '', url: linkUrl};
  if (menuItemId === 'note') return {kind: 'note', text: selectionText, ...page};
  return {kind: 'tasks', text: selectionText, url: page.url};
}
function badge(text, color) {
  chrome.action.setBadgeBackgroundColor({color});
  chrome.action.setBadgeTextColor?.({color: '#ffffff'});
  chrome.action.setBadgeText({text});
  setTimeout(() => chrome.action.setBadgeText({text: ''}), 2500);
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  followLang().then(() => saveToBoard({local, registry, what: whatOf(info, tab)})).then(result => {
    if (result) badge('✓', '#0b57d0'); else chrome.tabs.create({url: BOARD_URL});
  }).catch(() => badge('!', '#b3261e'));
});
buildMenu();
