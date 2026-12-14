// Lặp lại ngắt quãng (biến thể SM-2) + thống kê, lưu localStorage
import { QUESTIONS } from './bank.js';

const KEY = 'tnsp8dae.srs.v1';
const MIN = 60e3, DAY = 864e5;
let db = load();

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} }

export function get(id) { return db[id] || null; }

// grade: 0 = sai, 3 = đúng nhưng phân vân, 4 = đúng, 5 = nhớ chắc
export function review(id, grade, now = Date.now()) {
  const s = db[id] || { n: 0, ef: 2.5, iv: 0, due: 0, seen: 0, ok: 0, bad: 0, lapse: 0, last: 0, hist: [] };
  s.seen++; s.last = now;
  s.hist = (s.hist || []).concat(grade >= 3 ? 1 : 0).slice(-8);
  if (grade < 3) {
    s.bad++; s.lapse += s.n > 0 ? 1 : 0; s.n = 0;
    s.ef = Math.max(1.3, s.ef - 0.2);
    s.iv = 0; s.due = now + 2 * MIN;
  } else {
    s.ok++;
    s.ef = Math.max(1.3, Math.min(2.8, s.ef + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02))));
    if (s.n === 0) s.iv = grade === 5 ? 1 : grade === 3 ? 10 * MIN / DAY : 0.5;
    else if (s.n === 1) s.iv = grade === 5 ? 4 : grade === 3 ? 1 : 2;
    else s.iv = Math.max(1, s.iv * (grade === 3 ? 1.2 : grade === 5 ? s.ef * 1.3 : s.ef));
    s.n++;
    s.due = now + s.iv * DAY;
  }
  db[id] = s; save();
  return s;
}

// Mức ghi nhớ 0–5 cho vòng tròn
export function level(id) {
  const s = db[id];
  if (!s || !s.seen) return 0;
  if (s.n === 0) return 1;
  if (s.n === 1) return 2;
  if (s.n === 2) return 3;
  if (s.n === 3 || s.iv < 7) return 4;
  return 5;
}
export const LEVEL_NAMES = ['Chưa học', 'Đang học', 'Mới nhớ', 'Nhớ', 'Nhớ chắc', 'In sâu'];

export function isDue(id, now = Date.now()) { const s = db[id]; return !!s && s.seen > 0 && s.due <= now; }

export function summary(filter = () => true) {
  const now = Date.now();
  const qs = QUESTIONS.filter(filter);
  let seen = 0, ok = 0, bad = 0, due = 0, deep = 0;
  const lv = [0, 0, 0, 0, 0, 0];
  for (const q of qs) {
    const s = db[q.id]; const L = level(q.id); lv[L]++;
    if (s && s.seen) { seen++; ok += s.ok; bad += s.bad; if (s.due <= now) due++; if (L >= 4) deep++; }
  }
  const tries = ok + bad;
  return { total: qs.length, seen, ok, bad, tries, acc: tries ? ok / tries : 0, due, deep, lv };
}

// Chọn câu cho một phiên luyện tập
export function pickSession({ n = 20, mode = 'smart', filter = () => true }) {
  const now = Date.now();
  const pool = QUESTIONS.filter(filter);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (mode === 'new') return shuffle(pool.filter(q => !db[q.id]?.seen)).slice(0, n);
  if (mode === 'weak') {
    const w = pool.filter(q => db[q.id]?.bad > 0).sort((a, b) => (db[b.id].bad / db[b.id].seen) - (db[a.id].bad / db[a.id].seen));
    return shuffle(w.slice(0, Math.max(n, 1) * 2)).slice(0, n);
  }
  if (mode === 'random') return shuffle(pool).slice(0, n);
  // smart: đến hạn (quá hạn nhiều nhất trước) → câu mới → câu sắp đến hạn
  const due = pool.filter(q => db[q.id]?.seen && db[q.id].due <= now).sort((a, b) => db[a.id].due - db[b.id].due);
  const fresh = shuffle(pool.filter(q => !db[q.id]?.seen));
  const later = pool.filter(q => db[q.id]?.seen && db[q.id].due > now).sort((a, b) => db[a.id].due - db[b.id].due);
  return shuffle([...due, ...fresh, ...later].slice(0, n));
}

export function nextDueIn() {
  const now = Date.now(); let min = Infinity;
  for (const id in db) if (db[id].seen && db[id].due > now) min = Math.min(min, db[id].due - now);
  return min;
}

export function exportData() { return JSON.stringify({ v: 1, at: new Date().toISOString(), srs: db }, null, 0); }
export function importData(text) {
  const o = JSON.parse(text);
  if (!o || typeof o.srs !== 'object') throw new Error('File không hợp lệ');
  // gộp: giữ bản ghi có lượt ôn mới hơn
  for (const id in o.srs) if (!db[id] || (o.srs[id].last || 0) > (db[id].last || 0)) db[id] = o.srs[id];
  save();
}
export function resetAll() { db = {}; save(); }
