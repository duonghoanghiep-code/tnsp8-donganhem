// THI ĐẤU NHIỀU NGƯỜI – máy MC giữ trạng thái trận (host-authoritative), người chơi gửi đáp án
import { BY_ID, CATS, buildDeck, gradeShort, shuffle, rng, wordCount } from './bank.js';
import * as srs from './srs.js';
import { hostRoom, joinRoom, makeCode } from './net.js';
import { $, $$, esc, LET, toast, catChip, timerHTML, setTimer, beep, profile, saveProfile, pid as myPid } from './ui.js';

const POINTS = 10;
const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
const joinUrl = code => `${location.origin}${location.pathname}${location.search}#/thi-dau/vao/${code}`;
const initials = n => (String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(-2) || '?').toUpperCase();

export function arenaView(main, { mode, code, setCleanup }) {
  if (mode === 'mc' && code) return hostScreen(main, code.toUpperCase(), setCleanup);
  if (mode === 'mc') { location.replace('#/thi-dau/mc/' + makeCode()); return; }
  if (mode === 'vao') return playerScreen(main, (code || '').toUpperCase(), setCleanup);
  return chooser(main);
}

// ===================================================== CHOOSER
function chooser(main) {
  const p = profile();
  main.innerHTML = `<section class="view arena"><div class="wrap">
    <div class="page-head"><p class="eyebrow">Thi đấu nhiều người</p><h1>Cùng thi như ở Hội trường Vũ Đình Liên</h1>
      <p class="lead">Một máy làm MC (chiếu lên màn hình), mỗi thành viên dùng điện thoại vào phòng bằng mã. Chặng 1: chọn A·B·C·D trong thời gian quy định. Chặng 2: 30 giây suy nghĩ, 10 giây gõ đáp án ≤ 3 từ. Bảng xếp hạng sau mỗi câu.</p></div>
    <div class="grid2">
      <div class="panel wash"><p class="k">Máy MC</p><h2 style="margin:6px 0 8px">Tạo phòng mới</h2><p class="muted">Máy này điều khiển trận đấu: bốc đề theo tỉ lệ, đếm giờ, công bố đáp án, chấm điểm. Không cần đăng nhập.</p><div class="spacer"></div><a class="btn lg" href="#/thi-dau/mc">Tạo phòng →</a></div>
      <div class="panel"><p class="k">Người chơi</p><h2 style="margin:6px 0 8px">Vào phòng</h2>
        <form id="jf" class="field" style="gap:12px"><label class="field"><span>Mã phòng</span><input class="input code" id="code" maxlength="5" autocomplete="off" placeholder="•••••" required></label>
        <label class="field"><span>Tên hiển thị</span><input class="input" id="nm" maxlength="24" value="${esc(p.name || '')}" placeholder="VD: Hiệp – Đông Anh Em" required></label>
        <button class="btn lg">Vào phòng →</button></form></div>
    </div></div></section>`;
  $('#jf').onsubmit = e => { e.preventDefault(); saveProfile({ name: $('#nm').value.trim() }); location.hash = '#/thi-dau/vao/' + $('#code').value.trim().toUpperCase(); };
}

