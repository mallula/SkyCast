// Live weather from Open-Meteo (https://open-meteo.com, open source, no key, CC BY 4.0).
const $ = i => document.getElementById(i), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = v => { v = clamp(v); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const API = { wx: 'https://api.open-meteo.com/v1/forecast', geo: 'https://geocoding-api.open-meteo.com/v1/search', air: 'https://air-quality-api.open-meteo.com/v1/air-quality', sea: 'https://marine-api.open-meteo.com/v1/marine', ele: 'https://api.open-meteo.com/v1/elevation', map: 'https://tiles.openfreemap.org/planet' };
const FRESH = 15 * 60e3;
const START = [
  { name: 'Tokyo', sub: 'Japan', lat: 35.6895, lon: 139.6917, cc: 'JP', pop: 8336599 }, { name: 'Manali', sub: 'Himachal Pradesh, India', lat: 32.2574, lon: 77.1748, cc: 'IN', pop: 8096 },
  { name: 'Kochi', sub: 'Kerala, India', lat: 9.9399, lon: 76.2602, cc: 'IN', pop: 633553 }, { name: 'Jaisalmer', sub: 'Rajasthan, India', lat: 26.9157, lon: 70.9083, cc: 'IN', pop: 65471 }];

let store = {}; try { store = JSON.parse(localStorage.tinyLive || '{}'); } catch { }
const PLACES = (store.places?.length ? store.places : START).map(p => ({ ...p, live: true, ...(store.v === 2 ? {} : { kind: null, at: 0 }) })); store.v = 2; // islands used to be picked by hand
const keyOf = p => p.me ? 'me' : p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
function save() {
  store.places = PLACES.map(({ name, sub, lat, lon, cc, pop, kind, f, at, me, area, past }) => ({ name, sub, lat, lon, cc, pop, kind, f, at, me, area, past }));
  try { localStorage.tinyLive = JSON.stringify(store); } catch { } tellWidget();
}
async function get(url, q, signal) {
  const c = new AbortController(), id = setTimeout(() => c.abort(), 15000); signal?.addEventListener('abort', () => c.abort());
  try { const r = await fetch(url + '?' + new URLSearchParams(q), { signal: c.signal }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(id); }
}
async function load(p) {
  if (p.busy) return; p.busy = true; p.err = null;
  const at = { latitude: p.lat.toFixed(4), longitude: p.lon.toFixed(4), timezone: 'auto', forecast_days: 7 };
  try {
    const [j, air, sea, old] = await Promise.all([
      get(API.wx, { ...at, current: 'temperature_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,rain,showers,snowfall', hourly: 'temperature_2m,relative_humidity_2m,rain,showers,snowfall,snow_depth,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m', daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,rain_sum,showers_sum,snowfall_sum' }),
      get(API.air, { ...at, hourly: 'dust', forecast_days: 5 }).catch(() => null), // dust is a bonus: carry on without it
      p.kind ? null : get(API.sea, { latitude: at.latitude, longitude: at.longitude, current: 'wave_height' }).catch(() => null),
      p.past && Date.now() - p.past.at < 432e5 ? null : get(API.wx, { latitude: at.latitude, longitude: at.longitude, timezone: 'auto', past_days: 45, forecast_days: 1, daily: 'precipitation_sum,et0_fao_evapotranspiration' }).catch(() => null)]); // the last weeks decide how green the ground is
    if (old?.daily?.et0_fao_evapotranspiration) { const r = old.daily.precipitation_sum, e = old.daily.et0_fao_evapotranspiration; let R = 0, E = 0; r.forEach((v, i) => { const k = Math.exp((i - r.length) / 20); if (v != null && e[i] != null) { R += v * k; E += e[i] * k; } }); if (E) p.past = { at: Date.now(), green: +sm((R / E - .08) / .7).toFixed(2) }; }
    const h = j.hourly, d = j.daily, n = a => { let l = 0; return (a || []).map(v => l = v ?? l); }, sum = (a, b) => a.map((v, i) => +(((v || 0) + (b[i] || 0)).toFixed(2))), hrs = s => +s.slice(11, 13) + s.slice(14, 16) / 60, c = j.current, rate = 3600 / (c.interval || 900);
    p.f = { off: j.utc_offset_seconds, d0: d.time[0], t: n(h.temperature_2m), r: sum(h.rain, h.showers), s: n(h.snowfall), dep: n(h.snow_depth).map(v => +(v * 100).toFixed(1)), co: n(h.weather_code), cl: n(h.cloud_cover), wi: n(h.wind_speed_10m), gu: n(h.wind_gusts_10m), di: n(h.wind_direction_10m), du: n(air?.hourly?.dust),
      up: d.sunrise.map(hrs), dn: d.sunset.map(hrs), len: d.daylight_duration, hi: d.temperature_2m_max, lo: d.temperature_2m_min, rs: sum(d.rain_sum, d.showers_sum), ss: n(d.snowfall_sum),
      cur: { h: hrs(c.time), t: c.temperature_2m, wi: c.wind_speed_10m, gu: c.wind_gusts_10m, cl: c.cloud_cover, r: ((c.rain || 0) + (c.showers || 0)) * rate, s: (c.snowfall || 0) * rate } };
    const hum = n(h.relative_humidity_2m).reduce((a, b) => a + b, 0) / h.time.length; p.f.hum = Math.round(hum);
    let w = 0; p.f.wet = p.f.r.map(v => +(w = clamp(w + v * .5 - .14)).toFixed(2));
    if (!p.kind) { // sky colours, and the stand-in island if the map cannot load
      p.kind = p.pop > 1.5e6 ? 'city' : sea?.current?.wave_height != null ? 'coast' : j.elevation > 1000 ? 'mount' : hum < 33 && Math.abs(p.lat) < 40 ? 'desert' : p.pop > 2e5 ? 'city' : 'country';
    }
    p.at = Date.now();
    if (PLACES.includes(p)) save();
  } catch (e) { p.err = navigator.onLine === false ? 'You are offline.' : 'Could not reach the weather service.'; }
  p.busy = false; p.changed = true;
}
const refresh = () => PLACES.forEach(p => { if (!p.f || Date.now() - p.at > FRESH) load(p); if (p.mapErr) { p.mapErr = null; p.mapBusy = null; } });

// ---------- the map around a place: OpenFreeMap tiles (OpenStreetMap data) and terrain heights ----------
let tileUrl = null;
async function kept(key, make) { // map data hardly changes, so it is kept on the device for 30 days
  let c = null; try { c = await caches.open('skycast-map'); const r = await c.match('https://map.local/' + key); if (r && Date.now() - r.headers.get('x-at') < 2592e6) return await r.arrayBuffer(); } catch { }
  const b = await make(); if (b.byteLength) try { await c?.put('https://map.local/' + key, new Response(b, { headers: { 'x-at': String(Date.now()) } })); } catch { } return b;
}
async function bytes(u) { const c = new AbortController(), id = setTimeout(() => c.abort(), 20000); try { const r = await fetch(u, { signal: c.signal }); if (r.status === 404 || r.status === 204) return new ArrayBuffer(0); if (!r.ok) throw Error('HTTP ' + r.status); return await r.arrayBuffer(); } finally { clearTimeout(id); } }
let queue = Promise.resolve(); const turnOf = () => queue = queue.then(async () => { do await new Promise(r => setTimeout(r, 24)); while (moving || performance.now() < quiet); }); // one tile is read at a time, never during a transition
async function getMap(p) {
  const n = 16384, X = (p.lon + 180) / 360 * n, s = p.lat * Math.PI / 180, Y = (1 - Math.asinh(Math.tan(s)) / Math.PI) / 2 * n, mpt = 40075016.686 * Math.cos(s) / n, k = 620 / mpt, want = [];
  for (let x = Math.floor(X - k); x <= Math.floor(X + k); x++) for (let y = Math.floor(Y - k); y <= Math.floor(Y + k); y++) want.push([x, y]);
  const url = async (x, y) => { tileUrl ??= get(API.map, {}).then(j => j.tiles[0]).catch(e => { tileUrl = null; throw e; }); return (await tileUrl).replace('{z}', 14).replace('{x}', ((x % n) + n) % n).replace('{y}', y); };
  const la = [], lo = [], mLat = 111320, mLon = 111320 * Math.cos(s), pt = (e, no) => { la.push((p.lat + no / mLat).toFixed(4)); lo.push((p.lon + e / mLon).toFixed(4)); };
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) pt((i - 3) * 250, (3 - j) * 250); for (const r of [2500, 6000, 12000]) for (let d = 0; d < 16; d++) pt(Math.sin(d * Math.PI / 8) * r, Math.cos(d * Math.PI / 8) * r);
  const [tiles, ele] = await Promise.all([Promise.all(want.map(async ([x, y]) => { const b = await kept(`t${x}_${y}`, async () => bytes(await url(x, y))); await turnOf(); return { x, y, layers: window.WORLDS.mvt(b) }; })),
    kept(`e${la[24]}_${lo[24]}`, () => bytes(API.ele + `?latitude=${la}&longitude=${lo}`)).then(b => JSON.parse(new TextDecoder().decode(b)).elevation.map(v => v || 0)).catch(() => Array(97).fill(0))]);
  return { tiles, X, Y, mpt, local: ele.slice(0, 49), ring: ele.slice(49), e0: ele[24] };
}

// ---------- reading the forecast at any hour (0 to 167, from local midnight of the first day) ----------
const nowH = p => p.f ? clamp((Date.now() / 1000 + p.f.off - Date.parse(p.f.d0 + 'T00:00:00Z') / 1000) / 3600, 0, 167) : (((Date.now() / 3600e3 + p.lon / 15) % 24) + 24) % 24;
const at = (a, H) => { if (!a?.length) return 0; const x = clamp(H, 0, a.length - 1.001), i = Math.floor(x); return mix(a[i], a[i + 1] ?? a[i], x - i); };
const near = (a, H) => a[clamp(Math.round(H), 0, a.length - 1)];
const amt = v => clamp((.1 + .45 * Math.sqrt(v)) * sm((v - .02) / .08)); // mm of rain or cm of snow per hour to a 0..1 strength
const dusty = v => sm((v - 180) / 900);
function wx(p, H) {
  const f = p.f, h = H % 24, d = Math.floor(H / 24);
  if (!f) { return { H, h, d, sh: h, rain: 0, snow: 0, dust: 0, fog: 0, storm: false, wind: 8, gust: 0, t: null, cloud: .2, depth: 0, wet: 0, dir: 240 }; }
  const k = Math.max(0, 1 - Math.abs(H - f.cur.h) / 1.2), m = (a, c) => mix(at(a, H), c ?? at(a, H), k), code = near(f.co, H);
  const i = Math.floor(clamp(H, 0, 166.99)), a = f.di[i], b = f.di[i + 1] ?? a, turn = ((b - a + 540) % 360) - 180, u = f.up[d], v = f.dn[d], len = f.len[d];
  // stretch the clock so the sun rises at 6 and sets at 18 on the inside, whatever the real times are
  const sh = len < 900 ? 0 : len > 85500 ? 12 : h < u ? 6 * h / u : h > v ? 18 + 6 * (h - v) / (24 - v) : 6 + 12 * (h - u) / (v - u);
  const rain = amt(m(f.r, f.cur.r)), snow = amt(m(f.s, f.cur.s)); // while it rains or snows the sky is covered
  return { H, h, d, sh, rain, snow, dust: dusty(at(f.du, H)), fog: code === 45 || code === 48 ? 1 : 0, storm: code >= 95, wind: m(f.wi, f.cur.wi), gust: m(f.gu, f.cur.gu), t: m(f.t, f.cur.t), cloud: Math.max(clamp(m(f.cl, f.cur.cl) / 100), sm(Math.max(rain, snow) / .1) * .92), depth: at(f.dep, H), wet: at(f.wet, H), dir: a + turn * (H - i) };
}
const light = h => { const e = Math.sin((h - 6) / 12 * Math.PI); return { e, day: sm((e + .14) / .42), dusk: Math.exp(-(((e - .06) / .24) ** 2)) }; };
const dayName = (p, d, s = 'long') => p.f && d === Math.floor(nowH(p) / 24) ? 'Today' : p.f ? new Date(Date.parse(p.f.d0 + 'T12:00:00Z') + d * 864e5).toLocaleDateString('en', { weekday: s, timeZone: 'UTC' }) : '';
const hr = h => { h = Math.round(h) % 24; return h === 0 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' AM' : ' PM'); };
const stamp = h => { const m = Math.floor(h * 60 + .01) % 1440, q = Math.floor(m / 60); return `${q % 12 || 12}:${String(m % 60).padStart(2, '0')} ${q < 12 ? 'AM' : 'PM'}`; };
const WET = [['snow', 'Snow', (p, H) => amt(at(p.f.s, H))], ['rain', 'Rain', (p, H) => amt(at(p.f.r, H))], ['dust', 'Dust', (p, H) => dusty(at(p.f.du, H))]];
function say(p, w) {
  if (!p.f) return p.err || 'Fetching the forecast.';
  const now = WET.find(k => w[k[0]] > .12), day = light(w.sh).e > 0;
  if (now) {
    let H = w.H, end = w.H + .5; for (; H < 167 && H < end + 2; H += .25) if (now[2](p, H) > .12) end = H + .25;
    const v = w[now[0]] > .6, a = now[0] === 'rain' ? (w.storm ? 'Thunderstorm' : v ? 'Heavy rain' : 'Rain') : now[0] === 'snow' ? (v ? 'Heavy snow' : 'Snow') : v ? 'Dust storm' : 'Blowing dust';
    return end > 165 ? `${a} all week.` : end - w.H > 20 ? `${a} on and off until ${dayName(p, Math.floor(end / 24))}.` : `${a} until about ${hr(end)}.`;
  }
  const a = w.fog ? 'Foggy' : w.cloud > .8 ? 'Overcast' : w.cloud > .4 ? 'Partly cloudy' : day ? 'Blue sky' : 'Clear night';
  for (let H = w.H; H < Math.min(167, w.H + 12); H += .25) for (const k of WET) if (k[2](p, H) > .12) return `${a}. ${k[1]} from about ${hr(H)}.`;
  return w.depth >= 1 ? `${a}, snow on the ground.` : `${a}. Dry for the next 12 hours.`;
}
function sayDay(p, d) {
  if (!p.f) return say(p); const n = dayName(p, d), s = p.f.ss[d], r = p.f.rs[d], g = Math.round(at(p.f.dep, d * 24 + 13));
  return `${n}. ` + (s >= .3 ? `${Math.round(s) || '<1'} cm of fresh snow.` : r >= .5 ? `${Math.round(r)} mm of rain.` : g >= 1 ? `Dry, ${g} cm of snow on the ground.` : 'Dry.');
}
const force = v => v < 6 ? 'Barely moving' : v < 20 ? 'Light breeze' : v < 39 ? 'Fresh wind' : v < 62 ? 'Strong wind' : 'Gale';

// ---------- sky ----------
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), m3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), css = c => `rgb(${c.map(Math.round)})`;
const PAL = {
  city: { n: ['#100f3a', '#4b2a78'], d: ['#4fa9ee', '#d2ecf8'], s: ['#5b4aa8', '#ff9a86'] }, mount: { n: ['#0d1740', '#33508c'], d: ['#4d9fe6', '#d9eefb'], s: ['#4f5fae', '#ffb08a'] },
  coast: { n: ['#07243c', '#17617a'], d: ['#35aee0', '#cdf1ea'], s: ['#2f6b9c', '#ffb36b'] }, desert: { n: ['#17123c', '#6d3a62'], d: ['#48a4e2', '#fbe6bd'], s: ['#a2527c', '#ffa552'] }, country: { n: ['#0c1f3f', '#2f5a6e'], d: ['#4aaaf0', '#e2f3d9'], s: ['#5a5ea8', '#ffb27a'] } };
