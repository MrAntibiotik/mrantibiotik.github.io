// Окремі адреси розділів для пошуковиків (/wn8, /tanks, /mods…): та сама сторінка, але зі своїм заголовком, описом і canonical.
const fs = require('fs');
const path = require('path');
const BASE = 'https://www.mrantibiotik.com';
const P = {
  wn8: ['Калькулятор WN8 World of Tanks українською — EU, NA, Asia: сесія, 24 год, 7 днів · Mr Antibiotik',
    'Безкоштовний калькулятор WN8 для World of Tanks українською: обери сервер EU, NA чи Asia, введи нік і дивись WN8, шкоду, % перемог за сесію, 24 години, 7 і 30 днів, 1000 боїв та весь час. Від стрімера Mr Antibiotik.'],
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
  replays: ['Реплеї гравців World of Tanks — найкращі бої · Mr Antibiotik',
    'Реплеї найкращих боїв World of Tanks від гравців: танк, карта, шкода, асист, фраги, медалі і результат. Завантаж свій реплей — найкращі бої потраплять у відео Mr Antibiotik.'],
  merch: ['Мерч Mr Antibiotik — скоро', 'Мерч каналу Mr Antibiotik: перша лінійка скоро.'],
  poslugy: ['Послуги стрімера Mr Antibiotik — стрім на три позначки, бій на танку, розбір реплею, челендж, стрім гри',
    'Замов у стрімера Mr Antibiotik: стрім «три позначки», стрім чи бій на танку з його ангару, розбір свого реплею World of Tanks, челендж або 4-годинний стрім гри зі Steam. Оплата через Donatello.']
};
const T = require('./_tanks');
const I = require('./_i18n');
const SM_PAGES = ['', 'wn8', 'tanks', 'mods', 'about', 'links', 'donate', 'zvit', 'replays', 'merch', 'poslugy'];
const slug = r => r[0] + '-' + String(r[1]).replace(/[^0-9A-Za-zА-Яа-яЇїІіЄєҐґ]+/g, '-').replace(/^-|-$/g, '');
const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
let tpl = null;
// IndexNow: повідомити Bing, Seznam, Yandex, Naver про всі сторінки сайту (не частіше разу на 7 днів)
const INK = '6be9f64e9938f59b014ff5d1714814bf';
async function indexnow(force) {
  const L = require('./_lib');
  if (L.hasDB && !force) { try { const [t] = await L.redis([['GET', 'indexnow']]); if (t && Date.now() - +t < 7 * 864e5) return { skipped: 'recent' }; } catch (e) {} }
  let rows = []; try { rows = (await T.current(false)).rows || []; } catch (e) {}
  const paths = SM_PAGES.map(p => '/' + p).concat(rows.map(r => '/t/' + encodeURI(slug(r))));
  const urls = []; for (const p of paths) for (const l of I.LANGS) urls.push(I.url(l, p));
  const out = [];
  for (let i = 0; i < urls.length; i += 9000) {
    const r = await fetch(force === 'bing' ? 'https://www.bing.com/indexnow' : force === 'yandex' ? 'https://yandex.com/indexnow' : 'https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: 'www.mrantibiotik.com', key: INK, keyLocation: `${BASE}/${INK}.txt`, urlList: urls.slice(i, i + 9000) }) });
    out.push(r.status + ' ' + (await r.text()).slice(0, 200));
  }
  if (L.hasDB && out.every(x => /^20/.test(x))) { try { await L.redis([['SET', 'indexnow', String(Date.now())]]); } catch (e) {} }
  return { urls: urls.length, status: out };
}
async function sitemap(req, res) {
  const day = new Date().toISOString().slice(0, 10);
  let rows = [];
  try { rows = (await T.current(false)).rows || []; } catch (e) {}
  // кожна сторінка — чотирма мовами, з посиланнями на інші мовні версії (hreflang)
  const alt = p => I.LANGS.map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${x(I.url(l, p))}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${x(I.url('uk', p))}"/>`;
  const one = (p, pr) => I.LANGS.map(l => `<url><loc>${x(I.url(l, p))}</loc>${alt(p)}<lastmod>${day}</lastmod><priority>${pr}</priority></url>`).join('\n');
  const u = SM_PAGES.map(p => one('/' + p, p ? '0.8' : '1.0'))
    .concat(rows.map(r => one('/t/' + encodeURI(slug(r)), r[3] >= 8 ? '0.6' : '0.4')));
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${u.join('\n')}\n</urlset>\n`);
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
    const out = await sharp(Buffer.from(await r.arrayBuffer())).trim({ threshold: 2 }).resize(...(new URL(req.url, BASE).searchParams.get('b') ? [480, 300] : [192, 120]), { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 80 }).toBuffer();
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
  try {   // доповнення з api/_zx.js: пост у кінець відповідного збору (без дублів за посиланням)
    const list = JSON.parse(v);
    for (const x of require('./_zx')) {
      let g = list.find(g => x.m.test(g.t || ''));
      if (!g) { g = { t: x.t, st: x.st, f: '', posts: [] }; list.push(g); }
      const u = (x.post.u || '').replace(/[?#].*$/, '');
      if (!g.posts.some(p => (p.u || '').replace(/[?#].*$/, '') === u)) g.posts.push(x.post);
    }
    v = JSON.stringify(list);
  } catch (e) {}
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=600'); res.end(v);
}
// Прев'ю публікацій про мене: картинка статті (og:image) зменшена до WebP і закешована на CDN сайту
const OG_HOSTS = /^https:\/\/(cdn\d*\.suspilne\.media|novadoba\.com\.ua|ck-oda\.gov\.ua|provce\.ck\.ua|www\.smila-ua\.com)\//;
async function ogimg(req, res) {
  const u = String(new URL(req.url, BASE).searchParams.get('u') || '');
  if (!OG_HOSTS.test(u)) { res.statusCode = 404; return res.end(''); }
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 mrantibiotik.com' } }); if (!r.ok) throw new Error(String(r.status));
    const out = await require('sharp')(Buffer.from(await r.arrayBuffer())).rotate().resize(640, 360, { fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toBuffer();
    res.statusCode = 200; res.setHeader('Content-Type', 'image/webp'); res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, immutable'); res.end(out);
  } catch (e) { res.statusCode = 404; res.setHeader('Cache-Control', 'public, s-maxage=3600'); res.end(''); }
}

// Особистий рейтинг (global_rating) гравців для мода MrAntibiotik.WTR (рейтинг у Tab): /api/wtr?ids=1,2,3 (до 40 id) -> {r:{id:рейтинг}}.
// Регіон — за номером акаунта (EU, NA, Asia); ключ WG лишається на сайті.
const WG_HOSTS = [[500000000, 999999999, 'eu'], [1000000000, 1999999999, 'com'], [2000000000, 4999999999, 'asia']];
async function wtr(req, res) {
  const raw = String(new URL(req.url, BASE).searchParams.get('ids') || '');
  const ids = [...new Set(raw.split(',').map(x => x.trim()).filter(x => /^\d{1,12}$/.test(x)))].slice(0, 40);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!ids.length) { res.statusCode = 400; return res.end('{"r":{}}'); }
  const groups = {};
  for (const id of ids) { const n = Number(id); const h = WG_HOSTS.find(([lo, hi]) => n >= lo && n <= hi); if (h) (groups[h[2]] = groups[h[2]] || []).push(id); }
  const r = {}; let okAny = false;
  await Promise.all(Object.entries(groups).map(async ([reg, list]) => {
    try {
      const q = new URLSearchParams({ application_id: process.env.WG_APP_ID || '4e4175ecdae38d650775029d51b92d54', account_id: list.join(','), fields: 'global_rating' });
      const j = await (await fetch('https://api.worldoftanks.' + reg + '/wot/account/info/?' + q)).json();
      if (j.status !== 'ok') return;
      okAny = true;
      for (const id of list) { const a = j.data && j.data[id]; if (a && typeof a.global_rating === 'number') r[id] = a.global_rating; }
    } catch (e) {}
  }));
  if (!okAny && Object.keys(groups).length) { res.statusCode = 502; res.setHeader('Cache-Control', 'no-store'); return res.end('{"r":{}}'); }
  res.statusCode = 200;
  res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
  res.end(JSON.stringify({ r }));
}
module.exports = async (req, res) => {
  const v = new URL(req.url, BASE).searchParams.get('v');
  if (v === 'sitemap') return sitemap(req, res);
  if (v === 'indexnow') { const f = new URL(req.url, BASE).searchParams.get('f'); const o = await indexnow(['1', 'bing', 'yandex'].includes(f) ? f : false).catch(e => ({ error: e.message })); res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify(o)); }
  if (v === 'img') return thumb(req, res);
  if (v === 'mk') return mark(req, res);
  if (v === 'zup' && req.method === 'POST') return zup(req, res);
  if (v === 'zp') return zphoto(req, res);
  if (v === 'og') return ogimg(req, res);
  if (v === 'zl') return zlistGet(req, res);
  if (v === 'wtr') return wtr(req, res);
  if (v === 'mywtr') return require('./_wtr')(req, res);
  if (v === 'yr') return require('./_yr')(req, res).catch(e => { res.statusCode = 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ error: e.message })); });
  if (v === 'sv') return require('./_sv').handle(req, res).catch(e => { res.statusCode = 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ error: 'Помилка сервера: ' + e.message })); });
  if (v === 'rp') return require('./_rp').handle(req, res).catch(e => { res.statusCode = 500; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ error: 'Помилка сервера: ' + e.message })); });
  if (!tpl) tpl = fs.readFileSync(path.join(process.cwd(), 'site', 'index.html'), 'utf8');
  const lang = I.pick(new URL(req.url, BASE).searchParams.get('l'));
  let h = tpl;
  const known = !!P[v] || v === '' || v === 'me' || v === 'pidsumky';
  if (P[v]) {
    const [t, d] = P[v], u = `${BASE}/${v}`;
    h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(t)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(d)}">`)
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${u}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${u}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(t)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(d)}">`);
  }
  h = I.localize(h, lang, '/' + (known ? v : ''));
  if (v === 'me' || v === 'pidsumky') h = h.replace('</head>', '<meta name="robots" content="noindex">\n</head>');
  if (v === 'tanks') { try { const out = await T.current(false); if (out.rows && out.rows.length) h = require('./_ssr').put(h, require('./_ssr').list(out.rows, lang)); } catch (e) {} }
  res.statusCode = known ? 200 : 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.end(h);
};
module.exports.indexnow = indexnow;
