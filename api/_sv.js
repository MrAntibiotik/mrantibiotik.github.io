// Послуги каналу: заявки, перевірка оплати через Donatello, сповіщення в Telegram, ангар стрімера, пошук ігор у Steam.
// Адреси: /api/page?v=sv&a=cfg | new | get | chk | mine | adm | set | garage | steam | tgchat | tgtest
// Змінні Vercel (додає власник сам, у код не пишуться): DONATELLO_TOKEN, TG_BOT_TOKEN, TG_CHAT_ID.
const crypto = require('crypto');
const L = require('./_lib');
const ADMIN_ID = 594803760;
const KEY = 'sv';            // HASH: код заявки -> JSON
const SVC = {                // ціни в грн; null — ціну узгоджує стрімер
  s3m:    { t: 'Стрім «три позначки»',     p: 1000, from: 1, tank: 1 },
  stank:  { t: 'Стрім по танку з ангару',  p: 600, tank: 1 },
  battle: { t: 'Бій на танку з ангару',    p: 50, tank: 1, qty: 1 },
  replay: { t: 'Розбір реплею',            p: 100, replay: 1 },
  chal:   { t: 'Челендж',                  p: null, tank: 2, text: 1 },
  game:   { t: 'Стрім гри (4 години)',     p: 1000, game: 1 }
};
const ST = ['new', 'agree', 'paid', 'acc', 'done', 'rej'];
const RMAX = 50 * 1024 * 1024;          // реплей для розбору — до 50 МБ
const blobHost = u => { try { const x = new URL(u); return /\.blob\.vercel-storage\.com$/.test(x.host) && x.protocol === 'https:' ? x : null; } catch (e) { return null; } };
async function replayMeta(url) {
  const r = await fetch(url, { headers: { Range: 'bytes=0-' + (3 * 1024 * 1024 - 1) } });
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 16 || buf.readUInt32LE(0) !== 0x11343212) throw new Error('Це не файл реплею World of Tanks.');
  try {
    const R = require('./_rp'), m = R.parseReplay(buf), t = await R.tankInfo(m.tank_id);
    return { ...m, tank: m.tank_id, tankN: t.name, tier: t.tier, type: t.type, nation: t.nation, img: t.img, full: 1 };
  }
  catch (e) {   // бій не дограний до кінця — беремо хоча б перший блок
    try { const n = buf.readUInt32LE(8); const a = JSON.parse(buf.slice(12, 12 + n).toString('utf8')); return { player: a.playerName || '', map: a.mapDisplayName || a.mapName || '', date: a.dateTime || '' }; } catch (e2) { return {}; }
  }
}

const readBody = req => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > 2e4) no(new Error('big')); }); req.on('end', () => ok(b)); req.on('error', no); });
const clean = (s, n) => String(s == null ? '' : s).normalize('NFKC').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const he = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

async function wgOwner(id, tok) {
  id = parseInt(id, 10);
  if (!id || !/^[\w-]{20,80}$/.test(String(tok || ''))) return null;
  try {
    const d = await L.wg('account/info/', { account_id: id, access_token: tok, fields: 'nickname,private.credits' });
    const a = d && d[id];
    return a && a.private ? { id, nick: a.nickname } : null;
  } catch (e) { return null; }
}