for (const p in PAL) for (const k in PAL[p]) PAL[p][k] = PAL[p][k].map(hex);
function sky(p, w) {
  const P = PAL[p.kind || 'country'], gr = Math.max(Math.max(0, w.cloud - .3) * .95, w.fog * .85);
  const l = light(w.sh); return [0, 1].map(i => {
    let c = m3(P.n[i], P.d[i], l.day); c = m3(c, P.s[i], l.dusk * .9 * (1 - w.cloud * .55));
    c = m3(c, m3([[20, 25, 52], [48, 50, 92]][i], [[126, 146, 168], [206, 215, 222]][i], l.day), gr);
    return m3(c, m3([60, 38, 40], [226, 170, 104], l.day), w.dust * .75);
  });
}
const lum = c => { const f = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };


const horizon = (p, w) => { const l = light(w.sh), b = m3(sky(p, w)[1], [255, 233, 206], (night ? 0 : .62) * l.day * (1 - w.cloud * .75) * (1 - w.dust)); return shade([b, b])[1]; };
// ---------- light and dark ----------
// The choice is phone, light or dark. Dark also deepens daytime skies, so nothing glares; the islands keep their real light.
const media = matchMedia('(prefers-color-scheme:dark)'); let night = false;
const phoneDark = () => window.AndroidBars?.dark ? AndroidBars.dark() : media.matches;
const shade = s => night ? s.map((c, i) => m3(c, [9, 14, 34], i ? .7 : .46)) : s;
function applyTheme() {
  const t = store.theme || 'phone'; night = t === 'dark' || (t === 'phone' && phoneDark()); document.documentElement.dataset.theme = night ? 'dark' : 'light'; document.documentElement.style.colorScheme = night ? 'dark' : 'light';
  document.querySelectorAll('#look button').forEach(b => b.setAttribute('aria-checked', b.dataset.t === t)); skyKey = cardKey = ''; dark = null;
}
window.skyTheme = applyTheme; media.addEventListener?.('change', applyTheme);
const look = open => { $('look').hidden = !open; $('mode').setAttribute('aria-expanded', open); };

