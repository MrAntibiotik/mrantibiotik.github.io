// Кількість підписників на платформах (кеш на добу).
const L = require('./_lib');
const F = require('./_fol');
module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const out = await F.current(q.get('refresh') === 'hard' ? 'hard' : q.has('refresh') ? 'soft' : false);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', q.has('refresh') ? 'no-store' : 'public, s-maxage=1800, stale-while-revalidate=86400');
  res.end(JSON.stringify({ t: out.t, d: out.d, err: out.err || {} }));
};
