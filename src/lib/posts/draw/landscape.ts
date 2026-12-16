// The UK's fields from a plane window. The land is cut into fields on a flat plan, then each is drawn
// in perspective, farthest first.
import { alongEdge, area, centre, clip, edges, longAxis, points, randomFrom, reach, split, type Point, type Shape } from "./geometry";

const CROPS = ["#5e9140", "#79a848", "#94ba55", "#e8cf45", "#4c7f3d", "#b7c765", "#c8a866", "#86a844", "#6b9a52", "#a98a58", "#d8d070"];

type Cloud = readonly [x: number, y: number, size: number, opacity?: number];
export type LandscapeOptions = {
  seed: number;
  horizon: number;
  sky: readonly [string, string, string];
  haze: string; // "r,g,b"
  clouds: readonly Cloud[];
  wing?: number; // how far down the wing's tip is
};

export function landscape({ seed, horizon, sky, haze, clouds, wing }: LandscapeOptions): string {
  const random = randomFrom(seed);

  // On the plan, the second number is the distance from the plane. Fields far away are cut bigger,
  // because perspective shrinks them.
  const fields: Shape[] = [];
  const cut = (p: Shape) => {
    const distance = centre(p)[1];
    if (area(p) < 0.1 + 0.055 * distance * (0.7 + random())) return void fields.push(p);
    for (const piece of split(p, 0.36 + random() * 0.28, longAxis(p) + (random() - 0.5) * 0.7)) cut(piece);
  };
  cut([[-17, 0.95], [17, 0.95], [17, 17], [-17, 17]]);
  const seen = ([x, d]: Point): Point => [540 + (x * 640) / d, horizon + (1390 - horizon) / d];

  let land = "";
  for (const field of fields.sort((a, b) => centre(b)[1] - centre(a)[1])) {
    const shape = field.map(seen);
    if (shape.every(([x]) => x < -10) || shape.every(([x]) => x > 1090)) continue;
    const distance = centre(field)[1];
    land += `<polygon points="${points(shape)}" fill="${CROPS[Math.floor(random() * CROPS.length)]}" stroke="#2f5a30" stroke-width="${(7 / distance).toFixed(1)}" stroke-linejoin="round"/>`;
    if (distance < 7 && random() < 0.6) land += rows(field, seen);
    if (distance < 9) {
      for (const edge of edges(field)) {
        for (let k = 0; k < 3; k++) if (random() < 0.45) land += tree(seen(alongEdge(edge, random())), (13 + random() * 12) / distance, random() < 0.5);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350"><defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".8" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
    <linearGradient id="haze" x2="0" y2="1"><stop stop-color="rgb(${haze})" stop-opacity=".96"/><stop offset=".3" stop-color="rgb(${haze})" stop-opacity=".42"/><stop offset="1" stop-color="rgb(${haze})" stop-opacity="0"/></linearGradient>
    <linearGradient id="wing" x1="1" x2="0"><stop stop-color="#f6f8fb"/><stop offset="1" stop-color="#b9c7d6"/></linearGradient>
    <filter id="soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="9"/></filter></defs>
    <rect width="1080" height="${horizon + 2}" fill="url(#sky)"/><rect y="${horizon}" width="1080" height="${1350 - horizon}" fill="#5e9140"/>${land}
    <rect y="${horizon - 1}" width="1080" height="420" fill="url(#haze)"/>${clouds.map(cloud).join("")}${wing ? planeWing(wing) : ""}</svg>`;
}

// Pale stripes, as if just cut.
function rows(field: Shape, seen: (p: Point) => Point): string {
  const { nx, ny, low, high } = reach(field, longAxis(field) + 0.2);
  let stripes = "";
  for (let k = 1; k < 9; k += 2) {
    const at = (n: number) => low + ((high - low) * n) / 9;
    const stripe = clip(clip(field, nx, ny, at(k), 1), nx, ny, at(k + 1), -1);
    if (stripe.length > 2) stripes += `<polygon points="${points(stripe.map(seen))}" fill="#fff" opacity=".13"/>`;
  }
  return stripes;
}

const tree = ([x, y]: Point, s: number, dark: boolean) =>
  `<ellipse cx="${x + s * 0.7}" cy="${y + s * 0.3}" rx="${s * 1.2}" ry="${s * 0.55}" fill="#1c3a22" opacity=".35"/><ellipse cx="${x}" cy="${y - s * 0.4}" rx="${s}" ry="${s * 0.85}" fill="${dark ? "#2f6a35" : "#3f7d3b"}"/>`;

const cloud = ([x, y, size, opacity = 0.95]: Cloud) =>
  `<g filter="url(#soft)" opacity="${opacity}" transform="translate(${x} ${y}) scale(${size})"><ellipse rx="190" ry="34" cy="26" fill="#f4e6df"/><circle cx="-80" r="52" fill="#fff"/><circle cx="-10" cy="-24" r="74" fill="#fff"/><circle cx="76" cy="-4" r="56" fill="#fff"/><ellipse rx="180" ry="30" cy="18" fill="#fff"/></g>`;

const planeWing = (y: number) =>
  `<path d="M1090 ${y}L520 ${y - 92}L486 ${y - 76}L1090 ${y + 190}Z" fill="url(#wing)"/><path d="M1090 ${y + 96}L640 ${y - 24}L630 ${y - 14}L1090 ${y + 122}Z" fill="#8ea1b5" opacity=".6"/><path d="M486 ${y - 76}L436 ${y - 196}L466 ${y - 202}L548 ${y - 88}Z" fill="#e8402f"/>`;
