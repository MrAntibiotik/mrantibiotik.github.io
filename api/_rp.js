// Реплеї гравців: завантаження у Vercel Blob, розбір .wotreplay, модерація лише для акаунта каналу.
// Адреси (через /api/page?v=rp&a=...): token, submit, list, mine, admin, act, cmt (коментарі), vote і myv (лайки);
// для програми «Різак» (ключ RIZAK_KEY у змінних Vercel, заголовок x-rizak-key): feed, cut.
const crypto = require('crypto');
const L = require('./_lib');
const ADMIN_ID = 594803760;              // акаунт WG каналу — єдиний, хто бачить панель
const MAX_BYTES = 10 * 1024 * 1024;      // 10 МБ
const HEAD_BYTES = 3 * 1024 * 1024;      // скільки читати з початку файлу для розбору
const ACH = require('./_ach.json');       // id нагороди з реплею -> [файл значка, назва]
const PV = 2;                            // версія опису: старі записи перечитуються самі
const KEY = 'rp';                        // Redis HASH: id -> JSON опису
const CKEY = 'rpc:';                     // Redis STRING rpc:<id реплею> -> JSON масив коментарів
const VKEY = 'rpv:';                     // Redis HASH rpv:<id реплею> -> { id гравця: 1 (лайк) | -1 (дизлайк) }
const UKEY = 'rpvu:';                    // Redis HASH rpvu:<id гравця> -> { id реплею: 1 | -1 } — щоб гравець бачив свої голоси
const CMAX = 2;                          // скільки коментарів може лишити один гравець під одним реплеєм
const CLEN = 300;                        // найдовший коментар, символів
// Сховище підключене або старим ключем, або через OIDC (BLOB_STORE_ID) — так Vercel підключає нові сховища
const hasBlob = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

const readBody = req => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) no(new Error('big')); }); req.on('end', () => ok(b)); req.on('error', no); });

// Токен WG справжній і належить саме цьому акаунту (WG віддає приватні поля лише власнику токена).
async function wgOwner(id, tok) {
  id = parseInt(id, 10);
  if (!id || !/^[\w-]{20,80}$/.test(String(tok || ''))) return null;
  try {
    const d = await L.wg('account/info/', { account_id: id, access_token: tok, fields: 'nickname,private.credits' });
    const a = d && d[id];
    return a && a.private ? { id, nick: a.nickname } : null;
  } catch (e) { return null; }
}

