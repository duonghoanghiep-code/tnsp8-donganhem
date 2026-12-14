// Ngân hàng câu hỏi: nạp, chuẩn hóa, chấm điểm, lấy mẫu theo tỉ lệ thể lệ
import topic from './data/q-topic.js';
import method from './data/q-method.js';
import law from './data/q-law.js';
import extra from './data/q-extra.js';

export const CATS = {
  T: { key: 'T', name: 'Chủ đề năm nay', short: 'Chủ đề', desc: 'Người giáo viên truyền cảm hứng trong thời đại mới', ratio: 0.5 },
  M: { key: 'M', name: 'Phương pháp dạy học tích cực', short: 'Phương pháp', desc: 'Phương pháp, kỹ thuật, lý thuyết, khung năng lực', ratio: 0.2 },
  L: { key: 'L', name: 'Luật, chính sách & thời sự', short: 'Luật & thời sự', desc: 'Luật, thông tư, nghị quyết, xu hướng, sự kiện', ratio: 0.3 },
};
export const TYPES = { m: 'Đa lựa chọn', s: 'Trả lời ngắn' };

export const QUESTIONS = [...topic, ...method, ...law, ...extra];
export const BY_ID = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));

// ---------- chuẩn hóa & chấm câu trả lời ngắn ----------
export function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[%‰]/g, ' phan tram ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(phan tram)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const FILLERS = /^(la |dap an |hieu ung |thuyet |ky thuat |phuong phap |nang luc |day hoc theo |mo hinh |nganh |su |tang |muc |nhu cau |luat )+/;
export function gradeShort(q, input) {
  const v = norm(input);
  if (!v) return false;
  const strip = s => s.replace(FILLERS, '').trim();
  for (const ans of q.a) {
    const a = norm(ans);
    if (!a) continue;
    if (v === a || strip(v) === strip(a)) return true;
    if (/\d/.test(a) || /\d/.test(v)) continue; // số/ngày tháng phải khớp tuyệt đối
    const L = Math.max(a.length, v.length);
    if (L >= 6 && lev(v, a) <= (L >= 12 ? 2 : 1)) return true;
    if (L >= 6 && lev(strip(v), strip(a)) <= 1) return true;
  }
  return false;
}
export function wordCount(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }

// ---------- tiện ích ----------
export function rng(seed) { // mulberry32
  let t = seed >>> 0;
  return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Trộn phương án: trả về {options, answer, order}
export function shuffledView(q, rand = Math.random) {
  if (q.t !== 'm') return { options: null, answer: null, order: null };
  const order = shuffle([0, 1, 2, 3], rand);
  return { options: order.map(i => q.o[i]), answer: order.indexOf(q.a), order };
}

// Phân bổ số câu theo tỉ lệ (largest remainder)
function apportion(total, ratios) {
  const keys = Object.keys(ratios);
  const raw = keys.map(k => ratios[k] * total);
  const base = raw.map(Math.floor);
  let rest = total - base.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < rest; k++) base[order[k % keys.length][1]]++;
  return Object.fromEntries(keys.map((k, i) => [k, base[i]]));
}

// Tạo đề: mặc định 6 MCQ + 4 trả lời ngắn, tỉ lệ 50/20/30 → MCQ 3/1/2, SA 2/1/1
export function buildDeck({ mcq = 6, short = 4, cats = ['T', 'M', 'L'], btcOnly = false, seed = Date.now(), prefer = null } = {}) {
  const rand = rng(seed);
  const pool = QUESTIONS.filter(q => cats.includes(q.c) && (!btcOnly || q.b));
  const ratios = Object.fromEntries(cats.map(c => [c, CATS[c].ratio]));
  const sum = Object.values(ratios).reduce((a, b) => a + b, 0);
  for (const k in ratios) ratios[k] /= sum;
  const pick = (type, n) => {
    const want = apportion(n, ratios);
    const out = [];
    for (const c of cats) {
      let cand = shuffle(pool.filter(q => q.t === type && q.c === c), rand);
      if (prefer) cand.sort((a, b) => prefer(b) - prefer(a));
      out.push(...cand.slice(0, want[c]));
    }
    if (out.length < n) { // bù nếu thiếu
      const rest = shuffle(pool.filter(q => q.t === type && !out.includes(q)), rand);
      out.push(...rest.slice(0, n - out.length));
    }
    return shuffle(out, rand);
  };
  return [...pick('m', mcq), ...pick('s', short)];
}

export function stats() {
  const s = { total: QUESTIONS.length, T: 0, M: 0, L: 0, m: 0, s: 0, b: 0 };
  for (const q of QUESTIONS) { s[q.c]++; s[q.t]++; if (q.b) s.b++; }
  return s;
}
