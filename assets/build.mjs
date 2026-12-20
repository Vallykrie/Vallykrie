// Builds the animated ASCII space SVGs for the GitHub profile README.
// The scene is a port of the ascii-space mod's shader (same hash, noise, planet,
// ring, moon, comet, stars and nebula), drawn as rows of monospace text.
// Run: node assets/build.mjs  → rewrites banner.svg and footer.svg next to this file
import { writeFileSync, readFileSync } from 'node:fs';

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

function picture(S, { overlay = '', panel = null, label, css: extraCss = '' }) {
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
    const dim = inPanel(cx, cy) ? (panel.dim ?? 0.22) : 1;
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
  if (panel && !panel.ascii) pane = `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10" fill="#0b0b0c" fill-opacity=".55" stroke="#2a2a2d"/>`;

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
.ty{animation:ty .01s linear backwards}
@keyframes ty{from{opacity:0}to{opacity:0}}
.tp{opacity:0;animation:tp 1s linear 1 none}
@keyframes tp{0%{opacity:1}100%{opacity:1}}
.pl{opacity:.55;animation:pl 9s ease-in-out infinite}
@keyframes pl{0%{opacity:.55}6%{opacity:1}14%{opacity:.55}100%{opacity:.55}}
.ln:first-child,.fr:first-child{opacity:1}
@keyframes ln{0%{opacity:0}3%{opacity:1}30%{opacity:1}33.3%{opacity:0}100%{opacity:0}}
${extraCss}
@media (prefers-reduced-motion:reduce){.tw,.fr,.comet,.cur,.ln,.pl,.wl,.mf,.wf,.rk{animation:none}.ty{opacity:1;animation:none}.tp{display:none}.pl{opacity:.8}.fr:first-child{opacity:1}.ln:first-of-type{opacity:1}}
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
const overlay = () => frame(P.x, P.y, P.w, P.h, '~/vallykrie') + `
<text x="${P.x + P.w - 28}" y="${P.y + 42}" font-size="15" fill="#6f6d68" text-anchor="end">[ ascii-space ]</text>
<text x="${P.x + 28}" y="${P.y + 104}" font-size="40" font-weight="600" fill="#ebe9e3">&gt; hi, i'm nathan<tspan class="cur">_</tspan></text>
<g font-size="19" fill="#bfbdb6">${lines.map((t, i) => `<text class="ln" x="${P.x + 28}" y="${P.y + 154}" style="animation-delay:${(i * 3.5).toFixed(1)}s">$ ${esc(t)}</text>`).join('')}</g>
<text x="${P.x + 28}" y="${P.y + 202}" font-size="14" fill="#6f6d68">// nathansudiara.com</text>`;

// ---------- footer ----------
const footer = { W: 1200, H: 120, CW, CH, band: [0, 1.4, -0.1], seed: 11, calmCenter: 1 };


// ---------- shared pieces for the panels ----------
const ICONS = JSON.parse(readFileSync(new URL('./icons.json', import.meta.url), 'utf8'));
const DIM = '#4a4946', MUTED = '#6f6d68', GREY = '#989690', SOFT = '#bfbdb6', BRIGHT = '#ebe9e3';
function icon(slug, x, y, size, attrs = '') {
  const ic = ICONS[slug];
  const vb = ic.viewBox.split(' ').map(Number);
  return `<g transform="translate(${x} ${y}) scale(${(size / vb[2]).toFixed(4)})"${attrs}>${ic.d.map((d) => `<path d="${d}"/>`).join('')}</g>`;
}
// x positions for n characters on a fixed grid (explicit per-glyph x works the same in every browser)
const xs = (x, n, fw) => Array.from({ length: n }, (_, i) => +(x + i * fw).toFixed(1)).join(' ');
const gridText = (str, x, y, fw, attrs = '') => `<text x="${xs(x, str.length, fw)}" y="${y}"${attrs}>${esc(str)}</text>`;
// An ASCII box: +-- title ---+, | sides |, +------+  (fw = character width of the frame font)
function frame(x, y, w, h, title = '', { fw = 9, fs = 15, step = 13.5, color = DIM, tcolor = GREY } = {}) {
  const cols = Math.round(w / fw);
  let o = `<g font-size="${fs}" fill="${color}">`;
  if (title) {
    const lead = '+-- ', rest = ' ' + '-'.repeat(Math.max(0, cols - lead.length - title.length - 2)) + '+';
    o += gridText(lead, x, y, fw) + gridText(title, x + lead.length * fw, y, fw, ` fill="${tcolor}"`) + gridText(rest, x + (lead.length + title.length) * fw, y, fw);
  } else o += gridText('+' + '-'.repeat(cols - 2) + '+', x, y, fw);
  for (let yy = y + step; yy < y + h - step * 0.5; yy += step) {
    o += `<text x="${x}" y="${yy.toFixed(1)}">|</text><text x="${x + (cols - 1) * fw}" y="${yy.toFixed(1)}">|</text>`;
  }
  o += gridText('+' + '-'.repeat(cols - 2) + '+', x, y + h, fw) + '</g>';
  return o;
}
// Looping timelines: each element is visible only in its window [t0, t1) of a period T.
// `base` elements stay visible where animation never runs (static renderers, reduced motion).
function timeline(T) {
  let css = '', n = 0;
  const pct = (t) => Math.min(100, Math.max(0, (t / T) * 100)).toFixed(3);
  return {
    get css() { return css; },
    attr(t0, t1, base = false) {
      const id = `w${n++}`;
      const p0 = +pct(t0), p1 = +pct(t1);
      css += `@keyframes ${id}{0%{opacity:${p0 <= 0 ? 1 : 0}}${p0 > 0 ? `${(p0 - 0.001).toFixed(3)}%{opacity:0}${p0}%{opacity:1}` : ''}${(p1 - 0.001).toFixed(3)}%{opacity:1}${p1 < 100 ? `${p1}%{opacity:0}100%{opacity:0}` : ''}}\n`;
      return ` class="wl" style="${base ? '' : 'opacity:0;'}animation:${id} ${T}s linear infinite"`;
    },
  };
}
// a command typed out within a looping timeline; returns the svg and the time typing ended
function typeLoop(tl, text, x, y, start, stop, attrs = '', cps = 16, base = false) {
  let svg = '';
  const n = text.length;
  for (let k = 1; k < n; k++) {
    if (text[k - 1] === ' ') continue;
    const t0 = start + (k - 1) / cps;
    let k2 = k + 1; while (k2 < n && text[k2 - 1] === ' ') k2++;
    svg += `<text${tl.attr(t0, start + (k2 - 1) / cps)} x="${x}" y="${y}"${attrs}>${esc(text.slice(0, k))}</text>`;
  }
  const end = start + (n - 1) / cps;
  svg += `<text${tl.attr(end, stop, base)} x="${x}" y="${y}"${attrs}>${esc(text)}</text>`;
  return { svg, end };
}
// N frames shown in turn over T seconds
function frames(list, T, name) {
  const N = list.length, step = (100 / N).toFixed(4);
  const css = `.${name}{opacity:0;animation:${name} ${T}s steps(1,end) infinite}.${name}:first-child{opacity:1}@keyframes ${name}{0%{opacity:1}${step}%{opacity:0}100%{opacity:0}}\n`;
  const svg = `<g>${list.map((f, k) => `<g class="${name}" style="animation-delay:${(-(N - k) * T / N).toFixed(3)}s">${f}</g>`).join('')}</g>`;
  return { svg, css };
}
// Text that types itself out once. Each prefix ("$", "$ w", "$ wh"...) is its own <text>,
// shown only for its moment; the full text then stays. (Animating opacity on <tspan>
// is not repainted reliably, so only whole <text> elements are animated.)
function typed(text, x, y, start, attrs = '', cps = 18) {
  let svg = '';
  const n = text.length;
  for (let k = 1; k < n; k++) {
    if (text[k - 1] === ' ') continue; // a prefix ending in a space looks like the one before it
    const t0 = start + (k - 1) / cps;
    let k2 = k + 1; while (k2 < n && text[k2 - 1] === ' ') k2++;
    const t1 = start + (k2 - 1) / cps;
    svg += `<text class="tp" x="${x}" y="${y}"${attrs} style="animation-delay:${t0.toFixed(2)}s;animation-duration:${(t1 - t0).toFixed(2)}s">${esc(text.slice(0, k))}</text>`;
  }
  const end = start + (n - 1) / cps;
  svg += `<text class="ty" x="${x}" y="${y}"${attrs} style="animation-delay:${end.toFixed(2)}s">${esc(text)}</text>`;
  return { svg, end };
}
const appear = (text, x, y, at, attrs = '') => `<text class="ty" x="${x}" y="${y}"${attrs} style="animation-delay:${at.toFixed(2)}s">${esc(text)}</text>`;
const sky = (W, H, seed, extra = {}) => ({ W, H, CW, CH, band: [0.2, 1, 0.9], seed, calmCenter: 0, ...extra });

// ---------- link buttons ----------
const BUTTONS = [
  ['portfolio', 'vercel', 'portfolio'],
  ['instagram', 'instagram', 'instagram'],
  ['discord', 'discord', 'discord'],
  ['linkedin', 'linkedin', 'linkedin'],
];
const buttonSvgs = BUTTONS.map(([file, slug, label], i) => {
  const W = 288, H = 66;
  const ov = frame(8, 16, 272, 40, '', { fs: 15 }) +
    `<g fill="${SOFT}">${icon(slug, 30, 22, 22)}</g>` +
    `<text x="66" y="40" font-size="18" fill="${BRIGHT}">&gt; ${label}</text>` +
    `<text x="258" y="40" font-size="16" fill="${GREY}" text-anchor="end">-&gt;<tspan class="cur" style="animation-delay:${(i * 0.27).toFixed(2)}s">_</tspan></text>`;
  return [file, picture(sky(W, H, 20 + i), { overlay: ov, panel: { x: 8, y: 8, w: 272, h: 50, ascii: true, dim: 0.3 }, label: `${label}` })];
});

// ---------- whoami: a looping terminal + a rotating ASCII moon ----------
// A sphere whose surface turns: N frames, light fixed from the upper left.
function spinMoon(W, H, Cx, CyDown, R, N, T) {
  const ROWS = Math.ceil(H / CH), S = { CW, CH, ROWS }, Cy = H - CyDown;
  const list = [];
  for (let k = 0; k < N; k++) {
    const cells = new Map(), ph = (2 * Math.PI * k) / N;
    for (let cy = Math.floor((Cy - R) / CH) - 1; cy <= Math.ceil((Cy + R) / CH) + 1; cy++) {
      for (let cx = Math.floor((Cx - R) / CW) - 1; cx <= Math.ceil((Cx + R) / CW) + 1; cx++) {
        const bx = ((cx + 0.5) * CW - Cx) / R, by = ((cy + 0.5) * CH - Cy) / R, r2 = bx * bx + by * by;
        if (r2 >= 1) continue;
        const nz = Math.sqrt(1 - r2), lon = Math.atan2(bx, nz) + ph, lat = Math.asin(by);
        const tx = noise(Math.cos(lon) * 1.7 + 9, Math.sin(lon) * 1.7 + 9 + lat * 2.4);
        const cr = noise(Math.cos(lon) * 4.2 + 2, Math.sin(lon) * 4.2 + 2 + lat * 5.5);
        let l = smooth(-0.15, 0.95, dot3([bx, by, nz], L)) * (0.55 + 0.9 * (tx - 0.35));
        if (cr > 0.66) l *= 0.45;
        l = clamp(Math.max(l, r2 > 0.8 ? 0.11 : 0.07), 0, 1);
        const dith = lo(mixr(cx, cy)) - 0.5;
        cells.set(`${cx},${cy}`, ramp(l + dith * 0.06, 0.18 + 0.8 * l));
      }
    }
    list.push(rows(S, cells));
  }
  return frames(list, T, 'mf');
}

let who;
{
  const W = 1200, H = 236, x = 76, T = 24, SCENE = 8;
  const tl = timeline(T);
  const scenes = [
    ['$ whoami', ['nathan · informatics engineering', 'i build ai agent tooling', 'status: having fun, always learning']],
    ['$ cat now.txt', ['building the notch: the macbook notch as a home for ai agents', 'thesis: xauusd + machine learning', 'shipping multi-agent plugins for claude code, codex, gemini']],
    ['$ ls ~/orgs', ['hology-8   mmd-desa-tingal-2025   kecebong-apple-dev', 'quack-fight   gdc-ada-uc   pawsona-m03']],
  ];
  let o = frame(40, 34, 1120, 180, '~/vallykrie');
  scenes.forEach(([cmd, out], si) => {
    const s0 = si * SCENE, stop = s0 + SCENE - 0.4, base = si === 0;
    const c = typeLoop(tl, cmd, x, 74, s0 + 0.4, stop, ` font-size="20" fill="${BRIGHT}"`, 14, base);
    out.forEach((t, i) => { o += `<text${tl.attr(c.end + 0.35 + i * 0.3, stop, base)} x="${x}" y="${110 + i * 30}" font-size="19" fill="${SOFT}">${esc(t)}</text>`; });
    const pAt = c.end + 0.35 + out.length * 0.3 + 0.2, py = 110 + 3 * 30 + 6;
    o += c.svg + `<g${tl.attr(pAt, stop, base)}><text x="${x}" y="${py}" font-size="19" fill="${GREY}">$</text><text class="cur" x="${x + 23}" y="${py}" font-size="19" fill="${BRIGHT}">_</text></g>`;
  });
  const moon = spinMoon(W, H, 1010, 122, 82, 30, 9);
  o = moon.svg + o;
  who = picture(sky(W, H, 31), {
    overlay: o, css: tl.css + moon.css, panel: { x: 40, y: 34, w: 860, h: 180, ascii: true, dim: 0.25 },
    label: 'whoami: nathan, informatics engineering. I build AI agent tooling. Status: having fun, always learning. Now: building The Notch; thesis on XAUUSD and machine learning; multi-agent plugins for Claude Code, Codex and Gemini. A rotating ASCII moon.',
  });
}

// ---------- launch: a rocket at warp, with a little launch sequence ----------
let launch;
{
  const W = 1200, H = 250, x = 76, T = 12;
  const tl = timeline(T);
  let o = frame(40, 34, 1120, 196, '~/launch');
  const c = typeLoop(tl, '$ ./launch --next-project', x, 78, 0.3, T - 0.3, ` font-size="20" fill="${BRIGHT}"`, 16, true);
  o += c.svg;
  const p0 = c.end + 0.3, dt = 0.14, STEPS = 20;
  for (let j = 0; j <= STEPS; j++) {
    const bar = `fueling   [${'#'.repeat(j)}${'.'.repeat(STEPS - j)}] ${String(j * 5).padStart(3)}%`;
    const t0 = p0 + j * dt, t1 = j === STEPS ? T - 0.3 : p0 + (j + 1) * dt;
    o += `<text${tl.attr(t0, t1, j === STEPS)} x="${x}" y="118" font-size="18" fill="${SOFT}">${esc(bar)}</text>`;
  }
  const pEnd = p0 + (STEPS + 1) * dt;
  o += `<text${tl.attr(pEnd + 0.3, T - 0.3, true)} x="${x}" y="152" font-size="18" fill="${GREY}">systems   ........................ ok</text>`;
  o += `<g${tl.attr(pEnd + 0.9, T - 0.3, true)}><text x="${x}" y="194" font-size="22" font-weight="600" fill="${BRIGHT}">&gt; liftoff! see you in orbit</text><text class="cur" x="${x + 382}" y="194" font-size="22" fill="${BRIGHT}">_</text></g>`;

  // ---- a hand-drawn ASCII rocket cruising right, a flickering plume and speed streaks behind it ----
  const ROWS = Math.ceil(H / CH), S = { CW, CH, ROWS };
  const ART = [
    "           __",
    "           \\ `.",
    "            \\  `.",
    "     ________\\___`.________________",
    "    /  ||  |                       ``--._",
    "]==|   ||  |    .-.   .-.                ``-.",
    "]==|   ||  |   ( o ) ( o )   V-01            >",
    "]==|   ||  |    `-'   `-'                ..-'",
    "    \\__||__|_/___,'________________..--''",
    "            /  ,'",
    "           /_,'",
  ];
  const AC = 82, AR = 4;                                    // art's first column and first row (y-down)
  const key = (x, y) => `${Math.floor(x / CW)},${ROWS - 1 - Math.floor(y / CH)}`;
  const mask = new Set();
  // role of each glyph: portholes bright, engine bells dim, the rest is the hull outline
  const role = (r, c) => (c < 3 ? 'eng' : r >= 5 && r <= 7 && c >= 15 && c <= 25 ? 'win' : r === 6 && c >= 29 && c <= 32 ? 'tag' : 'hull');
  const COL = { hull: inkColor(0.86), win: inkColor(1), eng: inkColor(0.55), tag: inkColor(0.5) };
  let art = '';
  ART.forEach((line, r) => {
    const y = ((AR + r) * CH + CH * 0.78).toFixed(1);
    const first = line.search(/\S/), last = line.length - 1;
    for (let c = first - 1; c <= last + 1; c++) mask.add(`${AC + c},${ROWS - 1 - (AR + r)}`);
    for (const k of ['eng', 'hull', 'win', 'tag']) {
      const only = [...line].map((ch, c) => (role(r, c) === k ? ch : ' ')).join('');
      if (only.trim()) art += gridText(only, AC * CW, y, CW, ` fill="${COL[k]}"`);
    }
  });
  // exhaust from the bells: hot core, flickering edges; frame k shifts the noise
  const NX = AC * CW, NY = (AR + 6 + 0.5) * CH;
  const box = { x0: 590, x1: NX - 2, y0: 48, y1: 222 };
  function plume(x, y, cx, cy, k) {
    const b = NX - x, d = y - NY;
    if (b < 0) return null;
    const w = 20 + 0.2 * b, ad = Math.abs(d);
    if (ad > w) return null;
    const core = 1 - ad / w, fl = noise(b * 0.05 - k * 1.7, d * 0.09 + k * 0.9);
    const I = Math.exp(-b / 85) * (0.45 + 0.75 * fl) * (0.3 + 0.7 * core * core) * 1.3;
    if (I < 0.1) return null;
    return ramp(Math.min(1, I) + (lo(mixr(cx * 3 + k, cy)) - 0.5) * 0.12, 0.3 + 0.7 * Math.min(1, I));
  }
  const NF = 10, plumes = Array.from({ length: NF }, () => new Map());
  for (let cy = Math.floor(box.y0 / CH); cy * CH < box.y1; cy++) for (let cx = Math.floor(box.x0 / CW); cx * CW < box.x1; cx++) {
    const x = (cx + 0.5) * CW, y = (cy + 0.5) * CH, kk = key(x, y);
    if (mask.has(kk)) continue;
    for (let k = 0; k < NF; k++) { const p = plume(x, y, cx, cy, k); if (p) { plumes[k].set(kk, p); mask.add(kk); } }
  }
  const pl = frames(plumes.map((m) => rows(S, m)), 0.9, 'rk');
  // speed streaks rushing left past the ship (seamless: whole passes per loop)
  const SX0 = 590, SX1 = 1152, SEG = SX1 - SX0, NS = 14;
  const stars = Array.from({ length: 46 }, (_, i) => { const h = mixr(i + 900, 23), g = mixr(h >>> 5, 11); return { y: 50 + 170 * lo(h), u: hi(h), v: lo(g) < 0.6 ? 1 : 2, b: 0.25 + 0.55 * hi(g) }; });
  const streaks = [];
  for (let k = 0; k < NS; k++) {
    const cells = new Map();
    for (const st of stars) {
      const x0 = SX1 - ((st.u + (k / NS) * st.v) % 1) * SEG, len = st.v === 2 ? 4 : 1;
      for (let j = 0; j < len; j++) {
        const x = x0 + j * CW;
        if (x < SX0 || x > SX1) continue;
        const kk = key(x, st.y);
        if (mask.has(kk)) continue;
        cells.set(kk, [st.v === 2 ? (j === 0 ? 4 : 3) : 1, st.b * (1 - j * 0.25)]);
      }
    }
    streaks.push(rows(S, cells));
  }
  const wf = frames(streaks, 2.8, 'wf');
  pl.css += '.bob{animation:bob 3.2s ease-in-out infinite}@keyframes bob{0%,100%{transform:translateY(-2px)}50%{transform:translateY(2px)}}@media (prefers-reduced-motion:reduce){.bob{animation:none}}';
  o = wf.svg + o + `<g class="bob">${pl.svg}${art}</g>`;
  launch = picture(sky(W, H, 53), {
    overlay: o, css: tl.css + wf.css + pl.css, panel: { x: 40, y: 34, w: 1120, h: 196, ascii: true, dim: 0.22 },
    label: 'Launch: $ ./launch --next-project. Fueling to 100%, systems ok, liftoff! see you in orbit. An ASCII rocket cruising through speed streaks, its exhaust flickering.',
  });
}

// ---------- toolbox, by role ----------
let tool;
{
  // [icon slug or null, label, short text for logo-less tiles]
  const groups = [
    ['languages', [['typescript', 'typescript'], ['javascript', 'javascript'], ['python', 'python'], ['swift', 'swift'], ['go', 'go'], ['kotlin', 'kotlin'], ['java', 'java'], ['csharp', 'c#'], ['gnubash', 'bash'], ['latex', 'latex']]],
    ['frontend', [['react', 'react'], ['nextdotjs', 'next.js'], ['vite', 'vite'], ['tailwindcss', 'tailwind'], ['shadcnui', 'shadcn/ui'], ['radixui', 'radix'], ['framer', 'motion'], ['greensock', 'gsap'], ['threedotjs', 'three.js'], ['reactquery', 'tanstack'], ['html5', 'html5'], ['css', 'css']]],
    ['backend', [['gin', 'gin'], ['fastapi', 'fastapi'], ['postgresql', 'postgres'], ['mongodb', 'mongodb'], ['redis', 'redis'], ['firebase', 'firebase'], ['pocketbase', 'pocketbase'], ['jsonwebtokens', 'jwt'], ['googlecloud', 'gcp'], ['docker', 'docker']]],
    ['ios+macos', [['xcode', 'xcode'], [null, 'swiftui', 'UI'], [null, 'uikit', 'UIK'], [null, 'appkit', 'AK'], [null, 'swiftdata', 'SD'], [null, 'cloudkit', 'CK'], [null, 'combine', 'CB'], [null, 'charts', 'CH'], ['apple', 'ios'], ['macos', 'macos']]],
    ['mobile', [['android', 'android'], ['kotlin', 'kotlin'], ['expo', 'expo'], ['react', 'react native'], ['firebase', 'firebase']]],
    ['data', [['jupyter', 'jupyter'], ['pandas', 'pandas'], ['numpy', 'numpy'], [null, 'matplotlib', 'plt'], ['scikitlearn', 'scikit-learn'], [null, 'xgboost', 'XGB']]],
    ['ai+ml', [['tensorflow', 'tensorflow'], ['keras', 'keras'], ['opencv', 'opencv'], ['mediapipe', 'mediapipe'], [null, 'core ml', 'ML'], [null, 'vision', 'VN'], [null, 'apple fm', 'FM'], ['googlegemini', 'gemini'], ['claude', 'claude code'], [null, 'codex', '&gt;_']]],
    ['game dev', [['unity', 'unity'], ['csharp', 'c#'], [null, 'spritekit', 'SK'], [null, 'gameplaykit', 'GK'], [null, 'gamekit', 'GC'], [null, 'shaders', 'FX']]],
    ['tools', [['git', 'git'], ['github', 'github'], ['vercel', 'vercel'], ['figma', 'figma'], ['homebrew', 'homebrew'], ['ghostty', 'ghostty'], ['zsh', 'zsh']]],
  ];
  const x0 = 76, stepX = 88, perRow = 12, rowH = 92, labelH = 30, gap = 14, W = 1200;
  let y = 120, n = 0;
  const total = groups.reduce((a, g) => a + g[1].length, 0);
  let body = '';
  for (const [name, items] of groups) {
    body += `<text x="${x0}" y="${y}" font-size="15" fill="${GREY}">${esc(name)}/ <tspan fill="${MUTED}">(${items.length})</tspan></text>`;
    items.forEach(([slug, label, abbr], i) => {
      const r = Math.floor(i / perRow), cx = x0 + 22 + (i % perRow) * stepX, gy = y + 16 + r * rowH;
      const delay = (n++ / total) * 12;
      const art = slug
        ? `<g fill="${SOFT}">${icon(slug, cx - 18, gy, 36)}</g>`
        : `<rect x="${cx - 18}" y="${gy}" width="36" height="36" rx="7" fill="none" stroke="${SOFT}" stroke-width="2"/><text x="${cx}" y="${gy + 23}" font-size="${abbr.length > 2 ? 11.5 : 14}" font-weight="700" fill="${SOFT}" text-anchor="middle">${abbr}</text>`;
      body += `<g class="pl" style="animation-delay:${delay.toFixed(2)}s">${art}<text x="${cx}" y="${gy + 56}" font-size="11.5" fill="${GREY}" text-anchor="middle">${esc(label)}</text></g>`;
    });
    y += labelH + Math.ceil(items.length / perRow) * rowH + gap;
  }
  const H = y + 10, fh = H - 34 - 22;
  const o = frame(40, 34, 1120, fh, '~/toolbox') + `<text x="${x0}" y="76" font-size="20" fill="${BRIGHT}">$ ls ~/toolbox --by-role<tspan class="cur">_</tspan></text>` + body;
  const alt = 'Toolbox by role. ' + groups.map(([g, it]) => `${g}: ${it.map((t) => t[1]).join(', ')}`).join('. ') + '.';
  tool = picture(sky(W, H, 47), { overlay: o, css: '.pl{animation-duration:12s}', panel: { x: 40, y: 34, w: 1120, h: fh, ascii: true, dim: 0.25 }, label: alt });
}

const out1 = picture(banner, { overlay: overlay(), panel: { ...P, ascii: true, dim: 0.2 }, label: "Hi, I'm Nathan. An ASCII space scene: a ringed planet, a black hole, a moon, twinkling stars and a comet." });
const fpanel = { x: 300, y: 32, w: 600, h: 54 };
const fover = frame(fpanel.x, fpanel.y, fpanel.w, fpanel.h) + `<text x="600" y="66" text-anchor="middle" font-size="16" fill="#bfbdb6">still learning, still shipping · thanks for stopping by<tspan class="cur" fill="#ebe9e3">_</tspan></text>`;
const out2 = picture(footer, { overlay: fover, panel: { ...fpanel, ascii: true, dim: 0.2 }, label: 'Still learning, still shipping. Thanks for stopping by.' });

const OUT = { 'banner.svg': out1, 'footer.svg': out2, 'whoami.svg': who, 'toolbox.svg': tool, 'launch.svg': launch };
for (const [f, svg] of buttonSvgs) OUT[`btn-${f}.svg`] = svg;
for (const [f, svg] of Object.entries(OUT)) { writeFileSync(new URL(`./${f}`, import.meta.url), svg); console.log(f.padEnd(18), svg.length, 'bytes'); }