// .wotreplay: 4 байти сигнатура, 4 байти кількість JSON-блоків, далі [довжина][JSON]...
function parseReplay(buf) {
  if (buf.length < 16 || buf.readUInt32LE(0) !== 0x11343212) throw new Error('Це не файл реплею World of Tanks.');
  const n = buf.readUInt32LE(4);
  let p = 8; const blocks = [];
  for (let i = 0; i < Math.min(n, 3); i++) {
    if (p + 4 > buf.length) break;
    const len = buf.readUInt32LE(p); p += 4;
    if (len <= 0 || p + len > buf.length) break;
    blocks.push(buf.slice(p, p + len).toString('utf8')); p += len;
  }
  if (!blocks.length) throw new Error('Не вдалося прочитати реплей.');
  const a = JSON.parse(blocks[0]);
  if (blocks.length < 2) throw new Error('У реплеї немає результатів бою — потрібен реплей бою, дограного до кінця.');
  const b = JSON.parse(blocks[1]);
  const r = Array.isArray(b) ? b[0] : null;
  if (!r || !r.personal) throw new Error('У реплеї немає результатів бою.');
  const key = Object.keys(r.personal).find(k => k !== 'avatar');
  const p1 = r.personal[key] || {};
  const av = r.personal.avatar || {};
  const team = p1.team || av.team;
  const wt = r.common ? r.common.winnerTeam : null;
  return {
    arena: String(r.arenaUniqueID || ''),
    pid: p1.accountDBID || av.accountDBID || a.playerID || 0,
    player: a.playerName || '',
    tank_id: parseInt(p1.typeCompDescr || key, 10) || 0,
    vtag: a.playerVehicle || '',
    map: a.mapDisplayName || a.mapName || '',
    mapCode: a.mapName || '',
    date: a.dateTime || '',
    server: a.serverName || '',
    ver: String(a.clientVersionFromXml || '').replace(/^.*v\./, '').replace(/\s*#.*$/, '').trim(),
    dmg: p1.damageDealt || 0,
    radio: p1.damageAssistedRadio || 0,
    track: p1.damageAssistedTrack || 0,
    stun: p1.damageAssistedStun || 0,
    blocked: p1.damageBlockedByArmor || 0,
    spot: p1.spotted || 0,
    kills: p1.kills || 0,
    xp: p1.xp || 0,
    dur: r.common ? r.common.duration || 0 : 0,
    pv: PV,
    mom: p1.markOfMastery || 0,
    marks: p1.marksOnGun || 0,
    ach: [...new Set(p1.achievements || [])].map(i => ACH[i]).filter(Boolean).slice(0, 12),
    win: wt === 0 ? 0 : (wt === team ? 1 : -1)
  };
}

async function tankInfo(tankId) {
  try {
    const d = await L.wg('encyclopedia/vehicles/', { tank_id: tankId, fields: 'name,short_name,tier,type,nation,images.big_icon', language: 'uk' })
      .catch(() => L.wg('encyclopedia/vehicles/', { tank_id: tankId, fields: 'name,short_name,tier,type,nation,images.big_icon' }));
    const v = d && d[tankId];
    if (v) return { name: v.name || v.short_name, tier: v.tier, type: v.type, nation: v.nation, img: v.images && v.images.big_icon || '' };
  } catch (e) {}
  return { name: '#' + tankId, tier: 0, type: '', nation: '', img: '' };
}

// Посилання на нарізку: лише https і лише свій сервіс. '' — порожньо, null — не підходить
const HOSTS = { yt: /^((www|m)\.)?youtube\.com$|^youtu\.be$/, ig: /^(www\.)?instagram\.com$/ };
function cleanLink(k, v) {
  v = String(v || '').trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  let u; try { u = new URL(v); } catch (e) { return null; }
  if (!HOSTS[k].test(u.hostname) || u.pathname.length < 2 || v.length > 300) return null;
  u.protocol = 'https:'; u.username = ''; u.password = '';
  return u.href;
}
// без посилання на файл: скачувати може лише власник каналу
const pub = x => ({ id: x.id, size: x.size, at: x.at, nick: (x.m && x.m.player) || x.up.nick, by: x.up.nick, st: x.st, clip: !!x.clip, yt: x.yt || '', ig: x.ig || '', m: x.m });
// Дочитати нові поля (медалі, відмітки) для реплеїв, завантажених до їх появи
async function upgrade(list) {
  await Promise.all(list.filter(x => x.m.pv !== PV).slice(0, 4).map(async x => {
    try {
      const r = await fetch(x.url, { headers: { Range: 'bytes=0-' + (HEAD_BYTES - 1) } });
      if (!r.ok) return;
      x.m = { ...x.m, ...parseReplay(Buffer.from(await r.arrayBuffer())) };
      await L.redis([['HSET', KEY, x.id, JSON.stringify(x)]]);
    } catch (e) {}
  }));
  return list;
}
// --- Безпека коментарів ---
// Невидимі й «перевертні» символи (керування напрямком тексту, нульової ширини, керівні) — прибираємо:
// ними маскують посилання й підміняють вигляд тексту.
const INVIS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb]/g;
// Посилання заборонені: адреси, домени (зокрема «сайт . com», «сайт [dot] com», «сайт точка ком»), телеграм/дискорд-запрошення, IP.
const TLD = 'com|net|org|info|biz|ua|ru|by|kz|pl|cz|de|uk|us|eu|io|gg|me|tv|ly|be|to|cc|co|xyz|top|site|online|shop|store|app|dev|link|live|pro|club|fun|win|bet|vip|cash|money|su|рф|ру|укр|ком|орг|нет';
const LINK_RX = [
  /[a-zа-яіїєґ]{2,10}\s*:\s*\/\//i,                       // http:// https:// ftp:// тощо
  /\bwww\s*\./i,
  new RegExp('[\\p{L}\\p{N}-]{2,}\\s*(?:\\.|,|·|•|\\[\\s*(?:\\.|dot|крапка|точка)\\s*\\]|\\(\\s*(?:\\.|dot|крапка|точка)\\s*\\)|\\s(?:dot|крапка|точка)\\s)\\s*(?:' + TLD + ')(?![\\p{L}\\p{N}])', 'iu'),
  /\b(?:t\.me|telegram\.me|discord\.gg|discord\s*\.\s*com\s*\/\s*invite|wa\.me|bit\.ly|goo\.gl|youtu\.be)\b/i,
  /\b\d{1,3}(?:\s*\.\s*\d{1,3}){3}\b/,                     // IP-адреси
  /[@＠]\s*[a-z0-9_]{4,}\s*(?:bot)?\b(?=.*(?:telegram|телеграм|тг|tg))/i
];
function cleanComment(raw) {
  let t = String(raw || '').normalize('NFKC').replace(INVIS, '').replace(/\r\n?/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return t;
}
const hasLink = t => LINK_RX.some(rx => rx.test(t));
// Ліміт частоти: не більше CRATE коментарів за годину і не частіше одного на CGAP секунд від гравця
const CRATE = 10, CGAP = 20;

async function all() {
  const [h] = await L.redis([['HGETALL', KEY]]);
  const out = [];
  if (Array.isArray(h)) { for (let i = 0; i < h.length; i += 2) out.push(JSON.parse(h[i + 1])); }
  else if (h) { for (const k in h) out.push(JSON.parse(h[k])); }
  return out.sort((a, b) => b.at - a.at);
}

// Різак (програма нарізки на ПК каналу): ключ має збігатися з RIZAK_KEY. Без ключа в налаштуваннях — вимкнено.
function rizakOk(req) {
  const key = String(process.env.RIZAK_KEY || '');
  const got = String(req.headers['x-rizak-key'] || '');
  if (key.length < 24 || got.length !== key.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key));
}
// для Різака: схвалені й ще не нарізані — з посиланням на файл
const feedItem = x => ({ id: x.id, url: x.url, nick: (x.m && x.m.player) || x.up.nick, tank: x.m.tank, tier: x.m.tier,
  map: x.m.map, dmg: x.m.dmg, assist: (x.m.radio || 0) + (x.m.track || 0), kills: x.m.kills, ver: x.m.ver, at: x.at });

