// Підсумки року без сторонніх сервісів: на початку року (або при першому вході) сайт запам'ятовує
// «точку відліку» гравця — загальну статистику акаунта і бої по танках. Різниця з поточними даними = рік.
// Лише для акаунта каналу та гравців, що увійшли через Wargaming.
const L = require('./_lib');
const MY_ID = 594803760;
const ACC = 'battles,wins,damage_dealt,frags,spotted,shots,hits,piercings,survived_battles,xp,avg_damage_blocked,avg_damage_assisted';

const send = (res, code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };

async function allowedFor(id, tok) {
  if (id === MY_ID) return true;
  if (tok && /^[\w-]{20,80}$/.test(tok)) {
    try {
      const a = (await L.wg('account/info/', { account_id: id, access_token: tok, fields: 'private.credits' }))[id];
      if (a && a.private) { if (L.hasDB) await L.within(3000, L.redis([['SADD', 'authed', String(id)]])).catch(() => {}); return true; }
    } catch (e) {}
  }
  if (L.hasDB) { try { const [m] = await L.within(3000, L.redis([['SISMEMBER', 'authed', String(id)]])); return !!m; } catch (e) {} }
  return false;
}

// Знімок для точки відліку: статистика акаунта (зі сумами блоку й допомоги) + бої по танках
async function snapshot(id) {
  const a = (await L.wg('account/info/', { account_id: id, fields: ACC.split(',').map(f => 'statistics.all.' + f).join(',') + ',statistics.trees_cut' }))[id];
  if (!a || !a.statistics) return null;
  const s = a.statistics.all || {};
  const acc = {};
  for (const f of ACC.split(',')) acc[f] = s[f] || 0;
  acc.blocked = Math.round((s.avg_damage_blocked || 0) * (s.battles || 0));
  acc.assisted = Math.round((s.avg_damage_assisted || 0) * (s.battles || 0));
  acc.trees = a.statistics.trees_cut || 0;
  const cur = await L.fetchTanks(id);
  return { t: Date.now(), acc, tanks: cur.tanks };
}

// Зберегти точку відліку року, якщо її ще нема (викликає і щоденний cron)
async function ensureBase(id, year) {
  const k = 'yb:' + id + ':' + year;
  const [v] = await L.redis([['GET', k]]);
  if (v) return JSON.parse(v);
  const s = await snapshot(id);
  if (!s) return null;
  await L.redis([['SET', k, JSON.stringify(s), 'EX', String(400 * 86400)]]);
  return s;
}

module.exports = async (req, res) => {
  const q = new URL(req.url, 'https://x').searchParams;
  const id = parseInt(q.get('id'), 10);
  if (!id) return send(res, 400, { error: 'Немає id гравця' });
  if (!L.hasDB) return send(res, 200, { noDB: true });
  if (!(await allowedFor(id, String(req.headers['x-wg-token'] || '')))) return send(res, 403, { error: 'login' });
  const year = new Date().getUTCFullYear();
  try {
    const base = await L.within(20000, ensureBase(id, year));
    if (!base) return send(res, 200, { year, base: null });
    // бої по танках: беремо найранніший знімок цього року (щоденні знімки старші за точку відліку)
    let tb = { t: base.t, tanks: base.tanks }, months = null;
    try {
      const idx = await L.getIndex(id), y0 = Date.UTC(year, 0, 1);
      // бої по місяцях — з щоденних знімків (сума боїв по танках на кінець кожного місяця)
      const yr = idx.filter(x => x[0] >= y0);
      if (yr.length > 1) {
        months = new Array(12).fill(0);
        let prev = yr[0][1];
        for (const x of yr.slice(1)) { const m = new Date(x[0]).getUTCMonth(); months[m] += Math.max(0, x[1] - prev); prev = x[1]; }
      }
      const e = idx.find(x => x[0] >= y0);
      if (e && e[0] < base.t) { const [v] = await L.redis([['GET', 's:' + id + ':' + e[0]]]); if (v) tb = { t: e[0], tanks: JSON.parse(v) }; }
    } catch (e) {}
    const now = await L.within(20000, snapshot(id));
    send(res, 200, { year, tb, months, ab: { t: base.t, acc: base.acc }, now: now ? { acc: now.acc, tanks: now.tanks, t: now.t } : null });
  } catch (e) { send(res, 200, { year, error: e.message }); }
};
module.exports.ensureBase = ensureBase;
