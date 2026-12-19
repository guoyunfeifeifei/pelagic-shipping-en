// Shared math / formatting helpers
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const mod = (n, m) => ((n % m) + m) % m;
export const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t) => t * t * t;

// heading: degrees clockwise from north (-Z). 0 = north, 90 = east (+X), 180 = south (+Z)
export function headingToXZ(hDeg) { const r = hDeg * DEG; return { x: Math.sin(r), z: -Math.cos(r) }; }
export function xzToHeading(dx, dz) { return mod(Math.atan2(dx, -dz) / DEG, 360); }
export function angleDeltaDeg(from, to) { return ((to - from + 540) % 360) - 180; }

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeRng(seed) {
  const r = mulberry32(seed);
  const rng = () => r();
  rng.range = (a, b) => a + (b - a) * r();
  rng.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  rng.pick = (arr) => arr[Math.floor(r() * arr.length)];
  rng.chance = (p) => r() < p;
  rng.sign = () => (r() < 0.5 ? -1 : 1);
  return rng;
}
export function hashString(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function hash2(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function valueNoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y); const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, oct = 4, seed = 0) {
  let amp = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += amp * valueNoise(x * f, y * f, seed + i * 17); n += amp; amp *= 0.5; f *= 2; }
  return s / n;
}

const R_EARTH_KM = 6371.0088;
export function haversineNm(a, b) {
  const dLat = (b.lat - a.lat) * DEG, dLon = (b.lon - a.lon) * DEG;
  const la1 = a.lat * DEG, la2 = b.lat * DEG;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h))) / 1.852;
}
export function gcInterpolate(a, b, t) {
  const la1 = a.lat * DEG, lo1 = a.lon * DEG, la2 = b.lat * DEG, lo2 = b.lon * DEG;
  const d = 2 * Math.asin(Math.min(1, Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2)));
  if (d < 1e-9) return { lat: a.lat, lon: a.lon };
  const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
  const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
  const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
  const z = A * Math.sin(la1) + B * Math.sin(la2);
  return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / DEG, lon: Math.atan2(y, x) / DEG };
}

export const fmtMoney = (n, sign = false) => { const s = Math.round(Math.abs(n)).toLocaleString('en-US'); return (n < 0 ? '-$' : sign ? '+$' : '$') + s; };
export const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
export const fmt1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
export const pad2 = (n) => String(Math.floor(n)).padStart(2, '0');
export const fmtClock = (hours) => { const h = mod(hours, 24); return pad2(Math.floor(h)) + ':' + pad2(Math.floor((h % 1) * 60)); };
export const fmtDur = (hours) => { if (hours < 0) hours = 0; const d = Math.floor(hours / 24), h = Math.floor(hours % 24), m = Math.floor((hours % 1) * 60); return (d > 0 ? d + 'd ' : '') + h + 'h ' + pad2(m) + 'm'; };
export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) { if (m && m.userData && m.userData.keep !== true) { if (m.map && m.userData.disposeMap) m.map.dispose(); m.dispose(); } } }
  });
}
export class Emitter {
  constructor() { this._h = new Map(); }
  on(ev, fn) { if (!this._h.has(ev)) this._h.set(ev, []); this._h.get(ev).push(fn); return this; }
  emit(ev, payload) { const a = this._h.get(ev); if (a) for (const f of a) f(payload); }
}