// ---------- state and screens ----------
let view = 'places', cur = PLACES[0], mode = 'day', playing = 0, glide = null, F = !!store.f, dark = null, spin = 0, drag = null, playEnd = 24, vel = 0, zoom = 1, clock = 0, T0 = 0;
PLACES.forEach(p => { p.H = nowH(p); });
const deg = t => t == null ? '–' : String(Math.round(F ? t * 1.8 + 32 : t) || 0).replace('-', '\u2013'), spd = v => Math.round(F ? v / 1.609 : v), su = () => F ? 'mph' : 'km/h';
const ICON = ['<svg viewBox="0 0 20 20" fill="currentColor"><path d="M5 3l12 7-12 7z"/></svg>', '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 3h4v14H4zM12 3h4v14h-4z"/></svg>'];
function setPlay(v) { playing = v; $('play').innerHTML = ICON[v] + (v ? 'Pause' : mode === 'week' ? 'Play week' : 'Play day'); }
const rib = document.querySelector('#rib canvas'); let ribKey = '';
function drawRib(w) {
  const W = rib.clientWidth, H = 90; if (!W) return; const k = [keyOf(cur), cur.at, cur.kind, w.d, mode, W, F].join(); if (k === ribKey) return; ribKey = k;
  const r = Math.min(3, devicePixelRatio || 1), c = rib.getContext('2d'); rib.width = W * r; rib.height = H * r; c.scale(r, r);
  for (let x = 0; x < W; x++) { const s = sky(cur, wx(cur, w.d * 24 + x / W * 23.99)), g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, css(s[0])); g.addColorStop(1, css(s[1])); c.fillStyle = g; c.fillRect(x, 0, 1.5, H); }
  if (!cur.f) return; const n = 48, bw = W / n;
  for (let i = 0; i < n; i++) { const q = wx(cur, w.d * 24 + (i + .5) / 2), v = mode === 'wind' ? clamp(q.wind / 80, .04) : Math.max(q.rain, q.snow, q.dust) * .85; if (v < .08 && mode !== 'wind') continue; const h = Math.max(4, v * (mode === 'wind' ? H - 14 : 34)); c.fillStyle = q.dust > .12 && mode !== 'wind' ? '#8a4f1d' : lum(sky(cur, q)[1]) > .3 ? '#14203a' : '#fff'; c.beginPath(); c.roundRect(i * bw + bw * .22, H - 7 - h, bw * .56, h, bw * .28); c.fill(); }
  if (mode === 'wind') return; const T = []; for (let x = 0; x <= 96; x++) T.push(at(cur.f.t, Math.min(167, w.d * 24 + x / 4))); const lo = Math.min(...T), hi = Math.max(...T), X = i => i / 96 * W, Yt = v => 57 - (v - lo) / Math.max(4, hi - lo) * 29;
  c.lineWidth = 3; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#fff'; c.shadowColor = 'rgba(8,18,50,.6)'; c.shadowBlur = 5 * r; c.beginPath(); T.forEach((v, i) => i ? c.lineTo(X(i), Yt(v)) : c.moveTo(X(i), Yt(v))); c.stroke();
  c.fillStyle = '#fff'; c.font = '700 14px Gabarito,sans-serif'; c.textAlign = 'center'; [[hi, -10], [lo, amt(at(cur.f.r, w.d * 24 + T.indexOf(lo) / 4)) + amt(at(cur.f.s, w.d * 24 + T.indexOf(lo) / 4)) > .08 ? -10 : 19]].forEach(([v, dy]) => { const i = T.indexOf(v), x = clamp(X(i), 18, W - 18); c.beginPath(); c.arc(X(i), Yt(v), 4, 0, 6.3); c.fill(); c.fillText(deg(v) + '°', x, Yt(v) + dy); }); c.shadowBlur = 0;
}
function buildWeek() {
  const f = cur.f; if (!f) { $('week').innerHTML = ''; return; }
  const lo = Math.min(...f.lo), hi = Math.max(...f.hi), s = hi - lo || 1;
  $('week').innerHTML = f.hi.map((h, d) => { const n = f.ss[d] >= .3 ? (Math.round(f.ss[d]) || '<1') + ' cm' : Math.round(f.rs[d]) + ' mm'; return `<button data-d="${d}" aria-label="${dayName(cur, d)}, high ${deg(h)}, low ${deg(f.lo[d])}, ${n.replace('<', 'under ')}"><span>${dayName(cur, d, 'short')}</span><b>${deg(h)}°</b><i><u style="top:${(hi - h) / s * 100}%;bottom:${(f.lo[d] - lo) / s * 100}%"></u></i><em>${n.replace('<', '&lt;')}</em></button>`; }).join('');
}
const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
let bigKey = '';
function big(n, u) { const k = n + u; if (k === bigKey) return; bigKey = k; const s = document.createElement('small'); s.textContent = u; $('temp').replaceChildren(n, ...(u ? [s] : [])); }
const WAY = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
function ui(w) {
  if (cur.changed) { cur.changed = false; ribKey = bigKey = ''; if (mode === 'week') buildWeek(); }
  set($('name'), cur.name);
  if (mode === 'wind' && cur.f) { big(String(spd(w.wind)), su()); set($('say'), `${force(w.wind)} from the ${WAY[Math.round(((w.dir % 360) + 360) % 360 / 45) % 8]}. Gusts ${spd(w.gust)}.`); $('needle').setAttribute('transform', `rotate(${w.dir + 180} 46 46)`); }
  else { big(cur.f ? deg(w.t) + '°' : '–', ''); set($('say'), mode === 'week' ? sayDay(cur, w.d) : say(cur, w)); }
  set($('map'), cur.mapErr ? 'Map unavailable, showing a stand-in' : cur.across && worlds[wKey(cur)] ? `${cur.across} m across, ${cur.filled ? 'houses estimated, ' : ''}map © OpenStreetMap` : 'Mapping this area');
  $('retry').hidden = !(cur.err && !cur.f);
  const old = Date.now() - cur.at, c = $('clock'); if (!c.firstChild) c.append('', document.createElement('span'));
  c.firstChild.data = stamp(w.h); set(c.lastChild, !cur.f ? 'Local time' : !cur.live ? dayName(cur, w.d) : old > 36e5 ? `Saved ${Math.round(old / 36e5)} h ago` : 'Live now');
  $('now').hidden = cur.live || !cur.f; $('play').hidden = !cur.f;
  if (document.activeElement !== $('time') || playing || glide || cur.live) $('time').value = Math.round(w.h * 60); $('time').setAttribute('aria-valuetext', stamp(w.h) + ', ' + $('say').textContent); $('knob').style.left = w.h / 24 * 100 + '%';
  if (mode === 'week') for (const b of $('week').children) b.setAttribute('aria-pressed', +b.dataset.d === w.d); else drawRib(w);
}
function setMode(m) {
  mode = m; document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('week').hidden = m !== 'week'; $('rib').hidden = m === 'week'; $('dial').toggleAttribute('hidden', m !== 'wind'); $('temp').setAttribute('aria-label', (m === 'wind' ? 'Wind speed' : 'Temperature') + ', tap to switch units'); if (m === 'week') buildWeek(); bigKey = ribKey = ''; setPlay(0);
}
// Opening a place: the live scene grows out of its card while the island flies to the middle and the city rises. Going back
// folds the same scene into the card. Heavy work waits while `moving` is set or until `quiet` has passed.
const EASE = 'cubic-bezier(.3,.75,.2,1)'; let moving = false, quiet = 0; const hush = ms => { quiet = Math.max(quiet, performance.now() + ms); };
const hole = r => `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 28px)`, FULL = 'inset(0px 0px 0px 0px round 0px)';
let soak = 0, soakOf = ''; // 0 when dry, 1 when it rains or snows: the island then steps back a little, to leave open air under the clouds
const mainBox = () => { const r = $('stage').getBoundingClientRect(), w = Math.min(innerWidth, r.width + 80), l = Math.max(0, r.left - 40); return { left: l + w * .05 * soak, width: w * (1 - .1 * soak), top: r.top + w * .03 * soak, height: r.height, tall: 13.2, main: true }; };
const cardBox = (w, h) => { const W = Math.min(h * 1.16 * 1.05, w * .56); return { left: w - W - 6, width: W, top: h * .07, height: h, tall: 11.6 }; };
function perch(r) { // the move that puts the big island exactly over the small one in its card
  const m = mainBox(), c = cardBox(r.width, r.height), size = b => Math.min(b.width / 11.7, b.height / b.tall), k = size(c) / size(m) / zoom;
  return `translate(${r.left + c.left + c.width / 2 - k * (m.left + m.width / 2)}px,${r.top + c.top + c.height / 2 - k * (m.top + m.height / 2)}px) scale(${k})`;
}
function arrive(late) { openAt = clock; if (calm) return; const w = $('world'); w.classList.remove('enter', 'late'); void w.offsetWidth; w.classList.toggle('late', !!late); w.classList.add('enter'); clearTimeout(arrive.t); arrive.t = setTimeout(() => w.classList.remove('enter', 'late'), 1900); }
function settle(list) { list.forEach(a => a.cancel()); moving = false; bars(); }
function enter(p, card) {
  if (moving) return; if (calm || !card) { show('world', p); return; } moving = true;
  const r = card.getBoundingClientRect(), fly = card.classList.contains('card'); show('world', p); $('places').hidden = false; arrive(); paint();
  const run = [$('scene').animate([{ clipPath: hole(r), opacity: fly ? 0 : 1 }, { opacity: 1, offset: .22 }, { clipPath: FULL, opacity: 1 }], { duration: 440, easing: EASE, fill: 'both' })];
  if (fly) run.push($('gl').animate([{ transform: perch(r) }, { transform: 'none' }], { duration: 560, easing: EASE, fill: 'both' }));
  setTimeout(() => bars('world'), 130); run[0].onfinish = () => { $('places').hidden = view !== 'places'; }; run[run.length - 1].finished.then(() => settle(run), () => { moving = false; });
}
function leave() {
  if (moving) return; if (calm) { show('places'); return; } moving = true; const p = cur; $('places').hidden = false; $('world').classList.remove('enter', 'late'); cards(false);
  const c = [...$('cards').children].find(d => d.dataset.k === keyOf(p)), r = c?.getBoundingClientRect(), seen = r && r.bottom > 40 && r.top < innerHeight - 40;
  if (seen && ready) drawCard(p, c); paint(); // the card already holds the same city when the scene lands on it
  $('cards').classList.add('enter'); c?.classList.add('home'); setTimeout(() => { $('cards').classList.remove('enter'); c?.classList.remove('home'); }, 800);
  const T = { duration: 440, easing: EASE, fill: 'both' }, run = [$('scene').animate([{ clipPath: FULL, opacity: 1 }, { opacity: 1, offset: .93 }, { clipPath: seen ? hole(r) : 'inset(45% 12% 45% 12% round 28px)', opacity: 0 }], T), ...['world', 'orb', 'stars', 'rays', 'rim'].map(i => $(i).animate({ opacity: 0 }, { duration: 150, fill: 'both' }))];
  if (seen) run.push($('gl').animate([{ transform: 'none' }, { transform: perch(r) }], T));
  setTimeout(() => bars('places'), 110); run[0].finished.then(() => { show('places'); settle(run); hush(120); }, () => { moving = false; });
}
function show(v, p) {
  view = v; glide = null; if (p) { cur = p; cur.live = true; cur.H = nowH(cur); cur.changed = true; spin = vel = 0; zoom = 1; }
  $('world').hidden = v !== 'world'; $('places').hidden = v !== 'places'; ['sky', 'stars', 'orb', 'rays', 'rim', 'glow'].forEach(i => { $(i).hidden = v !== 'world'; });
  if (v === 'world') { setMode(p ? 'day' : mode); store.last = keyOf(cur); save(); } else { setPlay(0); cards(false); }
}
let cardKey = ''; const mapped = p => !ready || !!worlds[wKey(p)] || !!p.mapErr || !p.f;
function cards(force = true) { // place names come from a web service, so they are set as text, never markup
  const k = PLACES.map(p => [keyOf(p), p.name, p.at, p.err, p.kind, Math.floor(nowH(p) * 60)]).join() + F + night; if (!force && k === cardKey) return false; cardKey = k;
  $('cards').replaceChildren(...PLACES.map(p => {
    const w = wx(p, nowH(p)), s = shade(sky(p, w)), d = document.createElement('div'), b = document.createElement('button'), x = document.createElement('button');
    d.className = 'card' + (!night && (lum(s[0]) + lum(s[1])) / 2 > .3 ? '' : ' dk'); d.style.background = `linear-gradient(100deg,${css(s[0])},${css(s[1])})`; d.dataset.k = keyOf(p);
    [['b', p.name], ['span', say(p, w)], ['strong', deg(w.t) + (p.f ? '°' : '')], ['small', (p.me ? 'Your location, ' : '') + stamp(w.h)]].forEach(([t, v]) => { const e = document.createElement(t); e.textContent = v; b.append(e); });
    b.className = 'open'; b.onclick = () => enter(p, d);
    x.className = 'del'; x.setAttribute('aria-label', 'Remove ' + p.name); x.innerHTML = '<svg viewBox="0 0 20 20" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>'; x.onclick = () => remove(p);
    const t = document.createElement('i'); t.className = 'wait'; t.textContent = 'Building the city'; t.hidden = mapped(p);
    p.cv ??= document.createElement('canvas'); d.append(p.cv, t, b); if (!p.me) d.append(x); return d;
  }));
  const last = Math.max(0, ...PLACES.map(p => p.at || 0)); $('upd').textContent = last ? `Updated ${new Date(last).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}` : PLACES.some(p => p.err) ? 'Not connected' : 'Connecting';
  $('none').hidden = PLACES.length > 0; $('fail').hidden = !PLACES.some(p => p.err); return true;
}
let gone = null, goneT;
function remove(p) { gone = [p, PLACES.indexOf(p)]; PLACES.splice(gone[1], 1); save(); cards(); note(`${p.name} removed.`, 'Undo', () => { PLACES.splice(gone[1], 0, gone[0]); save(); cards(); }); }
function note(t, act, fn) { clearTimeout(goneT); $('toast').hidden = false; $('toastT').textContent = t; $('toastB').hidden = !act; $('toastB').textContent = act || ''; $('toastB').onclick = () => { $('toast').hidden = true; fn?.(); }; goneT = setTimeout(() => { $('toast').hidden = true; }, 6000); }

