// Local-first state: localStorage for data and preferences, IndexedDB for wallpaper images.
import { uid, todayISO, debounce } from './util.js';
import * as C from './crypto.js';

const KEY = 'rissuna.workspace.v1';
const KEY_ENC = 'rissuna.workspace.enc'; // encrypted vault (used once a passcode is set)
export const SCHEMA_VERSION = 1;

export const DARK_BG = { bg1: '#010806', bg2: '#062a1d' };
export const LIGHT_BG = { bg1: '#f3faf6', bg2: '#d5efe3' };

export const DEFAULT_THEME = Object.freeze({
  mode: 'dark',
  accent: '#34d399',   // emerald
  accent2: '#b5f5d8',  // mint
  bg1: DARK_BG.bg1,
  bg2: DARK_BG.bg2,
  gradient: true,
  glass: 0.06,         // panel opacity 0–0.4
  blur: 22,            // px
  wallpaper: false,    // true when an image is stored for this theme
  dim: 0.55,           // wallpaper dimming 0–0.9
});

export const PRESETS = [
  { name: 'Emerald', mode: 'dark', accent: '#34d399', accent2: '#b5f5d8', bg1: '#010806', bg2: '#062a1d' },
  { name: 'Nebula', mode: 'dark', accent: '#a78bfa', accent2: '#f0abfc', bg1: '#05030c', bg2: '#1c1238' },
  { name: 'Ion', mode: 'dark', accent: '#38bdf8', accent2: '#a5f3fc', bg1: '#02060c', bg2: '#0a2236' },
  { name: 'Solar', mode: 'dark', accent: '#f59e0b', accent2: '#fde68a', bg1: '#0a0602', bg2: '#2a1806' },
  { name: 'Rose', mode: 'dark', accent: '#fb7185', accent2: '#fecdd3', bg1: '#0b0306', bg2: '#2a0c16' },
  { name: 'Mint Light', mode: 'light', accent: '#059669', accent2: '#34d399', bg1: '#f3faf6', bg2: '#d5efe3' },
  { name: 'Pearl', mode: 'light', accent: '#4f46e5', accent2: '#a78bfa', bg1: '#f7f7fb', bg2: '#e3e4f3' },
];

export function newRow(over = {}) {
  return { id: uid(), done: false, date: todayISO(), item: '', qty: null, unit: null, notes: '', ...over };
}

export function newProject(name = 'Untitled project') {
  const now = Date.now();
  return {
    id: uid(), name, createdAt: now, updatedAt: now,
    currency: state?.prefs?.currency || 'GBP',
    budget: null, savingsGoal: null, savedAmount: null,
    progressMode: 'tasks',
    themeEnabled: false, theme: null,
    rows: [],
  };
}

/** First-run example: clearly generic, no figures — safe to share with anyone. */
function seed() {
  const p = newProject('Example project');
  p.currency = 'GBP';
  p.rows = [
    newRow({ item: 'This is an example project', notes: 'Delete it from the ⋯ menu when you are ready' }),
    newRow({ item: 'Tap + to add your own items', notes: 'Items can be things to buy or tasks to do' }),
    newRow({ item: 'Add a quantity and unit price', notes: 'Totals and your budget update automatically' }),
    newRow({ item: 'Tick an item when it’s done', done: true, notes: 'Completed items fill the progress ring' }),
    newRow({ item: 'Create your first project', notes: 'Projects → New' }),
  ];
  return {
    version: SCHEMA_VERSION,
    projects: [p],
    activeId: p.id,
    prefs: { theme: { ...DEFAULT_THEME }, currency: 'GBP', ringCollapsed: false, sidebarCollapsed: false },
  };
}

function migrate(s) {
  if (!s || !Array.isArray(s.projects)) return null;
  s.version = SCHEMA_VERSION;
  s.prefs = { ringCollapsed: false, sidebarCollapsed: false, currency: 'GBP', ...(s.prefs || {}) };
  s.prefs.theme = { ...DEFAULT_THEME, ...(s.prefs.theme || {}) };
  for (const p of s.projects) {
    p.id ||= uid();
    p.name ||= 'Untitled project';
    p.createdAt ||= Date.now();
    p.updatedAt ||= p.createdAt;
    p.currency ||= 'GBP';
    p.progressMode ||= 'tasks';
    p.rows = Array.isArray(p.rows) ? p.rows.map((r) => ({ ...newRow(), ...r, id: r.id || uid() })) : [];
    if (p.theme) p.theme = { ...DEFAULT_THEME, ...p.theme };
  }
  if (!s.projects.find((p) => p.id === s.activeId)) s.activeId = s.projects[0]?.id ?? null;
  return s;
}

export let state = null;

