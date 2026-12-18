// Окремі адреси розділів для пошуковиків (/wn8, /tanks, /mods…): та сама сторінка, але зі своїм заголовком, описом і canonical.
const fs = require('fs');
const path = require('path');
const BASE = 'https://www.mrantibiotik.com';
const P = {
  wn8: ['Калькулятор WN8 World of Tanks українською — статистика за сесію, 24 год, 7 днів · Mr Antibiotik',
    'Безкоштовний калькулятор WN8 для World of Tanks українською: введи нік і дивись WN8, шкоду, % перемог за сесію, 24 години, 7 і 30 днів, 1000 боїв та весь час. Від стрімера Mr Antibiotik.'],
  tanks: ['Танки WoT: сумарка на 3 відмітки, досвід на майстра, характеристики · Mr Antibiotik',
    'Усі танки World of Tanks українською: скільки сумарки (шкода + допомога) треба на 1, 2 і 3 відмітки, досвід на Майстра і ступені, характеристики, броня та обладнання.'],
  mods: ['Модпак WoT українською для 2.4 — відмітки, майстер, сесійна статистика · Mr Antibiotik',
    'Безкоштовний модпак World of Tanks 2.4 українською від Mr Antibiotik: відсоток відмітки в бою, досвід на Майстра в ангарі, сесійна статистика, серверний приціл, автозбір нагород. Інсталятор або ZIP.'],
  about: ['Дорошенко Руслан Сергійович — Mr Antibiotik, ветеран і стрімер World of Tanks',
    'Дорошенко Руслан Сергійович (Mr Antibiotik) — ветеран, бойовий медик 2022–2023, український стрімер World of Tanks, PUBG, Elden Ring, S.T.A.L.K.E.R. Стріми українською без російського контенту.'],
  links: ['Де дивитись стріми Mr Antibiotik: Twitch, YouTube, TikTok, Telegram, Discord',
    'Стріми Mr Antibiotik українською — Twitch, YouTube, TikTok, Telegram-канал «Польовий шпиталь», Discord та Instagram. Танки, PUBG та інші ігри.'],
  donate: ['Підтримати канал Mr Antibiotik — донати, частина йде на ЗСУ',
    'Підтримати українського стрімера Mr Antibiotik (Дорошенко Руслан): Donatello, Donatik, Monobank, PayPal. Частина донатів іде на підтримку ЗСУ.'],
  zvit: ['Звіти по зборах Mr Antibiotik — на що пішли донати',
    'Звіти по благодійних зборах стрімера Mr Antibiotik (Дорошенко Руслан): тепловізори, РЕБ, евак-авто, ПНБ, детектори дронів для 254 батальйону 118 бр ТрО, Охматдит. Фото і посилання на публікації.'],
  merch: ['Мерч Mr Antibiotik — скоро', 'Мерч каналу Mr Antibiotik: перша лінійка скоро.']
};
const T = require('./_tanks');
const SM_PAGES = ['', 'wn8', 'tanks', 'mods', 'about', 'links', 'donate', 'zvit', 'merch'];
const slug = r => r[0] + '-' + String(r[1]).replace(/[^0-9A-Za-zА-Яа-яЇїІіЄєҐґ]+/g, '-').replace(/^-|-$/g, '');
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
let tpl = null;
async function sitemap(req, res) {
  const day = new Date().toISOString().slice(0, 10);
  let rows = [];
  try { rows = (await T.current(false)).rows || []; } catch (e) {}
  const u = SM_PAGES.map(p => `<url><loc>${BASE}/${p}</loc><lastmod>${day}</lastmod><priority>${p ? '0.8' : '1.0'}</priority></url>`)
    .concat(rows.map(r => `<url><loc>${x(BASE + '/t/' + encodeURI(slug(r)))}</loc><lastmod>${day}</lastmod><priority>${r[3] >= 8 ? '0.6' : '0.4'}</priority></url>`));
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${u.join('\n')}\n</urlset>\n`);
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Мініатюра 3D-рендера танка (офіційний CDN Wargaming), зменшена до 192×120 WebP і закешована на CDN сайту
async function thumb(req, res) {
  const t = String(new URL(req.url, BASE).searchParams.get('t') || '').toLowerCase();
  if (!/^[a-z0-9_\-]{2,60}$/.test(t)) { res.statusCode = 400; return res.end('bad'); }
  try {
    const r = await fetch(`https://eu-wotp.wgcdn.co/dcont/tankopedia_images/${t}/${t}_image_resized.png`);
    if (!r.ok) throw new Error(String(r.status));
    const sharp = require('sharp');
    const out = await sharp(Buffer.from(await r.arrayBuffer())).trim({ threshold: 2 }).resize(192, 120, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 80 }).toBuffer();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000');
    res.end(out);
  } catch (e) {
    res.statusCode = 404;
    res.setHeader('Cache-Control', 'public, s-maxage=86400');
    res.end('');
  }
}
// Іконки відміток на стволі (за нацією) і знаків класності — офіційні ресурси гри, зменшені до WebP і закешовані на CDN сайту
const MK_RE = /^(?:(?:ussr|germany|usa|france|uk|china|japan|czech|sweden|poland|italy)_[123]|mastery_[1-4])$/;
async function mark(req, res) {
  const t = String(new URL(req.url, BASE).searchParams.get('t') || '');
  if (!MK_RE.test(t)) { res.statusCode = 404; return res.end(''); }
  const src = t.startsWith('mastery_') ? `mastery/mastery-${t.slice(8)}.png` : `gun_marks/${t}.png`;
  try {
    const r = await fetch(`https://fermaniwot.com/assets/imported/${src}`, { headers: { 'User-Agent': 'Mozilla/5.0 mrantibiotik.com' } });
    if (!r.ok) throw new Error(String(r.status));
    const sharp = require('sharp');
    const out = await sharp(Buffer.from(await r.arrayBuffer())).trim({ threshold: 2 }).resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 86 }).toBuffer();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000, immutable');
    res.end(out);
  } catch (e) {
    res.statusCode = 404;
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    res.end('');
  }
}
// Прев'ю звітів по зборах: картинка з публікації Facebook (og:image), один раз зменшена до WebP і збережена в базі сайту назавжди
let ZV = null;
const zList = () => ZV || (ZV = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'site', 'zvit.json'), 'utf8')));
const unent = s => s.replace(/&amp;/g, '&').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
async function zimg(req, res) {
  const k = String(new URL(req.url, BASE).searchParams.get('k') || '');
  const it = /^[a-z0-9]{6,20}$/.test(k) && zList().find(x => x.k === k);
  const fail = (why) => { res.statusCode = 404; res.setHeader('X-Why', String(why).slice(0, 80)); res.setHeader('Cache-Control', 'public, s-maxage=600'); res.end(''); };
  if (!it) return fail('unknown');
  const L = require('./_lib');
  const send = (buf) => { res.statusCode = 200; res.setHeader('Content-Type', 'image/webp'); res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, immutable'); res.end(buf); };
  try { const [b] = await L.redis([['GET', 'zi:' + k]]); if (b) return send(Buffer.from(b, 'base64')); } catch (e) { /* бази нема — тягнемо напряму */ }
  try {
    let src = '';
    for (const ua of ['facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Mozilla/5.0 (compatible; Twitterbot/1.0)']) {
      const r = await fetch(it.u, { headers: { 'User-Agent': ua, 'Accept-Language': 'uk' }, redirect: 'follow' });
      const h = await r.text();
      const m = h.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/) || h.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/);
      if (m) { src = unent(m[1]); break; }
    }
    if (!src) return fail('no og:image');
    const ir = await fetch(src);
    if (!ir.ok) return fail('img ' + ir.status);
    const sharp = require('sharp');
    const out = await sharp(Buffer.from(await ir.arrayBuffer())).rotate().resize(640, 480, { fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toBuffer();
    try { await L.redis([['SET', 'zi:' + k, out.toString('base64')]]); } catch (e) {}
    return send(out);
  } catch (e) { return fail(e.message); }
}
// Звіти по зборах: тексти й фото з публікацій Facebook, імпортовані один раз і збережені в базі сайту (zvit — групи зборів, zp:<ключ>:<n> — фото)
const ZTOK = '385eb6474b5df80fa436c76098b7957d7e1ea99eeae5cfc5659d92b604696629';
const readBody = req => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > 4e6) no(new Error('big')); }); req.on('end', () => ok(b)); req.on('error', no); });
async function zup(req, res) {
  const L = require('./_lib');
  const j = JSON.parse(await readBody(req));
  if (require('crypto').createHash('sha256').update(String(j.tok || '')).digest('hex') !== ZTOK) { res.statusCode = 403; return res.end('no'); }
  if (j.list) { await L.redis([['SET', 'zvit', JSON.stringify(j.list)]]); res.statusCode = 200; return res.end('list ok'); }
  const k = String(j.k || ''); if (!/^[a-z0-9]{4,24}$/.test(k)) { res.statusCode = 400; return res.end('bad k'); }
  const sharp = require('sharp'); const out = [];
  await Promise.all((j.imgs || []).slice(0, 30).map(async (u, n) => {
    try {
      if (!/^https:\/\/[a-z0-9.\-]+\.fbcdn\.net\//.test(u)) throw new Error('host');
      const r = await fetch(u); if (!r.ok) throw new Error(String(r.status));
      const b = await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
      const m = await sharp(b).metadata();
      await L.redis([['SET', `zp:${k}:${n}`, b.toString('base64')]]);
      out[n] = [m.width, m.height];
    } catch (e) { out[n] = [0, 0, e.message]; }
  }));
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(out));
}
async function zphoto(req, res) {
  const q = new URL(req.url, BASE).searchParams, k = String(q.get('k') || ''), n = String(q.get('n') || '');
  if (!/^[a-z0-9]{4,24}$/.test(k) || !/^\d{1,2}$/.test(n)) { res.statusCode = 404; return res.end(''); }
  try {
    const [b] = await require('./_lib').redis([['GET', `zp:${k}:${n}`]]);
    if (!b) throw new Error('none');
    res.statusCode = 200; res.setHeader('Content-Type', 'image/webp'); res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, immutable');
    return res.end(Buffer.from(b, 'base64'));
  } catch (e) { res.statusCode = 404; res.setHeader('Cache-Control', 'public, s-maxage=300'); return res.end(''); }
}
async function zlistGet(req, res) {
  let v = '[]'; try { const [x] = await require('./_lib').redis([['GET', 'zvit']]); if (x) v = x; } catch (e) {}
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400'); res.end(v);
}
module.exports = async (req, res) => {
  const v = new URL(req.url, BASE).searchParams.get('v');
  if (v === 'sitemap') return sitemap(req, res);
  if (v === 'img') return thumb(req, res);
  if (v === 'mk') return mark(req, res);
  if (v === 'zi') return zimg(req, res);
  if (v === 'zup' && req.method === 'POST') return zup(req, res);
  if (v === 'zp') return zphoto(req, res);
  if (v === 'zl') return zlistGet(req, res);
  if (!tpl) tpl = fs.readFileSync(path.join(process.cwd(), 'site', 'index.html'), 'utf8');
  let h = tpl;
  if (P[v]) {
    const [t, d] = P[v], u = `${BASE}/${v}`;
    h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(t)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(d)}">`)
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${u}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${u}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(t)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(d)}">`);
  }
  res.statusCode = P[v] ? 200 : 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.end(h);
};
