// Лічильник завантажень модпака: /api/dl?p=/site/dl/<файл> — рахує і переадресовує на файл.
const L = require('./_lib');
module.exports = async (req, res) => {
  const p = String((req.query && req.query.p) || '');
  const ok = /^\/site\/dl\/[\w.\-]+\.(exe|zip)$/.test(p);
  const target = ok ? p : '/#mods';
  if (ok && L.hasDB) {
    const kind = p.endsWith('.zip') ? 'zip' : 'exe';
    try { await L.within(2500, L.redis([['INCR', 'dl:' + kind], ['INCR', 'dl:all']])); } catch (e) {}
  }
  res.statusCode = 302;
  res.setHeader('Location', target);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
};
