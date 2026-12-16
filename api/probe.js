module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const u = q.get('u') || 'mastery/EU';
  const r = await fetch('https://tomato.gg/' + u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36', 'Accept-Language': 'en' } });
  const h = await r.text();
  const re = /contour\/[a-z]+-[A-Za-z0-9_]+\.png/g; let m, n = 0, pos = [];
  while ((m = re.exec(h))) { n++; if (n === 300 || n === 301) pos.push(m.index); }
  const snip = pos.map(p => h.slice(p - 700, p + 300).replace(/</g, '[').replace(/>/g, ']'));
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ snip }, null, 1));
};
