// Кількість підписників на платформах (кеш на добу).
const L = require('./_lib');
const F = require('./_fol');
module.exports = async (req, res) => {
  const out = await F.current(false);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400');
  res.end(JSON.stringify({ t: out.t, d: out.d, err: out.err || {} }));
};
