// Сторінка танка: /t/<id>-<назва>. Для пошуковиків і месенджерів — та сама сторінка сайту,
// але зі своїм заголовком, описом (пороги відміток і Майстра), canonical і картинкою танка.
const fs = require('fs');
const path = require('path');
const T = require('./_tanks');
const I = require('./_i18n');
const S = require('./_ssr');
const TR = {
  en: { ty: { LT: 'light tank', MT: 'medium tank', HT: 'heavy tank', TD: 'tank destroyer', SPG: 'SPG' }, nat: { ussr: 'USSR', germany: 'Germany', usa: 'USA', france: 'France', uk: 'UK', china: 'China', japan: 'Japan', czech: 'Czechoslovakia', sweden: 'Sweden', poland: 'Poland', italy: 'Italy', intunion: 'Intl. Union' },
    title: (nm, t) => `${nm} — combined damage for 3 marks, Ace Tanker XP · tier ${t} · WoT`, head: (nm, nat, ty, t, pr) => `${nm} (${nat}, tier ${t} ${ty}${pr ? ', premium' : ''}).`,
    marks: (a, b, c) => `Combined damage (damage + assist) for marks: 1 — ${a}, 2 — ${b}, 3 — ${c}.`, ace: (a, b) => `Ace Tanker XP — ${a}, 1st class — ${b}.`, tail: 'Characteristics and equipment.', home: 'Home', tanks: 'Tanks' },
  cs: { ty: { LT: 'lehký tank', MT: 'střední tank', HT: 'těžký tank', TD: 'stíhač tanků', SPG: 'dělostřelectvo' }, nat: { ussr: 'SSSR', germany: 'Německo', usa: 'USA', france: 'Francie', uk: 'Velká Británie', china: 'Čína', japan: 'Japonsko', czech: 'Československo', sweden: 'Švédsko', poland: 'Polsko', italy: 'Itálie', intunion: 'Mezinárodní unie' },
    title: (nm, t) => `${nm} — kombinované poškození na 3 značky, zkušenosti na Mistra · úroveň ${t} · WoT`, head: (nm, nat, ty, t, pr) => `${nm} (${nat}, ${ty} úrovně ${t}${pr ? ', prémiový' : ''}).`,
    marks: (a, b, c) => `Kombinované poškození (poškození + asistence) na značky: 1 — ${a}, 2 — ${b}, 3 — ${c}.`, ace: (a, b) => `Zkušenosti na Mistra — ${a}, 1. třída — ${b}.`, tail: 'Parametry a vybavení.', home: 'Domů', tanks: 'Tanky' },
  pl: { ty: { LT: 'czołg lekki', MT: 'czołg średni', HT: 'czołg ciężki', TD: 'niszczyciel czołgów', SPG: 'artyleria' }, nat: { ussr: 'ZSRR', germany: 'Niemcy', usa: 'USA', france: 'Francja', uk: 'Wielka Brytania', china: 'Chiny', japan: 'Japonia', czech: 'Czechosłowacja', sweden: 'Szwecja', poland: 'Polska', italy: 'Włochy', intunion: 'Unia Międzynarodowa' },
    title: (nm, t) => `${nm} — łączne obrażenia na 3 biegłości, doświadczenie na Asa · poziom ${t} · WoT`, head: (nm, nat, ty, t, pr) => `${nm} (${nat}, ${ty} poziomu ${t}${pr ? ', premium' : ''}).`,
    marks: (a, b, c) => `Łączne obrażenia (obrażenia + asysta) na biegłości: 1 — ${a}, 2 — ${b}, 3 — ${c}.`, ace: (a, b) => `Doświadczenie na Asa Pancernego — ${a}, 1. klasa — ${b}.`, tail: 'Parametry i wyposażenie.', home: 'Strona główna', tanks: 'Czołgi' },
  fr: { ty: { LT: 'char léger', MT: 'char moyen', HT: 'char lourd', TD: 'chasseur de chars', SPG: 'artillerie' }, nat: { ussr: 'URSS', germany: 'Allemagne', usa: 'États-Unis', france: 'France', uk: 'Royaume-Uni', china: 'Chine', japan: 'Japon', czech: 'Tchécoslovaquie', sweden: 'Suède', poland: 'Pologne', italy: 'Italie', intunion: 'Union intl.' },
    title: (nm, t) => `${nm} — dégâts combinés pour 3 marques, XP pour l'As · rang ${t} · WoT`, head: (nm, nat, ty, t, pr) => `${nm} (${nat}, ${ty} de rang ${t}${pr ? ', premium' : ''}).`,
    marks: (a, b, c) => `Dégâts combinés (dégâts + assistance) pour les marques : 1 — ${a}, 2 — ${b}, 3 — ${c}.`, ace: (a, b) => `XP pour l'As — ${a}, 1re classe — ${b}.`, tail: 'Caractéristiques et équipement.', home: 'Accueil', tanks: 'Chars' }
};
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
  const lang = I.pick(req.query && req.query.l), X = TR[lang];
  const id = parseInt(s, 10);
  if (!tpl) tpl = fs.readFileSync(path.join(process.cwd(), 'site', 'index.html'), 'utf8');
  let r = null, rows = [];
  try { const out = await T.current(false); rows = out.rows || []; r = rows.find(x => x[0] === id) || null; } catch (e) {}
  let h = tpl;
  if (r) {
    const nm = r[1], tier = ROM[r[3]] || '', ty = TYN[r[4]] || r[4], nat = NAT[r[5]] || r[5];
    let title = `${nm} — сумарка на 3 відмітки, досвід на Майстра · ${tier} рівень · WoT`;
    let p = [`${nm} (${nat}, ${ty} ${tier} рівня${r[6] ? ', преміум' : ''}).`];
    if (r[9]) p.push(`Сумарка (шкода + допомога) на відмітки: 1 — ${fmt(r[9][0])}, 2 — ${fmt(r[9][1])}, 3 — ${fmt(r[9][2])}.`);
    if (r[8]) p.push(`Досвід на Майстра — ${fmt(r[8][3])}, 1-й ступінь — ${fmt(r[8][2])}.`);
    p.push('Характеристики й обладнання українською.');
    if (X) {
      title = X.title(nm, tier);
      p = [X.head(nm, X.nat[r[5]] || r[5], X.ty[r[4]] || r[4], tier, r[6])];
      if (r[9]) p.push(X.marks(fmt(r[9][0]), fmt(r[9][1]), fmt(r[9][2])));
      if (r[8]) p.push(X.ace(fmt(r[8][3]), fmt(r[8][2])));
      p.push(X.tail);
    }
    const desc = p.join(' ');
    const tp = `/t/${encodeURI(slug(r))}`, u = I.url(lang, tp);
    const tg = (String(r[7] || '').match(/\/[a-z]+-([^/]+)\.png$/i) || [])[1];
    const img = tg ? `https://eu-wotp.wgcdn.co/dcont/tankopedia_images/${tg.toLowerCase()}/${tg.toLowerCase()}_image_resized.png` : r[7] ? r[7].replace('/vehicle/small/', '/vehicle/') : `${BASE}/og.png`;
    const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url: u, inLanguage: lang, image: img,
      about: { '@type': 'Thing', name: `${nm} (World of Tanks)` }, isPartOf: { '@id': `${BASE}/#site` },
      breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: X ? X.home : 'Головна', item: I.url(lang, '/') }, { '@type': 'ListItem', position: 2, name: X ? X.tanks : 'Танки', item: I.url(lang, '/tanks') }, { '@type': 'ListItem', position: 3, name: nm, item: u }] } };
    h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`)
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${esc(u)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(u)}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`)
      .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(img)}">`)
      .replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
    h = I.localize(h, lang, tp, [title, desc]);
    h = S.put(h, S.tank(r, rows, lang, desc));
  } else {
    h = h.replace('</head>', '<meta name="robots" content="noindex">\n</head>');
  }
  res.statusCode = r ? 200 : 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  res.end(h);
};