// ---------- choosing a location ----------
function add(p) {
  const old = PLACES.find(q => keyOf(q) === keyOf(p)); if (!old) { PLACES.splice(PLACES[0]?.me ? 1 : 0, 0, p); if (PLACES.length > 12) PLACES.pop(); load(p); }
  $('q').value = ''; results(null); $('q').blur(); enter(old || p, $('form'));
}
let hits = null, ac, qT;
function results(list, msg) {
  hits = list || (msg ? [] : null); $('hits').hidden = !hits; $('main').hidden = !!hits; $('clear').hidden = !$('q').value; if (!hits) return;
  $('hits').replaceChildren(...hits.map(r => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = r.name; s.textContent = [r.admin1, r.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', '); b.append(n, s); b.onclick = () => add({ name: r.name, sub: s.textContent, lat: r.latitude, lon: r.longitude, cc: r.country_code, pop: r.population || 0 }); return b; }));
  if (msg) { const m = document.createElement('p'); m.textContent = msg; $('hits').append(m); }
}
async function find() {
  const q = $('q').value.trim(); ac?.abort(); if (q.length < 2) return results(null); const me = ac = new AbortController();
  try { const j = await get(API.geo, { name: q, count: 8, language: 'en', format: 'json' }, me.signal); if (me === ac && !me.signal.aborted) results(j.results || [], j.results ? '' : `No place called “${q}”. Check the spelling, or try the nearest city.`); }
  catch { if (!me.signal.aborted) results([], 'Search could not connect. Check your internet and try again.'); }
}
$('q').oninput = () => { clearTimeout(qT); $('clear').hidden = !$('q').value; qT = setTimeout(find, 280); };
$('form').onsubmit = e => { e.preventDefault(); if (hits?.length) $('hits').firstChild.click(); else { clearTimeout(qT); find(); } };
$('clear').onclick = () => { $('q').value = ''; ac?.abort(); results(null); $('q').focus(); };
// Current location: always the first place, found again each time the app opens.
const km = (a, b, c, d) => Math.hypot(a - c, (b - d) * Math.cos(a * Math.PI / 180)) * 111;
let named = null; window.skyPlace = (name, sub, cc, town) => named?.({ name, sub, cc, town });
async function here(lat, lon) {
  let p = PLACES.find(p => p.me); const moved = !p || km(lat, lon, p.lat, p.lon) > 3;
  if (!p) { p = { me: true, live: true }; PLACES.unshift(p); if (PLACES.length > 12) PLACES.pop(); }
  if (!moved && km(lat, lon, p.lat, p.lon) > .15) { p.lat = lat; p.lon = lon; p.across = 0; p.area = 0; save(); }
  if (!moved && p.area) { if (!p.f || Date.now() - p.at > FRESH) load(p); return p; }
  if (moved) Object.assign(p, { lat, lon, name: 'My location', sub: '', cc: '', pop: 0, kind: null, f: null, at: 0, H: null, area: 0 }); p.H ??= nowH(p); p.changed = true;
  (async () => { // neighbourhood name from the phone, then the town's population from the open place list, which helps pick the island
    const tag = p.tag = {}, n = await new Promise(r => { if (!window.AndroidBars?.place) return r(null); named = r; setTimeout(r, 5000, null); AndroidBars.place(lat, lon); });
    if (p.tag !== tag) return;
    if (n?.name) { const { town, ...as } = n; Object.assign(p, as, { area: 1 }); if (moved || !p.kind) try { const j = await get(API.geo, { name: town || n.name, count: 10, language: 'en', format: 'json' }); p.pop = Math.max(0, ...(j.results || []).filter(r => km(lat, lon, r.latitude, r.longitude) < 40).map(r => r.population || 0)); } catch { } }
    if (p.tag !== tag) return; p.changed = true; cardKey = ''; if (moved || !p.f) { p.busy = false; load(p); } else { save(); if (Date.now() - p.at > FRESH) load(p); }
  })();
  return p;
}
function locate(asked) {
  const fail = e => { if (e?.code === 1) { if (asked || !store.denied) note('Location is turned off for this app. Allow it in settings, or search for your city.'); store.denied = true; save(); } else note('Could not find your location. Check that location is on, or search for your city.'); };
  if (!navigator.geolocation || !isSecureContext) { if (asked) note('Location needs an https address. Search for your city instead.'); return; }
  const start = view, ok = async g => { $('toast').hidden = true; store.denied = false; const p = await here(+g.coords.latitude.toFixed(4), +g.coords.longitude.toFixed(4)); if (asked || (start === 'places' && view === 'places' && !$('q').value && $('menu').hidden)) show('world', p); else save(); };
  if (asked || (!PLACES.some(p => p.me) && !store.denied)) note('Finding your location');
  navigator.geolocation.getCurrentPosition(ok, e => e.code === 1 ? fail(e) : navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 20000, maximumAge: 36e5 }), { timeout: 10000, maximumAge: 6e5 });
}
$('me').onclick = () => locate(true);
// ---------- 3D ----------
let ren, scene, camera, hemi, sun, ready = false; const worlds = {}, { U } = window.WORLDS || {};
function init3d() {
  ren = new THREE.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true, powerPreference: 'high-performance' }); ren.setClearColor(0, 0); ren.setScissorTest(false); ren.autoClear = false; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); scene.fog = new THREE.Fog('#fff', 1, 999); camera = new THREE.PerspectiveCamera(26, 1, 1, 200); hemi = new THREE.HemisphereLight('#fff', '#887', 1); sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 8, bottom: -8, near: 1, far: 45 }); sun.shadow.bias = -.0007; sun.shadow.normalBias = .02; scene.add(hemi, sun, sun.target);
  size(); addEventListener('resize', size);
}
const wKey = p => 'real' + p.lat.toFixed(4) + ',' + p.lon.toFixed(4);
let openAt = -9;
// Clouds keep their size. Where a tall tower reaches one, the part over the building is see-through.
// In a card they stay left of the remove button. Every cloud has a patch of open sky to itself, above the roofs and clear of the words, and wanders only inside it. So clouds
// never touch each other, sit on the houses or get cut off by the edge of the screen.
function roofs(W) { // how high most buildings near the rim stand
  if (W.roof != null) return W.roof; const y = [];
  W.g.traverse(o => { const a = o.isMesh && !W.clouds.includes(o) && o.geometry.attributes.position; if (!a || a.count < 4000) return; for (let i = 0; i < a.count; i += 11) { const r = Math.hypot(a.getX(i), a.getZ(i)); if (r > 3.6 && r < 6 && a.getY(i) > .15) y.push(a.getY(i)); } });
  y.sort((a, b) => a - b); return W.roof = y.length ? Math.min(2.4, y[Math.floor(y.length * .93)]) : .8;
}
const words = () => { const g = document.createRange(); g.selectNodeContents($('say')); return g.getBoundingClientRect(); };
function patches(W, box, need, ppu, wet) { // [centre x, centre y, half width, room to wander], most important first
  const el = W.real ? .56 : .47, D = need / (2 * Math.tan(camera.fov * Math.PI / 360)), h = roofs(W) - 1.3, rim = 5.4;
  const line = box.top + box.height / 2 - (rim * Math.sin(el) + h * Math.cos(el)) / (D + rim * Math.cos(el) - h * Math.sin(el)) * D * ppu, tall = .8; // a cloud is about .8 as high as it is half wide
  if (wet) { // one unbroken bank over the whole island: six clouds along the skyline, five more behind and above them
    const mid = box.left + box.width / 2, half = Math.min(5.5 * ppu, box.width / 2 - 2), R = half * 2 / 6 * .74, step = (half * 2 - R * 1.7) / 5, say = box.main ? words().bottom + 8 : 4, air = 1.9 * ppu, flat = Math.min(1, Math.max(.6, (line - air - say) / (R * 1.5))), y = Math.max(say + R * 1.05 * flat, line - air - R * .42 * flat), back = y - R * .5 * flat; // `air` is the gap above the roofs; with little room the bank gets flatter, not lower
    return [...Array(11)].map((_, i) => { const n = [5, 0, 3, 4, 1, 2][i]; return i < 6 ? [mid + step * (n - 2.5), y + (n % 2 ? -.07 : .05) * R * flat, R * (n % 2 ? 1.06 : .96), R * .1, flat] /* each cloud goes to the nearest place, never across the words */ : [mid + step * (i - 8), back - (i % 2) * R * .06 * flat, R * .92, R * .1, flat]; });
  }
  if (!box.main) { const l = box.left + 8, r = box.left + box.width - 42, n = 3, k = (r - l) / n, R = Math.min(k * .4, 1.15 * ppu); return [1, 2, 0].map(i => [l + k * (i + .5), Math.max(R * .8 + 5, Math.min(line - R * .45, 12 + R * .8 + (i % 2) * R * .7)), R, k / 2 - R - 1]); }
  const q = $('say').getBoundingClientRect(), tx = Math.max(150, words().right) + 16, ty = q.bottom + 12, top = (mode === 'wind' ? $('dial').getBoundingClientRect().bottom : $('back').getBoundingClientRect().top) + 8, end = innerWidth - 12, low = line - 12;
  const wide = end - tx, high = low - top, rows = high > 225 ? 3 : high > 130 ? 2 : high > 45 ? 1 : 0, row = high / Math.max(1, rows), big = Math.min(wide * .4, row / tall * .42, 58);
  const column = [...Array(rows)].map((_, i) => { const R = big * [1, .8, .92][i]; return [(tx + end) / 2, top + row * (i + .5), R, wide / 2 - R]; });
  const R = Math.min((low - ty) / tall * .5, 50), left = R > 17 ? [14 + R + 6, low - R * tall * .5, R, 6] : null, a = left && left[0] + R + 26, r = left && Math.min(R * .7, (tx - 12 - a) / 2), small = r > 15 ? [a + r, low - R * tall * .75, r, 3] : null;
  return [column[0], left, column[2], column[1], small].filter(Boolean);
}
function pour(W, who, box, ppu) { // tells the rain, the snow and the lightning where the bank of cloud is
  const P = camera.projectionMatrix.elements, V = camera.matrixWorldInverse.elements, sw = innerWidth, sh = innerHeight, uy = V[5], uz = V[6], y0 = V[13] + .12 * uy, z0 = V[14] + .12 * uz, row = W.clouds.slice(0, 6).map(c => c.userData[who]).filter(o => o.now > .01), most = Math.max(0, ...row.map(o => o.now)), o = row[0]; if (!o) { W.rain.visible = W.snow.visible = false; return; }
  const y = row.reduce((a, o) => a + o.y + o.R * .05, 0) / row.length, Y = 1 - y / sh * 2, b = P[9] + Y, h = Math.max(.5, -(P[5] * y0 + b * z0) / (P[5] * uy + b * uz)), X = (box.left + box.width / 2) / sw * 2 - 1, wide = Math.min(5.5 * ppu, box.width / 2) / sw * 2 * .97;
  const f = W[who + 'Fall'] ??= { rain: 0, snow: 0 }; f.rain = (f.rain + o.dt * 7.7 / h) % 1000; f.snow = (f.snow + o.dt * .75 / h) % 1000;
  for (const k of ['rain', 'snow']) { const u = W[k].material.uniforms; u.amt.value *= most; u.deck.value.set(Y, X, wide); u.ph.value = f[k]; }
  W.bolts?.forEach((m, i) => { const c = row[[1, 4, 2][i]] || o, r = -(z0 + h * uz) * (c.x / sw * 2 - 1 + P[8]) / P[0]; m.position.set(V[0] * r, 0, V[8] * r); m.scale.set(1, h / 7, 1); });
}
function clouds(W, w, t, box, need, age, az) {
  if (w.still) { W.clouds.forEach(c => { c.visible = false; }); return; } // the widget draws its own
  camera.updateMatrixWorld(); const sw = innerWidth, sh = innerHeight, ppu = sh / need, v = new THREE.Vector3(), who = box.main ? 'm' : 'c';
  // drift is added up step by step, so a change of wind changes the speed and never makes a cloud jump
  W.drift = (W.drift || 0) + Math.min(.1, Math.max(0, t - (W.driftAt ?? t))) * (.05 + Math.min(1, w.wind / 60) * .16); W.driftAt = t;
  const dist = need / (2 * Math.tan(camera.fov * Math.PI / 360)) / (box.main ? zoom : 1), F = dist - 8, dir = camera.getWorldDirection(new THREE.Vector3()), wet = Math.max(w.rain, w.snow) > .03, at = patches(W, box, need, ppu, wet), cover = w.cloud;
  W.clouds.forEach((c, i) => {
    const u = c.userData, o = u[who] ??= { a: 0 }, s = at[i], gap = t - (o.t ?? t), ease = o.x == null || gap > .5 ? 1 : .06; o.dt = Math.min(.25, Math.max(0, gap)); o.t = t;
    if (s) { const x = s[0] + s[3] * Math.sin(W.drift + i * 2.4); o.x = mix(o.x ?? x, x, ease); o.y = mix(o.y ?? s[1], s[1], ease); o.R = mix(o.R ?? s[2], s[2], ease); o.flat = mix(o.flat ?? s[4] ?? 1, s[4] ?? 1, ease); }
    const want = s ? 1 : 0; o.a = ease === 1 || Math.abs(o.a - want) < .004 ? want : mix(o.a, want, .07); // eased, never a pop
    const a = o.now = o.a * sm((cover * 1.15 - u.th + .1) / .22) * (box.main ? sm((age - .9) / .9) : 1); c.visible = a > .015; if (!c.visible) return; const size = o.R / 1.3 / ppu;
    v.set(o.x / sw * 2 - 1, 1 - o.y / sh * 2, .5).unproject(camera).sub(camera.position).normalize(); c.position.copy(camera.position).addScaledVector(v, F / v.dot(dir)); c.scale.setScalar(size * F / dist / (box.main ? zoom : 1)); c.scale.y *= o.flat; c.rotation.y = az + Math.sin(u.a) * .3; c.material.opacity = a; c.solid.visible = a < .99; c.veil.material.opacity = a * .34; c.veil.material.color.copy(c.material.color); c.veil.material.emissive.copy(c.material.emissive); c.veil.material.emissiveIntensity = c.material.emissiveIntensity;
  });
  if (w.rain > .01 || w.snow > .01) pour(W, who, box, ppu);
}
function put(id, w) { worlds[id] = w; w.id = id; w.born = w.seen = clock; w.g.visible = false; scene.add(w.g); const k = Object.keys(worlds).filter(k => k.startsWith('real') && k !== id && k !== wKey(cur)); // the city seen longest ago makes room, never the new one or the one on screen
  if (k.length > 7) drop(k.sort((a, b) => (worlds[a].seen || 0) - (worlds[b].seen || 0))[0]); return w; }
