// Відвідування сайту й завантаження модпака.
// GET /api/stats            -> {visits, today, dl, exe, zip}
// GET /api/stats?hit=1      -> те саме + рахує один візит (клієнт шле раз за сесію браузера)
// GET /api/stats?share=1    -> те саме + рахує одне поширення модпака (sh)
const L = require('./_lib');
module.exports = async (req, res) => {
  const day = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  const out = { visits: 0, today: 0, dl: 0, exe: 0, zip: 0, sh: 0 };
  if (L.hasDB) {
    try {
      const cmds = [];
      if (req.query && req.query.hit) cmds.push(['INCR', 'visits'], ['INCR', 'visits:' + day], ['EXPIRE', 'visits:' + day, 864000]);
      if (req.query && req.query.share) cmds.push(['INCR', 'share:mods']);
      cmds.push(['MGET', 'visits', 'visits:' + day, 'dl:all', 'dl:exe', 'dl:zip', 'share:mods']);
      const r = await L.within(3000, L.redis(cmds));
      const [v, t, a, e, z, sh] = r[r.length - 1] || [];
      Object.assign(out, { visits: +v || 0, today: +t || 0, dl: +a || 0, exe: +e || 0, zip: +z || 0, sh: +sh || 0 });
    } catch (e) {}
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out));
};
