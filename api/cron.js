// Щоденний знімок усіх гравців, яких хоч раз шукали на сайті (запускає Vercel Cron).
const L = require('./_lib');

module.exports = async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET) {
    return L.send(res, 401, { error: 'unauthorized' });
  }
  try { await require('./_fol').current(true); } catch (e) {}
  try { await require('./_req').current(true); } catch (e) {}
  try { await require('./_tanks').current(true); } catch (e) {}
  try { await require('./page').indexnow(false); } catch (e) {}
  if (!L.hasDB) return L.send(res, 200, { skipped: 'База даних не підключена' });
  const t0 = Date.now();
  const [au] = await L.redis([['SMEMBERS', 'authed']]);
  const ids = [...new Set(['594803760', ...(au || [])])]; // лише акаунт каналу і гравці, що входили через Wargaming
  let checked = 0, saved = 0, errors = 0;
  // пачки по 100 — окремо для кожного регіону (EU, NA, Asia)
  const chunks = [];
  for (const r of Object.keys(L.HOSTS)) { const g = ids.filter(x => L.regOf(x) === r); for (let i = 0; i < g.length; i += 100) chunks.push(g.slice(i, i + 100)); }
  for (const ch of chunks) {
    let info;
    try { info = await L.wg('account/info/', { account_id: ch.join(','), fields: 'statistics.all.battles' }); }
    catch (e) { errors++; continue; }
    for (const id of ch) {
      if (Date.now() - t0 > 50e3) return L.send(res, 200, { checked, saved, errors, stopped: 'time' });
      const a = info[id]; checked++;
      if (!a || !a.statistics) continue;
      try { await require('./_yr').ensureBase(id, new Date().getUTCFullYear()); } catch (e) {}
      try {
        const idx = await L.getIndex(id);
        const last = idx[idx.length - 1];
        const acc = a.statistics.all.battles;
        if (last && last[2] === acc) continue;
        const cur = await L.fetchTanks(id);
        cur.t = Date.now(); cur.acc = acc;
        if (last && last[1] === cur.total) continue;
        await L.saveSnap(id, cur, idx); saved++;
      } catch (e) { errors++; }
    }
  }
  L.send(res, 200, { checked, saved, errors });
};