function drop(id) { const w = worlds[id]; if (!w) return; delete worlds[id]; scene.remove(w.g); w.g.traverse(o => { if (o.isSprite) return; o.geometry?.dispose(); }); w.free?.(); PLACES.forEach(p => { if (wKey(p) === id) { p.mapBusy = null; p.across = 0; } }); }
function wantMap(p) { const id = wKey(p); if (p.mapBusy === id || worlds[id]) return; p.mapBusy = id; p.mapErr = null; getMap(p).then(m => { if (p.mapBusy === id) p.map = m; }, e => { console.warn('map', e); if (p.mapBusy === id) { p.mapErr = true; cardKey = ''; } }); }
// Cities are built a few milliseconds per frame, so nothing on screen ever waits for them. Several can be under way; the
// one being looked at goes first.
const jobs = {};
function* make(p, m) { const w = yield* window.WORLDS.real(p, m); while (!ready) yield 'wait'; yield* warm(w); return w; }
function* warm(w) { // hands the city to the graphics chip piece by piece, off screen
  for (const t of w.tex) { ren.initTexture(t); yield; }
  const all = []; w.g.traverse(o => { if (o.isMesh || o.isPoints || o.isSprite) all.push([o, o.visible, o.geometry?.attributes.position?.count || 0]); }); all.forEach(a => { a[0].visible = false; }); w.g.visible = false; scene.add(w.g);
  const big = all.filter(a => a[2] > 4000), rest = all.filter(a => a[2] <= 4000), shot = list => {
    const on = Object.values(worlds).map(v => [v.g, v.g.visible]); on.forEach(v => { v[0].visible = false; }); list.forEach(a => { a[0].visible = true; }); w.g.visible = true;
    camera.clearViewOffset(); camera.position.set(0, 9, 34); camera.lookAt(0, 1, 0); camera.near = 1; camera.far = 200; camera.updateProjectionMatrix(); ren.setScissorTest(true); ren.setScissor(0, 0, 1, 1); ren.render(scene, camera); ren.setScissorTest(false);
    w.g.visible = false; list.forEach(a => { a[0].visible = false; }); on.forEach(v => { v[0].visible = v[1]; });
  };
  for (const a of big) { shot([a]); yield; } for (let i = 0; i < rest.length; i += 14) { shot(rest.slice(i, i + 14)); yield; } all.forEach(a => { a[0].visible = a[1]; }); scene.remove(w.g); yield;
}
function work(ms) { // true when there was something to do
  const list = [...new Set([picFor, ...(view === 'world' ? [cur] : []), ...PLACES])].filter(Boolean), end = performance.now() + ms;
  for (const p of list) if (p.map && p.f && p.mapBusy === wKey(p) && !jobs[wKey(p)]) { jobs[wKey(p)] = { p, it: make(p, p.map) }; p.map = null; }
  for (const id in jobs) if (wKey(jobs[id].p) !== id || (!list.includes(jobs[id].p) && jobs[id].p !== cur)) { if (jobs[id].p.mapBusy === id) jobs[id].p.mapBusy = null; delete jobs[id]; } // moved or removed meanwhile
  const p = list.find(p => jobs[wKey(p)]); if (!p) return false; const id = wKey(p), j = jobs[id];
  try {
    do { const r = j.it.next(); if (r.value === 'wait') return false; if (r.done) { delete jobs[id]; const w = put(id, r.value); w.seen = clock; p.across = w.across; p.filled = w.filled; p.changed = true; const c = [...$('cards').children].find(d => d.dataset.k === keyOf(p)); if (c) c.querySelector('.wait').hidden = true; if (p.cv) p.cv.drawn = false; break; } } while (performance.now() < end);
  } catch (e) { console.error(e); delete jobs[id]; p.mapErr = true; cardKey = ''; }
  return true;
}
function ahead() { if (!worlds[wKey(cur)] && !cur.mapErr) return; const p = PLACES.slice(0, 6).find(p => p.f && !worlds[wKey(p)] && !p.mapErr); if (p) wantMap(p); } // the list's cities get ready while the first place is on screen
function world(p) { // the real place once it is built; a bare island until then; a stand-in if the map cannot load
  const id = wKey(p); if (worlds[id]) { worlds[id].seen = clock; return worlds[id]; }
  wantMap(p);
  const k = p.mapErr ? p.kind || 'country' : 'blank', d = p.mapErr ? [k, p.cc, k === 'coast' && Math.abs(p.lat) < 32, window.WORLDS.season(p)].join() : 'blank'; return worlds[d] || put(d, p.mapErr ? window.WORLDS.build[k](p) : window.WORLDS.blank(p));
}
function size() { if (!ren) return; ren.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); ren.setSize(innerWidth, innerHeight, false); ribKey = ''; }
const C = s => new THREE.Color(s), cNight = C('#7f9bd0'), cDay = C('#fff3dc'), cDusk = C('#ff9a5c'), sDay = C('#dcefff'), sNight = C('#31466f'), gDay = C('#b39c80'), gNight = C('#1d2636'), clD = C('#ffffff'), clS = C('#9aa6b5'), clN = C('#9fa9bd'), clP = C('#ffc0a4'), tmp = C('#fff');
let flash = 0; const cGlowD = C('#eaf2ff'), cGlowN = C('#3d4f78');
const dimness = e => 1 - sm((e + .13) / .25); // street lamps come on around sunset
function lights(w, e) { // how many [homes, shops] have their lights on: on after sunset, few after bedtime, some early risers
  const c = w.still ? 20 : (w.h + 24) % 24, dark = 1 - sm((e + .2) / .24), dull = sm((w.cloud - .8) / .2) * .22 * (1 - w.snow * .3), s = (a, b) => sm((c - a) / (b - a));
  const late = c < 12 ? .17 + .35 * s(4.5, 6.5) : 1 - .83 * s(21.5, 24), open = c < 12 ? .06 + .3 * s(5.5, 8) : 1 - .94 * s(21, 23.2); return [Math.max(dark * late, dull), Math.max(dark * open, dull * 1.6), Math.max(.07, s(7.5, 10.5) * (1 - s(20.5, 23)))]; // third: shops whose shutters are up
}
function render(p, w, t, box) {
  const W = world(p), l = light(w.sh), night = dimness(l.e), gloom = Math.max(night, sm((w.cloud - .75) / .35) * .55), over = w.cloud;
  for (const k in worlds) worlds[k].g.visible = worlds[k] === W;
  U.uTime.value = t; U.uSnow.value = clamp(w.depth / 14); U.uWet.value = w.wet; U.uNight.value = gloom; U.uLit.value.set(...lights(w, l.e)); U.uLush.value = p.past?.green ?? .6; { const k = sky(p, w); U.uSky.value.setRGB(...m3(k[0], k[1], .5).map(v => v / 255), THREE.SRGBColorSpace); }
  const a = (w.dir + 180) * Math.PI / 180, f = clamp(mix(w.wind, w.gust, .35) / 70, 0, 1.15); U.uWind.value.set(Math.sin(a) * f, -Math.cos(a) * f);
  // sun by day, moon by night; both fade out at the horizon so the switch is not visible
  const e = l.e, up = e > 0, ang = (w.sh - 6) / 12 * Math.PI, k = up ? ang : 1.1; sun.position.set(Math.cos(k) * 13, Math.max(.22, Math.sin(k)) * 17, 9);
  sun.intensity = (up ? sm(e / .22) * (W.real ? 3.9 : 3.5) * (1 - over * .72) : sm(-e / .25) * (W.real ? 2.1 : 1.15) * (1 - over * .4)) * (1 - w.dust * .45) * (1 - w.fog * .6); const gold = glory(w); sun.intensity *= 1 + gold * 1.1; sun.color.copy(up ? tmp.copy(cDusk).lerp(cDay, sm(e / .55)) : cNight);
  if (w.storm && !calm && Math.random() < .0035) flash = 1; flash *= .86;
  hemi.color.copy(sNight).lerp(sDay, l.day).lerp(cDusk, l.dusk * .3 + gold * .3); hemi.groundColor.copy(gNight).lerp(gDay, l.day); hemi.intensity = mix(W.real ? 2.7 : 2.1, W.real ? 1.75 : 2, l.day) + flash * 5;
  W.lamps.forEach(x => { x.intensity = x.userData.k * sm(gloom * 1.4 - .1); }); W.halos.forEach(h => { h.material.opacity = sm(gloom * 1.4 - .2) * (.38 + w.wet * .22); }); W.signs.forEach(m => { m.emissiveIntensity = .12 + gloom * 1.15; });
  W.clouds.forEach(c => { const u = c.userData, s = sm((over * 1.15 - u.th + .1) / .22) * u.s * (1 + over * .35), an = u.a + t * (.012 + f * .05); c.visible = s > .02; c.scale.setScalar(Math.max(.001, s)); c.position.set(Math.cos(an) * u.r, u.y * (box.main ? 1 : .8), Math.sin(an) * u.r); c.rotation.y = -an; c.material.emissive.copy(l.day > .5 ? cGlowD : cGlowN); c.material.emissiveIntensity = l.day > .5 ? .34 - over * .16 : .2; c.material.color.copy(clN).lerp(tmp.copy(clD).lerp(clS, over * .9), l.day).lerp(clP, l.dusk * .5 * (1 - over)); });
  const pr = (m, v, col, op) => { m.visible = v > .01; m.material.uniforms.amt.value = v; m.material.uniforms.col.value.set(col); m.material.uniforms.op.value = op; };
  pr(W.rain, w.rain, l.day > .5 ? '#eef6ff' : '#a9c4ff', .75); pr(W.snow, w.snow, '#ffffff', .95); pr(W.dust, w.dust, l.day > .4 ? '#d99a56' : '#8a5a4a', .6);
  W.update(t, w);
  // fit the island inside the box while drawing on the full canvas
  const Hh = innerHeight, tan = Math.tan(camera.fov * Math.PI / 360), need = Math.max(11.7 / box.width, box.tall / box.height) * Hh, d = need / (2 * tan) / (box.main ? zoom : 1);
  camera.aspect = innerWidth / Hh; camera.setViewOffset(innerWidth, Hh, innerWidth / 2 - (box.left + box.width / 2), Hh / 2 - (box.top + box.height / 2), innerWidth, Hh);
  const seat = { city: .42, mount: -.3, coast: .1, desert: .2, country: .25 }[p.kind || 'country'], home = W.az ?? seat, s0 = sky(p, w)[1]; scene.fog.color.setRGB(s0[0] / 255, s0[1] / 255, s0[2] / 255, THREE.SRGBColorSpace); scene.fog.near = d - 9; scene.fog.far = w.fog ? d + 11 : d + 900;
  const age = calm ? 9 : clock - Math.max(W.born, box.main ? openAt : -9), q = 1 - Math.pow(1 - clamp(age / 1.7), 3), far = box.main ? 1 - q : 0; U.uGrow.value = clamp(age / 1.55); const az = home + (box.main ? spin : 0) + (calm ? 0 : Math.sin(t * .12 + p.lat) * .16) - far * .95, el = (W.real ? .56 : .47) + far * .3, D = d * (1 + far * .3); if (box.main) facing = az; camera.position.set(Math.sin(az) * Math.cos(el) * D, 1.3 + Math.sin(el) * D, Math.cos(az) * Math.cos(el) * D); camera.lookAt(0, 1.3, 0); camera.near = Math.max(1, d - 25); camera.far = d + 70; camera.updateProjectionMatrix();
  clouds(W, w, t, box, need, age, az); W.fx(t, w, l, az, flash); ren.clearDepth(); ren.render(scene, camera);
}
// Stars keep to open sky: none behind the text, none below the middle of the island.
const STARS = [...Array(190)].map((_, i) => ({ x: Math.abs(Math.sin(i * 12.9898 + 1) * 43758.5453) % 1, y: Math.abs(Math.sin(i * 78.233 + 2) * 12543.678) % 1 * .5, a: .3 + (i % 7) * .1, r: i % 17 === 3 ? 1.5 : .5 + i % 4 * .22 })), DARKNESS = { city: 70, coast: 110, country: 130, mount: 190, desert: 190 }; // city lights hide the fainter stars
let starKey = '';
function starry() {
  const k = [innerWidth, innerHeight, $('name').textContent, $('say').textContent, mode, cur.kind].join(); if (k === starKey || moving || $('world').classList.contains('enter')) return; starKey = k;
  const g = document.createRange(), wide = i => { g.selectNodeContents($(i)); return g.getBoundingClientRect(); }, no = [wide('back'), wide('name'), wide('temp'), wide('say'), ...(mode === 'wind' ? [$('dial').getBoundingClientRect()] : [])], low = skyline() - 12;
  $('stars').style.backgroundImage = STARS.slice(0, DARKNESS[cur.kind] || 110).map(s => ({ ...s, X: s.x * innerWidth, Y: s.y * innerHeight })).filter(s => s.Y < low && !no.some(r => s.X > r.left - 14 && s.X < r.right + 14 && s.Y > r.top - 12 && s.Y < r.bottom + 12)).map(s => `radial-gradient(circle at ${s.X.toFixed(1)}px ${s.Y.toFixed(1)}px,rgba(255,255,255,${s.a}) ${s.r}px,transparent ${s.r + .7}px)`).join();
}
// The horizon is the real one: land heights 5 km and 14 km away in every direction, and it turns with the island.
const WAYS = 48, FAR = [5, 14]; let facing = 0, rimKey = '';
const skyline = () => { const r = $('stage').getBoundingClientRect(); return r.top + r.height * .47; };
function wantRim(p) {
  const id = wKey(p); if (p.rimOf === id) return; p.rimOf = id; p.rim = null; const la = [p.lat.toFixed(3)], lo = [p.lon.toFixed(3)];
  for (const km of FAR) for (let i = 0; i < WAYS; i++) { const a = i / WAYS * 2 * Math.PI; la.push((p.lat + Math.cos(a) * km / 111.2).toFixed(3)); lo.push((p.lon + Math.sin(a) * km / 111.2 / Math.max(.05, Math.cos(p.lat * Math.PI / 180))).toFixed(3)); }
  kept(`h${la[0]}_${lo[0]}`, () => bytes(API.ele + `?latitude=${la}&longitude=${lo}`)).then(b => {
    const e = JSON.parse(new TextDecoder().decode(b)).elevation.map(v => v || 0); if (p.rimOf !== id) return; // degrees above eye level, less the curve of the Earth
    p.rim = FAR.map((km, k) => e.slice(1 + k * WAYS, 1 + (k + 1) * WAYS).map(v => Math.atan2(v - e[0] - km * km * .068, km * 1000) * 180 / Math.PI)); rimKey = '';
  }).catch(() => { p.rimOf = null; p.rimAt = clock + 60; });
}
const glory = w => { const l = light(w.sh); return Math.exp(-(((l.e - .07) / .17) ** 2)) * (1 - sm((w.cloud - .3) / .5)) * (1 - w.fog) * (1 - w.dust * .7) * (1 - clamp(Math.max(w.rain, w.snow) * 6)) * (w.sh < 12 ? .72 : 1); }; // how golden the hour is; evenings more than mornings
function horizonLine(w) {
  if (!(cur.rimAt > clock)) wantRim(cur); const l = light(w.sh), hz = skyline(), s = shade(sky(cur, w)), g = glory(w), back = m3(m3(s[0], s[1], .74), [236, 140, 112], g * .45), see = (1 - w.fog * .92) * (1 - w.dust * .75) * (1 - clamp(Math.max(w.rain, w.snow)) * .55);
  const k = [facing.toFixed(3), hz | 0, css(back), see.toFixed(2), innerWidth, !!cur.rim].join(); if (k === rimKey) return; rimKey = k;
  const c = $('rim'), W = innerWidth, q = Math.min(2, devicePixelRatio), top = hz - 110; if (c.width !== Math.round(W * q)) { c.width = Math.round(W * q); c.height = Math.round(230 * q); } c.style.transform = `translateY(${top}px)`;
  const x = c.getContext('2d'); x.setTransform(q, 0, 0, q, 0, 0); x.clearRect(0, 0, W, 230); if (!cur.rim) return;
  for (const i of [1, 0]) { // the far ridge first
    const a = cur.rim[i], y = n => { const v = ((n % WAYS) + WAYS) % WAYS, j = Math.floor(v), f = v - j, d = mix(a[j], a[(j + 1) % WAYS], f * f * (3 - 2 * f)); return 110 + (i ? 0 : 7) - (d > 0 ? 96 * (1 - Math.exp(-d / 4.5)) : Math.max(-9, d * 14)); };
    const ink = l.day > .5 ? m3([74, 106, 128], [112, 66, 118], clamp(g * 1.3)) : [14, 18, 52], col = m3(back, ink, i ? .2 : .34), low = x.createLinearGradient(0, 40, 0, 215); low.addColorStop(0, css(col).replace('rgb(', 'rgba(').replace(')', `,${(i ? .75 : .8) * see})`)); low.addColorStop(.5, css(col).replace('rgb(', 'rgba(').replace(')', `,${(i ? .5 : .42) * see})`)); low.addColorStop(1, css(col).replace('rgb(', 'rgba(').replace(')', ',0)'));
    x.fillStyle = low; x.beginPath(); x.moveTo(0, 230); for (let X = 0; X <= W + 4; X += 4) x.lineTo(X, y((-facing / (2 * Math.PI) + (X / W - .5) * .25) * WAYS)); x.lineTo(W, 230); x.fill(); // a quarter turn fits across the screen
  }
}
// Lit windows and street lamps glow: a tiny copy of the picture, brightened and laid over it. It switches itself off on slow phones.
let slow = 0, glowing = true;
function glow(w) {
  const c = $('glow'), l = light(w.sh), v = moving || calm || !glowing ? 0 : dimness(l.e) * .62 + glory(w) * .2; c.style.opacity = v < .04 ? 0 : v; if (v < .04) return;
  const W = Math.round(innerWidth / 5), H = Math.round(innerHeight / 5); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext('2d'); x.clearRect(0, 0, W, H); x.filter = 'brightness(.68) contrast(2.3) saturate(1.4) blur(1.6px)'; x.drawImage(ren.domElement, 0, 0, W, H);
}
let skyKey = '', lit = 1, starAt = 6;
function moon(p, H) { // lit part of the disc for that date; mirrored south of the equator
  const T0 = p.f ? Date.parse(p.f.d0 + 'T00:00:00Z') - p.f.off * 1000 + H * 36e5 : Date.now(), f = (((T0 - 947182440000) / 864e5 / 29.530588) % 1 + 1) % 1, wax = f < .5, k = Math.cos(f * 2 * Math.PI); lit = (1 - k) / 2;
  $('moon').setAttribute('transform', wax === (p.lat >= 0) ? '' : 'translate(64 0) scale(-1 1)'); return `M32 1A31 31 0 0 1 32 63A${(Math.abs(k) * 31).toFixed(1)} 31 0 0 ${k > 0 ? 0 : 1} 32 1Z`;
}
function shoot(w) { // now and then, on clear nights
  if (clock < starAt || calm) return; starAt = clock + 9 + Math.random() * 14; if (light(w.sh).day > .05 || w.cloud > .4) return;
  const e = $('shoot'), x = innerWidth * (1 + Math.random() * .12), y = innerHeight * (.04 + Math.random() * .2); // stays right of the text
  e.animate([{ transform: `translate(${x}px,${y}px) rotate(155deg) scaleX(.1)`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: `translate(${x - 130}px,${y + 60}px) rotate(155deg) scaleX(1)`, opacity: 0 }], { duration: 900, easing: 'ease-out' });
}
function paintSky(w) {
  const s = shade(sky(cur, w)), k = s.map(css).join(); if (k === skyKey) return; skyKey = k; const b = horizon(cur, w), l = light(w.sh); const gx = mix(.5, .93, clamp((w.sh - 6) / 12)) * 100, ga = l.dusk * .6 * (1 - w.cloud * .8); const g = glory(w) * (night ? .6 : 1), hz = skyline(), rg = (c, a) => `rgba(${c},${(a * g).toFixed(3)})`; $('sky').style.background = `radial-gradient(circle at ${gx}% ${hz}px,rgba(255,196,130,${ga}),rgba(255,160,130,0) 62%),linear-gradient(${rg('130,74,160', 0)},${rg('140,78,156', .34)} 16%,${rg('236,112,112', .42)} 34%,${rg('255,176,98', .5)} 48%,${rg('255,204,150', .24)} 64%,${rg('255,204,150', 0)} 86%),linear-gradient(${css(s[0])},${css(s[1])} 60%,${css(b)})`; $('stars').style.opacity = sm((-l.e - .05) / .3) * (1 - w.cloud); // the sky has to be dark first
  const up = l.e > 0, x = up ? (w.sh - 6) / 12 : ((w.sh + 6) % 24) / 12, o = $('orb').style; o.transform = `translate(${mix(.5, .93, x) * innerWidth}px,${mix(hz + 26, .17 * innerHeight, Math.pow(Math.abs(l.e), .8))}px)`; o.opacity = sm(Math.abs(l.e) / .06) * clamp(1.15 - w.cloud * 1.2); $('rays').style.transform = o.transform; $('rays').style.opacity = up ? (glory(w) * .34 * sm(l.e / .05)).toFixed(3) : 0; o.background = up ? css(m3([255, 190, 120], [255, 244, 196], sm(l.e / .5))) : 'rgba(255,255,255,.07)'; $('moon').setAttribute('d', up ? '' : moon(cur, w.H)); o.boxShadow = up ? `0 0 70px 26px rgba(255,${Math.round(mix(170, 236, sm(l.e / .5)))},${Math.round(mix(110, 160, l.e))},.55)` : `0 0 50px 12px rgba(190,200,255,${.28 * lit})`;
  const dk = night || lum(m3(s[0], s[1], .15)) < .24; if (dk !== dark) { dark = dk; $('world').classList.toggle('dk', dk); } $('panel').classList.toggle('low', lum(m3(s[1], b, .6)) < .28);
}


