// Карта сайту: розділи + сторінка кожного танка.
const T = require('./_tanks');
const BASE = 'https://www.mrantibiotik.com';
const PAGES = ['', 'wn8', 'tanks', 'mods', 'about', 'links', 'donate', 'merch'];
const slug = r => r[0] + '-' + String(r[1]).replace(/[^0-9A-Za-zА-Яа-яЇїІіЄєҐґ]+/g, '-').replace(/^-|-$/g, '');
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
module.exports = async (req, res) => {
  const day = new Date().toISOString().slice(0, 10);
  let rows = [];
  try { rows = (await T.current(false)).rows || []; } catch (e) {}
  const u = PAGES.map(p => `<url><loc>${BASE}/${p}</loc><lastmod>${day}</lastmod><priority>${p ? '0.8' : '1.0'}</priority></url>`)
    .concat(rows.map(r => `<url><loc>${x(BASE + '/t/' + encodeURI(slug(r)))}</loc><lastmod>${day}</lastmod><priority>${r[3] >= 8 ? '0.6' : '0.4'}</priority></url>`));
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${u.join('\n')}\n</urlset>\n`);
};
