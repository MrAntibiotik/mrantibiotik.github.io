// Пороги «Майстра» (базовий досвід за бій) і позначок на стволі (шкода + допомога) для сервера EU.
// Джерело: tomato.gg (сторінки /mastery/EU та /moe/EU), оновлюється раз на добу.
const L = require('./_lib');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const DAY = 24 * 3600e3;
let mem = null;

function objs(h) {
  const out = [];
  const re = /\{[^{}]*?\bid:\d{3,6},[^{}]*?\}/g; let m;
  while ((m = re.exec(h))) {
    const s = m[0].replace(/([{,])\s*([A-Za-z_$][\w$]*|\d[\w$]*)\s*:/g, '$1"$2":')
      .replace(/:!0/g, ':true').replace(/:!1/g, ':false').replace(/:void 0/g, ':null')
      .replace(/:\.(\d)/g, ':0.$1').replace(/:-\.(\d)/g, ':-0.$1');
    try { out.push(JSON.parse(s)); } catch (e) {}
  }
  return out;
}
async function page(p) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch('https://tomato.gg/' + p + '/EU', { signal: c.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'en' } });
    if (!r.ok) throw new Error('tomato.gg ' + r.status);
    return objs(await r.text());
  } finally { clearTimeout(t); }
}
const n = v => (typeof v === 'number' && isFinite(v) ? Math.round(v) : 0);

async function build() {
  const [ma, mo] = await Promise.allSettled([page('mastery'), page('moe')]);
  const d = {}, meta = {};
  if (ma.status === 'fulfilled') for (const x of ma.value) {
    if (!x.id || x.ace == null) continue;
    d[x.id] = d[x.id] || {};
    d[x.id].m = [n(x['3rd']), n(x['2nd']), n(x['1st']), n(x.ace)];
    meta[x.id] = [x.name, x.tier, x.class, x.nation, !!x.isPrem];
  }
  if (mo.status === 'fulfilled') for (const x of mo.value) {
    if (!x.id || x['95'] == null) continue;
    d[x.id] = d[x.id] || {};
    d[x.id].e = [n(x['65']), n(x['85']), n(x['95']), n(x['100'])];
    if (!meta[x.id]) meta[x.id] = [x.name, x.tier, x.class, x.nation, !!x.isPrem];
  }
  const ids = Object.keys(d);
  if (ids.length < 100) throw new Error('замало даних: ' + ids.length + (ma.reason ? ' / ' + ma.reason.message : '') + (mo.reason ? ' / ' + mo.reason.message : ''));
  return { t: Date.now(), d, meta };
}

async function load() {
  if (!L.hasDB) return mem;
  try { const [v] = await L.within(4000, L.redis([['GET', 'req']])); return v ? JSON.parse(v) : mem; } catch (e) { return mem; }
}
async function current(force) {
  const prev = await load();
  if (!force && prev && Date.now() - prev.t < DAY) return prev;
  try {
    const out = await L.within(20000, build());
    mem = out;
    if (L.hasDB) { try { await L.within(4000, L.redis([['SET', 'req', JSON.stringify(out)]])); } catch (e) {} }
    return out;
  } catch (e) { return prev || { t: 0, d: {}, meta: {}, error: String(e.message || e) }; }
}
module.exports = { current };
