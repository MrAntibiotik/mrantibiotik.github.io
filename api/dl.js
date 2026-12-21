// Лічильник завантажень модпака: /api/dl?p=/site/dl/<файл> — рахує і переадресовує на файл.
const L = require('./_lib');
// Актуальні файли модпака: міняти тут разом із site/dl і кнопками в site/index.html
const LATEST = {
  exe: '/site/dl/MrAntibiotik_ModPack_2.4.2.2_v0.8.5.exe',
  zip: '/site/dl/MrAntibiotik_ModPack_2.4.2.2_v0.8.5.zip',
};
module.exports = async (req, res) => {
  // Будь-яке старе посилання на модпак веде на актуальну версію, щоб не було 404.
  const raw = String((req.query && req.query.p) || '');
  const m = /^\/site\/dl\/[\w.\-]+\.(exe|zip)$/.exec(raw) || /^(exe|zip)$/.exec(raw);
  const ok = !!m;
  const p = ok ? LATEST[m[1]] : '';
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
