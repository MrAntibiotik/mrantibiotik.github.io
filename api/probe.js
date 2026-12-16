function objs(h) {
  const out = [];
  const re = /\{[^{}]*?\bid:\d{3,6},[^{}]*?\}/g; let m;
  while ((m = re.exec(h))) {
    let s = m[0].replace(/([{,])\s*([A-Za-z_$][\w$]*|\d[\w$]*)\s*:/g, '$1"$2":').replace(/!0/g, 'true').replace(/!1/g, 'false').replace(/:void 0/g, ':null').replace(/:\.(\d)/g, ':0.$1').replace(/:-\.(\d)/g, ':-0.$1');
    try { out.push(JSON.parse(s)); } catch (e) { out.push({ _err: s.slice(0, 200) }); }
  }
  return out;
}
module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const u = q.get('u') || 'mastery/EU';
  const r = await fetch('https://tomato.gg/' + u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36', 'Accept-Language': 'en' } });
  const o = objs(await r.text());
  const bad = o.filter(x => x._err).length;
  const keys = {}; o.forEach(x => Object.keys(x).forEach(k => keys[k] = (keys[k] || 0) + 1));
  const pick = o.filter(x => x.name === 'Churchill III' || x.name === 'T95E6' || x.name === 'Object 268').map(x => Object.fromEntries(Object.entries(x).filter(([k, v]) => typeof v !== 'object')));
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ count: o.length, bad, keys, sample: pick.slice(0, 2), badSample: (o.find(x => x._err) || {})._err }));
};
