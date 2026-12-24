// Підсумки року: статистика за поточний рік і по місяцях з API tomato.gg (ключ TOMATO_API_KEY у змінних Vercel).
// Лише для акаунта каналу та гравців, що увійшли через Wargaming. Відповідь кешується в базі на 6 годин.
const L = require('./_lib');
const MY_ID = 594803760;
const TTL = 6 * 3600;
const SRV = { eu: 'eu', na: 'com', asia: 'asia' };

const send = (res, code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };

async function tomato(path, key) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch('https://api.tomato.gg' + path, { headers: { 'x-api-key': key, accept: 'application/json' }, signal: ac.signal });
    const txt = await r.text();
    let j = null; try { j = JSON.parse(txt); } catch (e) {}
    if (!r.ok) return { error: (j && (j.error || j.message)) || ('HTTP ' + r.status), status: r.status };
    return j || { error: 'bad json' };
  } catch (e) { return { error: e.name === 'AbortError' ? 'timeout' : e.message }; }
  finally { clearTimeout(t); }
}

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

module.exports = async (req, res) => {
  const q = new URL(req.url, 'https://x').searchParams;
  const id = parseInt(q.get('id'), 10);
  if (!id) return send(res, 400, { error: 'Немає id гравця' });
  const key = process.env.TOMATO_API_KEY;
  if (!key) return send(res, 200, { noKey: true });
  if (!(await allowedFor(id, String(req.headers['x-wg-token'] || '')))) return send(res, 403, { error: 'login' });
  const now = new Date(), year = now.getUTCFullYear();
  const days = Math.max(1, Math.ceil((Date.now() - Date.UTC(year, 0, 1)) / 864e5));
  const ck = 'yr:' + id + ':' + year;
  const fresh = q.get('fresh') === '1' && id === MY_ID;
  if (L.hasDB && !fresh) {
    try { const [v] = await L.within(3000, L.redis([['GET', ck]])); if (v) { const o = JSON.parse(v); o.cached = true; return send(res, 200, o); } } catch (e) {}
  }
  const srv = SRV[L.regOf(id)] || 'eu';
  const [rec, ses] = await Promise.all([
    tomato(`/api/player/recents/${srv}/${id}?days=${days}`, key),
    tomato(`/api/player/sessions/${srv}/${id}?days=${days}`, key)
  ]);
  const sd = (ses && ses.data) || {};
  const out = {
    year, days, t: Date.now(),
    recent: rec && rec.data && rec.data.days ? (rec.data.days[days] || rec.data.days[String(days)] || null) : null,
    months: Array.isArray(sd.sesmonth) ? sd.sesmonth : null,
    yearlyWnx: sd.yearlyWnx || null,
    err: [rec && rec.error, ses && ses.error].filter(Boolean)
  };
  // для налагодження формату відповіді — лише для акаунта каналу
  if (q.get('raw') === '1' && id === MY_ID) out.raw = { recKeys: rec && rec.data ? Object.keys(rec.data) : null, rec: rec, sesKeys: Object.keys(sd), sesmonth0: Array.isArray(sd.sesmonth) ? sd.sesmonth.slice(0, 2) : sd.sesmonth };
  if (L.hasDB && !out.err.length && !out.raw) { try { await L.within(3000, L.redis([['SET', ck, JSON.stringify(out), 'EX', String(TTL)]])); } catch (e) {} }
  send(res, 200, out);
};
