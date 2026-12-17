// GET /api/player?nick=Нік  або  /api/player?id=123
// Повертає поточну статистику по танках + знімки-початки для періодів.
const L = require('./_lib');

module.exports = async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    let id = u.searchParams.get('id');
    const nick = u.searchParams.get('nick');
    if (!id && nick) {
      if (!/^[A-Za-z0-9_]{3,24}$/.test(nick)) return L.send(res, 400, { error: 'Нікнейм: 3–24 символи, латиниця, цифри, «_».' });
      const d = await L.wg('account/list/', { search: nick, type: 'exact' });
      if (!d || !d.length) return L.send(res, 404, { error: 'Гравця «' + nick + '» не знайдено на сервері EU' });
      id = d[0].account_id;
    }
    id = parseInt(id, 10);
    if (!id) return L.send(res, 400, { error: 'Не вказано гравця' });

    const info = (await L.wg('account/info/', { account_id: id, fields: 'nickname,last_battle_time,created_at,global_rating,statistics.all.battles' }))[id];
    if (!info) return L.send(res, 404, { error: 'Акаунт не знайдено або приховано' });

    const cur = await L.fetchTanks(id);
    cur.t = Date.now();
    cur.acc = info.statistics && info.statistics.all ? info.statistics.all.battles : 0;

    let prev = [], b = { base: {}, snaps: {} }, dbError = null;
    if (L.hasDB) {
      try {
        await L.within(4000, (async () => {
          prev = await L.getIndex(id);
          b = await L.baselines(id, prev.slice(), cur);
          await L.maybeSnap(id, cur, prev);
          // «Останній бій»: тримаємо два останні стани гравця (до і після останньої зміни кількості боїв)
          const [lpRaw, lqRaw] = await L.redis([['GET', 'lp:' + id], ['GET', 'lq:' + id]]);
          let lp = lpRaw ? JSON.parse(lpRaw) : null, lq = lqRaw ? JSON.parse(lqRaw) : null;
          const st = { t: cur.t, total: cur.total, tanks: cur.tanks };
          if (!lp) { await L.redis([['SET', 'lp:' + id, JSON.stringify(st)]]); lp = st; }
          else if (cur.total > lp.total) { lq = lp; lp = st; await L.redis([['SET', 'lq:' + id, JSON.stringify(lq)], ['SET', 'lp:' + id, JSON.stringify(lp)]]); }
          if (lq && lp.total === cur.total) {
            const n = cur.total - lq.total;
            b.base.last = { t: 'lq', total: lq.total, partial: false, exact: n === 1, n, at: lp.t };
            b.snaps.lq = lq.tanks;
          } else {
            b.base.last = { t: 'lq', total: cur.total, partial: true, exact: false, n: 0 };
            b.snaps.lq = cur.tanks;
          }
        })());
      } catch (e) { dbError = e.message; prev = []; b = { base: {}, snaps: {} }; }
    }
    let veh;
    try { veh = await L.within(4000, L.vehicles(Object.keys(cur.tanks))); } catch (e) { veh = await L.vehicles(Object.keys(cur.tanks), true); }

    L.send(res, 200, {
      id, nick: info.nickname, created: info.created_at, lastBattle: info.last_battle_time, wgr: info.global_rating,
      history: L.hasDB && !dbError, dbError,
      first: prev.length ? prev[0][0] : null,
      now: { t: cur.t, total: cur.total, tanks: cur.tanks },
      base: b.base, snaps: b.snaps, veh
    });
  } catch (e) {
    L.send(res, 502, { error: e.message });
  }
};
