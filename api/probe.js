// тимчасово: подивитися формат сторінок Tomato.gg
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x').searchParams.get('p') || 'mastery';
  const r = await fetch('https://tomato.gg/' + u + '/EU', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36', 'Accept-Language': 'en' } });
  const h = await r.text();
  const out = { status: r.status, len: h.length };
  out.scripts = (h.match(/<script[^>]*src="[^"]+"/g) || []).length;
  out.nextData = h.includes('__NEXT_DATA__');
  out.nextF = (h.match(/self\.__next_f\.push/g) || []).length;
  const i = h.indexOf('Churchill III');
  out.around = i > 0 ? h.slice(Math.max(0, i - 1500), i + 1500) : h.slice(0, 2000);
  const j = h.indexOf('"tank_id"'); out.tankIdJson = j > 0 ? h.slice(j - 300, j + 600) : null;
  const k = h.search(/\\"tank_id\\"|tankId|\\"id\\":\d{3,6}/); out.escJson = k > 0 ? h.slice(k - 400, k + 800) : null;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out, null, 1));
};
