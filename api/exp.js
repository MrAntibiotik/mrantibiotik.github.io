// Таблиця очікуваних значень WN8 (сервери Wargaming), кешується на 12 год.
const L = require('./_lib');
const SRC = 'https://static.modxvm.com/wn8-data-exp/json/wg/wn8exp.json';

module.exports = async (req, res) => {
  try {
    const r = await fetch(SRC);
    if (!r.ok) throw new Error('Джерело таблиці відповіло ' + r.status);
    const txt = await r.text();
    JSON.parse(txt);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=43200, stale-while-revalidate=86400');
    res.end(txt);
  } catch (e) {
    L.send(res, 502, { error: e.message });
  }
};
