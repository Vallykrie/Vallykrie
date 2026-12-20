// Builds the animated ASCII space SVGs for the GitHub profile README.
// The scene is a port of the ascii-space mod's shader (same hash, noise, planet,
// ring, moon, comet, stars and nebula), drawn as rows of monospace text.
// Run: node assets/build.mjs  → rewrites banner.svg and footer.svg next to this file
import { writeFileSync } from 'node:fs';

// ---------- hash + noise (same as the shader) ----------
const u32 = (x) => x >>> 0;
function mixr(x, y) {
  let h = u32(Math.imul(u32(x), 0x1f35a7bd) + Math.imul(u32(y), 0x5c9e2d43) + 7919);
  h = u32(h ^ (h >>> 15)); h = u32(Math.imul(h, 0x2c1b3c6d));
  h = u32(h ^ (h >>> 12)); h = u32(Math.imul(h, 0x297a2d39));
  h = u32(h ^ (h >>> 15)); return h;
}
const lo = (h) => (h & 0xffff) / 65536, hi = (h) => (h >>> 16) / 65536;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
function noise(px, py) {
  const ix = Math.floor(px), iy = Math.floor(py); let fx = px - ix, fy = py - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return mix(mix(lo(mixr(ix, iy)), lo(mixr(ix + 1, iy)), fx), mix(lo(mixr(ix, iy + 1)), lo(mixr(ix + 1, iy + 1)), fx), fy);
}
function fbm(px, py) {
  let s = 0, a = 0.5;
  for (let k = 0; k < 4; k++) { s += a * noise(px, py); [px, py] = [px * 1.6 - py * 1.2 + 3.7, px * 1.2 + py * 1.6 + 3.7]; a *= 0.5; }
  return s;
}
function ringD(rr) {
  const a = smooth(1.34, 1.42, rr) * smooth(2.25, 2.15, rr);
  return a * (0.45 + 0.55 * noise(rr * 11, 3)) * (1 - 0.95 * smooth(0.07, 0.04, Math.abs(rr - 1.84)));
}
const RAMP = ' .:-=+*o%#@|';
const ramp = (l, ink) => [Math.floor(clamp(l, 0, 1) * 10 + 0.5), ink];
const L = [-0.73, 0.30, 0.61];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- the scene ----------
// Coordinates are y-up, like the shader. `S` describes one picture.
function makeField(S) {
  const { W, H, CW, CH } = S;
  return function field(cx, cy, opt = {}) {
    const time = opt.time ?? 0;
    const rawx = (cx + 0.5) * CW, rawy = (cy + 0.5) * CH;
    let px = rawx, py = rawy;
    const dith = lo(mixr(cx, cy)) - 0.5;
    const centerx = W / 2;
    const calm = 1 - 0.5 * smooth(520, 300, Math.abs(rawx - centerx)) * (S.calmCenter ?? 1);
    // black hole: lensing pull + spinning disk
    if (S.hole) {
      const [Ax, Ay] = S.hole, dx = px - Ax, dy = py - Ay, r = Math.hypot(dx, dy);
      const pull = (5200 / (r * r + 500)) * smooth(300, 70, r);
      px -= dx * pull; py -= dy * pull;
      const hr = 24;
      if (r < hr) return [0, 0, 'hole'];
      const spin = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) - (opt.phase ?? 0));
      const disk = Math.exp(-(r - hr) / 10) * (0.35 + 0.65 * spin);
      if (opt.diskOnly !== false && disk > 0.16) return [...ramp(0.25 + disk * 0.75 + dith * 0.1, 0.45 + 0.55 * disk), 'disk'];
    }
    // ringed planet
    if (S.planet) {
      const [Cx, Cy, PR] = S.planet;
      const bx = (px - Cx) / PR, by = (py - Cy) / PR, bl = Math.hypot(bx, by);
      const ax = [0.36, 0.933];
      const rcx = bx * ax[1] - by * ax[0], rcy = bx * ax[0] + by * ax[1];
      const sq = S.ringSq ?? 0.27, rr = Math.hypot(rcx, rcy / sq);
      const k = Math.sqrt(1 - sq * sq);
      const N = [ax[0] * k, ax[1] * k, sq], e1 = [ax[1], -ax[0], 0], e2 = cross(N, e1);
      const P3 = [e1[0] * rcx + e2[0] * rcy / sq, e1[1] * rcx + e2[1] * rcy / sq, e1[2] * rcx + e2[2] * rcy / sq];
      const al = dot3(P3, L);
      const shad = al < 0 ? smooth(0.95, 1.05, Math.hypot(P3[0] - L[0] * al, P3[1] - L[1] * al, P3[2] - L[2] * al)) : 1;
      const ring = ringD(rr), front = rcy < 0;
      if (ring > 0.10 && (front || bl > 1.07)) {
        const l = ring * (0.10 + 0.90 * shad);
        return [clamp(Math.floor(l * 4.6 + dith * 0.5) + 1, 1, 4), 0.12 + 0.50 * l, 'planet'];
      }
      if (front && bl < 1 && rr > 1.24 && rr < 1.40) return [0, 0, "planet"];
      if (bl < 1) {
        const n = [bx, by, Math.sqrt(1 - bl * bl)];
        const lat = dot3(n, N), lon = Math.atan2(dot3(n, e1), dot3(n, e2));
        const wob = noise(lon * 2.2, lat * 6) - 0.5;
        const bd = noise(lat * 6.5 + wob * 0.9, 5);
        const df = dot3(n, L), tt = -dot3(n, N) / dot3(L, N);
        const rs = tt > 0 ? ringD(Math.hypot(n[0] + L[0] * tt, n[1] + L[1] * tt, n[2] + L[2] * tt)) : 0;
        let l = smooth(-0.15, 0.95, df) * (0.52 + 0.70 * bd) * (1 - 0.45 * rs);
        l = Math.max(l, 0.13 * (bl >= 0.9 ? 1 : 0), 0.10 * (0.6 + 0.8 * bd));
        if (l < 0.04) return [0, 0, 'planet'];
        return [...ramp(0.12 + l * 0.9 + dith * 0.06, 0.16 + 0.84 * l), 'planet'];
      }
      if (bl < 1.07) return [0, 0, 'planet'];
    }
    // moon
    if (S.moon) {
      const [mx0, my0, MR] = S.moon;
      const mx = (px - mx0) / MR, my = (py - my0) / MR, ml = Math.hypot(mx, my);
      if (ml < 1) {
        const n = [mx, my, Math.sqrt(1 - ml * ml)];
        const l = smooth(-0.1, 0.9, dot3(n, L)) * (0.7 + 0.4 * noise(mx * 2.5 + 7, my * 2.5 + 7));
        return l < 0.04 ? [0, 0, 'moon'] : [...ramp(l, 0.2 + 0.65 * l), 'moon'];
      }
    }
    // sprite stars (twinkle separately)
    {
      const qx = Math.floor(px / CW), qy = Math.floor(py / CH), Bx = 17, By = 11;
      const kx = Math.floor(qx / Bx), ky = Math.floor(qy / By);
      const h = mixr(kx + 311 + (S.seed ?? 0), ky - 97), g = mixr(h >>> 9, 5);
      if (lo(g) < 0.62) {
        const atx = Math.floor(2 + (Bx - 4) * lo(h)), aty = Math.floor(2 + (By - 4) * hi(h));
        const ex = qx - kx * Bx - atx, ey = qy - ky * By - aty, m = Math.abs(ex) + Math.abs(ey);
        const big = lo(g) < 0.26;
        const id = `s${kx}_${ky}`;
        if (m < 0.5) return [big ? 6 : 5, 0.75 * calm, 'star', id, g];
        if (big && m < 1.5) return [Math.abs(ex) > 0.5 ? 3 : 11, 0.45 * calm, 'star', id, g];
      }
    }
    // dust of small stars
    {
      const qx = Math.floor(px / CW), qy = Math.floor(py / CH);
      const h = mixr(qx - 83 + (S.seed ?? 0), qy + 41), x = lo(h);
      if (x < 0.030) return [x < 0.004 ? 5 : x < 0.012 ? 2 : 1, (0.28 + 0.5 * hi(h)) * calm, 'dust'];
    }
    // nebula
    {
      const qx = (px + (S.nebShift ?? 0)) / 330, qy = py / 330;
      const w = fbm(qx + 3.1, qy + 3.1);
      const n = fbm(qx * 1.15 + w * 1.7, qy * 1.15 + w * 1.7);
      const ux = (rawx - centerx) / H, uy = (rawy - H / 2) / H;
      const bn = ux * S.band[0] + uy * S.band[1] + S.band[2];
      const env = Math.exp(-bn * bn / 0.10);
      const l = smooth(0.42, 0.70, n) * (0.25 + 0.85 * env) + dith * 0.10;
      if (l > 0.12) return [clamp(Math.floor(l * 6), 1, 5), (0.13 + 0.30 * l) * calm, 'nebula'];
    }
    return [0, 0, 'sky'];
  };
}

