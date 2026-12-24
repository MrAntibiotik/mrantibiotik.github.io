// Зміст сторінок танків у самому HTML (без JavaScript) — для пошуковиків.
// Відвідувачі його не бачать: скрипт сайту прибирає блок #ssr одразу при завантаженні.
const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const slug = r => r[0] + '-' + String(r[1]).replace(/[^0-9A-Za-zА-Яа-яЇїІіЄєҐґ]+/g, '-').replace(/^-|-$/g, '');
const pre = l => (l === 'uk' ? '' : '/' + l);

const W = {
  uk: { home: 'Головна', tanks: 'Танки', all: 'Усі танки World of Tanks за рівнями', tier: t => `${t} рівень`, mark: n => `${n} ${n === 1 ? 'відмітка' : 'відмітки'}`,
    ace: 'Майстер', c1: '1-й ступінь', comb: 'Сумарка (шкода + допомога)', xp: 'Досвід', same: (t, ty) => `Інші ${ty} ${t} рівня`, nodata: 'Порогів поки немає: мало даних.',
    ty: { LT: 'легкі танки', MT: 'середні танки', HT: 'важкі танки', TD: 'ПТ-САУ', SPG: 'САУ' }, prem: 'преміум' },
  en: { home: 'Home', tanks: 'Tanks', all: 'All World of Tanks vehicles by tier', tier: t => `Tier ${t}`, mark: n => `${n} mark${n === 1 ? '' : 's'}`,
    ace: 'Ace Tanker', c1: '1st class', comb: 'Combined damage (damage + assist)', xp: 'XP', same: (t, ty) => `Other tier ${t} ${ty}`, nodata: 'No thresholds yet: not enough data.',
    ty: { LT: 'light tanks', MT: 'medium tanks', HT: 'heavy tanks', TD: 'tank destroyers', SPG: 'SPGs' }, prem: 'premium' },
  cs: { home: 'Domů', tanks: 'Tanky', all: 'Všechny tanky World of Tanks podle úrovní', tier: t => `Úroveň ${t}`, mark: n => `${n} ${n === 1 ? 'značka' : 'značky'}`,
    ace: 'Mistr', c1: '1. třída', comb: 'Kombinované poškození (poškození + asistence)', xp: 'Zkušenosti', same: (t, ty) => `Další ${ty} úrovně ${t}`, nodata: 'Zatím bez limitů: málo dat.',
    ty: { LT: 'lehké tanky', MT: 'střední tanky', HT: 'těžké tanky', TD: 'stíhače tanků', SPG: 'dělostřelectvo' }, prem: 'prémiový' },
  pl: { home: 'Strona główna', tanks: 'Czołgi', all: 'Wszystkie czołgi World of Tanks według poziomów', tier: t => `Poziom ${t}`, mark: n => `${n} ${n === 1 ? 'biegłość' : 'biegłości'}`,
    ace: 'As Pancerny', c1: '1. klasa', comb: 'Łączne obrażenia (obrażenia + asysta)', xp: 'Doświadczenie', same: (t, ty) => `Inne ${ty} poziomu ${t}`, nodata: 'Brak progów: za mało danych.',
    ty: { LT: 'czołgi lekkie', MT: 'czołgi średnie', HT: 'czołgi ciężkie', TD: 'niszczyciele czołgów', SPG: 'artyleria' }, prem: 'premium' },
  fr: { home: 'Accueil', tanks: 'Chars', all: 'Tous les chars de World of Tanks par rang', tier: t => `Rang ${t}`, mark: n => `${n} marque${n === 1 ? '' : 's'}`,
    ace: 'As', c1: '1re classe', comb: 'Dégâts combinés (dégâts + assistance)', xp: 'XP', same: (t, ty) => `Autres ${ty} de rang ${t}`, nodata: 'Pas encore de seuils : pas assez de données.',
    ty: { LT: 'chars légers', MT: 'chars moyens', HT: 'chars lourds', TD: 'chasseurs de chars', SPG: 'artilleries' }, prem: 'premium' }
};
const link = (l, r) => `<a href="${pre(l)}/t/${esc(encodeURI(slug(r)))}">${esc(r[1])}</a>`;
const wrap = inner => `<div id="ssr" class="wrap">${inner}</div><script>(function(){var s=document.getElementById('ssr');if(s)s.remove()})()</script>`;

// сторінка танка: заголовок, пороги, сусіди того ж рівня й типу
function tank(r, rows, lang, desc) {
  const w = W[lang] || W.uk, L = pre(lang);
  let h = `<nav><a href="${L || '/'}">${w.home}</a> › <a href="${L}/tanks">${w.tanks}</a></nav><h1>${esc(r[1])}</h1><p>${esc(desc)}</p>`;
  if (r[9] || r[8]) {
    h += '<table>';
    if (r[9]) h += `<tr><th colspan="2">${w.comb}</th></tr>` + [0, 1, 2].map(i => `<tr><td>${w.mark(i + 1)}</td><td>${fmt(r[9][i])}</td></tr>`).join('');
    if (r[8]) h += `<tr><th colspan="2">${w.xp}</th></tr><tr><td>${w.ace}</td><td>${fmt(r[8][3])}</td></tr><tr><td>${w.c1}</td><td>${fmt(r[8][2])}</td></tr>`;
    h += '</table>';
  } else h += `<p>${w.nodata}</p>`;
  const nb = rows.filter(x => x[3] === r[3] && x[4] === r[4] && x[0] !== r[0]).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  if (nb.length) h += `<h2>${esc(w.same(ROM[r[3]] || r[3], w.ty[r[4]] || r[4]))}</h2><ul>${nb.map(x => `<li>${link(lang, x)}</li>`).join('')}</ul>`;
  h += `<p><a href="${L}/tanks">${w.all}</a></p>`;
  return wrap(h);
}

// сторінка «Танки»: усі танки за рівнями, від X до I
function list(rows, lang) {
  const w = W[lang] || W.uk;
  let h = `<h1>${w.all}</h1>`;
  for (let t = 11; t >= 1; t--) {
    const g = rows.filter(x => x[3] === t).sort((a, b) => String(a[4]).localeCompare(String(b[4])) || String(a[1]).localeCompare(String(b[1])));
    if (!g.length) continue;
    h += `<h2>${w.tier(ROM[t])}</h2><ul>${g.map(x => `<li>${link(lang, x)}</li>`).join('')}</ul>`;
  }
  return wrap(h);
}
const put = (h, block) => h.replace('<main>', '<main>' + block);
module.exports = { tank, list, put, slug };
