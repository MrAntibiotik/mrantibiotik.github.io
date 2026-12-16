// тимчасово: розбір таблиць Tomato.gg
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x').searchParams.get('p') || 'mastery';
  const r = await fetch('https://tomato.gg/' + u + '/EU', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36', 'Accept-Language': 'en' } });
  const h = await r.text();
  const rows = h.split(/<tr[\s>]/).slice(1, 6).map(tr => {
    const body = tr.split('</tr>')[0];
    const cells = body.split(/<\/t[dh]>/).map(c => c.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const imgs = (body.match(/(src|href|alt|data-[a-z-]+)="[^"]{1,160}"/g) || []).slice(0, 12);
    return { cells, attrs: imgs };
  });
  const head = (h.match(/<th[^>]*>[\s\S]*?<\/th>/g) || []).slice(0, 14).map(x => x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ status: r.status, rowsTotal: (h.match(/<tr[\s>]/g) || []).length, head, rows }, null, 1));
};
