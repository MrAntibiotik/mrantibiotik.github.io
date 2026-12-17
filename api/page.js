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
  merch: ['Мерч Mr Antibiotik — скоро', 'Мерч каналу Mr Antibiotik: перша лінійка скоро.']
};
let tpl = null;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

module.exports = (req, res) => {
  const v = new URL(req.url, BASE).searchParams.get('v');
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
