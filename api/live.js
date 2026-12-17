// Чи йде зараз стрім. Перевіряється не частіше разу на хвилину (кеш Vercel).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
async function page(url, ms = 6000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+cb' } }); return r.ok ? await r.text() : ''; }
  finally { clearTimeout(t); }
}
const req_dbg = h => (h.match(/<title>[^<]{0,80}/) || [''])[0] + ' len' + h.length;
const YT_CH = 'UCwUh-jjOCO8iYfj8lG2Pz-w'; // канал @mr_antibiotik
let tok = null;
async function twitchApi() {
  const id = process.env.TWITCH_CLIENT_ID, sec = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !sec) return null;
  if (!tok || tok.exp < Date.now()) {
    const j = await (await fetch(`https://id.twitch.tv/oauth2/token?client_id=${id}&client_secret=${sec}&grant_type=client_credentials`, { method: 'POST' })).json();
    tok = { v: j.access_token, exp: Date.now() + (j.expires_in - 600) * 1000 };
  }
  const j = await (await fetch('https://api.twitch.tv/helix/streams?user_login=mr_antibiotik', { headers: { 'Client-Id': id, Authorization: 'Bearer ' + tok.v } })).json();
  const s = j.data && j.data[0];
  return s ? { live: true, title: s.title, game: s.game_name, viewers: s.viewer_count } : { live: false };
}
const CHECK = {
  async tw() {
    const a = await twitchApi().catch(() => null);
    if (a) return a;
    // публічний GraphQL Twitch (без ключів)
    const r = await fetch('https://gql.twitch.tv/gql', { method: 'POST', headers: { 'Client-Id': 'kimne78kx3ncx6brgo4mv6wki5h1ko', 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'query{user(login:"mr_antibiotik"){stream{title viewersCount game{displayName}}}}' }) });
    const s = ((await r.json()).data || {}).user;
    if (!s) throw new Error('twitch');
    return s.stream ? { live: true, title: s.stream.title, game: s.stream.game && s.stream.game.displayName, viewers: s.stream.viewersCount } : { live: false };
  },
  async yt() {
    // Останні відео каналу з RSS → для кожного питаємо плеєр YouTube, чи це ефір просто зараз і чи це наш канал.
    const rss = await page('https://www.youtube.com/feeds/videos.xml?channel_id=' + YT_CH);
    const ids = [...rss.matchAll(/<yt:videoId>([\w-]{11})<\/yt:videoId>/g)].map(m => m[1]).slice(0, 6);
    const dbgy = [];
    const chk = async id => {
      // сторінка перегляду відео: у ній є channelId і позначка «наживо зараз» (isLiveNow)
      const h = await page('https://www.youtube.com/watch?v=' + id + '&hl=en');
      const own = h.includes('"channelId":"' + YT_CH + '"');
      // у розмітці сторінки трансляції: isLiveBroadcast=True і ще немає дати завершення (endDate)
      const bc = /itemprop="isLiveBroadcast" content="True"/.test(h), ended = /itemprop="endDate"/.test(h);
      const now = /"isLiveNow":true/.test(h) || (bc && !ended);
      const mk = ['"isLive":true','BADGE_STYLE_TYPE_LIVE_NOW','liveStreamability','watching now','isLiveContent":true','"isUpcoming"','LOGIN_REQUIRED','actualStartTime','concurrentViewers','"isLiveDvrEnabled"','LIVE_STREAM_OFFLINE','playerMicroformatRenderer'].filter(k => h.includes(k)).join(',');
      dbgy.push(id + ':' + mk + ':' + now);
      return own && now ? id : null;
    };
    const res = await Promise.allSettled(ids.map(chk));
    const vid = res.map(x => x.status === 'fulfilled' ? x.value : null).find(Boolean);
    return vid ? { live: true, url: 'https://www.youtube.com/watch?v=' + vid } : { live: false, dbg: dbgy.join(' ') };
  },
  async tt() {
    const h = await page('https://www.tiktok.com/@mr_antibiotik_/live');
    return { live: /"status":2[,}]/.test(h) && /"liveRoom"|"roomId":"\d+/.test(h) };
  }
};
module.exports = async (req, res) => {
  const keys = Object.keys(CHECK);
  const r = await Promise.allSettled(keys.map(k => CHECK[k]()));
  const d = {};
  keys.forEach((k, i) => { d[k] = r[i].status === 'fulfilled' ? r[i].value : { live: false, error: true }; });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  res.end(JSON.stringify({ t: Date.now(), d, any: keys.some(k => d[k].live) }));
};