// ---------- home screen widget: the phone draws it, this page supplies the places and pictures of their islands ----------
const PHONE = window.AndroidBars?.addWidget ? AndroidBars : null; let told = '', picAt = 0, picJob = null, picFor = null;
function tellWidget() {
  if (!PHONE) return; const s = JSON.stringify({ theme: store.theme || 'phone', f: !!store.f, places: PLACES.map(p => ({ key: keyOf(p), name: p.name, lat: p.lat, lon: p.lon, kind: p.kind || 'city' })) });
  if (s !== told) { told = s; PHONE.widgetState(s); }
}
const picSig = p => ['5', Math.round((p.past?.green ?? .6) * 4), wKey(p), Math.max(0, ...(p.f?.dep || [0])) >= 1 ? 'snow' : ''].join(), LIGHTS = { day: 12, dusk: 17.6, night: 0 };
function pictures() { // one picture per frame, only while nothing moves
  if (!PHONE) return;
  if (!picJob) {
    if (clock < picAt) return; picAt = clock + (picFor ? .2 : 3); const keys = ['me', ...PHONE.widgetKeys().split('\n')], p = [picFor, ...PLACES].find(p => p && (p === picFor || keys.includes(keyOf(p))) && p.f && worlds[wKey(p)] && store.pics?.[keyOf(p)] !== picSig(p)); if (!p) return;
    picJob = { p, sig: picSig(p), left: Object.keys(LIGHTS).flatMap(k => picSig(p).endsWith('snow') ? [k, k + 'snow'] : [k]), saved: 0 }; picJob.all = picJob.left.length; return;
  }
  const j = picJob, when = j.left.shift(); if (!when) { if (j.saved === j.all) { (store.pics ??= {})[keyOf(j.p)] = j.sig; save(); picJob = null; } else if (clock > (j.end ??= clock + 6)) picJob = null; return; }
  const W = worlds[wKey(j.p)]; if (!W) { picJob = null; return; }
  const w = 300, h = 270, pr = ren.getPixelRatio(), c = document.createElement('canvas'), born = W.born; c.width = 600; c.height = 540; W.born = -9; ren.setScissorTest(true); ren.setScissor(0, innerHeight - h, w, h); ren.clear();
  render(j.p, { ...wx(j.p, nowH(j.p)), sh: LIGHTS[when.replace('snow', '')], rain: 0, snow: 0, dust: 0, fog: 0, storm: false, wind: 8, gust: 0, cloud: 0, wet: 0, depth: when.endsWith('snow') ? 8 : 0, still: true }, clock, { left: 0, width: w, top: -h * .02, height: h, tall: 11.2 });
  ren.setScissorTest(false); W.born = born; c.getContext('2d').drawImage(ren.domElement, 0, 0, Math.round(w * pr), Math.round(h * pr), 0, 0, 600, 540);
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 600, 0), v = x.createLinearGradient(0, 480, 0, 540); [[0, 0], [.07, 1], [.93, 1], [1, 0]].forEach(([k, a]) => g.addColorStop(k, `rgba(0,0,0,${a})`)); v.addColorStop(0, '#000'); v.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 600, 540); x.fillStyle = v; x.fillRect(0, 0, 600, 540); // the island's soft shadow ends without an edge
  c.toBlob(b => { const r = new FileReader(); r.onload = () => { if (PHONE.widgetPicture(keyOf(j.p), when, r.result.split(',')[1])) j.saved++; }; r.readAsDataURL(b); }, 'image/webp', .88);
}
async function addWidget(p) { // the pictures come first, so the widget looks right from its first moment
  menu(false); save(); tellWidget(); picFor = p; picAt = 0; const ok = () => store.pics?.[keyOf(p)] === picSig(p);
  if (!ok()) { note(`Getting ${p.name} ready for your home screen`); if (!p.f) load(p); wantMap(p); for (let i = 0; i < 60 && !ok() && !p.mapErr; i++) await rest(200); }
  picFor = null; $('toast').hidden = true; const how = 'Touch and hold your home screen, choose Widgets, then SkyCast.';
  if (!PHONE.addWidget(keyOf(p))) return note(how); await rest(1500); if (document.hasFocus() && !document.hidden) note(`Nothing appeared? ${how}`);
}
function widgetList() { $('wList').replaceChildren(...PLACES.map(p => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = p.name; s.textContent = p.me ? 'Your location' : p.sub; b.append(n, s); b.onclick = () => addWidget(p); return b; })); $('wNone').hidden = PLACES.length > 0; }
// ---------- updates: the Android side finds, checks and installs them ----------
const UP = window.AndroidBars?.updateState ? AndroidBars : null; let told2 = '', byHand = false;
function ask(title, text, yes, fn, no, skip) { // a question or a message in the middle of the screen
  $('askI').src = document.querySelector('#menu img').src; $('askT').textContent = title; $('askP').textContent = text; $('askY').textContent = yes; $('askN').textContent = no || ''; $('askN').hidden = !no; $('ask').hidden = false; $('askY').focus({ preventScroll: true });
  $('askY').onclick = () => { $('ask').hidden = true; fn?.(); }; $('askN').onclick = ask.close = () => { $('ask').hidden = true; skip?.(); }; if (!no) ask.close = () => { $('ask').hidden = true; };
}
function installUpdate() { const s = JSON.parse(UP.updateState()); if (s.allowed) note(`Installing SkyCast ${s.ready}. The app closes when it is done.`); UP.updateNow(); }
function askUpdate(s) {
  told2 = s.ready; ask('Update available', `SkyCast ${s.ready} is ready to install. You have ${s.version}. ${s.allowed ? 'Your places and widgets stay.' : 'Android first asks you to allow SkyCast to install apps. Turn that on, then come back here.'}`, 'Update now', installUpdate, 'Later', () => UP.updateLater?.());
}
window.skyUpdate = done => { // `done`: the check that someone asked for has finished
  if (!UP) return; const s = JSON.parse(UP.updateState()), v = s.ready; $('uAuto').checked = s.auto; $('burger').classList.toggle('new', !!v);
  const bad = { failed: 'The update could not be installed. Please try again.', refused: 'The latest release is not signed by the maker of this app, so it was not installed.', offline: 'Could not check for updates. Check your connection and try again.' }[s.problem];
  if (!byHand || done) { $('uGo').disabled = false; $('uGo').textContent = v ? 'Update now' : 'Check for updates'; $('uText').textContent = bad && !(v && s.problem === 'offline') ? bad : v ? `SkyCast ${v} is ready to install.` : s.checked ? `You have the latest version, ${s.version}.` : `You have version ${s.version}.`; }
  if (done && (byHand || s.problem === 'failed')) { byHand = false; if (bad && !(v && s.problem === 'offline')) ask('Update problem', bad, 'OK'); else if (v) askUpdate(s); else ask('You are up to date', `SkyCast ${s.version} is the latest version.`, 'OK'); return; }
  if (v && !s.waiting && v !== told2 && !playingIntro && !byHand && $('menu').hidden && $('ask').hidden) askUpdate(s);
};
function updates() {
  $('uBox').hidden = !UP; if (!UP) return;
  $('uGo').onclick = () => { if ($('uGo').textContent === 'Update now') { installUpdate(); return; } byHand = true; $('uGo').disabled = true; $('uText').textContent = 'Checking for updates'; UP.updateCheck(); };
  $('uAuto').onchange = () => UP.updateAuto($('uAuto').checked);
  const v = JSON.parse(UP.updateState()).version, old = store.ver; store.ver = v; save(); skyUpdate(); setTimeout(() => { if (old && old !== v) note(`Updated to SkyCast ${v}`); else skyUpdate(); }, 5500);
}
window.skyOpen = k => { if (moving) { setTimeout(skyOpen, 500, k); return; } const p = PLACES.find(p => keyOf(p) === k); menu(false); look(false); $('q').value = ''; results(null); if (p) { show('world', p); if (!playingIntro) arrive(); } };

