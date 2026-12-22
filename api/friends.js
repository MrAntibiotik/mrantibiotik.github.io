// «Хто онлайн?» — стрімери, яких рекомендує канал. Статус ефіру з Twitch (публічний GraphQL) і YouTube (сторінка /live).
const LIST = [
  { p: 'tw', h: 'nevtop' },
  { p: 'yt', h: 'habwotnews28' },
  { p: 'yt', h: 'KUBIKTVUA' },
  { p: 'yt', h: 'mynameRomanov' },
  { p: 'yt', h: 'gravecua' },
  { p: 'yt', h: 'kylya_v_lob' },
  { p: 'yt', h: 'wot.enthusiast', tw: 'enthusiast_wot' }, // tw — той самий стример на Twitch
  { p: 'yt', h: 'DualisticWOT', tw: 'dualisticwot' }
];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
let mem = null;

async function get(url, opt = {}, ms = 8000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { ...opt, signal: c.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+cb', ...(opt.headers || {}) } });
    if (!r.ok) throw new Error(r.status);
    return r;
  } finally { clearTimeout(t); }
}
const dec = s => s == null ? null : s.replace(/\\u0026/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\\"/g, '"');
const meta = (h, p) => { const m = h.match(new RegExp(`<meta (?:property|name)="${p}" content="([^"]*)"`)); return m ? dec(m[1]) : null; };

async function twitch(x) {
  const q = `query{user(login:"${x.h}"){displayName profileImageURL(width:70) description stream{title viewersCount game{displayName}}}}`;
  const j = await (await get('https://gql.twitch.tv/gql', { method: 'POST', headers: { 'Client-Id': 'kimne78kx3ncx6brgo4mv6wki5h1ko', 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) })).json();
  const u = j.data && j.data.user; if (!u) throw new Error('no user');
  const s = u.stream;
  return { name: u.displayName, av: u.profileImageURL, desc: u.description || '', live: !!s, title: s ? s.title : null, game: s && s.game ? s.game.displayName : null, viewers: s ? s.viewersCount : null, url: `https://www.twitch.tv/${x.h}` };
}

async function youtube(x) {
  const [ch, lv] = await Promise.allSettled([get(`https://www.youtube.com/@${x.h}?hl=en`).then(r => r.text()), get(`https://www.youtube.com/@${x.h}/live?hl=en`).then(r => r.text())]);
  const h = ch.status === 'fulfilled' ? ch.value : '';
  const o = { name: meta(h, 'og:title') || x.h, av: meta(h, 'og:image'), desc: meta(h, 'og:description') || '', live: false, url: `https://www.youtube.com/@${x.h}` };
  const chId = (h.match(/"externalId":"(UC[\w-]{22})"/) || h.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/) || [])[1];
  if (chId) {
    // ефір шукаємо серед останніх відео каналу (RSS) — лише трансляції самого цього каналу, які йдуть зараз
    const rss = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${chId}`).then(r => r.text()).catch(() => '');
    const ids = [...rss.matchAll(/<yt:videoId>([\w-]{11})<\/yt:videoId>/g)].map(m => m[1]).slice(0, 3);
    const res = await Promise.allSettled(ids.map(async id => {
      const t = await get(`https://www.youtube.com/watch?v=${id}&hl=en`).then(r => r.text());
      const own = t.includes(`"channelId":"${chId}"`);
      const now = /"isLiveNow":true/.test(t) || (t.includes('"isLive":true') && /watching now/i.test(t));
      if (!own || !now) return null;
      const tt = t.match(/<meta name="title" content="([^"]+)"/) || t.match(/<meta property="og:title" content="([^"]+)"/) || t.match(/"videoDetails":\{[^]*?"title":"((?:[^"\\]|\\.)*)"/);
      const v = t.match(/"originalViewCount":"(\d+)"/) || t.match(/"concurrentViewers":"(\d+)"/) || t.match(/([\d,]+) watching now/);
      return { id, title: tt ? dec(tt[1]) : null, viewers: v ? Number(String(v[1]).replace(/,/g, '')) : null };
    }));
    const hit = res.map(x => x.status === 'fulfilled' ? x.value : null).find(Boolean);
    if (hit) Object.assign(o, { live: true, title: hit.title, viewers: hit.viewers, game: null, url: `https://www.youtube.com/watch?v=${hit.id}` });
  }
  return o;
}

// один стример на двох платформах: в ефірі, якщо йде хоч десь; посилання — туди, де ефір
async function both(x) {
  const [a, b] = await Promise.allSettled([youtube(x), twitch({ h: x.tw })]);
  const y = a.status === 'fulfilled' ? a.value : null, t = b.status === 'fulfilled' ? b.value : null;
  if (!y && !t) throw a.reason;
  const m = y && (y.live || !t || !t.live) ? y : t, on = [y, t].filter(v => v && v.live);
  const yu = `https://www.youtube.com/@${x.h}`, tu = `https://www.twitch.tv/${x.tw}`;
  return { ...m, name: (y && y.av && y.name) || (t && t.name) || x.h, av: (y && y.av) || (t && t.av), viewers: on.length ? on.reduce((s, v) => s + (v.viewers || 0), 0) : null,
    links: [['YouTube', y && y.live ? y.url : yu], ['Twitch', tu]] };
}

module.exports = async (req, res) => {
  if (!mem || Date.now() - mem.t > 90e3) {
    const old = mem ? mem.d : [];
    const r = await Promise.allSettled(LIST.map(x => x.tw ? both(x) : x.p === 'tw' ? twitch(x) : youtube(x)));
    const d = LIST.map((x, i) => r[i].status === 'fulfilled' ? { p: x.p, h: x.h, ...r[i].value } : (old.find(o => o.h === x.h) || { p: x.p, h: x.h, name: x.h, live: false, url: x.p === 'tw' ? `https://www.twitch.tv/${x.h}` : `https://www.youtube.com/@${x.h}`, err: String(r[i].reason && r[i].reason.message || r[i].reason).slice(0, 80) }));
    mem = { t: Date.now(), d };
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
  res.end(JSON.stringify(mem));
};
