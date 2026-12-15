// Drawing code behind the approved mockups (2026-12-15). Mockup quality: a reference for the build, not product code.
const NS = "http://www.w3.org/2000/svg";
const rng = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s)), (s ^= s + Math.imul(s ^ (s >>> 7), 61 | s)), ((s ^ (s >>> 14)) >>> 0) / 4294967296);
const area = (p) => Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0)) / 2;
const centre = (p) => { let a = 0, cx = 0, cy = 0; p.forEach(([x, y], i) => { const [u, v] = p[(i + 1) % p.length], c = x * v - u * y; a += c; cx += (x + u) * c; cy += (y + v) * c; }); return [cx / (3 * a), cy / (3 * a)]; };
function clip(p, nx, ny, o, side) {
  const out = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; const da = (a[0] * nx + a[1] * ny - o) * side, db = (b[0] * nx + b[1] * ny - o) * side;
    if (da >= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  return out;
}
function split(p, f, ang) {
  const nx = Math.cos(ang), ny = Math.sin(ang), d = p.map(([x, y]) => x * nx + y * ny); let lo = Math.min(...d), hi = Math.max(...d); const A = area(p);
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; area(clip(p, nx, ny, m, -1)) / A < f ? (lo = m) : (hi = m); }
  return [clip(p, nx, ny, lo, -1), clip(p, nx, ny, lo, 1)];
}
const longAxis = (p) => { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys) ? 0 : Math.PI / 2; };
const pts = (p) => p.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");
const CROPS = ["#5e9140", "#79a848", "#94ba55", "#e8cf45", "#4c7f3d", "#b7c765", "#c8a866", "#86a844", "#6b9a52", "#a98a58", "#d8d070"];
let uid = 0;