function step(dt) {
  clock += dt;
  if (cur?.live) cur.H = nowH(cur);
  if (playing) { cur.H += dt * (mode === 'week' ? 9 : 1.9); const end = mode === 'week' ? 166.9 : playEnd; if (cur.H >= end) { cur.H = end; setPlay(0); } }
  if (glide) { glide.k += dt / glide.s; cur.H = mix(glide.a, glide.b, sm(glide.k)); if (glide.k >= 1) { cur.H = glide.b; cur.live = !!glide.now; glide = null; } }
  if (!drag) { spin += vel * dt; vel *= Math.pow(.04, dt); }
}
function paint() {
  if (view === 'world') { const w = wx(cur, cur.H), wet = Math.max(w.rain, w.snow) > .03; soak = soakOf === keyOf(cur) ? mix(soak, +wet, .06) : +wet; soakOf = keyOf(cur); $('say').classList.toggle('wet', wet && mode !== 'wind'); paintSky(w); shoot(w); ui(w); starry(); horizonLine(w); if (ready) { ren.clear(); render(cur, w, clock, mainBox()); glow(w); $('gl').style.visibility = 'visible'; } }
  else { // every card owns its picture, so it scrolls with the card; a few are redrawn per frame, in turn
    const fresh = cards(false); $('gl').style.visibility = 'hidden'; if (!ready || hits || moving) return; const busy = performance.now() < quiet; if (busy && !$('menu').hidden) return;
    const near = [...$('cards').children].filter(d => { const r = d.getBoundingClientRect(); return r.bottom > -160 && r.top < innerHeight + 160; }), blank = near.filter(d => !d.firstChild.drawn);
    if (!near.length) return; const next = blank.length ? blank.slice(0, 1) : busy ? [] : fresh || near.length < 3 ? near.slice(0, 2) : [near[turn % near.length], near[(turn + 1) % near.length]]; turn += 2;
    for (const d of next) { const p = PLACES.find(p => keyOf(p) === d.dataset.k); if (p) drawCard(p, d); }
  }
}
let turn = 0;
function drawCard(p, d) { // drawn in the corner of the hidden 3D canvas, then copied into the card in the same step
  const w = Math.min(d.offsetWidth, innerWidth), h = Math.min(d.offsetHeight, innerHeight), pr = ren.getPixelRatio(), c = d.firstChild, a = Math.round(w * pr), b = Math.round(h * pr); if (!w || !h) return;
  ren.setScissorTest(true); ren.setScissor(0, innerHeight - h, w, h); ren.clear(); render(p, wx(p, nowH(p)), clock, cardBox(w, h)); ren.setScissorTest(false);
  if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } const x = c.getContext('2d'); x.clearRect(0, 0, a, b); x.drawImage(ren.domElement, 0, 0, a, b, 0, 0, a, b); c.drawn = true;
}
function loop(t) { const gap = t - T0; if (view === 'world' && glowing && !moving && gap < 400) { slow = slow * .97 + gap * .03; if (slow > 34 && clock - openAt > 6) glowing = false; } const dt = Math.min(.06, (t - T0) / 1000 || 0); T0 = t; if (!window.__hold && !playingIntro) { step(dt); if (!moving && !drag && performance.now() > quiet) { ahead(); pictures(); work(clamp(dt * 1000 * (view === 'world' && worlds[wKey(cur)] ? .3 : .7), 4, 14)); } paint(); } requestAnimationFrame(loop); }

