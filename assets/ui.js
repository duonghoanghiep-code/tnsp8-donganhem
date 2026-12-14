// Tiện ích giao diện dùng chung
import { CATS, TYPES, norm } from './bank.js';
import * as srs from './srs.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LET = ['A', 'B', 'C', 'D'];

export function toast(msg, ms = 2200) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}

export function catChip(c) { return `<span class="chip cat-${c}">${esc(CATS[c].short)}</span>`; }
export function typeChip(t) { return `<span class="chip">${TYPES[t]}</span>`; }
export function mdot(id, big = false) {
  const lv = srs.level(id); const due = srs.isDue(id);
  return `<span class="mdot${big ? ' big' : ''}${due ? ' due' : ''}" data-lv="${lv}" title="${srs.LEVEL_NAMES[lv]}${due ? ' · đến hạn ôn' : ''}"></span>`;
}

// Đồng hồ vòng tròn
export function timerHTML(big = false) {
  return `<div class="timer${big ? ' big' : ''}"><svg viewBox="0 0 80 80"><circle class="bg" cx="40" cy="40" r="34"/><circle class="fg" cx="40" cy="40" r="34" stroke-dasharray="213.6" stroke-dashoffset="0"/></svg><div class="t"><div><span class="num">–</span><small class="lab"></small></div></div></div>`;
}
export function setTimer(el, remainMs, totalMs, label = '') {
  if (!el) return;
  const sec = Math.max(0, Math.ceil(remainMs / 1000));
  el.querySelector('.num').textContent = sec;
  el.querySelector('.lab').textContent = label;
  const frac = totalMs > 0 ? Math.max(0, Math.min(1, remainMs / totalMs)) : 0;
  el.querySelector('.fg').setAttribute('stroke-dashoffset', String(213.6 * (1 - frac)));
  el.classList.toggle('warn', sec <= 5);
}

// Âm báo nhỏ (không cần file)
let actx;
export function beep(freq = 880, dur = 0.08, vol = 0.05) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; g.gain.value = vol; o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch {}
}

export function answerText(q) { return q.t === 'm' ? q.o[q.a] : q.a[0]; }
export function altAnswers(q) {
  if (q.t !== 's') return [];
  const seen = new Set([norm(q.a[0])]); const out = [];
  for (const x of q.a.slice(1)) { const n = norm(x); if (seen.has(n)) continue; seen.add(n); out.push(x); }
  return out.slice(0, 4);
}

export function feedbackHTML(q, ok, { your = null, showAlt = true } = {}) {
  const alt = showAlt ? altAnswers(q) : [];
  return `<div class="feedback ${ok ? 'ok' : 'bad'}">
    <p class="verdict">${ok ? 'Chính xác.' : 'Chưa đúng.'}${your != null && !ok ? ` <span class="muted small">Bạn trả lời: ${esc(your) || '(bỏ trống)'}</span>` : ''}</p>
    <p class="ans">Đáp án: <b>${esc(answerText(q))}</b>${alt.length ? ` <span class="muted small">· chấp nhận: ${alt.map(esc).join(', ')}</span>` : ''}</p>
    <p class="exp">${esc(q.e)}</p>
    ${q.s ? `<p class="src">Nguồn: ${esc(q.s)}</p>` : ''}
  </div>`;
}

export function profile() {
  try { return JSON.parse(localStorage.getItem('tnsp8dae.profile')) || {}; } catch { return {}; }
}
export function saveProfile(p) { localStorage.setItem('tnsp8dae.profile', JSON.stringify({ ...profile(), ...p })); }
export function pid() {
  let p = profile().pid;
  if (!p) { p = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 16); saveProfile({ pid: p }); }
  return p;
}

export function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