// ── Landing: the English countryside from a plane window ──
function landscape(el, { seed = 5, horizon = 640, sky = ["#0f2f66", "#4c86c0", "#ffd3a6"], haze = "255,221,186", wing = false, clouds = [] }) {
  const r = rng(seed), id = "l" + uid++, F = 1390 - horizon, done = [];
  const go = (p) => { const [, d] = centre(p); if (area(p) < 0.1 + 0.055 * d * (0.7 + r()) || area(p) < 0.09) return done.push(p); const [a, b] = split(p, 0.36 + r() * 0.28, longAxis(p) + (r() - 0.5) * 0.7); go(a); go(b); };
  go([[-17, 0.95], [17, 0.95], [17, 17], [-17, 17]]);
  const P = ([x, d]) => [540 + (x * 640) / d, horizon + F / d];
  let g = "";
  done.sort((a, b) => centre(b)[1] - centre(a)[1]).forEach((p, i) => {
    const q = p.map(P); if (Math.max(...q.map((v) => v[0])) < -10 || Math.min(...q.map((v) => v[0])) > 1090) return;
    const d = centre(p)[1], c = CROPS[Math.floor(r() * CROPS.length)];
    g += `<polygon points="${pts(q)}" fill="${c}" stroke="#2f5a30" stroke-width="${(7 / d).toFixed(1)}" stroke-linejoin="round"/>`;
    if (d < 7 && r() < 0.6) { const a = longAxis(p) + 0.2, nx = Math.cos(a), ny = Math.sin(a), ds = p.map(([x, y]) => x * nx + y * ny), lo = Math.min(...ds), hi = Math.max(...ds), n = 9;
      for (let k = 1; k < n; k += 2) { const s = clip(clip(p, nx, ny, lo + ((hi - lo) * k) / n, 1), nx, ny, lo + ((hi - lo) * (k + 1)) / n, -1); if (s.length > 2) g += `<polygon points="${pts(s.map(P))}" fill="#fff" opacity=".13"/>`; } }
    if (d < 9) p.forEach((a, j) => { const b = p[(j + 1) % p.length]; for (let k = 0; k < 3; k++) if (r() < 0.45) { const t = r(), [x, y] = P([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), s = (13 + r() * 12) / d; g += `<ellipse cx="${x + s * 0.7}" cy="${y + s * 0.3}" rx="${s * 1.2}" ry="${s * 0.55}" fill="#1c3a22" opacity=".35"/><ellipse cx="${x}" cy="${y - s * 0.4}" rx="${s}" ry="${s * 0.85}" fill="${r() < 0.5 ? "#2f6a35" : "#3f7d3b"}"/>`; } });
  });
  const cloud = ([x, y, s, o = 0.95]) => `<g filter="url(#${id}b)" opacity="${o}" transform="translate(${x} ${y}) scale(${s})"><ellipse rx="190" ry="34" cy="26" fill="#f4e6df"/><circle cx="-80" r="52" fill="#fff"/><circle cx="-10" cy="-24" r="74" fill="#fff"/><circle cx="76" cy="-4" r="56" fill="#fff"/><ellipse rx="180" ry="30" cy="18" fill="#fff"/></g>`;
  el.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 1080 1350" aria-hidden="true"><defs>
    <linearGradient id="${id}s" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".8" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
    <linearGradient id="${id}h" x2="0" y2="1"><stop stop-color="rgb(${haze})" stop-opacity=".96"/><stop offset=".3" stop-color="rgb(${haze})" stop-opacity=".42"/><stop offset="1" stop-color="rgb(${haze})" stop-opacity="0"/></linearGradient>
    <linearGradient id="${id}w" x1="1" x2="0"><stop stop-color="#f6f8fb"/><stop offset="1" stop-color="#b9c7d6"/></linearGradient>
    <filter id="${id}b" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="9"/></filter></defs>
    <rect width="1080" height="${horizon + 2}" fill="url(#${id}s)"/><rect y="${horizon}" width="1080" height="${1350 - horizon}" fill="#5e9140"/>${g}
    <rect y="${horizon - 1}" width="1080" height="420" fill="url(#${id}h)"/>${clouds.map(cloud).join("")}
    ${wing ? `<path d="M1090 ${wing} L520 ${wing - 92} L486 ${wing - 76} L1090 ${wing + 190}Z" fill="url(#${id}w)"/><path d="M1090 ${wing + 96} L640 ${wing - 24} L630 ${wing - 14} L1090 ${wing + 122}Z" fill="#8ea1b5" opacity=".6"/><path d="M486 ${wing - 76} L436 ${wing - 196} L466 ${wing - 202} L548 ${wing - 88}Z" fill="#e8402f"/>` : ""}</svg>`);
}
// Fields sized by the number of jobs, seen from straight above.
function fieldChart(el, data, top) {
  const r = rng(23), id = "f" + uid++, out = []; const tot = (a) => a.reduce((s, x) => s + x[1], 0);
  { const [a, b] = split([[-20, top], [1096, top], [1096, 1356], [-20, 1356]], data[0][1] / tot(data), 0.07); out.push([a, data[0]]); let rest = b; data.slice(1).forEach((x, i, l) => { if (i === l.length - 1) return out.push([rest, x]); const [p, q] = split(rest, x[1] / tot(l.slice(i)), Math.PI / 2 + [0.12, -0.1, 0.07][i]); out.push([p, x]); rest = q; }); }
  const cols = ["#4c8a3d", "#e8cf45", "#8db64e", "#c8a866", "#5f9c4a", "#d3d36b"]; let g = "", defs = "", trees = "";
  out.forEach(([p, [name, n]], i) => { const c = cols[i % cols.length];
    defs += `<pattern id="${id}${i}" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(${20 + i * 37})"><rect width="30" height="30" fill="${c}"/><rect width="13" height="30" fill="#fff" opacity=".12"/></pattern>`;
    g += `<polygon points="${pts(p)}" fill="url(#${id}${i})" stroke="#2c5a30" stroke-width="13" stroke-linejoin="round"/>`;
    p.forEach((a, j) => { const b = p[(j + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < L / 30; k++) if (r() < 0.6) { const t = r(), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, s = 9 + r() * 12; trees += `<circle cx="${x + 7}" cy="${y + 8}" r="${s}" fill="#16331c" opacity=".35"/><circle cx="${x}" cy="${y}" r="${s}" fill="${r() < 0.5 ? "#2f6a35" : "#437f3d"}"/>`; } });
    const [x, y] = centre(p), big = n > 100, dark = "#13291a";
    out[i].label = big ? `<text x="${x}" y="${y - 20}" text-anchor="middle" fill="#fff" font-weight="700"><tspan font-size="230" letter-spacing="-8">${n}</tspan><tspan x="${x}" dy="76" font-size="72">${name}</tspan></text>` : `<text x="${x}" y="${y + 20}" text-anchor="middle" fill="${dark}" font-weight="700" font-size="46"><tspan font-size="74" letter-spacing="-2">${n}</tspan> ${name}</text>`; });
  const plane = `<g transform="translate(250 ${top + 690}) rotate(38) scale(1.35)" fill="#0c2213" opacity=".42"><path d="M0-62c7 0 9 14 9 26v22l52 32v12L9 15v26l17 13v9L0 56l-26 7v-9l17-13V15l-52 15V18L-9-14v-22c0-12 2-26 9-26z"/></g>`;
  el.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 1080 1350" aria-hidden="true" style="font-family:Familjen Grotesk"><defs>${defs}<filter id="${id}c" x="-20%" y="-40%" width="140%" height="200%"><feGaussianBlur stdDeviation="16"/></filter></defs>${g}${trees}${plane}${out.map((o) => o.label).join("")}
    <rect width="1080" height="${top - 10}" fill="#fff"/><g filter="url(#${id}c)" fill="#fff">${Array.from({ length: 15 }, (_, i) => `<circle cx="${i * 80 - 20}" cy="${top - 26 + 22 * Math.sin(i * 1.9)}" r="${56 + 20 * Math.sin(i * 2.7)}"/>`).join("")}</g></svg>`);
}


const tint = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const put = (el, inner) => el.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 1080 1350" aria-hidden="true">${inner}</svg>`);
let n3 = 0;

