// Довідник усіх танків гри (EU) + пороги Майстра й позначок. Готується раз на добу, зберігається в базі.
const L = require('./_lib');
const R = require('./_req');
const DAY = 24 * 3600e3;
let mem = null;

async function allVehicles() {
  const out = {};
  for (let page = 1; page <= 20; page++) {
    const q = new URLSearchParams({ application_id: L.WG_ID, fields: 'tank_id,short_name,name,tier,type,nation,is_premium,is_gift,tag,images.small_icon', limit: '100', page_no: String(page) });
    const r = await fetch('https://api.worldoftanks.eu/wot/encyclopedia/vehicles/?' + q);
    const j = await r.json();
    if (j.status !== 'ok') throw new Error((j.error && j.error.message) || 'WG');
    Object.assign(out, j.data);
    if (!j.meta || page >= (j.meta.page_total || 1)) break;
  }
  return out;
}
const TY = { heavyTank: 'HT', mediumTank: 'MT', lightTank: 'LT', 'AT-SPG': 'TD', SPG: 'SPG' };

async function build() {
  const [veh, req] = await Promise.all([allVehicles(), R.current(false)]);
  const rows = [];
  for (const id of Object.keys(veh)) {
    const v = veh[id]; if (!v) continue;
    const q = (req && req.d && req.d[id]) || {};
    const img = v.images && v.images.small_icon ? v.images.small_icon.replace(/^http:/, 'https:') : '';
    // [id, назва, повна назва, рівень, тип, нація, преміум, картинка, Майстер[4] | 0, позначки[4] | 0]
    rows.push([+id, v.short_name || v.name, v.name, v.tier, TY[v.type] || v.type, v.nation, v.is_premium ? 1 : 0, img, q.m || 0, q.e || 0]);
  }
  if (rows.length < 300) throw new Error('замало танків: ' + rows.length);
  return { t: Date.now(), rq: req ? req.t : 0, rows };
}
async function load() {
  if (!L.hasDB) return mem;
  try { const [v] = await L.within(4000, L.redis([['GET', 'tanks']])); return v ? JSON.parse(v) : mem; } catch (e) { return mem; }
}
async function current(force) {
  const prev = await load();
  if (!force && prev && Date.now() - prev.t < DAY) return prev;
  try {
    const out = await L.within(25000, build());
    mem = out;
    if (L.hasDB) { try { await L.within(4000, L.redis([['SET', 'tanks', JSON.stringify(out)]])); } catch (e) {} }
    return out;
  } catch (e) { return prev || { t: 0, rows: [], error: String(e.message || e) }; }
}
module.exports = { current };
