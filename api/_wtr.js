// WTR (рейтинг World of Tanks) акаунта каналу. У відкритому API його немає (global_rating — старий «особистий рейтинг»),
// тому беремо з офіційної сторінки гравця. Не частіше разу на годину; якщо сторінка не відповіла — останнє збережене.
const L = require('./_lib');
const ID = 594803760;
// межі 15 рівнів: [очки, група 1–5, підрівень 1–3]
const LV = [[0, 1, 1], [400, 1, 2], [1000, 1, 3], [1400, 2, 1], [1900, 2, 2], [2700, 2, 3], [3200, 3, 1], [3900, 3, 2], [4800, 3, 3], [5400, 4, 1], [6200, 4, 2], [7300, 4, 3], [8000, 5, 1], [8800, 5, 2], [9900, 5, 3]];
const NM = ['', 'Бронза', 'Срібло', 'Золото', 'Майстер', 'Легенда'], RM = ['', 'I', 'II', 'III'];

module.exports = async (req, res) => {
  let hist = [], fresh = null;
  try { const [h] = await L.within(3000, L.redis([['GET', 'wtrh']])); hist = h ? JSON.parse(h) : []; } catch (e) {}
  try {
    const r = await fetch(`https://worldoftanks.eu/wotup/profile/summary/?spa_id=${ID}&battle_type=random`,
      { headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
    const d = (await r.json()).data;
    if (d && d.wtr > 0) fresh = [Date.now(), d.battles_count, d.wtr];
  } catch (e) { console.log('wtr', e.message); }
  const last = hist[hist.length - 1];
  if (fresh && (!last || (fresh[1] !== last[1] && fresh[0] - last[0] > 12 * L.H))) {
    hist.push(fresh); hist = hist.slice(-500);
    try { await L.within(3000, L.redis([['SET', 'wtrh', JSON.stringify(hist)]])); } catch (e) {}
  }
  const cur = fresh || last;
  if (!cur) return L.send(res, 502, { error: 'WTR тимчасово недоступний' });
  const lv = LV.filter(x => cur[2] >= x[0]).pop();
  const base = hist.filter(x => x[1] <= cur[1] - 1000).pop() || hist[0];
  const diff = base && cur[1] > base[1] ? { d: cur[2] - base[2], b: cur[1] - base[1] } : null;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', fresh ? 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' : 'public, max-age=0, s-maxage=300');
  res.end(JSON.stringify({ wtr: cur[2], ic: lv[1] + '_' + lv[2], name: NM[lv[1]] + ' ' + RM[lv[2]], diff, live: !!fresh }));
};