// ── Your name here: a worker from the chin down, wearing an ID badge ──
function worker(el, { bg, cloth, skin, kind }) {
  const k = "w" + n3++, dark = tint(cloth, -0.32), light = tint(cloth, 0.16);
  const body = "M-20 1370V452C40 352 240 318 402 232L540 500 678 232C840 318 1040 352 1100 452V1370Z";
  let s = `<defs><linearGradient id="${k}c" x2="1" y2=".25"><stop stop-color="${light}"/><stop offset=".5" stop-color="${cloth}"/><stop offset="1" stop-color="${tint(cloth, -0.18)}"/></linearGradient>
    <linearGradient id="${k}n" x2="0" y2="1"><stop stop-color="${tint(skin, -0.5)}"/><stop offset=".42" stop-color="${tint(skin, -0.14)}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
    <filter id="${k}b" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="20"/></filter><clipPath id="${k}p"><path d="${body}"/></clipPath></defs>
    <rect width="1080" height="1350" fill="${bg}"/>
    <path d="M412-20C424 110 420 180 384 244L540 560 696 244C660 180 656 110 668-20Z" fill="url(#${k}n)"/>
    <path d="M470 250C500 290 525 300 540 330 555 300 580 290 610 250" fill="none" stroke="${tint(skin, -0.3)}" stroke-width="9" stroke-linecap="round" opacity=".55"/>
    <path d="${body}" fill="url(#${k}c)"/><g clip-path="url(#${k}p)"><g filter="url(#${k}b)" fill="none" stroke="${dark}" opacity=".6"><path d="M130 380C190 620 120 900 170 1370" stroke-width="26"/><path d="M950 380C890 620 960 900 910 1370" stroke-width="26"/><path d="M40 760C90 900 60 1100 90 1370" stroke-width="30"/><path d="M1040 760C990 900 1020 1100 990 1370" stroke-width="30"/></g>`;
  if (kind === "hivis") {
    const band = (d) => `<path d="${d}" stroke="#ffe94a" stroke-width="118" fill="none"/><path d="${d}" stroke="#d9dee6" stroke-width="74" fill="none"/><path d="${d}" stroke="#fff" stroke-width="20" fill="none" opacity=".8"/>`;
    s += band("M190 300C200 600 190 1000 190 1400") + band("M890 300C880 600 890 1000 890 1400") + band("M-20 1010H1100") + `<path d="M540 490V1370" stroke="#2b2f3a" stroke-width="14"/>`;
  }
  s += `</g>`;
  if (kind === "scrubs") s += `<g clip-path="url(#${k}p)"><path d="M398 226L540 506 682 226" fill="none" stroke="${dark}" stroke-width="40" stroke-linejoin="miter"/><path d="M404 224L540 492 676 224" fill="none" stroke="${light}" stroke-width="26"/></g>
    <path d="M352 250C250 420 72 520 66 760S62 900 62 960" fill="none" stroke="#182033" stroke-width="27" stroke-linecap="round"/><path d="M346 262C250 420 78 530 72 760" fill="none" stroke="#5b6b8c" stroke-width="6" stroke-linecap="round"/>
    <path d="M728 250C830 420 1010 520 1012 760S960 960 900 1000" fill="none" stroke="#182033" stroke-width="27" stroke-linecap="round"/><path d="M734 262C830 420 1004 530 1006 760" fill="none" stroke="#5b6b8c" stroke-width="6" stroke-linecap="round"/>
    <circle cx="62" cy="1010" r="62" fill="#8d99aa"/><circle cx="62" cy="1010" r="50" fill="#dfe5ec"/><circle cx="62" cy="1010" r="34" fill="#b4bfcd"/><path d="M30 988a38 38 0 0 1 40-20" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  else s += `<path d="M402 232L540 500 440 560 330 270Z" fill="${dark}"/><path d="M678 232L540 500 640 560 750 270Z" fill="${dark}"/>`;
  // lanyard
  s += `<path d="M418 236L532 566M662 236L548 566" stroke="#14172b" stroke-width="34"/><path d="M418 236L532 566M662 236L548 566" stroke="#fff" stroke-width="3" opacity=".35"/><rect x="514" y="546" width="52" height="60" rx="12" fill="#c3ccd8"/><rect x="524" y="556" width="32" height="18" rx="6" fill="#7d8899"/>`;
  put(el, s);
}

