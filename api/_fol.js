// Підписники на платформах. Оновлюється раз на добу (cron) або при першому зверненні, якщо дані старші за добу.
// Ключі (необов'язкові) задаються у Vercel → Settings → Environment Variables:
//   YT_API_KEY                         — ключ YouTube Data API v3 (точне число підписників)
//   TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET — застосунок з dev.twitch.tv (фоловери Twitch)
// Ручне число для будь-якої платформи: SUBS_YT, SUBS_TW, SUBS_TT, SUBS_IG, SUBS_TG, SUBS_DC (має пріоритет).
// Discord, Telegram, TikTok, Instagram читаються з публічних сторінок без ключів (TikTok та Instagram можуть інколи не віддати число).
const L = require('./_lib');

const ACC = {
  yt: { id: 'UCwUh-jjOCO8iYfj8lG2Pz-w', handle: 'mr_antibiotik' },
  tw: 'mr_antibiotik',
  tt: 'mr_antibiotik_',
  ig: 'mr_antibiotik_',
  tg: 'Mr_Antibiotik_WOT_UA',
  dc: 'KZfZZMRqXY'
};
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const DAY = 24 * 3600e3;
// Число вручну (17.12.2026) — показується, лише коли автоматично отримати не вдалося
const FALLBACK = { yt: 5855, ig: 4838 };
let mem = null;

