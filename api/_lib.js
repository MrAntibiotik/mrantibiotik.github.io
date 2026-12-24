// Спільні функції серверної частини (Vercel). Файли з "_" не стають адресами.
const WG_ID = process.env.WG_APP_ID || '4e4175ecdae38d650775029d51b92d54';
const WG = 'https://api.worldoftanks.eu/wot/';
// Регіони Wargaming: EU, NA (.com), Asia. Регіон акаунта видно з його номера.
const HOSTS = { eu: WG, na: 'https://api.worldoftanks.com/wot/', asia: 'https://api.worldoftanks.asia/wot/' };
const REGN = { eu: 'EU', na: 'NA', asia: 'Asia' };
function regOf(id) { const n = Number(String(id).split(',')[0]); return n >= 2e9 ? 'asia' : n >= 1e9 ? 'na' : 'eu'; }
const RURL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const RTOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const TCP = process.env.REDIS_URL || process.env.STORAGE_URL || process.env.STORAGE_REDIS_URL || '';
const hasDB = !!((RURL && RTOK) || TCP);
let client = null;
function tcp() {
  if (!client) {
    const Redis = require('ioredis');
    client = new Redis(TCP, { maxRetriesPerRequest: 1, connectTimeout: 3000, enableAutoPipelining: true, retryStrategy: n => (n > 2 ? null : 200) });
    client.on('error', () => {});
  }
  return client;
}
const H = 3600e3;
const MIN_GAP = H;      // не частіше одного знімка на годину від відвідувань
const MAX_SNAPS = 400;  // скільки знімків тримати на гравця

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function wg(method, params, reg) {
  const q = new URLSearchParams({ application_id: WG_ID, ...params });
  const host = HOSTS[reg] || (params && params.account_id ? HOSTS[regOf(params.account_id)] : WG);
  const r = await fetch(host + method + '?' + q);
  const j = await r.json();
  if (j.status !== 'ok') throw new Error((j.error && j.error.message) || 'Помилка API Wargaming');
  return j.data;
}

async function redis(cmds) {
  if (!(RURL && RTOK)) {
    const out = await tcp().pipeline(cmds.map(([op, ...args]) => [op.toLowerCase(), ...args])).exec();
    return out.map(([err, v]) => { if (err) throw err; return v; });
  }
  const r = await fetch(RURL.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + RTOK, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds)
  });
  if (!r.ok) throw new Error('База даних: ' + r.status);
  const j = await r.json();
  return j.map(x => { if (x.error) throw new Error(x.error); return x.result; });
}

// Масив на танк: [бої, перемоги, шкода, фраги, засвіт, захоплення-захист, вижив, досвід, отримана шкода]
const FIELDS = 'tank_id,all.battles,all.wins,all.damage_dealt,all.frags,all.spotted,all.dropped_capture_points,all.survived_battles,all.xp,all.damage_received';
async function fetchTanks(id) {
  const d = await wg('tanks/stats/', { account_id: id, fields: FIELDS });
  const tanks = {}; let total = 0;
  for (const t of (d[id] || [])) {
    const a = t.all; if (!a || !a.battles) continue;
    tanks[t.tank_id] = [a.battles, a.wins, a.damage_dealt, a.frags, a.spotted, a.dropped_capture_points, a.survived_battles, a.xp, a.damage_received];
    total += a.battles;
  }
  return { tanks, total };
}

// Індекс знімків: [[час, сума боїв по танках, бої акаунта], ...]
async function getIndex(id) {
  const [v] = await redis([['GET', 'si:' + id]]);
  return v ? JSON.parse(v) : [];
}

async function saveSnap(id, cur, idx) {
  idx.push([cur.t, cur.total, cur.acc || 0]);
  const drop = idx.length > MAX_SNAPS ? idx.splice(0, idx.length - MAX_SNAPS) : [];
  const cmds = [
    ['SET', 's:' + id + ':' + cur.t, JSON.stringify(cur.tanks)],
    ['SET', 'si:' + id, JSON.stringify(idx)],
    ['SADD', 'tracked', String(id)]
  ];
  for (const d of drop) cmds.push(['DEL', 's:' + id + ':' + d[0]]);
  await redis(cmds);
}

async function maybeSnap(id, cur, idx) {
  const last = idx[idx.length - 1];
  if (!last || (cur.total !== last[1] && cur.t - last[0] >= MIN_GAP)) await saveSnap(id, cur, idx);
  else await redis([['SADD', 'tracked', String(id)]]);
}

// Вибір знімків-початків для періодів
async function baselines(id, prev, cur) {
  if (!prev.length) return { base: {}, snaps: {} };
  const now = cur.t;
  const last = f => { for (let i = prev.length - 1; i >= 0; i--) if (f(prev[i])) return prev[i]; return null; };
  const want = {
    session: last(e => e[1] < cur.total),
    d1: last(e => e[0] <= now - 24 * H),
    d7: last(e => e[0] <= now - 168 * H),
    d30: last(e => e[0] <= now - 720 * H),
    b1000: last(e => e[1] <= cur.total - 1000)
  };
  const base = {};
  for (const k in want) {
    let e = want[k], partial = false;
    if (!e) { e = prev[0]; partial = true; }
    base[k] = { t: e[0], total: e[1], partial };
  }
  const ts = [...new Set(Object.values(base).map(o => o.t))];
  const [vals] = await redis([['MGET', ...ts.map(t => 's:' + id + ':' + t)]]);
  const snaps = {};
  ts.forEach((t, i) => { snaps[t] = vals[i] ? JSON.parse(vals[i]) : {}; });
  return { base, snaps };
}

// Назви, рівні, типи, нації танків (кеш у базі)
async function vehicles(ids, noDB, reg) {
  const out = {}; let miss = ids.slice();
  const useDB = hasDB && !noDB;
  if (useDB && ids.length) {
    const [vals] = await redis([['HMGET', 'veh', ...ids]]);
    miss = [];
    ids.forEach((id, i) => { if (vals[i]) out[id] = JSON.parse(vals[i]); else miss.push(id); });
  }
  for (let i = 0; i < miss.length; i += 100) {
    const ch = miss.slice(i, i + 100);
    const d = await wg('encyclopedia/vehicles/', { tank_id: ch.join(','), fields: 'short_name,tier,type,nation' });
    // танки, яких немає в довіднику EU (регіональні), — з довідника регіону гравця
    const lack = ch.filter(id => !d[id]);
    if (reg && reg !== 'eu' && lack.length) { try { Object.assign(d, await wg('encyclopedia/vehicles/', { tank_id: lack.join(','), fields: 'short_name,tier,type,nation' }, reg)); } catch (e) {} }
    const set = [];
    for (const id of ch) {
      const v = d[id];
      const a = v ? [v.short_name, v.tier, v.type, v.nation] : ['#' + id, 0, '', ''];
      out[id] = a;
      if (v) set.push(id, JSON.stringify(a));
    }
    if (useDB && set.length) await redis([['HSET', 'veh', ...set]]);
  }
  return out;
}

function within(ms, pr) {
  let t;
  return Promise.race([pr, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('База відповідає надто довго')), ms); })]).finally(() => clearTimeout(t));
}

module.exports = { within, WG_ID, HOSTS, REGN, regOf, hasDB, H, send, wg, redis, fetchTanks, getIndex, saveSnap, maybeSnap, baselines, vehicles };
