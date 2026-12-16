// Сторінка-посилання на танк для месенджерів: /t/<id>-<назва>
// Віддає OG-теги (назва, опис, картинка танка) і одразу переводить людину на /#tanks/<id>-<назва>.
const T = require('./_tanks');
const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const TYN = { LT: 'ЛТ', MT: 'СТ', HT: 'ТТ', TD: 'ПТ-САУ', SPG: 'САУ' };
const NAT = { ussr: 'СРСР', germany: 'Німеччина', usa: 'США', france: 'Франція', uk: 'Велика Британія', china: 'Китай', japan: 'Японія', czech: 'Чехословаччина', sweden: 'Швеція', poland: 'Польща', italy: 'Італія', intunion: 'Міжнародний союз' };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
module.exports = async (req, res) => {
  const slug = String((req.query && req.query.s) || '').slice(0, 120);
  const id = parseInt(slug, 10);
  const host = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'mrantibiotik.vercel.app');
  const target = '/#tanks/' + encodeURIComponent(slug).replace(/%2D/gi, '-');
  let title = 'Танки World of Tanks — Mr Antibiotik', desc = 'Досвід на Майстра, сумарка на 3 відмітки й характеристики танків.', img = '';
  try {
    const out = await T.current(false);
    const r = (out.rows || []).find(x => x[0] === id);
    if (r) {
      title = `${r[1]} · ${ROM[r[3]] || ''} рівень · ${TYN[r[4]] || r[4]}${r[6] ? ' · прем' : ''}`;
      const p = [NAT[r[5]] || r[5]];
      if (r[8]) p.push('Майстер: ' + fmt(r[8][3]) + ' досв.');
      if (r[9]) p.push('3 відмітки: ' + fmt(r[9][2]) + ' сумарки');
      desc = p.join(' · ');
      img = r[7] ? r[7].replace('/vehicle/small/', '/vehicle/') : '';
    }
  } catch (e) {}
  const url = host + '/t/' + esc(slug);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  res.end(`<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Mr Antibiotik">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
${img ? `<meta property="og:image" content="${esc(img)}"><meta name="twitter:image" content="${esc(img)}">` : ''}
<meta name="twitter:card" content="summary">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
<script>location.replace(${JSON.stringify(target)})</script>
</head><body><a href="${esc(target)}">${esc(title)}</a></body></html>`);
};
