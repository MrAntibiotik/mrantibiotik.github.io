// Сторінка танка: /t/<id>-<назва>. Для пошуковиків і месенджерів — та сама сторінка сайту,
// але зі своїм заголовком, описом (пороги відміток і Майстра), canonical і картинкою танка.
const fs = require('fs');
const path = require('path');
const T = require('./_tanks');
const BASE = 'https://www.mrantibiotik.com';
const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const TYN = { LT: 'легкий танк', MT: 'середній танк', HT: 'важкий танк', TD: 'ПТ-САУ', SPG: 'САУ' };
const NAT = { ussr: 'СРСР', germany: 'Німеччина', usa: 'США', france: 'Франція', uk: 'Велика Британія', china: 'Китай', japan: 'Японія', czech: 'Чехословаччина', sweden: 'Швеція', poland: 'Польща', italy: 'Італія', intunion: 'Міжнародний союз' };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const slug = r => r[0] + '-' + String(r[1]).replace(/[^0-9A-Za-zА-Яа-яЇїІіЄєҐґ]+/g, '-').replace(/^-|-$/g, '');
let tpl = null;

module.exports = async (req, res) => {
  const s = String((req.query && req.query.s) || '').slice(0, 120);
  const id = parseInt(s, 10);
  if (!tpl) tpl = fs.readFileSync(path.join(process.cwd(), 'site', 'index.html'), 'utf8');
  let r = null;
  try { const out = await T.current(false); r = (out.rows || []).find(x => x[0] === id) || null; } catch (e) {}
  let h = tpl;
  if (r) {
    const nm = r[1], tier = ROM[r[3]] || '', ty = TYN[r[4]] || r[4], nat = NAT[r[5]] || r[5];
    const title = `${nm} — сумарка на 3 відмітки, досвід на Майстра · ${tier} рівень · WoT`;
    const p = [`${nm} (${nat}, ${ty} ${tier} рівня${r[6] ? ', преміум' : ''}).`];
    if (r[9]) p.push(`Сумарка (шкода + допомога) на відмітки: 1 — ${fmt(r[9][0])}, 2 — ${fmt(r[9][1])}, 3 — ${fmt(r[9][2])}.`);
    if (r[8]) p.push(`Досвід на Майстра — ${fmt(r[8][3])}, 1-й ступінь — ${fmt(r[8][2])}.`);
    p.push('Характеристики й обладнання українською.');
    const desc = p.join(' ');
    const u = `${BASE}/t/${encodeURI(slug(r))}`;
    const tg = (String(r[7] || '').match(/\/[a-z]+-([^/]+)\.png$/i) || [])[1];
    const img = tg ? `https://eu-wotp.wgcdn.co/dcont/tankopedia_images/${tg.toLowerCase()}/${tg.toLowerCase()}_image_resized.png` : r[7] ? r[7].replace('/vehicle/small/', '/vehicle/') : `${BASE}/og.png`;
    const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url: u, inLanguage: 'uk', image: img,
      about: { '@type': 'Thing', name: `${nm} (World of Tanks)` }, isPartOf: { '@id': `${BASE}/#site` },
      breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Головна', item: BASE + '/' }, { '@type': 'ListItem', position: 2, name: 'Танки', item: BASE + '/tanks' }, { '@type': 'ListItem', position: 3, name: nm, item: u }] } };
    h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`)
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${esc(u)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(u)}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`)
      .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(img)}">`)
      .replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  } else {
    h = h.replace('</head>', '<meta name="robots" content="noindex">\n</head>');
  }
  res.statusCode = r ? 200 : 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  res.end(h);
};
