// Довідник танків для сторінки «Танки» (кеш на 6 год).
const T = require('./_tanks');
module.exports = async (req, res) => {
  const out = await T.current(false);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', out.rows && out.rows.length ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'no-store');
  res.end(JSON.stringify(out));
};