async function handle(req, res) {
  const q = new URL(req.url, 'http://x').searchParams;
  const a = q.get('a');
  if (!L.hasDB) return L.send(res, 503, { error: 'База даних недоступна' });

  if (a === 'list') {
    const items = (await upgrade((await all()).filter(x => x.st === 'ok'))).map(pub);
    if (items.length) {
      const cs = await L.redis(items.map(x => ['GET', CKEY + x.id]).concat(items.map(x => ['HVALS', VKEY + x.id])));
      items.forEach((x, i) => {
        try { x.c = cs[i] ? JSON.parse(cs[i]) : []; } catch (e) { x.c = []; }
        const v = cs[items.length + i] || [];
        x.v = { l: v.filter(k => +k === 1).length, d: v.filter(k => +k === -1).length };
      });
    }
    res.setHeader('Cache-Control', q.get('t') ? 'no-store' : 'public, max-age=0, s-maxage=30');
    res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ items, blob: hasBlob() }));
  }

  if (a === 'feed' || a === 'cut') {
    if (!rizakOk(req)) return L.send(res, 401, { error: 'Невірний ключ Різака (RIZAK_KEY).' });
    if (a === 'feed') return L.send(res, 200, { items: (await all()).filter(x => x.st === 'ok' && !x.clip).map(feedItem) });
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const rid = String(JSON.parse(await readBody(req) || '{}').rid || '');
    const [raw] = await L.redis([['HGET', KEY, rid]]);
    if (!raw) return L.send(res, 404, { error: 'Реплей не знайдено.' });
    const it = JSON.parse(raw);
    it.clip = true;                         // у підписника — «✓ Нарізка готова»
    await L.redis([['HSET', KEY, rid, JSON.stringify(it)]]);
    return L.send(res, 200, { ok: true });
  }

  const hid = req.headers['x-wg-id'], htok = req.headers['x-wg-token'];

  if (a === 'mine' || a === 'admin') {
    const who = await wgOwner(hid, htok);
    if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming ще раз.' });
    const list = await all();
    if (a === 'admin') {
      if (who.id !== ADMIN_ID) return L.send(res, 403, { error: 'Немає доступу.' });
      return L.send(res, 200, { items: list.map(x => ({ ...pub(x), url: x.url, upId: x.up.id })), blob: hasBlob() });
    }
    return L.send(res, 200, { items: list.filter(x => x.up.id === who.id).map(pub), admin: who.id === ADMIN_ID, blob: hasBlob() });
  }

  if (a === 'myv') {
    const who = await wgOwner(hid, htok);
    if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming.' });
    const [h] = await L.redis([['HGETALL', UKEY + who.id]]);
    const out = {};
    if (Array.isArray(h)) { for (let i = 0; i < h.length; i += 2) out[h[i]] = +h[i + 1]; } else if (h) { for (const k in h) out[k] = +h[k]; }
    return L.send(res, 200, { v: out });
  }

  if (a === 'vote') {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const who = await wgOwner(hid, htok);
    if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming, щоб оцінювати реплеї.' });
    let b; try { b = JSON.parse(await readBody(req) || '{}'); } catch (e) { return L.send(res, 400, { error: 'Невірний запит.' }); }
    const rid = String(b.rid || ''), v = +b.v === 1 ? 1 : +b.v === -1 ? -1 : 0;
    if (!/^[\w-]{3,80}$/.test(rid)) return L.send(res, 400, { error: 'Невірний реплей.' });
    const [raw] = await L.redis([['HGET', KEY, rid]]);
    if (!raw || JSON.parse(raw).st !== 'ok') return L.send(res, 404, { error: 'Реплей не знайдено.' });
    const uid = String(who.id);
    await L.redis(v ? [['HSET', VKEY + rid, uid, String(v)], ['HSET', UKEY + uid, rid, String(v)]] : [['HDEL', VKEY + rid, uid], ['HDEL', UKEY + uid, rid]]);
    const [vals] = await L.redis([['HVALS', VKEY + rid]]);
    const vv = vals || [];
    return L.send(res, 200, { ok: true, my: v, v: { l: vv.filter(k => +k === 1).length, d: vv.filter(k => +k === -1).length } });
  }

  if (a === 'cmt') {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
    const who = await wgOwner(hid, htok);
    if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming, щоб коментувати.' });
    let b; try { b = JSON.parse(await readBody(req) || '{}'); } catch (e) { return L.send(res, 400, { error: 'Невірний запит.' }); }
    const rid = String(b.rid || '');
    if (!/^[\w-]{3,80}$/.test(rid)) return L.send(res, 400, { error: 'Невірний реплей.' });
    const [raw, craw] = await L.redis([['HGET', KEY, rid], ['GET', CKEY + rid]]);
    if (!raw || JSON.parse(raw).st !== 'ok') return L.send(res, 404, { error: 'Реплей не знайдено.' });
    let list = []; try { list = craw ? JSON.parse(craw) : []; } catch (e) {}
    if (b.op === 'del') {
      const c = list.find(x => x.id === String(b.cid || ''));
      if (!c) return L.send(res, 404, { error: 'Коментар не знайдено.' });
      if (c.uid !== who.id && who.id !== ADMIN_ID) return L.send(res, 403, { error: 'Видаляти можна лише свої коментарі.' });
      list = list.filter(x => x !== c);
    } else {
      if (typeof b.text !== 'string' || b.text.length > CLEN * 4) return L.send(res, 400, { error: 'Невірний коментар.' });
      const text = cleanComment(b.text);
      if (!text) return L.send(res, 400, { error: 'Напиши коментар.' });
      if ([...text].length > CLEN) return L.send(res, 400, { error: `Коментар задовгий: до ${CLEN} символів.` });
      if (who.id !== ADMIN_ID && hasLink(text)) return L.send(res, 400, { error: 'Посилання в коментарях заборонені.' });
      if (list.filter(x => x.uid === who.id).length >= CMAX && who.id !== ADMIN_ID) return L.send(res, 429, { error: `Під одним реплеєм можна лишити не більше ${CMAX} коментарів.` });
      if (list.length >= 200) return L.send(res, 429, { error: 'Під цим реплеєм уже забагато коментарів.' });
      if (who.id !== ADMIN_ID) {
        const [gap, n] = await L.redis([['SET', 'rpcg:' + who.id, '1', 'EX', String(CGAP), 'NX'], ['INCR', 'rpch:' + who.id]]);
        if (+n === 1) await L.redis([['EXPIRE', 'rpch:' + who.id, '3600']]);
        if (gap !== 'OK') return L.send(res, 429, { error: `Зачекай ${CGAP} секунд перед наступним коментарем.` });
        if (+n > CRATE) return L.send(res, 429, { error: 'Забагато коментарів за годину. Спробуй пізніше.' });
      }
      list.push({ id: crypto.randomBytes(6).toString('hex'), uid: who.id, nick: who.nick, text, at: Date.now() });
    }
    await L.redis([list.length ? ['SET', CKEY + rid, JSON.stringify(list)] : ['DEL', CKEY + rid]]);
    return L.send(res, 200, { ok: true, c: list });
  }

  if (req.method !== 'POST') return L.send(res, 405, { error: 'Метод не підтримується' });
  if (!hasBlob()) return L.send(res, 503, { error: 'Сховище реплеїв ще не підключене.' });
  const body = JSON.parse(await readBody(req) || '{}');

  if (a === 'token') {
    const { handleUploadPresigned } = require('@vercel/blob/client');
    const { issueSignedToken } = require('@vercel/blob');
    try {
      const out = await handleUploadPresigned({
        request: req, body,
        getSignedToken: async (pathname, clientPayload) => {
          let cp = {}; try { cp = JSON.parse(clientPayload || '{}'); } catch (e) {}
          const who = await wgOwner(cp.id, cp.tok);
          if (!who) throw new Error('Увійди через Wargaming, щоб завантажити реплей.');
          if (!/^replays\/[\w.-]+\.wotreplay$/.test(pathname)) throw new Error('Потрібен файл .wotreplay');
          const opts = { allowedContentTypes: ['application/octet-stream'], maximumSizeInBytes: MAX_BYTES };
          const token = await issueSignedToken({ operations: ['put'], validUntil: Date.now() + 15 * 60e3, ...opts });
          return { token, urlOptions: { ...opts, addRandomSuffix: true } };
        }
      });
      return L.send(res, 200, out);
    } catch (e) { return L.send(res, 400, { error: String(e.message || e).replace(/^Vercel Blob: /, '') }); }
  }

  if (a === 'submit') {
    const who = await wgOwner(body.id, body.tok);
    if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming ще раз.' });
    const url = String(body.url || '');
    let host = ''; try { host = new URL(url).host; } catch (e) {}
    if (!/\.blob\.vercel-storage\.com$/.test(host)) return L.send(res, 400, { error: 'Невірне посилання на файл.' });
    const { del } = require('@vercel/blob');
    const drop = () => del(url).catch(() => {});
    let m;
    try {
      const r = await fetch(url, { headers: { Range: 'bytes=0-' + (HEAD_BYTES - 1) } });
      if (!r.ok && r.status !== 206) throw new Error('Не вдалося прочитати завантажений файл.');
      m = parseReplay(Buffer.from(await r.arrayBuffer()));
    } catch (e) { await drop(); return L.send(res, 400, { error: e.message }); }
    const own = (m.pid && +m.pid === who.id) || (m.player && m.player.toLowerCase() === String(who.nick).toLowerCase());
    // власник каналу може завантажувати будь-які реплеї
    if (!own && who.id !== ADMIN_ID) { await drop(); return L.send(res, 400, { error: `Це бій гравця ${m.player || 'невідомо'}. Завантажувати можна лише свої бої.` }); }
    const id = (m.arena || Date.now().toString(36)) + '-' + (m.pid || who.id);
    const [exists] = await L.redis([['HEXISTS', KEY, id]]);
    if (exists) { await drop(); return L.send(res, 409, { error: 'Цей бій уже завантажено.' }); }
    const t = await tankInfo(m.tank_id);
    const item = { id, url, path: String(body.pathname || ''), size: +body.size || 0, at: Date.now(), up: who, st: 'new', clip: false, yt: '', ig: '', m: { ...m, tank: t.name, tier: t.tier, type: t.type, nation: t.nation, img: t.img } };
    await L.redis([['HSET', KEY, id, JSON.stringify(item)]]);
    return L.send(res, 200, { ok: true, item: pub(item) });
  }

  if (a === 'act') {
    const who = await wgOwner(hid, htok);
    if (!who) return L.send(res, 401, { error: 'Увійди через Wargaming ще раз.' });
    const rid = String(body.rid || '');
    const [raw] = await L.redis([['HGET', KEY, rid]]);
    if (!raw) return L.send(res, 404, { error: 'Реплей не знайдено.' });
    const it = JSON.parse(raw);
    // гравець може лише видалити власний реплей, решта дій — для власника каналу
    if (who.id !== ADMIN_ID && !(body.op === 'del' && it.up.id === who.id)) return L.send(res, 403, { error: 'Немає доступу.' });
    if (body.op === 'del') {
      const { del } = require('@vercel/blob');
      await del(it.url).catch(() => {});
      await L.redis([['HDEL', KEY, rid], ['DEL', CKEY + rid], ['DEL', VKEY + rid]]);
      return L.send(res, 200, { ok: true });
    }
    if (body.op === 'ok') it.st = 'ok';
    else if (body.op === 'hide') it.st = 'new';
    else if (body.op === 'clip') it.clip = !!body.clip;
    else if (body.op === 'links') {
      const yt = cleanLink('yt', body.yt), ig = cleanLink('ig', body.ig);
      if (yt === null) return L.send(res, 400, { error: 'Перше поле — лише для посилання на YouTube.' });
      if (ig === null) return L.send(res, 400, { error: 'Друге поле — лише для посилання на Instagram.' });
      it.yt = yt; it.ig = ig; if (yt || ig) it.clip = true;
    }
    else return L.send(res, 400, { error: 'Невідома дія.' });
    await L.redis([['HSET', KEY, rid, JSON.stringify(it)]]);
    return L.send(res, 200, { ok: true, item: pub(it) });
  }
  return L.send(res, 400, { error: 'Невідома дія.' });
}

module.exports = { handle, parseReplay, cleanComment, hasLink, tankInfo };