async function get(url, opt = {}, ms = 7000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { ...opt, signal: c.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...(opt.headers || {}) } });
    if (!r.ok) throw new Error(url.split('/')[2] + ' ' + r.status);
    return r;
  } finally { clearTimeout(t); }
}
const ytNum = (txt) => {
  const M = { K: 1e3, M: 1e6, B: 1e9, thousand: 1e3, million: 1e6, 'тис.': 1e3, 'млн': 1e6 };
  const m = txt.match(/"(?:content|label|simpleText|text)":"([\d.,\s\u00a0]+)\s*(K|M|B|thousand|million|тис\.|млн)?\s*(?:subscribers?|підписник[^"]*)"/);
  if (!m) { ytNum.dbg = (txt.match(/.{0,50}(?:ubscriber|ідписник|metadataParts).{0,40}/) || ['len' + txt.length])[0]; return null; }
  let n = Number(m[1].replace(/[\s\u00a0]/g, '').replace(m[2] ? ',' : /,/g, m[2] ? '.' : ''));
  n *= M[m[2]] || 1;
  return Math.round(n) || null;
};
// пробує джерела по черзі, повертає перше число
async function first(...fns) { const er = []; for (const f of fns) { try { const v = await f(); if (v) return v; er.push('null' + (ytNum.dbg ? ':' + ytNum.dbg : '')); ytNum.dbg = ''; } catch (e) { er.push(String(e && e.message || e).slice(0, 60)); } } throw new Error(er.join(' | ')); }
const num = s => { const n = Number(String(s).replace(/[^\d]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };

// Social Blade: запасне джерело, коли YouTube чи Instagram не віддають число серверу Vercel.
// YouTube там округлений (5.86K), Instagram точний (4,861). Береться лише число, що стоїть поруч зі словом.
async function sb(url, word) {
  const h = await (await get(url, { headers: { Accept: 'text/html' } }, 8000)).text();
  const txt = h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const val = (n, k) => { const x = Number(String(n).replace(/,/g, '')) * ({ K: 1e3, M: 1e6 }[String(k || '').toUpperCase()] || 1); return x >= 10 ? Math.round(x) : null; };
  const m = txt.match(new RegExp(word + '\\s*:?\\s*([\\d][\\d,.]*)\\s*([KM])?\\b', 'i')) || txt.match(new RegExp('([\\d][\\d,.]*)\\s*([KM])?\\s*' + word, 'i'));
  return m ? val(m[1], m[2]) : null;
}

const SRC = {
  async yt() {
    const k = process.env.YT_API_KEY;
    return first(
      async () => {
        if (!k) return null;
        const j = await (await get(`https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${ACC.yt.id}&key=${k}`)).json();
        const s = j.items && j.items[0] && j.items[0].statistics;
        return s && !s.hiddenSubscriberCount ? num(s.subscriberCount) : null;
      },
      async () => { // внутрішній API YouTube — працює з серверів, де сторінку блокує згода на cookies
        const r = await get('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20241201.00.00', hl: 'en', gl: 'US' } }, browseId: ACC.yt.id }) });
        const t = await r.text(); const i = t.indexOf('pageHeaderRenderer');
        return ytNum(i > 0 ? t.slice(i, i + 60000) : t);
      },
      async () => {
        const h = await (await get(`https://www.youtube.com/@${ACC.yt.handle}?hl=en&gl=US`, { headers: { Cookie: 'SOCS=CAI; CONSENT=YES+cb' } })).text();
        const i = h.indexOf('pageHeaderRenderer');
        return ytNum(i > 0 ? h.slice(i, i + 60000) : h);
      },
      () => sb(`https://socialblade.com/youtube/handle/${ACC.yt.handle}`, 'subscribers')
    );
  },
  async tw() {
    const id = process.env.TWITCH_CLIENT_ID, sec = process.env.TWITCH_CLIENT_SECRET;
    return first(
      async () => {
        if (!id || !sec) return null;
        const tok = (await (await get(`https://id.twitch.tv/oauth2/token?client_id=${id}&client_secret=${sec}&grant_type=client_credentials`, { method: 'POST' })).json()).access_token;
        const hd = { 'Client-Id': id, Authorization: 'Bearer ' + tok };
        const u = (await (await get(`https://api.twitch.tv/helix/users?login=${ACC.tw}`, { headers: hd })).json()).data[0];
        const f = await (await get(`https://api.twitch.tv/helix/channels/followers?broadcaster_id=${u.id}&first=1`, { headers: hd })).json();
        return typeof f.total === 'number' ? f.total : null;
      },
      async () => { // публічний GraphQL сайту Twitch, без ключів
        const j = await (await get('https://gql.twitch.tv/gql', { method: 'POST', headers: { 'Client-Id': 'kimne78kx3ncx6brgo4mv6wki5h1ko', 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: `query{user(login:"${ACC.tw}"){followers{totalCount}}}` }) })).json();
        const n = j && j.data && j.data.user && j.data.user.followers && j.data.user.followers.totalCount;
        return typeof n === 'number' ? n : null;
      }
    );
  },
  async dc() {
    const j = await (await get(`https://discord.com/api/v10/invites/${ACC.dc}?with_counts=true`)).json();
    return j.approximate_member_count || null;
  },
  async tg() {
    const h = await (await get(`https://t.me/${ACC.tg}`)).text();
    const m = h.match(/tgme_page_extra">\s*([\d\s\u00a0 ]+?)\s*(subscribers?|members?|підписник|учасник)/i) || h.match(/counter_value">([\d.,KM]+)<\/span>\s*<span class="counter_type">subscribers?/i);
    return m ? num(m[1]) : null;
  },
  async tt() {
    const h = await (await get(`https://www.tiktok.com/@${ACC.tt}`)).text();
    const m = h.match(/"followerCount":(\d+)/);
    return m ? Number(m[1]) : null;
  },
  async ig() {
    const pick = j => j && j.data && j.data.user && j.data.user.edge_followed_by ? j.data.user.edge_followed_by.count : null;
    return first(
      async () => pick(await (await get(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${ACC.ig}`, { headers: { 'x-ig-app-id': '936619743392459' } })).json()),
      async () => pick(await (await get(`https://i.instagram.com/api/v1/users/web_profile_info/?username=${ACC.ig}`, { headers: { 'x-ig-app-id': '936619743392459', 'User-Agent': 'Instagram 219.0.0.12.117 Android' } })).json()),
      () => sb(`https://socialblade.com/instagram/user/${ACC.ig}`, 'followers')
    );
  }
};

async function load() {
  if (!L.hasDB) return mem;
  try { const [v] = await L.within(3000, L.redis([['GET', 'fol']])); return v ? JSON.parse(v) : null; } catch (e) { return mem; }
}

async function refresh(prev) {
  const old = (prev && prev.d) || {};
  const keys = Object.keys(SRC);
  const res = await Promise.allSettled(keys.map(k => SRC[k]()));
  const d = {}, err = {};
  keys.forEach((k, i) => {
    const man = num(process.env['SUBS_' + k.toUpperCase()] || '');
    if (man) { d[k] = { n: man, t: Date.now(), manual: true }; return; }
    const r = res[i];
    if (r.status === 'fulfilled' && r.value) d[k] = { n: r.value, t: Date.now(), v: 3 };
    else { if (old[k] && old[k].v === 3) d[k] = old[k]; else if (FALLBACK[k]) d[k] = { n: FALLBACK[k], t: Date.now(), manual: true }; err[k] = r.status === 'rejected' ? String(r.reason && r.reason.message || r.reason).slice(0, 120) : 'немає даних'; }
  });
  const out = { t: Date.now(), d, err };
  mem = out;
  if (L.hasDB) { try { await L.within(3000, L.redis([['SET', 'fol', JSON.stringify(out)]])); } catch (e) {} }
  return out;
}

async function current(force) {
  const prev = await load();
  if (force === 'soft') force = !prev || Date.now() - prev.t > 10 * 60e3;
  if (prev && prev.d) for (const k of Object.keys(prev.d)) if (prev.d[k].v !== 3 && !prev.d[k].manual) delete prev.d[k];
  if (!force && prev && Date.now() - prev.t < DAY) return prev;
  try { return await L.within(9000, refresh(prev)); } catch (e) { return prev || { t: 0, d: {} }; }
}

module.exports = { current, refresh, load };