// ===================================================== HOST
function hostScreen(main, code, setCleanup) {
  const KEY = 'tnsp8dae.host.' + code;
  let S;
  try { S = JSON.parse(sessionStorage.getItem(KEY)); } catch {}
  if (!S) S = {
    code, phase: 'lobby', qi: -1, deck: [], players: {}, seed: Date.now(),
    cfg: { mcq: 6, short: 4, mcqTime: 15, strict: true, bonus: false, auto: false, board: true, earlyEnd: true, cats: ['T', 'M', 'L'], btcOnly: false },
    t0: 0, deadline: 0, thinkEnd: 0, until: 0, round: 1,
  };
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  let net = null, tick = null, hb = null, netStatus = {};
  const curQ = () => S.deck[S.qi] ? BY_ID[S.deck[S.qi].id] : null;
  const view = () => S.deck[S.qi];
  const connected = p => Date.now() - (p.seen || 0) < 12000;

  // ---------- trạng thái công khai ----------
  function ranking() {
    return Object.entries(S.players).map(([pid, p]) => ({ pid, name: p.name, score: p.score || 0, time: p.time || 0, last: (p.ans?.[S.qi]?.pts) || 0, on: connected(p) }))
      .sort((a, b) => b.score - a.score || a.time - b.time || a.name.localeCompare(b.name));
  }
  function pub() {
    const q = curQ(), v = view();
    const st = { t: 'state', now: Date.now(), code, phase: S.phase, qi: S.qi, total: S.deck.length, round: S.round,
      cfg: { mcqTime: S.cfg.mcqTime, strict: S.cfg.strict, bonus: S.cfg.bonus },
      t0: S.t0, deadline: S.deadline, thinkEnd: S.thinkEnd, until: S.until,
      players: ranking().map(r => ({ ...r, done: !!S.players[r.pid].ans?.[S.qi] })) };
    if (q && ['intro', 'question', 'reveal'].includes(S.phase)) {
      st.q = { t: q.t, c: q.c, stage: q.t === 'm' ? 1 : 2, num: S.qi + 1 };
      if (S.phase !== 'intro') { st.q.text = q.q; if (q.t === 'm') st.q.options = v.order.map(i => q.o[i]); }
    }
    if (q && S.phase === 'reveal') {
      const res = {}; for (const [pid, p] of Object.entries(S.players)) { const a = p.ans?.[S.qi]; if (a) res[pid] = { v: a.v, ok: a.ok, pts: a.pts }; }
      st.reveal = { id: q.id, answer: q.t === 'm' ? v.order.indexOf(q.a) : q.a[0], alt: q.t === 's' ? q.a.slice(1, 4) : [], e: q.e, s: q.s, res };
    }
    return st;
  }
  const push = () => { save(); net && net.broadcast(pub()); render(); };

  // ---------- điều khiển trận ----------
  function newDeck() {
    const deck = buildDeck({ mcq: S.cfg.mcq, short: S.cfg.short, cats: S.cfg.cats, btcOnly: S.cfg.btcOnly, seed: S.seed + S.round * 7919 });
    const r = rng(S.seed + S.round);
    S.deck = deck.map(q => ({ id: q.id, order: q.t === 'm' ? shuffle([0, 1, 2, 3], r) : null }));
  }
  function start() {
    newDeck();
    for (const p of Object.values(S.players)) { p.score = 0; p.time = 0; p.ans = {}; }
    S.qi = -1; nextQ();
  }
  function nextQ() {
    S.qi++;
    if (S.qi >= S.deck.length) { S.phase = 'end'; push(); return; }
    S.phase = 'intro';
    const first = S.qi === 0 || (curQ().t !== BY_ID[S.deck[S.qi - 1].id].t);
    S.until = Date.now() + (first ? 3500 : 2200);
    push();
  }
  function beginQuestion() {
    const q = curQ(); const now = Date.now();
    S.phase = 'question'; S.t0 = now;
    if (q.t === 'm') { S.thinkEnd = now; S.deadline = now + S.cfg.mcqTime * 1000; }
    else { S.thinkEnd = now + 30000; S.deadline = now + 40000; }
    push(); beep(880, .1);
  }
  function score(p, qi) {
    const a = p.ans[qi]; if (!a) return;
    const span = S.deadline - S.thinkEnd || 1;
    const bonus = S.cfg.bonus && a.ok ? Math.round(5 * Math.max(0, Math.min(1, (S.deadline - a.at) / span))) : 0;
    a.pts = a.ok ? POINTS + bonus : 0;
  }
  function recompute() {
    for (const p of Object.values(S.players)) {
      p.score = 0; p.time = 0;
      for (const [qi, a] of Object.entries(p.ans || {})) { if (+qi <= S.qi) { p.score += a.pts || 0; if (a.ok) p.time += a.dt || 0; } }
    }
  }
  function reveal() {
    if (S.phase !== 'question') return;
    S.phase = 'reveal'; S.until = Date.now() + 9000;
    recompute(); push(); beep(523, .12);
  }
  function afterReveal() {
    if (S.qi >= S.deck.length - 1) { S.phase = 'end'; push(); return; }
    if (S.cfg.board) { S.phase = 'board'; S.until = Date.now() + 5000; push(); } else nextQ();
  }
  function onMessage(pid, m) {
    if (!m || !m.t) return;
    const now = Date.now();
    if (m.t === 'hello') {
      const name = String(m.name || 'Khách').slice(0, 24);
      const p = S.players[pid] || (S.players[pid] = { name, score: 0, time: 0, ans: {} });
      p.name = name; p.seen = now;
      net.send(pid, { t: 'welcome', you: pid }); push();
      return;
    }
    const p = S.players[pid]; if (!p) return;
    p.seen = now;
    if (m.t === 'ans' && S.phase === 'question' && m.qi === S.qi && !p.ans[S.qi]) {
      const q = curQ();
      if (now > S.deadline + 1200) return;
      let ok, v = m.v;
      if (q.t === 'm') { v = +v; ok = v === view().order.indexOf(q.a); }
      else { v = String(v || '').slice(0, 80); ok = gradeShort(q, v); }
      p.ans[S.qi] = { v, ok, at: Math.min(now, S.deadline), dt: Math.max(0, Math.min(now, S.deadline) - S.thinkEnd) };
      score(p, S.qi);
      net.send(pid, { t: 'ack', qi: S.qi });
      const live = Object.values(S.players).filter(connected);
      if (S.cfg.earlyEnd && live.length && live.every(x => x.ans[S.qi])) reveal(); else push();
    }
  }
  function toggleOk(pid) {
    const p = S.players[pid]; const a = p?.ans?.[S.qi]; if (!a) return;
    a.ok = !a.ok; score(p, S.qi); recompute(); push();
  }
  function loop() {
    const now = Date.now();
    if (S.phase === 'intro' && now >= S.until) beginQuestion();
    else if (S.phase === 'question' && now >= S.deadline) reveal();
    else if (S.phase === 'reveal' && S.cfg.auto && now >= S.until) afterReveal();
    else if (S.phase === 'board' && S.cfg.auto && now >= S.until) nextQ();
    updateTimers();
  }

  // ---------- giao diện MC ----------
  main.innerHTML = `<section class="view arena"><div class="wrap" id="mc"></div></section>`;
  const root = $('#mc');
  let lastPhaseKey = '';
  function render() {
    const key = S.phase + ':' + S.qi;
    const fullRender = key !== lastPhaseKey; lastPhaseKey = key;
    if (S.phase === 'lobby') return renderLobby(fullRender);
    if (!fullRender) { partial(); return; }
    const q = curQ(), v = view();
    const head = `<div class="actions" style="justify-content:space-between;margin-bottom:18px"><span class="chips"><span class="chip">Phòng ${code}</span>${statusHTML()}<span class="chip">${Object.keys(S.players).length} người chơi</span></span>
      <span class="actions"><label class="small"><input type="checkbox" id="auto" ${S.cfg.auto ? 'checked' : ''}> Tự chuyển</label><button class="btn ghost sm" id="stop">Kết thúc</button></span></div>`;
    if (S.phase === 'intro') {
      const stage = q.t === 'm' ? 1 : 2;
      root.innerHTML = head + `<div class="stage-banner view"><p class="k">Chặng ${stage} · ${stage === 1 ? 'Đa lựa chọn' : 'Trả lời ngắn ≤ 3 từ'}</p><h2>Câu ${S.qi + 1}<span class="muted" style="font-size:.45em"> / ${S.deck.length}</span></h2><p class="muted">${catChip(q.c)} ${esc(CATS[q.c].name)}</p></div>`;
    } else if (S.phase === 'question' || S.phase === 'reveal') {
      const rev = S.phase === 'reveal';
      const correct = q.t === 'm' ? v.order.indexOf(q.a) : -1;
      root.innerHTML = head + `<div class="qcard view">
        <div class="qtop"><div class="chips"><span class="chip">Chặng ${q.t === 'm' ? 1 : 2} · Câu ${S.qi + 1}/${S.deck.length}</span>${catChip(q.c)}</div>${rev ? '' : timerHTML(true)}</div>
        <p class="qtext" style="font-size:clamp(22px,2.8vw,32px)">${esc(q.q)}</p>
        ${q.t === 'm' ? `<div class="opts">${v.order.map((oi, k) => `<div class="opt ${rev ? (k === correct ? 'right' : '') : ''}"><b>${LET[k]}</b><span>${esc(q.o[oi])}</span></div>`).join('')}</div>` : ''}
        ${rev ? `<div class="feedback ok"><p class="verdict">Đáp án: ${q.t === 'm' ? LET[correct] + ' – ' : ''}${esc(q.t === 'm' ? q.o[q.a] : q.a[0])}</p><p class="exp">${esc(q.e)}</p>${q.s ? `<p class="src">Nguồn: ${esc(q.s)}</p>` : ''}</div>
          <p class="k" style="margin-top:18px">Đáp án các đội ${q.t === 's' ? '<span class="small muted" style="text-transform:none;letter-spacing:0">· bấm "Đổi" để chấm lại câu trả lời ngắn</span>' : ''}</p><div class="ans-list" id="al"></div>
          <div class="actions" style="margin-top:18px"><button class="btn lg" id="nx">${S.qi >= S.deck.length - 1 ? 'Xem kết quả chung cuộc →' : S.cfg.board ? 'Bảng xếp hạng →' : 'Câu tiếp →'}</button></div>`
        : `<div class="spacer"></div><div class="actions" style="justify-content:space-between"><div class="players" id="pl"></div><button class="btn ghost sm" id="rv">Công bố đáp án ngay</button></div>`}
      </div>`;
      partial();
    } else if (S.phase === 'board') {
      root.innerHTML = head + `<div class="view"><p class="eyebrow">Bảng xếp hạng sau câu ${S.qi + 1}/${S.deck.length}</p><div class="board" id="bd"></div><div class="spacer"></div><button class="btn lg" id="nq">Câu ${S.qi + 2} →</button></div>`;
      partial();
    } else if (S.phase === 'end') {
      const r = ranking();
      const pod = [r[1], r[0], r[2]].map((x, k) => x ? `<div class="pod p${[2, 1, 3][k]}"><div class="medal">Hạng ${[2, 1, 3][k]}</div><div class="n">${esc(x.name)}</div><div class="s">${x.score}</div></div>` : '<div></div>').join('');
      root.innerHTML = head + `<div class="view center"><p class="eyebrow">Kết quả chung cuộc · ván ${S.round}</p><h1 style="margin:0">Bảng vàng</h1><div class="podium">${pod}</div></div>
        <div class="board" id="bd"></div><div class="spacer"></div>
        <div class="actions"><button class="btn lg" id="again">Ván mới (đề khác) →</button><button class="btn ghost" id="lob">Về phòng chờ</button><button class="btn ghost" id="csv">Tải kết quả (.csv)</button></div>`;
      partial();
    }
  }
  function partial() {
    const pl = $('#pl', root);
    if (pl) pl.innerHTML = ranking().map(r => `<span class="pl ${S.players[r.pid].ans?.[S.qi] ? 'done' : ''} ${r.on ? '' : 'off'}"><i>${esc(initials(r.name))}</i>${esc(r.name)}</span>`).join('');
    const al = $('#al', root);
    if (al) {
      const q = curQ();
      al.innerHTML = ranking().map(r => { const a = S.players[r.pid].ans?.[S.qi]; const txt = !a ? '— (không trả lời)' : q.t === 'm' ? LET[a.v] : a.v || '(trống)';
        return `<div class="ans-it ${a ? (a.ok ? 'ok' : 'no') : ''}"><span><b style="font-weight:400">${esc(r.name)}</b> · ${esc(txt)}</span><span>${a ? (a.ok ? '+' + a.pts : '0') : ''}</span>${q.t === 's' && a ? `<button class="btn ghost sm" data-tg="${r.pid}">Đổi</button>` : '<span></span>'}</div>`; }).join('');
    }
    const bd = $('#bd', root);
    if (bd) bd.innerHTML = ranking().map((r, i) => `<div class="row-b ${i === 0 ? 'top1' : ''}"><span class="rk">${i + 1}</span><span>${esc(r.name)}${r.on ? '' : ' <span class="small muted">(mất kết nối)</span>'}</span><span class="dl">${r.last ? '+' + r.last : ''}</span><span class="sc">${r.score}</span></div>`).join('') || '<p class="muted">Chưa có người chơi.</p>';
    updateTimers();
  }
  function updateTimers() {
    const tEl = $('.timer', root); if (!tEl || S.phase !== 'question') return;
    const q = curQ(); const now = Date.now();
    if (q.t === 's' && S.cfg.strict && now < S.thinkEnd) setTimer(tEl, S.thinkEnd - now, 30000, 'nghĩ');
    else if (q.t === 's') setTimer(tEl, S.deadline - now, S.cfg.strict ? 10000 : 40000, 'viết');
    else setTimer(tEl, S.deadline - now, S.cfg.mcqTime * 1000);
  }
  function statusHTML() {
    const lab = { on: 'sẵn sàng', wait: 'đang nối', fail: 'không dùng được', retry: 'nối lại', off: 'tắt' };
    return `<span class="status-dots" title="Kênh kết nối"><span class="${netStatus.mqtt || 'wait'}">Máy chủ MQTT · ${lab[netStatus.mqtt || 'wait']}</span><span class="${netStatus.p2p || 'wait'}">P2P · ${lab[netStatus.p2p || 'wait']}</span></span>`;
  }
  function renderLobby(full) {
    const url = joinUrl(code);
    if (full || !$('#lobbyPl', root)) {
      const c = S.cfg;
      const seg = (k, items) => `<div class="seg" data-k="${k}">${items.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(c[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      root.innerHTML = `<div class="view"><div class="grid2" style="align-items:start">
        <div class="panel wash center"><p class="k">Mã phòng</p><div class="code-big">${code}</div>
          <div class="actions" style="justify-content:center;margin:16px 0"><div class="qr" id="qr"></div></div>
          <p class="small" style="word-break:break-all"><a href="${url}" target="_blank" rel="noopener">${esc(url)}</a></p>
          <div class="actions" style="justify-content:center"><button class="btn ghost sm" id="cp">Sao chép link</button><a class="btn ghost sm" href="${url}" target="_blank" rel="noopener">Mở tab người chơi</a></div>
          <p class="small muted" style="margin-top:14px" id="st">${statusHTML()}</p></div>
        <div class="panel"><p class="k">Người chơi trong phòng</p><div class="players" id="lobbyPl" style="min-height:40px;margin:10px 0 18px"></div>
          <div class="field"><span>Cấu trúc đề</span>${seg('mcq', [[6, '6 + 4 (chuẩn thể lệ)'], [9, '9 + 6'], [12, '12 + 8']])}</div><div class="spacer"></div>
          <div class="field"><span>Thời gian câu đa lựa chọn</span>${seg('mcqTime', [[10, '10 giây'], [15, '15 giây'], [20, '20 giây'], [30, '30 giây']])}</div><div class="spacer"></div>
          <div class="field"><span>Chặng 2 (trả lời ngắn)</span>${seg('strict', [['true', '30s nghĩ + 10s viết'], ['false', 'Viết tự do trong 40s']])}</div><div class="spacer"></div>
          <div class="field"><span>Nguồn câu hỏi</span>${seg('btcOnly', [['false', 'Toàn bộ ngân hàng (50/20/30)'], ['true', 'Chỉ câu mẫu BTC']])}</div><div class="spacer"></div>
          <div class="field"><span>Tính điểm · điều khiển</span><div class="actions">${seg('bonus', [['false', '10 điểm/câu'], ['true', '+ thưởng tốc độ']])}${seg('auto', [['false', 'MC bấm chuyển'], ['true', 'Tự chuyển']])}</div></div>
          <div class="spacer"></div><button class="btn lg" id="go">Bắt đầu trận đấu →</button>
          <p class="small muted" style="margin-top:10px">Mỗi câu đúng ${POINTS} điểm; hòa điểm thì xếp theo tổng thời gian trả lời đúng. Câu trả lời ngắn được chấm tự động (bỏ dấu, chấp nhận từ đồng nghĩa phổ biến); MC có thể chấm lại khi công bố đáp án.</p>
        </div></div></div>`;
      loadQR(url);
      $('#cp', root).onclick = () => navigator.clipboard?.writeText(url).then(() => toast('Đã sao chép link vào phòng'));
    }
    $('#lobbyPl', root).innerHTML = ranking().map(r => `<span class="pl ${r.on ? '' : 'off'}"><i>${esc(initials(r.name))}</i>${esc(r.name)}</span>`).join('') || '<span class="muted small">Đang chờ người chơi quét mã…</span>';
    const st = $('#st', root); if (st) st.innerHTML = statusHTML();
  }
  root.onclick = e => {
    const b = e.target.closest('.seg button');
    if (b && S.phase === 'lobby') {
      const k = b.parentElement.dataset.k; let v = b.dataset.v;
      if (['mcq', 'mcqTime'].includes(k)) v = +v; if (['strict', 'bonus', 'auto', 'btcOnly'].includes(k)) v = v === 'true';
      S.cfg[k] = v; if (k === 'mcq') S.cfg.short = Math.round(v * 2 / 3);
      $$('button', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); save(); return;
    }
    const id = e.target.id;
    if (id === 'go') { if (!Object.keys(S.players).length && !confirm('Chưa có người chơi. Vẫn bắt đầu (chế độ trình chiếu)?')) return; start(); }
    if (id === 'rv') reveal();
    if (id === 'nx') afterReveal();
    if (id === 'nq') nextQ();
    if (id === 'again') { S.round++; S.seed = Date.now(); start(); }
    if (id === 'lob') { S.phase = 'lobby'; S.qi = -1; push(); }
    if (id === 'stop' && confirm('Kết thúc trận và xem kết quả?')) { S.phase = 'end'; recompute(); push(); }
    if (id === 'csv') csv();
    const tg = e.target.closest('[data-tg]'); if (tg) toggleOk(tg.dataset.tg);
  };
  root.onchange = e => { if (e.target.id === 'auto') { S.cfg.auto = e.target.checked; S.until = Date.now() + 4000; save(); } };
  function csv() {
    const rows = [['Hạng', 'Tên', 'Điểm', ...S.deck.map((d, i) => `Câu ${i + 1} (${d.id})`)]];
    ranking().forEach((r, i) => rows.push([i + 1, r.name, r.score, ...S.deck.map((d, k) => { const a = S.players[r.pid].ans?.[k]; return a ? (a.ok ? 'Đúng' : 'Sai') : '-'; })]));
    const text = '﻿' + rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `tnsp8-phong-${code}-van-${S.round}.csv`; a.click();
  }

  render();
  hostRoom(code, {
    onMessage,
    onStatus: s => { netStatus = s; const st = $('#st', root); if (st) st.innerHTML = statusHTML(); const sd = $('.status-dots', root); if (sd && !st) sd.outerHTML = statusHTML(); },
    onPeer: () => {},
  }).then(n => { net = n; push(); });
  tick = setInterval(loop, 200);
  hb = setInterval(() => { net && net.broadcast(pub()); if (S.phase === 'lobby') renderLobby(false); }, 2500);
  setCleanup(() => { clearInterval(tick); clearInterval(hb); net && net.close(); });
}

function loadQR(url) {
  const draw = () => { try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); const el = document.getElementById('qr'); if (el) el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch {} };
  if (window.qrcode) return draw();
  const s = document.createElement('script'); s.src = QR_LIB; s.onload = draw; s.onerror = () => { const el = document.getElementById('qr'); if (el) el.hidden = true; };
  document.head.appendChild(s);
}

// ===================================================== PLAYER
function playerScreen(main, code, setCleanup) {
  const me = myPid();
  let name = profile().name;
  if (!code || !name) {
    main.innerHTML = `<section class="view arena"><div class="wrap" style="max-width:520px"><div class="panel"><p class="k">Vào phòng</p>
      <form id="jf" class="field" style="gap:12px;margin-top:10px"><label class="field"><span>Mã phòng</span><input class="input code" id="code" maxlength="5" value="${esc(code)}" required></label>
      <label class="field"><span>Tên hiển thị</span><input class="input" id="nm" maxlength="24" value="${esc(name || '')}" placeholder="VD: Hiệp – Đông Anh Em" required></label><button class="btn lg">Vào phòng →</button></form></div></div></section>`;
    $('#jf').onsubmit = e => { e.preventDefault(); saveProfile({ name: $('#nm').value.trim() }); const c = $('#code').value.trim().toUpperCase(); if (c === code) playerScreen(main, c, setCleanup); else location.hash = '#/thi-dau/vao/' + c; };
    return;
  }
  main.innerHTML = `<section class="view arena"><div class="wrap" style="max-width:860px">
    <div class="actions" style="justify-content:space-between;margin-bottom:14px"><span class="chips"><span class="chip">Phòng ${esc(code)}</span><span class="chip" id="via">đang kết nối…</span></span><span class="chips"><span class="chip" id="mysc">0 điểm</span><span class="chip">${esc(name)}</span></span></div>
    <div id="pv"><div class="stage-banner"><p class="k">Đang tìm phòng ${esc(code)}</p><h2>…</h2><p class="muted">Thử lần lượt máy chủ MQTT và kết nối trực tiếp P2P.</p></div></div></div></section>`;
  const pv = $('#pv');
  let conn = null, st = null, offset = 0, lastMsg = Date.now(), tick = null, wd = null, myAns = {}, recorded = {}, lastKey = '', destroyed = false;

  const hostNow = () => Date.now() + offset;
  const meRow = () => st?.players?.find(p => p.pid === me);
  function onMessage(m) {
    lastMsg = Date.now();
    if (m.t === 'state') {
      offset = m.now - Date.now();
      st = m;
      if (m.phase === 'reveal' && m.reveal && !recorded[m.round + ':' + m.qi]) {
        recorded[m.round + ':' + m.qi] = 1; const r = m.reveal.res[me];
        srs.review(m.reveal.id, r && r.ok ? 4 : 0);
      }
      if (m.phase === 'lobby' || (m.phase === 'intro' && m.qi === 0)) { myAns = {}; }
      render();
    } else if (m.t === 'ack') { myAns[m.qi] = myAns[m.qi] || { sent: true }; myAns[m.qi].acked = true; render(true); }
  }
  async function connect() {
    try {
      $('#via').textContent = 'đang kết nối…';
      conn = await joinRoom(code, me, { hello: { name }, onMessage, onLost: () => {} });
      if (destroyed) return conn.close();
      $('#via').textContent = conn.via === 'mqtt' ? 'qua máy chủ MQTT' : conn.via === 'p2p' ? 'kết nối trực tiếp' : 'cùng máy';
      lastMsg = Date.now();
    } catch (err) {
      pv.innerHTML = `<div class="panel center"><p class="k">Không vào được phòng</p><p>${esc(err.message)}</p><div class="actions" style="justify-content:center"><button class="btn" id="retry">Thử lại</button><a class="btn ghost" href="#/thi-dau">Đổi mã phòng</a></div></div>`;
      $('#retry').onclick = connect;
    }
  }
  const send = m => conn && conn.send(m);
  function submit(v) {
    if (!st || st.phase !== 'question' || myAns[st.qi]) return;
    myAns[st.qi] = { v, sent: true };
    send({ t: 'ans', qi: st.qi, v });
    // gửi lại nếu chưa nhận xác nhận
    const qi = st.qi; let n = 0; const iv = setInterval(() => { if (!st || myAns[qi]?.acked || st.qi !== qi || st.phase !== 'question' || ++n > 4) return clearInterval(iv); send({ t: 'ans', qi, v }); }, 900);
    render(true);
  }
  function render(soft = false) {
    if (!st) return;
    const mr = meRow(); $('#mysc').textContent = (mr ? mr.score : 0) + ' điểm';
    const key = st.phase + ':' + st.qi + ':' + st.round;
    if (soft || key === lastKey) return partial();
    lastKey = key;
    const q = st.q;
    if (st.phase === 'lobby') {
      pv.innerHTML = `<div class="panel wash center view"><p class="k">Đã vào phòng</p><div class="code-big">${esc(code)}</div><p class="muted">Chờ MC bắt đầu trận đấu…</p><div class="players" id="pp" style="justify-content:center;margin-top:14px"></div></div>`;
    } else if (st.phase === 'intro') {
      pv.innerHTML = `<div class="stage-banner view"><p class="k">Chặng ${q.stage} · ${q.stage === 1 ? 'Đa lựa chọn' : 'Trả lời ngắn ≤ 3 từ'}</p><h2>Câu ${q.num}<span class="muted" style="font-size:.45em"> / ${st.total}</span></h2><p>${catChip(q.c)}</p></div>`;
    } else if (st.phase === 'question') {
      const sa = q.t === 's';
      pv.innerHTML = `<div class="qcard view"><div class="qtop"><div class="chips"><span class="chip">Chặng ${q.stage} · Câu ${q.num}/${st.total}</span>${catChip(q.c)}</div>${timerHTML()}</div>
        <p class="qtext">${esc(q.text)}</p>
        ${sa ? `<div class="sa-row"><input class="input" id="sa" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="60" placeholder="Gõ đáp án (≤ 3 từ)"><button class="btn" id="sub">Giơ đáp án</button></div><div class="sa-hint" id="wc"></div>`
          : `<div class="opts">${q.options.map((o, k) => `<button class="opt" data-i="${k}"><b>${LET[k]}</b><span>${esc(o)}</span></button>`).join('')}</div>`}
        <p class="small" id="msg" style="margin-top:12px"></p></div>`;
      if (sa) {
        const inp = $('#sa', pv);
        inp.addEventListener('input', () => { const n = wordCount(inp.value); $('#wc', pv).textContent = n > 3 ? `${n} từ – không quá 3 từ!` : ''; });
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(inp.value.trim()); } });
      }
    } else if (st.phase === 'reveal') {
      const r = st.reveal; const mine = r.res[me];
      const ansTxt = q.t === 'm' ? `${LET[r.answer]} – ${esc(q.options[r.answer])}` : esc(r.answer);
      pv.innerHTML = `<div class="qcard view"><div class="qtop"><div class="chips"><span class="chip">Câu ${q.num}/${st.total}</span>${catChip(q.c)}</div><span class="chip ${mine && mine.ok ? '' : 'btc'}">${mine ? (mine.ok ? '+' + mine.pts + ' điểm' : '0 điểm') : 'Không trả lời'}</span></div>
        <p class="qtext">${esc(q.text)}</p>
        ${q.t === 'm' ? `<div class="opts">${q.options.map((o, k) => `<div class="opt ${k === r.answer ? 'right' : mine && mine.v === k ? 'wrong' : ''}"><b>${LET[k]}</b><span>${esc(o)}</span></div>`).join('')}</div>` : ''}
        <div class="feedback ${mine && mine.ok ? 'ok' : 'bad'}"><p class="verdict">${mine && mine.ok ? 'Chính xác!' : 'Chưa đúng.'}${q.t === 's' && mine ? ` <span class="muted small">Bạn viết: ${esc(mine.v) || '(trống)'}</span>` : ''}</p>
        <p class="ans">Đáp án: <b>${ansTxt}</b>${r.alt?.length ? ` <span class="muted small">· chấp nhận: ${r.alt.map(esc).join(', ')}</span>` : ''}</p><p class="exp">${esc(r.e)}</p>${r.s ? `<p class="src">Nguồn: ${esc(r.s)}</p>` : ''}</div></div>`;
      beep(mine && mine.ok ? 1046 : 220, .1);
    } else if (st.phase === 'board' || st.phase === 'end') {
      const end = st.phase === 'end'; const rank = st.players.findIndex(p => p.pid === me) + 1;
      const r = st.players;
      const pod = end ? `<div class="podium">${[r[1], r[0], r[2]].map((x, k) => x ? `<div class="pod p${[2, 1, 3][k]}"><div class="medal">Hạng ${[2, 1, 3][k]}</div><div class="n">${esc(x.name)}</div><div class="s">${x.score}</div></div>` : '<div></div>').join('')}</div>` : '';
      pv.innerHTML = `<div class="view"><p class="eyebrow">${end ? 'Kết quả chung cuộc' : `Bảng xếp hạng sau câu ${st.qi + 1}/${st.total}`}</p>
        ${rank ? `<h2 style="margin:0 0 8px">Bạn đang xếp hạng ${rank}/${r.length}</h2>` : ''}${pod}<div class="board" id="bd"></div>
        ${end ? `<div class="spacer"></div><p class="muted small">Kết quả từng câu đã được ghi vào lịch ôn tập của bạn.</p><div class="actions"><a class="btn" href="#/luyen-tap">Ôn lại câu sai →</a><span class="muted small">Chờ MC mở ván mới…</span></div>` : ''}</div>`;
    }
    partial();
  }
  function partial() {
    if (!st) return;
    const pp = $('#pp', pv); if (pp) pp.innerHTML = st.players.map(p => `<span class="pl ${p.on ? '' : 'off'}"><i>${esc(initials(p.name))}</i>${esc(p.name)}</span>`).join('');
    const bd = $('#bd', pv); if (bd) bd.innerHTML = st.players.map((p, i) => `<div class="row-b ${i === 0 ? 'top1' : ''} ${p.pid === me ? 'me' : ''}"><span class="rk">${i + 1}</span><span>${esc(p.name)}</span><span class="dl">${p.last ? '+' + p.last : ''}</span><span class="sc">${p.score}</span></div>`).join('');
    if (st.phase === 'question') {
      const a = myAns[st.qi];
      const msg = $('#msg', pv);
      if (st.q.t === 'm') {
        $$('.opt', pv).forEach((b, k) => { b.disabled = !!a; b.classList.toggle('sel', !!(a && a.v === k)); });
        if (msg) msg.textContent = a ? `Đã giơ đáp án ${LET[a.v]}${a.acked ? ' ✓' : ' – đang gửi…'}` : 'Chọn một đáp án – chỉ được chọn một lần.';
      } else {
        const inp = $('#sa', pv), sub = $('#sub', pv);
        if (a) { inp.disabled = true; sub.disabled = true; if (msg) msg.textContent = `Đã giơ đáp án: “${a.v}”${a.acked ? ' ✓' : ' – đang gửi…'}`; }
      }
    }
    tickUI();
  }
  function tickUI() {
    if (!st || st.phase !== 'question') return;
    const tEl = $('.timer', pv); const now = hostNow(); const q = st.q;
    if (q.t === 's') {
      const inp = $('#sa', pv), sub = $('#sub', pv), a = myAns[st.qi];
      const thinking = st.cfg.strict && now < st.thinkEnd;
      if (thinking) { setTimer(tEl, st.thinkEnd - now, 30000, 'nghĩ'); if (inp && !a) { inp.disabled = true; sub.disabled = true; inp.placeholder = 'Suy nghĩ… ô nhập mở ở 10 giây cuối'; } }
      else {
        setTimer(tEl, st.deadline - now, st.cfg.strict ? 10000 : 40000, 'viết');
        if (inp && !a && inp.disabled) { inp.disabled = false; sub.disabled = false; inp.placeholder = 'Viết đáp án!'; inp.focus(); beep(660, .1); }
        if (!a && inp && inp.value.trim() && st.deadline - now < 350) submit(inp.value.trim()); // tự giơ khi hết giờ
      }
    } else setTimer(tEl, st.deadline - now, st.cfg.mcqTime * 1000);
  }
  pv.onclick = e => {
    const b = e.target.closest('.opt'); if (b && !b.disabled && st?.phase === 'question') submit(+b.dataset.i);
    if (e.target.id === 'sub') submit($('#sa', pv).value.trim());
  };
  tick = setInterval(tickUI, 150);
  wd = setInterval(() => { // mất tín hiệu > 9s → nối lại
    if (conn && Date.now() - lastMsg > 9000) { $('#via').textContent = 'mất kết nối – đang nối lại…'; try { conn.close(); } catch {} conn = null; connect(); }
  }, 3000);
  connect();
  setCleanup(() => { destroyed = true; clearInterval(tick); clearInterval(wd); try { conn && conn.send({ t: 'bye' }); conn && conn.close(); } catch {} });
}