export function load() {
  if (state) return state; // already unlocked
  if (isEncrypted()) throw new Error('Workspace is locked');
  try { state = migrate(JSON.parse(localStorage.getItem(KEY))); } catch { state = null; }
  if (!state) { state = seed(); saveNow(); }
  return state;
}

// ---- change notifications ---------------------------------------------------------
const listeners = new Set();
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
/** kind: 'structure' (re-render lists) | 'values' (numbers/labels only) | 'theme' | 'projects' */
export function emit(kind = 'structure', detail) {
  for (const fn of listeners) fn(kind, detail);
}

// ---- persistence --------------------------------------------------------------------
let lastSaved = 0;
let writeChain = Promise.resolve();
export function saveNow() {
  const json = JSON.stringify(state);
  if (vault) {
    const v = vault;
    writeChain = writeChain.then(async () => {
      const { iv, ct } = await C.encryptBytes(v.key, new TextEncoder().encode(json));
      localStorage.setItem(KEY_ENC, JSON.stringify({ v: 1, iter: v.iter, salt: v.salt, iv: C.toB64(iv), ct: C.toB64(ct) }));
      localStorage.removeItem(KEY);
      lastSaved = Date.now();
      emit('saved', lastSaved);
    }).catch((err) => { console.error('Save failed', err); emit('save-error', err); });
    return writeChain;
  }
  try {
    localStorage.setItem(KEY, json);
    lastSaved = Date.now();
    emit('saved', lastSaved);
  } catch (err) {
    console.error('Save failed', err);
    emit('save-error', err);
  }
  return Promise.resolve();
}
export const save = debounce(saveNow, 300);
export const lastSavedAt = () => lastSaved;

export function replaceState(next) {
  const m = migrate(next);
  if (!m) throw new Error('This file is not a RISSUNA Workspace backup.');
  state = m;
  history.clear();
  saveNow();
  emit('structure');
  emit('projects');
  emit('theme');
}

// ---- accessors ------------------------------------------------------------------------
export const active = () => state.projects.find((p) => p.id === state.activeId) || state.projects[0] || null;
export const getProject = (id) => state.projects.find((p) => p.id === id);
export function touch(p = active()) { if (p) p.updatedAt = Date.now(); save(); }

// ---- undo / redo (per project snapshots) ------------------------------------------------
const MAX_HISTORY = 150;
const history = new Map(); // projectId -> { undo: [], redo: [] }
function stacks(id) {
  if (!history.has(id)) history.set(id, { undo: [], redo: [] });
  return history.get(id);
}
const snap = (p) => JSON.stringify({ rows: p.rows, budget: p.budget, savingsGoal: p.savingsGoal, savedAmount: p.savedAmount, currency: p.currency, name: p.name });

/** Call before every user mutation of the active project. */
export function checkpoint(p = active()) {
  if (!p) return;
  const st = stacks(p.id);
  const s = snap(p);
  if (st.undo[st.undo.length - 1] === s) return;
  st.undo.push(s);
  if (st.undo.length > MAX_HISTORY) st.undo.shift();
  st.redo.length = 0;
  emit('history');
}
function restore(p, s) {
  Object.assign(p, JSON.parse(s));
  touch(p);
  emit('structure');
  emit('projects');
}
export function undo(p = active()) {
  if (!p) return false;
  const st = stacks(p.id);
  if (!st.undo.length) return false;
  st.redo.push(snap(p));
  restore(p, st.undo.pop());
  emit('history');
  return true;
}
export function redo(p = active()) {
  if (!p) return false;
  const st = stacks(p.id);
  if (!st.redo.length) return false;
  st.undo.push(snap(p));
  restore(p, st.redo.pop());
  emit('history');
  return true;
}
export const canUndo = (p = active()) => !!p && stacks(p.id).undo.length > 0;
export const canRedo = (p = active()) => !!p && stacks(p.id).redo.length > 0;