// ---------- controls ----------
const free = () => { cur.live = false; glide = null; if (playing) setPlay(0); }, fly = (b, now) => { if (playing) setPlay(0); cur.live = false; if (calm) { cur.H = b; cur.live = !!now; } else glide = { a: cur.H, b, k: 0, now, s: .9 + Math.min(2.2, Math.abs(b - cur.H) / 40) }; };
$('mode').onclick = e => { e.stopPropagation(); look($('look').hidden); }; document.addEventListener('click', e => { if (!$('look').hidden && !e.target.closest('#look')) look(false); }); $('look').onclick = e => { const b = e.target.closest('button'); if (!b) return; store.theme = b.dataset.t; save(); applyTheme(); look(false); $('mode').focus(); };
// ---------- menu ----------
function menu(open) {
  hush(420); // the panel slides alone
  const m = $('menu'); if (open) { widgetList(); m.classList.remove('shut'); m.hidden = false; $('menuX').focus({ preventScroll: true }); return; }
  if (m.hidden) return; m.classList.add('shut'); setTimeout(() => { m.hidden = true; $('burger').focus({ preventScroll: true }); }, calm ? 0 : 230);
}
document.querySelectorAll('#menu details').forEach(d => d.addEventListener('toggle', () => { if (d.open) document.querySelectorAll('#menu details').forEach(e => { if (e !== d) e.open = false; }); })); // older phones do not close the others by themselves
$('burger').onclick = () => menu(true); $('menuX').onclick = document.querySelector('#menu .scrim').onclick = () => menu(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
$('back').onclick = leave; $('retry').onclick = () => load(cur); $('again').onclick = () => { PLACES.forEach(p => { if (p.err) load(p); }); cards(); };
$('temp').onclick = () => { F = !F; store.f = F; save(); bigKey = ''; if (mode === 'week') buildWeek(); };
$('tabs').onclick = e => { if (e.target.dataset.m) setMode(e.target.dataset.m); };
$('time').oninput = e => { free(); cur.H = Math.min(167, Math.floor(cur.H / 24) * 24 + e.target.value / 60); };
$('now').onclick = () => fly(nowH(cur), true);
$('play').onclick = () => { if (playing) return setPlay(0); free(); if (mode === 'week') { if (cur.H > 160) cur.H = 0; } else { const d = Math.floor(cur.H / 24); if (cur.H % 24 > 22.5) cur.H = d * 24; playEnd = Math.min(166.9, d * 24 + 23.95); } setPlay(1); };
$('week').onclick = e => { const b = e.target.closest('button'); if (b) fly(+b.dataset.d * 24 + 13); };
const st = $('stage');
const fingers = new Map(); let pinch = 0; // one finger turns, two fingers zoom
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
st.onpointerdown = e => { st.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); vel = 0; if (fingers.size === 2) { drag = null; pinch = gap() / zoom; } else if (fingers.size === 1) drag = { x: e.clientX, t: e.timeStamp }; };
st.onpointermove = e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { zoom = clamp(gap() / pinch, 1, 3); return; } if (!drag) return; const d = -(e.clientX - drag.x) * .009 / Math.sqrt(zoom), dt = Math.max(8, e.timeStamp - drag.t) / 1000; spin += d; vel = clamp(d / dt, -5, 5); drag = { x: e.clientX, t: e.timeStamp }; };
st.onpointerup = st.onpointercancel = e => { fingers.delete(e.pointerId); drag = null; if (calm) vel = 0; };
st.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY * .0015), 1, 3); }, { passive: false });

applyTheme();
window.tinyBack = () => { if (!$('ask').hidden) { ask.close(); return true; } if (!intro.hidden) { endIntro(); return true; } if (!$('menu').hidden) { menu(false); return true; } if (!$('look').hidden) { look(false); return true; } if (hits || $('q').value) { clearTimeout(qT); ac?.abort(); $('q').value = ''; results(null); $('q').blur(); return true; } if (view === 'world') { leave(); return true; } return false; };
$('places').addEventListener('scroll', () => hush(140), { passive: true });
let barKey = ''; function bars(v = view) { // tint Android's status and navigation bars
  let s; if (playingIntro) { const q = intro.classList.contains('nite'); s = q ? [[13, 23, 64], [16, 47, 59]] : [[20, 36, 94], [63, 138, 53]]; } /* fixed colours: recolouring the bars makes the scene stutter */ else if (v === 'world') { const q = wx(cur, cur.H); s = [shade(sky(cur, q))[0], horizon(cur, q)]; } else { const c = getComputedStyle($('places')).backgroundColor.match(/\d+/g).slice(0, 3).map(Number); s = [c, c]; }
  const n = s.map(c => c.reduce((a, v) => a * 256 + Math.round(v), 0)), k = n.join(); if (k === barKey) return; barKey = k; window.AndroidBars?.set(n[0], n[1], lum(s[0]) > .24, lum(s[1]) > .24);
} setInterval(() => { if (!moving) bars(); }, 120);
$('wBox').hidden = !PHONE; tellWidget(); updates(); const asked1 = new URLSearchParams(location.search).get('place');
const first = PLACES.find(p => keyOf(p) === asked1) || PLACES.find(p => p.me) || (store.denied && PLACES.find(p => keyOf(p) === store.last)); first ? show('world', first) : show('places');
refresh();
// ---------- opening scene: ends once the first island is ready, or after a short wait; a tap skips it ----------
// The city is worked out in small slices while the scene plays, the 3D engine starts once the last letter has landed, and
// then the hills and the name leave before the forecast comes in, so the two never overlap.
let introEnd = 1, playingIntro = false, landed = false; const intro = $('intro'), rest = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(requestAnimationFrame);
function boot3d() { if (ready || boot3d.done) return; boot3d.done = true; try { init3d(); ready = true; } catch (e) { console.error(e); } }
function endIntro() {
  if (introEnd) return; introEnd = 1; playingIntro = false; boot3d(); intro.classList.add(landed ? 'out' : 'cut'); Object.values(worlds).forEach(w => { if (view === 'world' && w.id === wKey(cur)) w.born = clock; }); if (view === 'world') arrive(true);
  setTimeout(() => { intro.hidden = true; intro.classList.remove('out', 'cut', 'go'); }, 720); store.intro = 1; save(); if (!asked) { asked = true; locate(false); }
}
async function runIntro(quick) {
  introEnd = 0; playingIntro = true; landed = false; intro.classList.remove('go'); await frame(); await frame(); intro.classList.add('go'); const t0 = performance.now(), past = () => performance.now() - t0, land = calm ? 300 : quick ? 1750 : 2850;
  while (past() < land) { await frame(); if (introEnd) return; work(4); }
  landed = true; boot3d(); await rest(20); const limit = past() + 2500, have = () => view !== 'world' || worlds[wKey(cur)] || cur.mapErr;
  while (!introEnd && past() < limit && !have()) await (work(12) ? frame() : rest(30));
  for (let i = 0; i < 3 && !introEnd; i++) { await frame(); step(.016); paint(); } // shaders and shadows are warm before the change
  const least = land + 250; if (past() < least) await rest(least - past()); await frame(); endIntro();
}
let asked = PLACES.some(p => p.me); if (asked) locate(false); // a first-time visitor sees the scene before the permission question
intro.onclick = endIntro; runIntro(intro.classList.contains('quick'));
document.querySelector('#places h1').onclick = () => { const n = intro.cloneNode(true); intro.replaceChildren(...n.childNodes); intro.classList.remove('quick'); intro.classList.toggle('nite', night); intro.hidden = false; runIntro(false); }; setInterval(refresh, 60e3); addEventListener('online', refresh); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
if (view === 'world') wantMap(cur); requestAnimationFrame(loop); // the map downloads during the scene, but nothing is built yet
