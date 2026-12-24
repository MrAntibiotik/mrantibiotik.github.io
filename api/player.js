// GET /api/player?nick=Нік  або  /api/player?id=123
// Повертає поточну статистику по танках + знімки-початки для періодів.
const L = require('./_lib');
const MY_ID = 594803760; // історія завжди ведеться для акаунта каналу

module.exports = async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    let id = u.searchParams.get('id');
    const nick = u.searchParams.get('nick');
    let reg = u.searchParams.get('r'); if (!L.HOSTS[reg]) reg = 'eu';
    if (!id && nick) {
      if (!/^[A-Za-z0-9_]{3,24}$/.test(nick)) return L.send(res, 400, { error: 'Нікнейм: 3–24 символи, латиниця, цифри, «_».' });
      const d = await L.wg('account/list/', { search: nick, type: 'exact' }, reg);
      if (!d || !d.length) return L.send(res, 404, { error: 'Гравця «' + nick + '» не знайдено на сервері ' + L.REGN[reg] });
      id = d[0].account_id;
    }
    id = parseInt(id, 10);
    if (!id) return L.send(res, 400, { error: 'Не вказано гравця' });
    reg = L.regOf(id);

    const info = (await L.wg('account/info/', { account_id: id, fields: 'nickname,last_battle_time,created_at,global_rating,statistics.all.battles' }))[id];
    if (!info) return L.send(res, 404, { error: 'Акаунт не знайдено або приховано' });

    const cur = await L.fetchTanks(id);
    cur.t = Date.now();
    cur.acc = info.statistics && info.statistics.all ? info.statistics.all.battles : 0;

    let prev = [], b = { base: {}, snaps: {} }, dbError = null, allowed = id === MY_ID;
    // історія періодів — лише для гравців, які хоч раз увійшли через Wargaming (токен перевіряється у WG і ніде не зберігається)
    const tok = String(req.headers['x-wg-token'] || '');
    if (L.hasDB && !allowed) {
      try {
        if (tok && /^[\w-]{20,80}$/.test(tok)) {
          const pr = (await L.wg('account/info/', { account_id: id, access_token: tok, fields: 'private.credits' }))[id];
          if (pr && pr.private) { allowed = true; await L.within(3000, L.redis([['SADD', 'authed', String(id)]])); }
        }
        if (!allowed) { const [m] = await L.within(3000, L.redis([['SISMEMBER', 'authed', String(id)]])); allowed = !!m; }
      } catch (e) {}
    }
    if (L.hasDB && allowed) {
      try {
        await L.within(4000, (async () => {
          prev = await L.getIndex(id);
          b = await L.baselines(id, prev.slice(), cur);
          await L.maybeSnap(id, cur, prev);
        })());
      } catch (e) { dbError = e.message; prev = []; b = { base: {}, snaps: {} }; }
    }
    let veh;
    try { veh = await L.within(4000, L.vehicles(Object.keys(cur.tanks), false, reg)); } catch (e) { veh = await L.vehicles(Object.keys(cur.tanks), true, reg); }

    L.send(res, 200, {
      id, reg, nick: info.nickname, created: info.created_at, lastBattle: info.last_battle_time, wgr: info.global_rating,
      history: L.hasDB && allowed && !dbError, noHist: L.hasDB && !allowed ? 'login' : undefined, dbError: dbError ? 'База даних тимчасово недоступна' : null,
      first: prev.length ? prev[0][0] : null,
      now: { t: cur.t, total: cur.total, tanks: cur.tanks },
      base: b.base, snaps: b.snaps, veh
    });
  } catch (e) {
    L.send(res, 502, { error: /Wargaming|Гравця|Акаунт/.test(e.message) ? e.message : 'Сервер тимчасово недоступний' });
  }
};
