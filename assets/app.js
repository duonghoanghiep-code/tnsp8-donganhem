import { QUESTIONS, BY_ID, CATS, TYPES, stats, gradeShort, shuffledView, buildDeck, wordCount } from './bank.js';
import * as srs from './srs.js';
import { $, $$, esc, LET, toast, catChip, typeChip, mdot, timerHTML, setTimer, beep, feedbackHTML, download, answerText } from './ui.js';
import { arenaView } from './arena.js';

const main = $('#main');
let cleanup = null; // hàm dọn dẹp của view hiện tại
const setCleanup = fn => { cleanup = fn; };

// ================= ROUTER =================
function route() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  main.onclick = null; document.onkeydown = null;
  const h = location.hash.replace(/^#\/?/, '');
  const [p, a, b] = h.split('/');
  $$('.bar-nav a').forEach(x => x.classList.toggle('active', x.dataset.nav === p));
  document.body.dataset.view = p || 'home';
  window.scrollTo({ top: 0 });
  if (!p) return home();
  if (p === 'luyen-tap') return a === 'phien' ? practiceSession() : practice();
  if (p === 'thi-thu') return mock();
  if (p === 'ngan-hang') return bankView();
  if (p === 'thi-dau') return arenaView(main, { mode: a, code: b, setCleanup });
  home();
}
window.addEventListener('hashchange', route);
window.addEventListener('scroll', () => $('#bar').classList.toggle('scrolled', scrollY > 8), { passive: true });

// ================= HOME =================
function home() {
  const st = stats(); const sm = srs.summary();
  const nodes = Array.from({ length: 10 }, (_, i) => {
    const x = 5 + i * 10; const mcq = i < 6;
    return `<div class="node ${mcq ? 'mcq' : 'sa'}" style="left:${x}%;animation-delay:${.4 + i * .08}s"><span class="dot"></span><span class="lbl">${i + 1}</span></div>`;
  }).join('');
  const dotsArt = QUESTIONS.slice(0, 48).map(q => `<span class="mdot" data-lv="${srs.level(q.id)}"></span>`).join('');
  main.innerHTML = `<section class="home view"><div class="wrap">
    <p class="eyebrow">Cuộc thi Tài năng Sư phạm lần thứ tám · Vòng Chung kết · Phần 1</p>
    <h1>Ôn luyện <span class="hl">Kiến thức về giáo dục</span> – người giáo viên truyền cảm hứng trong thời đại mới</h1>
    <div class="meta-line"><span class="big"><span>Đội</span>Đông Anh Em</span><span class="small">${st.total} câu hỏi · ${st.m} đa lựa chọn · ${st.s} trả lời ngắn · ${st.b} câu mẫu BTC</span></div>
    <div class="journey">
      <div class="journey-head"><span class="k">Cấu trúc phần thi theo thể lệ</span><p>Chặng 1: 6 câu đa lựa chọn (4 phương án) · Chặng 2: 4 câu trả lời ngắn ≤ 3 từ – 30 giây suy nghĩ + 10 giây viết</p></div>
      <div class="track">
        <svg viewBox="0 0 1000 104" preserveAspectRatio="none" aria-hidden="true"><path class="track-line" d="M20 47 H980"/><path class="track-line amber" d="M620 47 H980"/></svg>
        <div class="bracket" style="left:2%;width:56%"><span>Chặng 1<i class="hide-sm"> · đa lựa chọn</i></span></div>
        <div class="bracket s2" style="left:62%;width:36%"><span>Chặng 2<i class="hide-sm"> · trả lời ngắn</i></span></div>
        ${nodes}
      </div>
    </div>
    <div class="doors">
      <a class="door primary" href="#/thi-dau">
        <div><span class="k">Nhiều người cùng chơi</span><h2>Thi đấu</h2><p>Tạo phòng, cả đội vào bằng mã hoặc QR. Đồng hồ đếm ngược đúng thể lệ, giơ đáp án A·B·C·D, gõ đáp án ngắn, bảng xếp hạng sau mỗi câu.</p></div>
        <div class="door-cards" aria-hidden="true"><span>A</span><span>B</span><span class="on">C</span><span>D</span><em>Hoa Hướng Dương</em></div>
        <span class="go"><i>→</i> Tạo hoặc vào phòng</span>
      </a>
      <div class="col">
        <a class="door" href="#/luyen-tap">
          <div><span class="k">Lặp lại ngắt quãng</span><h2>Luyện tập</h2><p>Đã ôn ${sm.seen}/${sm.total} câu · đúng ${Math.round(sm.acc * 100)}% · ${sm.due} câu đến hạn. Vòng tròn đậm dần khi kiến thức in sâu.</p></div>
          <span class="go"><i>→</i> Ôn tiếp</span>
          <div class="door-art mini-dots" aria-hidden="true">${dotsArt}</div>
        </a>
        <a class="door" href="#/thi-thu">
          <div><span class="k">Một mình · bấm giờ thật</span><h2>Thi thử 10 câu</h2><p>Đề ngẫu nhiên theo tỉ lệ 50 / 20 / 30, đúng cấu trúc 6 + 4.</p></div>
          <span class="go"><i>→</i> Làm đề</span>
        </a>
      </div>
    </div>
    <div class="team">
      <h3>Phạm vi nội dung</h3>
      <div>${Object.values(CATS).map(c => `<p class="mt0">${catChip(c.key)} <b style="font-weight:400">${Math.round(c.ratio * 100)}%</b> – ${esc(c.desc)} · ${st[c.key]} câu</p>`).join('')}
      <p class="small muted">Câu hỏi bám thể lệ (29/9/2026) và câu mẫu do BTC chia sẻ, cập nhật văn bản, tin tức giáo dục đến tháng 12/2026. <a href="#/ngan-hang">Xem toàn bộ ngân hàng →</a></p></div>
    </div>
  </div></section>`;
}

