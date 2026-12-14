// Kết nối phòng thi đấu: không cần máy chủ riêng.
// Chạy song song 3 kênh, kênh nào thông thì dùng kênh đó:
//  1) MQTT qua WebSocket (broker công cộng EMQX) – đi qua máy chủ trung gian, ổn định nhất
//  2) WebRTC P2P (PeerJS) – kết nối trực tiếp, dự phòng khi mạng chặn cổng MQTT
//  3) BroadcastChannel – nhiều tab trên cùng một máy (thử nghiệm, trình chiếu)
const BASE = 'tnsp8dae/v1';
const MQTT_URLS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const MQTT_LIB = 'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';
const PEER_LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const ICE = { iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
] };

const libs = {};
function loadScript(src, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  if (!libs[src]) libs[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = () => window[globalName] ? res(window[globalName]) : rej(new Error('lib ' + globalName));
    s.onerror = () => rej(new Error('Không tải được ' + globalName));
    document.head.appendChild(s);
  });
  return libs[src];
}
const timeout = (p, ms, msg = 'timeout') => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
const peerId = code => 'tnsp8dae-' + code.toLowerCase();
const forced = () => new URLSearchParams(location.search).get('net'); // local | mqtt | p2p | null
const use = ch => { const f = forced(); return !f || f === ch; };
const onlyLocal = () => forced() === 'local';