// ---- project operations --------------------------------------------------------------
export function createProject(name) {
  const p = newProject(name?.trim() || 'Untitled project');
  state.projects.unshift(p);
  state.activeId = p.id;
  saveNow();
  emit('projects'); emit('structure'); emit('theme');
  return p;
}
export function renameProject(id, name) {
  const p = getProject(id);
  if (!p || !name?.trim()) return;
  if (p.id === state.activeId) checkpoint(p);
  p.name = name.trim();
  touch(p);
  emit('projects'); emit('values');
}
export async function duplicateProject(id) {
  const src = getProject(id);
  if (!src) return null;
  const now = Date.now();
  const copy = JSON.parse(JSON.stringify(src));
  copy.id = uid();
  copy.name = `${src.name} copy`;
  copy.createdAt = now; copy.updatedAt = now;
  copy.rows = copy.rows.map((r) => ({ ...r, id: uid() }));
  if (copy.theme?.wallpaper) {
    const blob = await idbGet(`wallpaper:${src.id}`);
    if (blob) await idbSet(`wallpaper:${copy.id}`, blob);
  }
  state.projects.splice(state.projects.indexOf(src) + 1, 0, copy);
  state.activeId = copy.id;
  saveNow();
  emit('projects'); emit('structure'); emit('theme');
  return copy;
}
export function deleteProject(id) {
  const i = state.projects.findIndex((p) => p.id === id);
  if (i < 0) return;
  state.projects.splice(i, 1);
  history.delete(id);
  idbDel(`wallpaper:${id}`).catch(() => {});
  if (state.activeId === id) state.activeId = state.projects[Math.min(i, state.projects.length - 1)]?.id ?? null;
  saveNow();
  emit('projects'); emit('structure'); emit('theme');
}
export function moveProject(from, to) {
  if (from === to) return;
  const [p] = state.projects.splice(from, 1);
  state.projects.splice(to, 0, p);
  saveNow();
  emit('projects');
}
export function setActive(id) {
  if (!getProject(id) || state.activeId === id) return;
  state.activeId = id;
  save();
  emit('projects'); emit('structure'); emit('theme');
}

// ---- IndexedDB (wallpapers) -------------------------------------------------------------
let dbp;
function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('rissuna-workspace', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blobs');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('blobs', mode);
    const req = fn(t.objectStore('blobs'));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
const rawGet = (k) => tx('readonly', (s) => s.get(k));
const rawSet = (k, v) => tx('readwrite', (s) => s.put(v, k));
/** Images are encrypted at rest while a passcode is set. */
export async function idbGet(k, v = vault) {
  const val = await rawGet(k);
  if (val && val.enc) {
    if (!v) return null;
    return new Blob([await C.decryptBytes(v.key, val.iv, val.ct)], { type: val.type || 'image/jpeg' });
  }
  return val;
}
export async function idbSet(k, blob, v = vault) {
  if (!v) return rawSet(k, blob);
  const { iv, ct } = await C.encryptBytes(v.key, new Uint8Array(await blob.arrayBuffer()));
  return rawSet(k, { enc: true, iv, ct, type: blob.type });
}
export const idbDel = (k) => tx('readwrite', (s) => s.delete(k));
export const idbKeys = () => tx('readonly', (s) => s.getAllKeys());

// ---- Passcode lock & encryption at rest ------------------------------------------------
let vault = null; // { key: CryptoKey, salt: base64, iter } — held in memory only while unlocked

export const isEncrypted = () => { try { return !!localStorage.getItem(KEY_ENC); } catch { return false; } };
export const isLocked = () => isEncrypted() && !vault;

async function openVault(passcode) {
  const env = JSON.parse(localStorage.getItem(KEY_ENC));
  const key = await C.deriveKey(passcode, C.fromB64(env.salt), env.iter);
  const data = JSON.parse(new TextDecoder().decode(await C.decryptBytes(key, C.fromB64(env.iv), C.fromB64(env.ct))));
  return { v: { key, salt: env.salt, iter: env.iter }, data };
}

/** Throws on a wrong passcode. */
export async function unlock(passcode) {
  const { v, data } = await openVault(passcode);
  vault = v;
  state = migrate(data) || seed();
}

async function newVault(passcode) {
  const salt = C.randomBytes(16);
  return { key: await C.deriveKey(passcode, salt), salt: C.toB64(salt), iter: 310000 };
}
async function reencryptImages(from, to) {
  for (const k of await idbKeys()) {
    const blob = await idbGet(k, from);
    if (blob) await idbSet(k, blob, to);
  }
}

export async function enableEncryption(passcode) {
  const v = await newVault(passcode);
  await reencryptImages(null, v);
  vault = v;
  await saveNow();
}
export async function verifyPasscode(passcode) {
  try { await openVault(passcode); return true; } catch { return false; }
}
export async function changePasscode(oldPass, newPass) {
  if (!(await verifyPasscode(oldPass))) return false;
  const v = await newVault(newPass);
  await reencryptImages(vault, v);
  vault = v;
  await saveNow();
  return true;
}
export async function disableEncryption(passcode) {
  if (!(await verifyPasscode(passcode))) return false;
  await reencryptImages(vault, null);
  vault = null;
  localStorage.setItem(KEY, JSON.stringify(state));
  localStorage.removeItem(KEY_ENC);
  emit('saved', Date.now());
  return true;
}
/** Forgotten passcode: wipe everything on this device. */
export async function eraseEverything() {
  localStorage.removeItem(KEY_ENC);
  localStorage.removeItem(KEY);
  try { for (const k of await idbKeys()) await idbDel(k); } catch {}
}
