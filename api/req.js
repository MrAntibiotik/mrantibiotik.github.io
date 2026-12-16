// Пороги «Майстра» і позначок на стволі для сайту (кеш на 6 год).
const R = require('./_req');
module.exports = async (req, res) => {
  const out = await R.current(false);
  // топ найскладніших: за Майстром і за 3 позначками
  const ids = Object.keys(out.d || {});
  const top = (i, k) => ids.filter(id => out.d[id][k] && out.meta[id] && out.meta[id][1] >= 5)
    .sort((a, b) => out.d[b][k][i] - out.d[a][k][i]).slice(0, 15)
    .map(id => [+id, out.d[id][k][i]]);
  const meta = {};
  for (const [id] of [...top(3, 'm'), ...top(2, 'e')]) meta[id] = out.meta[id];
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
  res.end(JSON.stringify({ t: out.t, d: out.d, topAce: top(3, 'm'), topMoe: top(2, 'e'), meta, error: out.error }));
};
