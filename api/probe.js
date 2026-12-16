module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const u = q.get('u') || 'mastery/EU';
  const r = await fetch('https://tomato.gg/' + u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36', 'Accept-Language': 'en' } });
  const h = await r.text();
  const rows = (h.match(/<tr[\s>]/g) || []).length;
  const links = [...new Set((h.match(/href="[^"]*(page|limit|offset|size|per)[^"]*"/gi) || []))].slice(0, 15);
  const words = [...new Set((h.match(/[^<>]{0,40}(Page|page|Next|Showing|of \d+|rows)[^<>]{0,40}/g) || []))].slice(0, 15);
  const tags = (h.match(/contour\/[a-z]+-[A-Za-z0-9_]+\.png/g) || []).length;
  const apis = [...new Set((h.match(/["'](\/api\/[^"']{1,80}|https:\/\/api\.tomato\.gg[^"']{0,80})["']/g) || []))].slice(0, 15);
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ status: r.status, len: h.length, rows, tags, links, words, apis }, null, 1));
};