async function connectMqtt(clientId) {
  const mqtt = await timeout(loadScript(MQTT_LIB, 'mqtt'), 8000, 'mqtt lib');
  let lastErr;
  for (const url of MQTT_URLS) {
    try {
      const c = mqtt.connect(url, { clientId: clientId + '-' + Math.random().toString(36).slice(2, 7), clean: true, reconnectPeriod: 2000, connectTimeout: 6000, keepalive: 30 });
      await timeout(new Promise((res, rej) => { c.once('connect', res); c.once('error', rej); }), 7000, 'mqtt connect');
      c.__url = url;
      return c;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('mqtt');
}

// ===================== HOST =====================
export async function hostRoom(code, { onMessage, onPeer, onStatus } = {}) {
  const status = { mqtt: 'off', p2p: 'off', local: 'on' };
  const emit = () => onStatus && onStatus({ ...status });
  const via = {}; // pid -> 'mqtt' | 'p2p' | 'local'
  const conns = {}; // pid -> PeerJS DataConnection
  let mq = null, peer = null, closed = false;
  const handle = (pid, msg, ch) => { if (!pid || !msg) return; if (via[pid] !== ch) { via[pid] = ch; onPeer && onPeer(pid, ch); } onMessage && onMessage(pid, msg); };

  const bc = new BroadcastChannel(BASE + '/' + code);
  bc.onmessage = e => { const d = e.data; if (d && d.k === 'up' && use('local')) handle(d.pid, d.m, 'local'); };
  if (!use('local')) status.local = 'off';

  if (!onlyLocal()) {
    if (use('mqtt')) connectMqtt('h-' + code).then(c => {
      if (closed) return c.end(true);
      mq = c; status.mqtt = 'on'; emit();
      c.subscribe(`${BASE}/${code}/up`, { qos: 0 });
      c.on('message', (_, buf) => { try { const d = JSON.parse(buf.toString()); handle(d.pid, d.m, 'mqtt'); } catch {} });
      c.on('offline', () => { status.mqtt = 'retry'; emit(); });
      c.on('connect', () => { status.mqtt = 'on'; emit(); c.subscribe(`${BASE}/${code}/up`); });
    }).catch(() => { status.mqtt = 'fail'; emit(); });

    const startPeer = async (attempt = 0) => {
      try {
        const Peer = await timeout(loadScript(PEER_LIB, 'Peer'), 8000, 'peer lib');
        if (closed) return;
        peer = new Peer(peerId(code), { config: ICE, debug: 0 });
        peer.on('open', () => { status.p2p = 'on'; emit(); });
        peer.on('error', err => {
          if (err && err.type === 'unavailable-id' && attempt < 4) { try { peer.destroy(); } catch {} setTimeout(() => startPeer(attempt + 1), 4000); return; }
          if (status.p2p !== 'on') { status.p2p = 'fail'; emit(); }
        });
        peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
        peer.on('connection', conn => {
          conn.on('data', d => { if (d && d.pid) { conns[d.pid] = conn; handle(d.pid, d.m, 'p2p'); } });
          conn.on('close', () => { for (const k in conns) if (conns[k] === conn) delete conns[k]; });
        });
      } catch { status.p2p = 'fail'; emit(); }
    };
    status.p2p = use('p2p') ? 'wait' : 'off'; status.mqtt = use('mqtt') ? 'wait' : 'off'; emit();
    if (use('p2p')) startPeer();
  } else emit();

  const sendVia = (ch, to, m) => {
    if (ch === 'local') bc.postMessage({ k: 'down', to, m });
    else if (ch === 'mqtt' && mq && mq.connected) mq.publish(`${BASE}/${code}/down`, JSON.stringify({ to, m }), { qos: 0 });
    else if (ch === 'p2p') {
      if (to) { const c = conns[to]; if (c && c.open) c.send({ m }); }
      else for (const k in conns) if (conns[k].open) conns[k].send({ m });
    }
  };
  return {
    status: () => ({ ...status }),
    broadcast(m) { const chs = new Set(Object.values(via)); if (use('local')) chs.add('local'); for (const ch of chs) sendVia(ch, null, m); },
    send(pid, m) { sendVia(via[pid] || 'local', pid, m); },
    close() { closed = true; try { bc.close(); } catch {} try { mq && mq.end(true); } catch {} try { peer && peer.destroy(); } catch {} },
  };
}

// ===================== PLAYER =====================
export async function joinRoom(code, pid, { hello: helloData, onMessage, onLost } = {}) {
  code = code.toUpperCase();
  return new Promise((resolve, reject) => {
    let chosen = null, done = false;
    const cleanups = {};
    const senders = {};
    const helloTimers = [];
    const deliver = (ch, m) => {
      if (!chosen) {
        chosen = ch;
        for (const k in cleanups) if (k !== ch) cleanups[k]();
        helloTimers.forEach(clearInterval);
        done = true;
        resolve({
          via: ch,
          send: m2 => senders[ch] && senders[ch](m2),
          close: () => cleanups[ch] && cleanups[ch](),
        });
      }
      if (ch === chosen) onMessage && onMessage(m);
    };
    const hello = (ch, fn) => { senders[ch] = fn; const h = { t: 'hello', ...(helloData || {}) }; fn(h); helloTimers.push(setInterval(() => !chosen && fn(h), 1500)); };

    // local
    const bc = new BroadcastChannel(BASE + '/' + code);
    bc.onmessage = e => { const d = e.data; if (d && d.k === 'down' && (!d.to || d.to === pid)) deliver('local', d.m); };
    cleanups.local = () => { try { bc.close(); } catch {} };
    if (use('local')) hello('local', m => bc.postMessage({ k: 'up', pid, m }));

    if (!onlyLocal()) {
      // mqtt
      if (use('mqtt')) connectMqtt('p-' + pid.slice(0, 8)).then(c => {
        if (done && chosen !== 'mqtt') return c.end(true);
        c.subscribe(`${BASE}/${code}/down`, { qos: 0 });
        c.on('message', (_, buf) => { try { const d = JSON.parse(buf.toString()); if (!d.to || d.to === pid) deliver('mqtt', d.m); } catch {} });
        c.on('connect', () => c.subscribe(`${BASE}/${code}/down`));
        c.on('offline', () => chosen === 'mqtt' && onLost && onLost('mqtt'));
        cleanups.mqtt = () => { try { c.end(true); } catch {} };
        hello('mqtt', m => c.connected && c.publish(`${BASE}/${code}/up`, JSON.stringify({ pid, m }), { qos: 0 }));
      }).catch(() => {});
      // p2p
      if (use('p2p')) loadScript(PEER_LIB, 'Peer').then(Peer => {
        if (done && chosen !== 'p2p') return;
        const peer = new Peer(undefined, { config: ICE, debug: 0 });
        cleanups.p2p = () => { try { peer.destroy(); } catch {} };
        peer.on('open', () => {
          const conn = peer.connect(peerId(code), { reliable: true });
          conn.on('open', () => hello('p2p', m => conn.open && conn.send({ pid, m })));
          conn.on('data', d => d && d.m && deliver('p2p', d.m));
          conn.on('close', () => chosen === 'p2p' && onLost && onLost('p2p'));
        });
        peer.on('error', () => {});
      }).catch(() => {});
    }
    setTimeout(() => { if (!chosen) { for (const k in cleanups) cleanups[k](); helloTimers.forEach(clearInterval); reject(new Error('Không tìm thấy phòng ' + code + '. Kiểm tra mã phòng hoặc thử mạng khác.')); } }, 15000);
  });
}

export function makeCode() {
  const A = 'ABCDEFHJKMNPRSTUVWXY3456789';
  let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