// ---------- drawing helpers ----------
const BG = [0.038, 0.038, 0.041];
const INK_LEVELS = 10;
function inkColor(ink) {
  const c = [0, 1, 2].map((i) => BG[i] + ink * mix([0.30, 0.30, 0.31][i], [0.93, 0.92, 0.89][i], ink));
  return '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}
const q = (ink) => clamp(Math.round(ink * INK_LEVELS), 1, INK_LEVELS);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const FONT = `ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,'Liberation Mono','DejaVu Sans Mono',monospace`;

// cells: Map key "cx,cy" -> [glyph, ink]. Writes rows of text grouped by ink level.
function rows(S, cells, attrs = '') {
  const { CW, CH, ROWS } = S;
  const byLevel = new Map();
  for (const [key, [gl, ink]] of cells) {
    if (!gl || ink <= 0.02) continue;
    const [cx, cy] = key.split(',').map(Number);
    const lv = q(ink);
    if (!byLevel.has(lv)) byLevel.set(lv, new Map());
    const m = byLevel.get(lv);
    if (!m.has(cy)) m.set(cy, []);
    m.get(cy).push([cx, RAMP[gl]]);
  }
  let out = '';
  for (const [lv, m] of [...byLevel].sort((a, b) => a[0] - b[0])) {
    out += `<g fill="${inkColor(lv / INK_LEVELS)}"${attrs}>`;
    for (const [cy, list] of [...m].sort((a, b) => a[0] - b[0])) {
      list.sort((a, b) => a[0] - b[0]);
      const x0 = list[0][0], x1 = list[list.length - 1][0];
      const line = Array(x1 - x0 + 1).fill(' ');
      for (const [cx, ch] of list) line[cx - x0] = ch;
      const yTop = (ROWS - 1 - cy) * CH; // y-up cell row → SVG y-down
      out += `<text x="${x0 * CW}" y="${(yTop + CH * 0.78).toFixed(1)}" textLength="${(x1 - x0 + 1) * CW}" lengthAdjust="spacing">${esc(line.join(''))}</text>`;
    }
    out += '</g>';
  }
  return out;
}

function picture(S, { overlay = '', panel = null, label }) {
  const { W, H, CW, CH } = S;
  const COLS = Math.ceil(W / CW), ROWS = Math.ceil(H / CH);
  S.ROWS = ROWS;
  const field = makeField(S);
  const inPanel = (cx, cy) => {
    if (!panel) return false;
    const x = (cx + 0.5) * CW, y = H - (cy + 0.5) * CH; // y-down
    return x > panel.x && x < panel.x + panel.w && y > panel.y && y < panel.y + panel.h;
  };
  const statik = new Map(), stars = new Map();
  const diskCells = [];
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
    const f = field(cx, cy);
    const dim = inPanel(cx, cy) ? 0.22 : 1;
    if (S.hole && Math.hypot((cx + 0.5) * CW - S.hole[0], (cy + 0.5) * CH - S.hole[1]) < 24 + 70) { diskCells.push([cx, cy, dim]); continue; }
    if (f[2] === 'star') {
      if (!stars.has(f[3])) stars.set(f[3], { g: f[4], cells: new Map() });
      stars.get(f[3]).cells.set(`${cx},${cy}`, [f[0], f[1] * dim]);
    } else statik.set(`${cx},${cy}`, [f[0], f[1] * dim]);
  }
  let body = rows(S, statik);
  // twinkling stars: each its own group with its own rhythm
  let tw = '';
  for (const [, st] of stars) {
    const d = (2.4 + 3.6 * hi(st.g)).toFixed(2), del = (-7 * lo(mixr(st.g, 9))).toFixed(2);
    tw += `<g class="tw" style="animation-duration:${d}s;animation-delay:${del}s">${rows(S, st.cells)}</g>`;
  }
  body += tw;
  // spinning accretion disk: N frames shown in turn
  let disk = '';
  if (S.hole) {
    const N = 12;
    for (let k = 0; k < N; k++) {
      const cells = new Map();
      for (const [cx, cy, dim] of diskCells) {
        const f = field(cx, cy, { phase: (2 * Math.PI * k) / N });
        cells.set(`${cx},${cy}`, [f[0], f[1] * dim]);
      }
      disk += `<g class="fr" style="animation-delay:${(-(N - k) * 0.2).toFixed(1)}s">${rows(S, cells)}</g>`;
    }
  }
  body += disk ? `<g>${disk}</g>` : '';
  // comet: a short streak flying across now and then
  let comet = '';
  if (S.comet) {
    const cells = new Map();
    const dir = [1, -0.42], dl = Math.hypot(...dir); dir[0] /= dl; dir[1] /= dl;
    for (let cy = -6; cy <= 6; cy++) for (let cx = -24; cx <= 3; cx++) {
      const qx = cx * CW, qy = cy * CH;
      const back = -(qx * dir[0] + qy * dir[1]), ac = Math.abs(qx * -dir[1] + qy * dir[0]);
      const g = (back >= -7 ? 1 : 0) * smooth(6 + back * 0.07, 2, ac - 2) * Math.exp(-Math.max(back, 0) / 85);
      const dith = lo(mixr(cx + 40, cy + 40)) - 0.5;
      if (g > 0.12) cells.set(`${cx + 30},${cy + 10}`, ramp(g * 0.9 + dith * 0.15, 0.25 + 0.7 * g));
    }
    const sub = { ...S, ROWS: 21 };
    comet = `<g class="comet"><g transform="translate(${-30 * CW} ${-(20 - 10) * CH})">${rows(sub, cells)}</g></g>`;
  }
  body += comet;

  let pane = '';
  if (panel) pane = `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10" fill="#0b0b0c" fill-opacity=".55" stroke="#2a2a2d"/>`;

  const css = `
text{white-space:pre}
.tw{animation:tw 4s ease-in-out infinite alternate}
@keyframes tw{0%{opacity:1}100%{opacity:.18}}
.fr{opacity:0;animation:fr 2.4s steps(1,end) infinite}
@keyframes fr{0%{opacity:1}8.33%{opacity:0}100%{opacity:0}}
.comet{opacity:0;animation:comet 16s linear infinite;animation-delay:-11s}
@keyframes comet{0%{opacity:0;transform:translate(${S.comet?.[0] ?? 0}px,${S.comet?.[1] ?? 0}px)}3%{opacity:1}17%{opacity:1}22%{opacity:0;transform:translate(${(S.comet?.[0] ?? 0) + 640}px,${(S.comet?.[1] ?? 0) + 640 * 0.42}px)}100%{opacity:0;transform:translate(${(S.comet?.[0] ?? 0) + 640}px,${(S.comet?.[1] ?? 0) + 640 * 0.42}px)}}
.cur{animation:blink 1.1s steps(1,end) infinite}
@keyframes blink{0%{opacity:1}50%{opacity:0}}
.ln{opacity:0;animation:ln 10.5s infinite}
@keyframes ln{0%{opacity:0}3%{opacity:1}30%{opacity:1}33.3%{opacity:0}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.tw,.fr,.comet,.cur,.ln{animation:none}.fr:first-child{opacity:1}.ln:first-of-type{opacity:1}}
`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xml:space="preserve" role="img" aria-label="${esc(label)}" font-family="${FONT}" font-size="${(CH * 0.9).toFixed(1)}">
<title>${esc(label)}</title>
<style>${css}</style>
<rect width="${W}" height="${H}" rx="12" fill="${inkColor(0).replace(/^#/, '#')}"/>
<defs><clipPath id="clip"><rect width="${W}" height="${H}" rx="12"/></clipPath></defs>
<g clip-path="url(#clip)">
${body}
${pane}
${overlay}
</g></svg>`;
}

// ---------- banner ----------
const CW = 9, CH = 13.5;
const banner = {
  W: 1200, H: 420, CW, CH,
  hole: [655, 120],
  planet: [985, 215, 122],
  moon: [700, 340, 26],
  comet: [90, 30],
  band: [0.55, 0.835, 0.30],
  calmCenter: 0,
  ringSq: 0.16,
  seed: 3,
};
const P = { x: 56, y: 92, w: 520, h: 236 };
const lines = ['informatics engineering', 'i build ai agent tooling', 'having fun, always learning'];
const overlay = `
<g font-size="15" fill="#989690"><text x="${P.x + 28}" y="${P.y + 42}">~/vallykrie</text><text x="${P.x + P.w - 28}" y="${P.y + 42}" text-anchor="end">[ ascii-space ]</text></g>
<text x="${P.x + 28}" y="${P.y + 108}" font-size="40" font-weight="600" fill="#ebe9e3">&gt; hi, i'm nathan<tspan class="cur">_</tspan></text>
<g font-size="19" fill="#bfbdb6">${lines.map((t, i) => `<text class="ln" x="${P.x + 28}" y="${P.y + 158}" style="animation-delay:${(i * 3.5).toFixed(1)}s">$ ${esc(t)}</text>`).join('')}</g>
<text x="${P.x + 28}" y="${P.y + 206}" font-size="14" fill="#6f6d68">// nathansudiara.com</text>`;
const out1 = picture(banner, { overlay, panel: P, label: "Hi, I'm Nathan. An ASCII space scene: a ringed planet, a black hole, a moon, twinkling stars and a comet." });

// ---------- footer ----------
const footer = { W: 1200, H: 120, CW, CH, band: [0, 1.4, -0.1], seed: 11, calmCenter: 1 };
const fover = `<text x="600" y="66" text-anchor="middle" font-size="16" fill="#bfbdb6">still learning, still shipping · thanks for stopping by<tspan class="cur" fill="#ebe9e3">_</tspan></text>`;
const fpanel = { x: 300, y: 36, w: 600, h: 46 };
const out2 = picture(footer, { overlay: fover, panel: fpanel, label: 'Still learning, still shipping. Thanks for stopping by.' });

writeFileSync(new URL('./banner.svg', import.meta.url), out1);
writeFileSync(new URL('./footer.svg', import.meta.url), out2);
console.log('banner', out1.length, 'bytes; footer', out2.length, 'bytes');