// ================= PRACTICE DASHBOARD =================
const prefs = (() => { try { return JSON.parse(localStorage.getItem('tnsp8dae.prefs')) || {}; } catch { return {}; } })();
const savePrefs = () => localStorage.setItem('tnsp8dae.prefs', JSON.stringify(prefs));
prefs.cat ??= 'all'; prefs.type ??= 'all'; prefs.mode ??= 'smart'; prefs.n ??= 20; prefs.timed ??= false;

function filterFn(cat = prefs.cat, type = prefs.type, btc = prefs.mode === 'btc') {
  return q => (cat === 'all' || q.c === cat) && (type === 'all' || q.t === type) && (!btc || q.b);
}

function seg(name, items, cur) {
  return `<div class="seg" data-seg="${name}">${items.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}

function practice() {
  const sm = srs.summary();
  const lvPct = sm.lv.map(x => (x / sm.total) * 100);
  const colors = ['#EDE4D4', '#E9C58C', '#E3AD55', '#D9962F', '#A9701A', '#7A4F0F'];
  const next = srs.nextDueIn();
  const groups = ['T', 'M', 'L'].map(c => {
    const qs = QUESTIONS.filter(q => q.c === c);
    const s = srs.summary(q => q.c === c);
    return `<div><h3>${catChip(c)} ${esc(CATS[c].name)} <span class="small">${s.seen}/${s.total} · in sâu ${s.lv[5]} · đến hạn ${s.due}</span></h3>
      <div class="dots">${qs.map(q => `<button data-q="${q.id}" aria-label="${q.id}">${mdot(q.id)}</button>`).join('')}</div></div>`;
  }).join('');
  main.innerHTML = `<section class="view"><div class="wrap">
    <div class="page-head"><p class="eyebrow">Luyện tập · lặp lại ngắt quãng</p><h1>Ôn đúng lúc sắp quên</h1>
      <p class="lead">Câu trả lời đúng được dời lịch ôn xa dần (10 phút → 1 ngày → vài ngày…); câu sai quay lại sau 2 phút. Mỗi vòng tròn là một câu hỏi – càng nhớ chắc, vòng tròn càng đầy và đậm.</p></div>
    <div class="stats">
      <div class="stat"><div class="n">${sm.seen}<small> / ${sm.total}</small></div><div class="l">Câu đã ôn</div></div>
      <div class="stat"><div class="n">${Math.round(sm.acc * 100)}<small>%</small></div><div class="l">Tỉ lệ đúng · ${sm.ok} đúng / ${sm.bad} sai</div></div>
      <div class="stat"><div class="n">${sm.due}</div><div class="l">Đến hạn ôn${sm.due === 0 && next < Infinity ? ` · câu kế tiếp sau ${fmtDur(next)}` : ''}</div></div>
      <div class="stat"><div class="n">${sm.lv[4] + sm.lv[5]}</div><div class="l">Nhớ chắc & in sâu</div></div>
    </div>
    <div class="spacer"></div>
    <div class="bar-meter" title="Phân bố mức ghi nhớ">${lvPct.map((p, i) => `<span style="width:${p}%;background:${colors[i]}"></span>`).join('')}</div>
    <div class="legend" style="margin-top:10px">${srs.LEVEL_NAMES.map((n, i) => `<span><i class="mdot" data-lv="${i}"></i>${n} (${sm.lv[i]})</span>`).join('')}<span><i class="mdot due" data-lv="2"></i>chấm đỏ = đến hạn</span></div>
    <div class="spacer"></div>
    <div class="panel wash">
      <div class="grid2">
        <div class="field"><span>Mảng nội dung</span>${seg('cat', [['all', 'Tất cả'], ['T', 'Chủ đề'], ['M', 'Phương pháp'], ['L', 'Luật & thời sự']], prefs.cat)}</div>
        <div class="field"><span>Dạng câu</span>${seg('type', [['all', 'Cả hai'], ['m', 'Đa lựa chọn'], ['s', 'Trả lời ngắn']], prefs.type)}</div>
        <div class="field"><span>Chế độ</span>${seg('mode', [['smart', 'Ôn thông minh'], ['new', 'Câu mới'], ['weak', 'Hay sai'], ['btc', 'Câu mẫu BTC'], ['random', 'Ngẫu nhiên']], prefs.mode)}</div>
        <div class="field"><span>Số câu · bấm giờ</span><div class="actions">${seg('n', [[10, '10'], [20, '20'], [40, '40']], prefs.n)}${seg('timed', [['false', 'Không giờ'], ['true', 'Bấm giờ như thi']], prefs.timed)}</div></div>
      </div>
      <div class="spacer"></div>
      <div class="actions"><button class="btn lg" id="go">Bắt đầu ôn →</button><span class="small muted" id="poolInfo"></span></div>
    </div>
    <div class="spacer"></div><div class="spacer"></div>
    <div class="sec-head"><p class="eyebrow">Bản đồ ghi nhớ · bấm vào vòng tròn để làm câu đó</p></div>
    <div class="dotmap">${groups}</div>
    <hr class="soft">
    <div class="actions"><button class="btn ghost sm" id="exp">Tải tiến độ (.json)</button><label class="btn ghost sm">Nhập tiến độ<input type="file" id="imp" accept=".json,application/json" hidden></label><button class="btn ghost sm" id="rst">Xóa tiến độ</button><span class="small muted">Tiến độ lưu trên trình duyệt này; tải file để chuyển sang máy khác.</span></div>
    <div class="spacer"></div>
  </div></section>`;
  const info = () => { const n = QUESTIONS.filter(filterFn()).length; $('#poolInfo').textContent = `${n} câu phù hợp bộ lọc`; };
  info();
  main.onclick = e => {
    const b = e.target.closest('.seg button');
    if (b) { const k = b.parentElement.dataset.seg; let v = b.dataset.v; if (k === 'n') v = +v; if (k === 'timed') v = v === 'true'; prefs[k] = v; savePrefs(); $$('button', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); info(); }
    const d = e.target.closest('[data-q]'); if (d) openSingle(d.dataset.q);
  };
  $('#go').onclick = () => {
    const list = srs.pickSession({ n: prefs.n, mode: prefs.mode === 'btc' ? 'random' : prefs.mode, filter: filterFn() });
    if (!list.length) return toast(prefs.mode === 'weak' ? 'Chưa có câu nào bị sai – làm vài phiên trước nhé.' : 'Không còn câu phù hợp bộ lọc.');
    session = { list, i: 0, res: [] }; location.hash = '#/luyen-tap/phien';
  };
  $('#exp').onclick = () => download(`tnsp8-tien-do-${new Date().toISOString().slice(0, 10)}.json`, srs.exportData());
  $('#imp').onchange = async e => { try { srs.importData(await e.target.files[0].text()); toast('Đã nhập tiến độ'); practice(); } catch (err) { toast(err.message); } };
  $('#rst').onclick = () => { if (confirm('Xóa toàn bộ tiến độ ôn tập trên trình duyệt này?')) { srs.resetAll(); practice(); } };
}
function fmtDur(ms) { const m = Math.round(ms / 60e3); if (m < 60) return m + ' phút'; const h = Math.round(m / 60); if (h < 48) return h + ' giờ'; return Math.round(h / 24) + ' ngày'; }

// ================= QUESTION PLAYER (dùng cho luyện tập) =================
// Hiển thị 1 câu, trả về Promise khi người dùng chuyển tiếp: {ok, grade}
function playCard(host, q, { index = null, total = null, timed = false, onExit } = {}) {
  return new Promise(resolve => {
    const v = shuffledView(q);
    let answered = false, ok = false, grade = 0, your = null, tick = null;
    const limit = q.t === 'm' ? 20e3 : 40e3; const t0 = Date.now();
    host.innerHTML = `<div class="qcard view">
      ${total ? `<div class="progress"><span style="width:${(index / total) * 100}%"></span></div>` : ''}
      <div class="qtop"><div class="chips">${mdot(q.id, true)}${catChip(q.c)}${typeChip(q.t)}${q.b ? '<span class="chip btc">Mẫu BTC</span>' : ''}<span class="chip">${q.id}</span></div>
        <div class="actions">${total ? `<span class="small muted">${index + 1} / ${total}</span>` : ''}${timed ? timerHTML() : ''}</div></div>
      <p class="qtext">${esc(q.q)}</p>
      ${q.t === 'm' ? `<div class="opts">${v.options.map((o, i) => `<button class="opt" data-i="${i}"><b>${LET[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>
        <p class="small muted" style="margin:10px 0 0">Phím tắt: <kbd>A</kbd>–<kbd>D</kbd> hoặc <kbd>1</kbd>–<kbd>4</kbd></p>`
      : `<div class="sa-row"><input class="input" id="sa" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ đáp án (không quá 3 từ)…"><button class="btn" id="chk">Kiểm tra</button></div><div class="sa-hint" id="wc">Nhấn <kbd>Enter</kbd> để kiểm tra</div>`}
      <div id="fb"></div>
      <div class="actions" id="after" hidden style="margin-top:16px"></div>
    </div>`;
    const tEl = $('.timer', host);
    const finish = (isOk, yourAns, choiceIdx) => {
      if (answered) return; answered = true; ok = isOk; your = yourAns; clearInterval(tick);
      grade = ok ? 4 : 0;
      if (q.t === 'm') $$('.opt', host).forEach((b, i) => { b.disabled = true; if (i === v.answer) b.classList.add('right'); else if (i === choiceIdx) b.classList.add('wrong'); });
      else { $('#sa', host).disabled = true; $('#chk', host).disabled = true; }
      $('#fb', host).innerHTML = feedbackHTML(q, ok, { your: q.t === 's' ? yourAns : null });
      beep(ok ? 1046 : 220, .09);
      const after = $('#after', host); after.hidden = false;
      after.innerHTML = ok
        ? `<span class="small muted">Mức nhớ:</span><div class="seg" id="gr"><button data-g="3">Phân vân</button><button data-g="4" class="on">Nhớ</button><button data-g="5">Nhớ chắc</button></div><button class="btn" id="nx">Tiếp →</button><span class="small muted"><kbd>Enter</kbd></span>`
        : `${q.t === 's' ? '<button class="btn ghost sm" id="ovr">Tôi trả lời đúng – chấm lại</button>' : ''}<button class="btn" id="nx">Tiếp →</button><span class="small muted"><kbd>Enter</kbd></span>`;
      $('#nx', host).focus();
    };
    const next = () => { if (!answered) return; cleanupKeys(); resolve({ ok, grade, your }); };
    host.onclick = e => {
      const b = e.target.closest('.opt'); if (b && !answered) { const i = +b.dataset.i; b.classList.add('sel'); finish(i === v.answer, v.options[i], i); return; }
      if (e.target.id === 'chk') check();
      const g = e.target.closest('#gr button'); if (g) { grade = +g.dataset.g; $$('#gr button', host).forEach(x => x.classList.toggle('on', x === g)); }
      if (e.target.id === 'ovr') { ok = true; grade = 3; $('#fb', host).innerHTML = feedbackHTML(q, true); e.target.remove(); }
      if (e.target.id === 'nx') next();
    };
    const check = () => { const val = $('#sa', host).value; finish(gradeShort(q, val), val); };
    const sa = $('#sa', host);
    if (sa) { sa.focus(); sa.addEventListener('input', () => { const n = wordCount(sa.value); $('#wc', host).textContent = n > 3 ? `${n} từ – thể lệ yêu cầu không quá 3 từ` : 'Nhấn Enter để kiểm tra'; }); }
    const onKey = e => {
      if (e.key === 'Escape' && onExit) { cleanupKeys(); clearInterval(tick); onExit(); return; }
      if (!answered && q.t === 'm') { const k = e.key.toUpperCase(); const i = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'ABCD'.indexOf(k); if (i >= 0 && k.length === 1) { $$('.opt', host)[i].click(); return; } }
      if (e.key === 'Enter') { if (!answered && sa && document.activeElement === sa) { e.preventDefault(); check(); } else if (answered) { e.preventDefault(); next(); } }
    };
    const cleanupKeys = () => document.removeEventListener('keydown', onKey);
    document.addEventListener('keydown', onKey);
    if (timed) {
      const upd = () => { const r = limit - (Date.now() - t0); setTimer(tEl, r, limit); if (r <= 0) { if (q.t === 's') check(); else finish(false, null, -1); } };
      upd(); tick = setInterval(upd, 200);
    }
    setCleanup(() => { cleanupKeys(); clearInterval(tick); });
  });
}

let session = null;
async function practiceSession() {
  if (!session) { location.hash = '#/luyen-tap'; return; }
  main.innerHTML = `<section class="view"><div class="wrap" style="max-width:860px">
    <div class="page-head" style="padding-bottom:14px"><div class="actions" style="justify-content:space-between"><a class="btn ghost sm" href="#/luyen-tap">← Thoát phiên</a><span class="small muted">Esc để thoát</span></div></div>
    <div id="card"></div><div class="spacer"></div></div></section>`;
  const host = $('#card');
  const s = session;
  while (s.i < s.list.length) {
    if (!location.hash.startsWith('#/luyen-tap/phien')) return;
    const q = s.list[s.i];
    const r = await playCard(host, q, { index: s.i, total: s.list.length, timed: prefs.timed, onExit: () => { location.hash = '#/luyen-tap'; } });
    srs.review(q.id, r.grade); s.res.push({ id: q.id, ok: r.ok, your: r.your }); s.i++;
  }
  const ok = s.res.filter(x => x.ok).length;
  host.innerHTML = `<div class="qcard view center">
    <p class="eyebrow">Hoàn thành phiên</p><div class="code-big">${ok}<span class="muted" style="font-size:.4em">/${s.res.length}</span></div>
    <p class="lead muted">Tỉ lệ đúng ${Math.round(ok / s.res.length * 100)}%. Các câu sai sẽ quay lại sau ít phút.</p>
    <div class="dots" style="justify-content:center;margin:16px 0">${s.res.map(x => mdot(x.id, true)).join('')}</div>
    <div class="actions" style="justify-content:center"><button class="btn" id="again">Phiên mới</button><a class="btn ghost" href="#/luyen-tap">Về bảng tiến độ</a></div>
    ${s.res.some(x => !x.ok) ? `<hr class="soft"><div style="text-align:left"><p class="k">Câu cần xem lại</p>${s.res.filter(x => !x.ok).map(x => { const q = BY_ID[x.id]; return `<p><span class="chip">${q.id}</span> ${esc(q.q)}<br><b>→ ${esc(answerText(q))}</b></p>`; }).join('')}</div>` : ''}
  </div>`;
  $('#again').onclick = () => { session = { list: srs.pickSession({ n: prefs.n, mode: prefs.mode === 'btc' ? 'random' : prefs.mode, filter: filterFn() }), i: 0, res: [] }; practiceSession(); };
}

function openSingle(id) {
  const q = BY_ID[id];
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box"><div id="one"></div></div>`;
  document.body.appendChild(m);
  const close = () => { m.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  m.addEventListener('click', e => { if (e.target === m) close(); });
  playCard($('#one', m), q, {}).then(r => { srs.review(q.id, r.grade); close(); if (location.hash.startsWith('#/luyen-tap')) practice(); });
  setTimeout(() => document.addEventListener('keydown', esc_), 0);
}

// ================= MOCK EXAM (một người) =================
function mock() {
  const cfg = { mcqTime: 15, strict: true };
  main.innerHTML = `<section class="view"><div class="wrap" style="max-width:900px">
    <div class="page-head"><p class="eyebrow">Thi thử · một người</p><h1>Đề 10 câu, bấm giờ thật</h1>
    <p class="lead">6 câu đa lựa chọn và 4 câu trả lời ngắn, lấy ngẫu nhiên theo tỉ lệ 50% chủ đề · 20% phương pháp · 30% luật & thời sự. Chặng 2 đúng thể lệ: 30 giây suy nghĩ, rồi 10 giây để viết.</p></div>
    <div class="panel wash">
      <div class="grid2"><div class="field"><span>Thời gian mỗi câu đa lựa chọn</span>${seg('mt', [[10, '10 giây'], [15, '15 giây'], [20, '20 giây'], [30, '30 giây']], cfg.mcqTime)}</div>
      <div class="field"><span>Chặng 2</span>${seg('st', [['true', '30s nghĩ + 10s viết (khóa ô nhập)'], ['false', 'Viết bất cứ lúc nào trong 40s']], 'true')}</div></div>
      <div class="spacer"></div><button class="btn lg" id="start">Bắt đầu thi thử →</button>
    </div></div></section>`;
  main.onclick = e => { const b = e.target.closest('.seg button'); if (!b) return; const k = b.parentElement.dataset.seg; if (k === 'mt') cfg.mcqTime = +b.dataset.v; if (k === 'st') cfg.strict = b.dataset.v === 'true'; $$('button', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); };
  $('#start').onclick = () => { main.onclick = null; runMock(cfg); };
}

function runMock(cfg) {
  const deck = buildDeck({ prefer: q => (srs.level(q.id) <= 1 ? 1 : 0) + Math.random() * 0.5 });
  const res = []; let i = 0, tick = null, stopped = false;
  main.innerHTML = `<section class="view arena"><div class="wrap" style="max-width:900px"><div id="stage"></div></div></section>`;
  const stage = $('#stage');
  setCleanup(() => { stopped = true; clearInterval(tick); document.onkeydown = null; });
  const intro = (txt, sub, ms) => new Promise(r => { stage.innerHTML = `<div class="stage-banner view"><p class="k">${sub}</p><h2>${txt}</h2></div>`; setTimeout(r, ms); });
  const ask = q => new Promise(resolve => {
    const v = shuffledView(q); const t0 = Date.now();
    const think = cfg.strict ? 30e3 : 0, total = q.t === 'm' ? cfg.mcqTime * 1e3 : 40e3;
    let done = false, chosen = -1;
    stage.innerHTML = `<div class="qcard view"><div class="qtop"><div class="chips"><span class="chip">${q.t === 'm' ? 'Chặng 1' : 'Chặng 2'} · Câu ${i + 1}/10</span>${catChip(q.c)}</div>${timerHTML(true)}</div>
      <p class="qtext">${esc(q.q)}</p>
      ${q.t === 'm' ? `<div class="opts">${v.options.map((o, k) => `<button class="opt" data-i="${k}"><b>${LET[k]}</b><span>${esc(o)}</span></button>`).join('')}</div>`
        : `<div class="sa-row"><input class="input" id="sa" autocomplete="off" placeholder="${cfg.strict ? 'Suy nghĩ… ô nhập mở ở 10 giây cuối' : 'Gõ đáp án (≤ 3 từ)'}" ${cfg.strict ? 'disabled' : ''}><button class="btn" id="sub" ${cfg.strict ? 'disabled' : ''}>Giơ đáp án</button></div>`}
      <p class="small muted" id="msg" style="margin-top:12px"></p></div>`;
    const tEl = $('.timer', stage);
    const end = () => {
      if (done) return; done = true; clearInterval(tick);
      if (q.t === 'm') resolve({ id: q.id, ok: chosen === v.answer, your: chosen >= 0 ? v.options[chosen] : null });
      else { const val = $('#sa', stage).value; resolve({ id: q.id, ok: gradeShort(q, val), your: val }); }
    };
    stage.onclick = e => {
      const b = e.target.closest('.opt'); if (b && !done && chosen < 0) { chosen = +b.dataset.i; b.classList.add('sel'); $$('.opt', stage).forEach(x => x.disabled = true); $('#msg', stage).textContent = `Đã giơ đáp án ${LET[chosen]}.`; setTimeout(end, 500); }
      if (e.target.id === 'sub') end();
    };
    document.onkeydown = e => {
      if (q.t === 'm' && chosen < 0) { const k = e.key.toUpperCase(); const n = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'ABCD'.indexOf(k); if (n >= 0 && k.length === 1) $$('.opt', stage)[n].click(); }
      if (q.t === 's' && e.key === 'Enter' && !$('#sa', stage).disabled) end();
    };
    let opened = !cfg.strict;
    const upd = () => {
      if (stopped) return clearInterval(tick);
      const el = Date.now() - t0;
      if (q.t === 's' && cfg.strict) {
        if (el < think) setTimer(tEl, think - el, think, 'nghĩ');
        else { if (!opened) { opened = true; beep(660, .12); const s = $('#sa', stage); s.disabled = false; s.placeholder = 'Viết đáp án!'; $('#sub', stage).disabled = false; s.focus(); } setTimer(tEl, total - el, total - think, 'viết'); }
      } else setTimer(tEl, total - el, total, q.t === 's' ? 'giây' : '');
      if (el >= total) end();
    };
    upd(); tick = setInterval(upd, 200);
    if (!cfg.strict && q.t === 's') $('#sa', stage).focus();
  });
  (async () => {
    await intro('Chặng 1', '6 câu đa lựa chọn', 1400);
    for (; i < deck.length; i++) {
      if (stopped) return;
      if (i === 6) await intro('Chặng 2', '4 câu trả lời ngắn · 30s nghĩ + 10s viết', 1800);
      res.push(await ask(deck[i]));
    }
    document.onkeydown = null;
    res.forEach(r => srs.review(r.id, r.ok ? 4 : 0));
    const score = res.filter(r => r.ok).length;
    stage.innerHTML = `<div class="qcard view"><div class="center"><p class="eyebrow">Kết quả thi thử</p><div class="code-big">${score}<span class="muted" style="font-size:.4em">/10</span></div>
      <p class="muted">Chặng 1: ${res.slice(0, 6).filter(r => r.ok).length}/6 · Chặng 2: ${res.slice(6).filter(r => r.ok).length}/4 · Kết quả đã được cập nhật vào lịch ôn tập.</p>
      <div class="actions" style="justify-content:center"><button class="btn" id="re">Làm đề khác</button><a class="btn ghost" href="#/luyen-tap">Ôn các câu sai</a></div></div><hr class="soft">
      ${res.map((r, k) => { const q = BY_ID[r.id]; return `<details class="qitem" ${r.ok ? '' : 'open'}><summary><span class="mdot" data-lv="${r.ok ? 4 : 1}"></span><div><div class="qt">${k + 1}. ${esc(q.q)}</div><div class="meta">${catChip(q.c)}${typeChip(q.t)}</div></div><span class="chip ${r.ok ? '' : 'btc'}">${r.ok ? 'Đúng' : 'Sai'}</span></summary><div class="body">${feedbackHTML(q, r.ok, { your: r.your })}</div></details>`; }).join('')}
    </div>`;
    $('#re').onclick = () => runMock(cfg);
  })();
}

// ================= BANK =================
function bankView() {
  const f = { q: '', c: 'all', t: 'all', b: false, lv: 'all' };
  main.innerHTML = `<section class="view"><div class="wrap">
    <div class="page-head"><p class="eyebrow">Ngân hàng câu hỏi</p><h1>${QUESTIONS.length} câu, kèm giải thích và nguồn</h1>
    <p class="lead">Tra cứu nhanh theo từ khóa, mảng, dạng câu hoặc mức ghi nhớ. Bấm vào câu để xem đáp án.</p></div>
    <div class="toolbar"><input class="input" id="s" placeholder="Tìm: HIT, Luật Nhà giáo, Bloom, 2026…">
      ${seg('c', [['all', 'Tất cả'], ['T', 'Chủ đề'], ['M', 'Phương pháp'], ['L', 'Luật & thời sự']], 'all')}
      ${seg('t', [['all', 'Mọi dạng'], ['m', 'Đa lựa chọn'], ['s', 'Trả lời ngắn']], 'all')}
      ${seg('lv', [['all', 'Mọi mức'], ['0', 'Chưa học'], ['weak', 'Đang học'], ['deep', 'Nhớ chắc']], 'all')}
      ${seg('b', [['false', 'Tất cả nguồn'], ['true', 'Mẫu BTC']], 'false')}
      <span class="small muted" id="cnt"></span></div>
    <div class="qlist" id="list"></div></div></section>`;
  const render = () => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    const qs = QUESTIONS.filter(q => (f.c === 'all' || q.c === f.c) && (f.t === 'all' || q.t === f.t) && (!f.b || q.b)
      && (f.lv === 'all' || (f.lv === '0' ? srs.level(q.id) === 0 : f.lv === 'weak' ? [1, 2, 3].includes(srs.level(q.id)) : srs.level(q.id) >= 4))
      && words.every(w => (q.q + ' ' + (q.o || []).join(' ') + ' ' + (Array.isArray(q.a) ? q.a.join(' ') : '') + ' ' + q.e + ' ' + (q.s || '') + ' ' + q.id).toLowerCase().includes(w)));
    $('#cnt').textContent = qs.length + ' câu';
    $('#list').innerHTML = qs.slice(0, 400).map(q => `<details class="qitem"><summary>${mdot(q.id)}<div><div class="qt">${esc(q.q)}</div><div class="meta">${catChip(q.c)}${typeChip(q.t)}${q.b ? '<span class="chip btc">Mẫu BTC</span>' : ''}</div></div><span class="chip">${q.id}</span></summary>
      <div class="body">${q.t === 'm' ? `<ol type="A">${q.o.map((o, i) => `<li class="${i === q.a ? 'k-ok' : ''}">${esc(o)}${i === q.a ? ' ✓' : ''}</li>`).join('')}</ol>` : `<p><b style="color:var(--ok);font-weight:400">Đáp án: ${esc(q.a[0])}</b>${q.a.length > 1 ? ` <span class="muted">· chấp nhận: ${q.a.slice(1).map(esc).join(' / ')}</span>` : ''}</p>`}
      <p>${esc(q.e)}</p>${q.s ? `<p class="small muted">Nguồn: ${esc(q.s)}</p>` : ''}<button class="btn ghost sm" data-try="${q.id}">Làm thử câu này</button></div></details>`).join('');
  };
  render();
  $('#s').addEventListener('input', e => { f.q = e.target.value; render(); });
  main.onclick = e => {
    const b = e.target.closest('.seg button');
    if (b) { const k = b.parentElement.dataset.seg; f[k] = k === 'b' ? b.dataset.v === 'true' : b.dataset.v; $$('button', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); render(); }
    const t = e.target.closest('[data-try]'); if (t) openSingle(t.dataset.try);
  };
  setCleanup(() => { main.onclick = null; });
}

route();