async function tg(text) {
  const t = process.env.TG_BOT_TOKEN, c = process.env.TG_CHAT_ID;
  if (!t || !c) return { ok: false, error: 'TG_BOT_TOKEN або TG_CHAT_ID не задані' };
  try {
    const r = await fetch(`https://api.telegram.org/bot${t}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: c, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    return await r.json();
  } catch (e) { return { ok: false, error: e.message }; }
}
const site = 'https://www.mrantibiotik.com';
function tgText(o, head) {
  const s = SVC[o.svc] || { t: o.svc };
  const lines = [`<b>${he(head)}</b> · <code>${o.c}</code>`, he(s.t) + (o.qty > 1 ? ` × ${o.qty}` : ''),
    o.price ? `Сума: ${o.price} грн` + (o.paid ? ` · оплачено ${o.paid.a} ${he(o.paid.cur || '')}` : '') : 'Ціна: узгодити',
    o.tankN ? `Танк: ${he(o.tankN)}` : '', o.gameN ? `Гра: ${he(o.gameN)}${o.game ? ` (store.steampowered.com/app/${o.game})` : ''}` : '',
    o.replay ? `Реплей: ${he(o.replay)}` : '', o.text ? `Опис: ${he(o.text)}` : '',
    (o.cv ? `Контакт: ${he(o.ct)} ${he(o.cv)}` : 'Контакт: не вказано') + (o.nick ? ` · WG: ${he(o.nick)}` : ''), `${site}/poslugy?adm=1`];
  return lines.filter(Boolean).join('\n');
}

// Donatello: останні донати; шукаємо код заявки в повідомленні (MA-12345 / MA12345 / ma 12345)
let dCache = { t: 0, list: null };
async function donates() {
  const tok = process.env.DONATELLO_TOKEN;
  if (!tok) return null;
  if (dCache.list && Date.now() - dCache.t < 15e3) return dCache.list;
  const r = await fetch('https://donatello.to/api/v1/donates?page=0&size=100', { headers: { 'X-Token': tok, Accept: 'application/json' } });
  if (!r.ok) throw new Error('Donatello ' + r.status);
  const j = await r.json();
  dCache = { t: Date.now(), list: j.content || [] };
  return dCache.list;
}
const codeRx = c => new RegExp('\\b' + c.replace('-', '[\\s\\-_]*') + '\\b', 'i');
async function checkPaid(orders) {
  const todo = orders.filter(o => o && o.st === 'new' && o.price);
  if (!todo.length) return [];
  let list; try { list = await donates(); } catch (e) { return []; }
  if (!list) return [];
  const [usedRaw] = await L.redis([['SMEMBERS', 'svd']]);
  const used = new Set(usedRaw || []);
  const changed = [];
  for (const o of todo) {
    const rx = codeRx(o.c);
    const d = list.find(x => !used.has(x.pubId) && rx.test(String(x.message || '')) && Date.parse(String(x.createdAt).replace(' ', 'T')) > o.at - 864e5);
    if (!d) continue;
    const amt = Number(d.amount) || 0, cur = String(d.currency || 'UAH').toUpperCase();
    if (cur === 'UAH' && amt < o.price) { o.under = { a: amt, cur, id: d.pubId }; changed.push(o); continue; }
    used.add(d.pubId);
    o.paid = { a: amt, cur, id: d.pubId, who: String(d.clientName || '').slice(0, 60), at: Date.now() };
    o.st = 'paid'; delete o.under;
    changed.push(o);
    await L.redis([['SADD', 'svd', d.pubId]]);
    tg(tgText(o, '💸 Оплачено'));
  }
  if (changed.length) await L.redis(changed.map(o => ['HSET', KEY, o.c, JSON.stringify(o)]));
  return changed;
}
const pub = o => ({ c: o.c, svc: o.svc, st: o.st, price: o.price, from: o.from, qty: o.qty, tank: o.tank, tankN: o.tankN, game: o.game, gameN: o.gameN, replay: o.replay, text: o.text, ct: o.ct, cv: o.cv, nick: o.nick, at: o.at, paid: o.paid ? { a: o.paid.a, cur: o.paid.cur } : null, under: o.under ? { a: o.under.a } : null, reply: o.reply || '', rm: o.rm || null, rfile: o.rf ? { size: o.rf.size, name: o.rf.name } : null });

async function handle(req, res) {
  if (!L.hasDB) return L.send(res, 503, { error: 'Сховище не підключене.' });
  const q = new URL(req.url, site).searchParams, a = q.get('a') || '';
  const hid = req.headers['x-wg-id'], htok = req.headers['x-wg-token'];
  const body = async () => { try { return JSON.parse(await readBody(req) || '{}'); } catch (e) { return null; } };

  if (a === 'cfg') {
    const [g] = await L.redis([['GET', 'svgar']]);
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    let garage = null; try { garage = g ? JSON.parse(g) : null; } catch (e) {}
    return L.send(res, 200, { svc: SVC, garage, pay: !!process.env.DONATELLO_TOKEN, donatello: 'https://donatello.to/Mr_Antibiotik' });
  }

  if (a === 'steam') {   // пошук ігор у Steam (публічний пошук крамниці, без ключа)
    const term = clean(q.get('q'), 60);
    if (term.length < 2) return L.send(res, 200, { items: [] });
    try {
      const r = await fetch('https://store.steampowered.com/api/storesearch/?' + new URLSearchParams({ term, l: 'ukrainian', cc: 'UA' }));
      const j = await r.json();
      const items = (j.items || []).filter(x => x.type === 'app' || !x.type).slice(0, 12).map(x => ({ id: x.id, name: String(x.name || '').slice(0, 120), img: x.tiny_image || '', free: !x.price, price: x.price ? Math.round((x.price.final || 0) / 100) : 0, cur: x.price ? x.price.currency : '' }));
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ items }));
    } catch (e) { return L.send(res, 502, { error: 'Steam не відповідає, спробуй ще раз.' }); }
  }

  if (a === 'uptok') {   // підписаний дозвіл на завантаження реплею (лише .wotreplay, до 50 МБ)
    const ip = ipOf(req);
    const [n] = await L.redis([['INCR', 'svup:' + ip]]); if (+n === 1) await L.redis([['EXPIRE', 'svup:' + ip, '3600']]);
    if (+n > 10) return L.send(res, 429, { error: 'Забагато завантажень за годину. Спробуй пізніше.' });
    let raw = ''; try { raw = await readBody(req); } catch (e) {}
    let bd = {}; try { bd = JSON.parse(raw || '{}'); } catch (e) {}
    const { handleUploadPresigned } = require('@vercel/blob/client');
    const { issueSignedToken } = require('@vercel/blob');
    try {
      const out = await handleUploadPresigned({
        request: req, body: bd,
        getSignedToken: async (pathname) => {
          if (!/^poslugy\/[\w.-]+\.wotreplay$/i.test(pathname)) throw new Error('Потрібен файл .wotreplay');
          const opts = { allowedContentTypes: ['application/octet-stream'], maximumSizeInBytes: RMAX };
          const token = await issueSignedToken({ operations: ['put'], validUntil: Date.now() + 20 * 60e3, ...opts });
          return { token, urlOptions: { ...opts, addRandomSuffix: true } };
        }
      });
      return L.send(res, 200, out);
    } catch (e) { return L.send(res, 400, { error: String(e.message || e).replace(/^Vercel Blob: /, '') }); }
  }

  if (a === 'queue') {   // черга розборів реплеїв — бачать усі (без контактів і файлів)
    const [h] = await L.redis([['HGETALL', KEY]]);
    const arr = []; if (Array.isArray(h)) { for (let i = 0; i < h.length; i += 2) arr.push(h[i + 1]); } else if (h) arr.push(...Object.values(h));
    const all = arr.map(v => { try { return JSON.parse(v); } catch (e) { return null; } }).filter(o => o && o.c && o.svc === 'replay' && ['paid', 'acc', 'done'].includes(o.st));
    const wait = all.filter(o => o.st !== 'done').sort((x, y) => ((x.paid && x.paid.at) || x.at) - ((y.paid && y.paid.at) || y.at));
    const done = all.filter(o => o.st === 'done').sort((x, y) => (y.doneAt || y.at) - (x.doneAt || x.at)).slice(0, 20);
    const row = (o, i) => ({ c: o.c, pos: i + 1, st: o.st === 'done' ? 'done' : 'queue', who: (o.rm && o.rm.player) || o.nick || '', tank: (o.rm && o.rm.tank) || 0, map: (o.rm && o.rm.map) || '', at: o.at, doneAt: o.doneAt || 0 });
    return L.send(res, 200, { wait: wait.map(row), done: done.map(row) });
  }

  if (a === 'new') {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const b = await body(); if (!b) return L.send(res, 400, { error: 'Невірний запит.' });
    const s = SVC[b.svc]; if (!s) return L.send(res, 400, { error: 'Обери послугу.' });
    const ip = ipOf(req);
    const [n] = await L.redis([['INCR', 'svip:' + ip]]); if (+n === 1) await L.redis([['EXPIRE', 'svip:' + ip, '3600']]);
    if (+n > 6) return L.send(res, 429, { error: 'Забагато заявок за годину. Спробуй пізніше або напиши в Telegram.' });
    const o = { svc: b.svc, at: Date.now() };
    const ct = b.ct === 'discord' ? 'discord' : 'telegram', cv = clean(b.cv, 40).replace(/^@/, '');
    // контакт не обов'язковий; якщо вказано — перевіряємо формат
    if (cv && ct === 'telegram' && !/^[A-Za-z0-9_]{4,32}$/.test(cv)) return L.send(res, 400, { error: 'Нік у Telegram виглядає неправильно, наприклад @mr_antibiotik. Або залиш поле порожнім.' });
    if (cv && ct === 'discord' && !/^[A-Za-z0-9_.]{2,32}(#\d{4})?$/.test(cv)) return L.send(res, 400, { error: 'Нік у Discord виглядає неправильно. Або залиш поле порожнім.' });
    o.ct = cv ? ct : ''; o.cv = cv ? (ct === 'telegram' ? '@' : '') + cv : '';
    if (s.tank) {
      const t = parseInt(b.tank, 10);
      if (t > 0) { o.tank = t; o.tankN = clean(b.tankN, 60); }
      else if (s.tank === 1) return L.send(res, 400, { error: 'Обери танк з ангару.' });
    }
    if (s.qty) o.qty = Math.max(1, Math.min(20, parseInt(b.qty, 10) || 1));
    if (s.replay && b.file && b.file.url) {
      const u = blobHost(String(b.file.url));
      if (!u || !/^\/poslugy\/[\w.-]+\.wotreplay$/i.test(u.pathname)) return L.send(res, 400, { error: 'Невірний файл реплею.' });
      const size = parseInt(b.file.size, 10) || 0;
      if (size > RMAX) { require('@vercel/blob').del(u.href).catch(() => {}); return L.send(res, 400, { error: 'Реплей більший за 50 МБ.' }); }
      try { o.rm = await replayMeta(u.href); } catch (e) { require('@vercel/blob').del(u.href).catch(() => {}); return L.send(res, 400, { error: e.message }); }
      o.rf = { url: u.href, size, name: clean(b.file.name, 120) };
    } else if (s.replay) {
      const r = clean(b.replay, 200);
      if (!/^https:\/\/(www\.)?(mrantibiotik\.com\/[\w\-/?=&.%]*|wotreplays\.(eu|com|org|ru)\/[\w\-/?=&.%]*|replays\.wotinspector\.com\/[\w\-/?=&.%]*|drive\.google\.com\/[\w\-/?=&.%]*)$/i.test(r)) return L.send(res, 400, { error: 'Дай посилання на реплей: з цього сайту, wotreplays, WoT Inspector або Google Drive.' });
      o.replay = r;
    }
    if (s.game) {
      const g = parseInt(b.game, 10), gn = clean(b.gameN, 120);
      if (!(g > 0) || !gn) return L.send(res, 400, { error: 'Обери гру зі Steam.' });
      o.game = g; o.gameN = gn; o.gameFree = !!b.gameFree;
    }
    o.text = clean(b.text, 600);
    if (s.text && o.text.length < 10) return L.send(res, 400, { error: 'Опиши умови челенджу (хоча б одне речення).' });
    const who = (hid && htok) ? await wgOwner(hid, htok) : null;
    if (who) { o.uid = who.id; o.nick = who.nick; }
    o.price = s.p == null ? null : s.p * (o.qty || 1);
    o.from = s.from ? 1 : 0;
    o.st = o.price ? 'new' : 'agree';
    o.k = crypto.randomBytes(9).toString('hex');
    for (let i = 0; i < 8; i++) { const c = 'MA-' + (10000 + crypto.randomInt(90000)); const [ok] = await L.redis([['HSETNX', KEY, c, '1']]); if (+ok === 1) { o.c = c; break; } }
    if (!o.c) return L.send(res, 500, { error: 'Не вдалося створити заявку, спробуй ще раз.' });
    const cmds = [['HSET', KEY, o.c, JSON.stringify(o)]];
    if (o.uid) cmds.push(['SADD', 'svu:' + o.uid, o.c]);
    await L.redis(cmds);
    await tg(tgText(o, '🆕 Нова заявка'));
    return L.send(res, 200, { ok: true, o: pub(o), k: o.k });
  }

  if (a === 'get' || a === 'chk') {
    const c = String(q.get('c') || '').toUpperCase(), k = String(q.get('k') || '');
    if (!/^MA-\d{5}$/.test(c)) return L.send(res, 400, { error: 'Невірний код.' });
    const [raw] = await L.redis([['HGET', KEY, c]]);
    let o = null; try { o = raw && JSON.parse(raw); } catch (e) {}
    if (!o || !o.k) return L.send(res, 404, { error: 'Заявку не знайдено.' });
    const who = (hid && htok) ? await wgOwner(hid, htok) : null;
    const ok = (k && crypto.timingSafeEqual(Buffer.from(k.padEnd(18).slice(0, 18)), Buffer.from(o.k.padEnd(18).slice(0, 18)))) || (who && (who.id === o.uid || who.id === ADMIN_ID));
    if (!ok) return L.send(res, 403, { error: 'Немає доступу до цієї заявки.' });
    if (a === 'chk' && o.st === 'new') {
      const [lk] = await L.redis([['SET', 'svchk:' + c, '1', 'EX', '15', 'NX']]);
      if (lk === 'OK') await checkPaid([o]);
    }
    return L.send(res, 200, { o: pub(o), pay: !!process.env.DONATELLO_TOKEN });
  }

  if (a === 'cancel') {   // гравець скасовує свою неоплачену заявку (за кодом+ключем або через свій WG)
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const b = await body(); if (!b) return L.send(res, 400, { error: 'Невірний запит.' });
    const c = String(b.c || '').toUpperCase(), k = String(b.k || '');
    if (!/^MA-\d{5}$/.test(c)) return L.send(res, 400, { error: 'Невірний код.' });
    const [raw] = await L.redis([['HGET', KEY, c]]);
    let o = null; try { o = raw && JSON.parse(raw); } catch (e) {}
    if (!o || !o.k) return L.send(res, 404, { error: 'Заявку не знайдено.' });
    const who = (hid && htok) ? await wgOwner(hid, htok) : null;
    const ok = (k.length === o.k.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(o.k))) || (who && who.id === o.uid);
    if (!ok) return L.send(res, 403, { error: 'Немає доступу до цієї заявки.' });
    if (!['new', 'agree'].includes(o.st)) return L.send(res, 400, { error: 'Оплачену заявку скасувати тут не можна — напиши стрімеру.' });
    if (o.rf) require('@vercel/blob').del(o.rf.url).catch(() => {});
    await L.redis([['HDEL', KEY, c]].concat(o.uid ? [['SREM', 'svu:' + o.uid, c]] : []));
    tg(tgText(o, '🗑 Скасовано гравцем'));
    return L.send(res, 200, { ok: true });
  }

  if (a === 'mine') {
    const who = await wgOwner(hid, htok); if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming.' });
    const [cs] = await L.redis([['SMEMBERS', 'svu:' + who.id]]);
    if (!cs || !cs.length) return L.send(res, 200, { items: [] });
    const [vals] = await L.redis([['HMGET', KEY, ...cs]]);
    const items = (vals || []).map(v => { try { return JSON.parse(v); } catch (e) { return null; } }).filter(Boolean).sort((x, y) => y.at - x.at).map(o => Object.assign(pub(o), { k: o.k }));
    return L.send(res, 200, { items });
  }

  // ---- лише власник каналу ----
  const who = await wgOwner(hid, htok);
  const admin = who && who.id === ADMIN_ID;
  if (!admin) return L.send(res, 403, { error: 'Лише для власника каналу.' });

  if (a === 'adm') {
    const [h] = await L.redis([['HGETALL', KEY]]);
    const arr = [];
    if (Array.isArray(h)) { for (let i = 0; i < h.length; i += 2) arr.push(h[i + 1]); } else if (h) arr.push(...Object.values(h));
    const all = arr.map(v => { try { return JSON.parse(v); } catch (e) { return null; } }).filter(o => o && o.c).sort((x, y) => y.at - x.at);
    let payErr = '';
    try { await checkPaid(all); } catch (e) { payErr = e.message; }
    return L.send(res, 200, { items: all.map(o => Object.assign(pub(o), { k: o.k, note: o.note || '', uid: o.uid || 0 })), pay: !!process.env.DONATELLO_TOKEN, tg: !!(process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID), payErr });
  }
  if (a === 'set') {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const b = await body(); if (!b) return L.send(res, 400, { error: 'Невірний запит.' });
    const c = String(b.c || '').toUpperCase();
    const [raw] = await L.redis([['HGET', KEY, c]]);
    let o = null; try { o = raw && JSON.parse(raw); } catch (e) {}
    if (!o) return L.send(res, 404, { error: 'Заявку не знайдено.' });
    if (b.del) { if (o.rf) require('@vercel/blob').del(o.rf.url).catch(() => {}); await L.redis([['HDEL', KEY, c]].concat(o.uid ? [['SREM', 'svu:' + o.uid, c]] : [])); return L.send(res, 200, { ok: true, del: true }); }
    if (b.price !== undefined && b.price !== null && b.price !== '') { const p = parseInt(b.price, 10); if (p > 0 && p <= 100000) { o.price = p; o.from = 0; if (o.st === 'agree') o.st = 'new'; } }
    if (ST.includes(b.st)) { if (b.st === 'done' && o.st !== 'done') o.doneAt = Date.now(); if (b.st === 'paid' && !o.paid) o.paid = { a: o.price || 0, cur: 'UAH', manual: 1, at: Date.now() }; o.st = b.st; }
    if (b.note !== undefined) o.note = clean(b.note, 500);
    if (b.reply !== undefined) o.reply = clean(b.reply, 500);
    await L.redis([['HSET', KEY, c, JSON.stringify(o)]]);
    return L.send(res, 200, { ok: true, o: Object.assign(pub(o), { k: o.k, note: o.note || '', uid: o.uid || 0 }) });
  }
  if (a === 'dl') {   // посилання на файл реплею — лише власнику
    const c = String(q.get('c') || '').toUpperCase();
    const [raw] = await L.redis([['HGET', KEY, c]]);
    let o = null; try { o = raw && JSON.parse(raw); } catch (e) {}
    if (!o || !o.rf) return L.send(res, 404, { error: 'Файлу немає.' });
    return L.send(res, 200, { url: o.rf.url, name: o.rf.name || (c + '.wotreplay') });
  }
  if (a === 'garage') {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const b = await body(); const ids = (b && Array.isArray(b.ids) ? b.ids : []).map(x => parseInt(x, 10)).filter(x => x > 0).slice(0, 2000);
    if (!ids.length) return L.send(res, 400, { error: 'Порожній ангар.' });
    await L.redis([['SET', 'svgar', JSON.stringify({ t: Date.now(), ids })]]);
    return L.send(res, 200, { ok: true, n: ids.length });
  }
  if (a === 'tgchat') {   // підказати TG_CHAT_ID: останні чати, що писали боту
    const t = process.env.TG_BOT_TOKEN; if (!t) return L.send(res, 200, { error: 'Спершу додай TG_BOT_TOKEN у Vercel і зроби Redeploy.' });
    try { const j = await (await fetch(`https://api.telegram.org/bot${t}/getUpdates`)).json(); const m = {}; (j.result || []).forEach(u => { const ch = (u.message || u.channel_post || {}).chat; if (ch) m[ch.id] = ch.title || ch.username || ch.first_name || ''; }); return L.send(res, 200, { chats: m, ok: j.ok }); }
    catch (e) { return L.send(res, 200, { error: e.message }); }
  }
  if (a === 'tgtest') return L.send(res, 200, await tg('✅ Тест: сповіщення про заявки з mrantibiotik.com працюють.'));
  return L.send(res, 400, { error: 'Невідома дія.' });
}
module.exports = { handle, SVC };
