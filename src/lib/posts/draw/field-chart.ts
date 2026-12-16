// The weekly numbers on Landing: each town is a field seen from straight above, and its size is its
// number of jobs. The towns' names are drawn on top by the design, as normal text.
import { alongEdge, area, edges, points, randomFrom, split, type Point, type Shape } from "./geometry";

const COLOURS = ["#4c8a3d", "#e8cf45", "#8db64e", "#c8a866", "#5f9c4a"];
const SLANTS = [0.12, -0.1, 0.07];

type Town = { name: string; n: number };
type Box = { left: number; top: number; width: number; height: number };

export function fieldChart(towns: Town[], top: number): { svg: string; fields: (Town & { area: number; label: Box })[] } {
  const random = randomFrom(23);
  const jobs = (list: Town[]) => list.reduce((sum, t) => sum + t.n, 0);

  // The biggest town takes the left side; the others share the right, one under another.
  const [first, ...others] = towns;
  const shapes: Shape[] = [];
  let [taken, rest]: [Shape, Shape] = split([[-20, top], [1096, top], [1096, 1356], [-20, 1356]], first.n / jobs(towns), 0.07);
  shapes.push(taken);
  others.slice(0, -1).forEach((town, i) => {
    [taken, rest] = split(rest, town.n / jobs(others.slice(i)), Math.PI / 2 + SLANTS[i % SLANTS.length]);
    shapes.push(taken);
  });
  if (others.length > 0) shapes.push(rest);

  let patterns = "";
  let land = "";
  let trees = "";
  shapes.forEach((shape, i) => {
    patterns += `<pattern id="crop${i}" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(${20 + i * 37})"><rect width="30" height="30" fill="${COLOURS[i % COLOURS.length]}"/><rect width="13" height="30" fill="#fff" opacity=".12"/></pattern>`;
    land += `<polygon points="${points(shape)}" fill="url(#crop${i})" stroke="#2c5a30" stroke-width="13" stroke-linejoin="round"/>`;
    for (const edge of edges(shape)) {
      const length = Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]);
      for (let k = 0; k < length / 30; k++) if (random() < 0.6) trees += tree(alongEdge(edge, random()), 9 + random() * 12, random() < 0.5);
    }
  });

  const plane = `<g transform="translate(250 ${top + 690}) rotate(38) scale(1.35)" fill="#0c2213" opacity=".42"><path d="M0-62c7 0 9 14 9 26v22l52 32v12L9 15v26l17 13v9L0 56l-26 7v-9l17-13V15l-52 15V18L-9-14v-22c0-12 2-26 9-26z"/></g>`;
  const mist = Array.from({ length: 15 }, (_, i) => `<circle cx="${i * 80 - 20}" cy="${top - 26 + 22 * Math.sin(i * 1.9)}" r="${56 + 20 * Math.sin(i * 2.7)}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350"><defs>${patterns}<filter id="soft" x="-20%" y="-40%" width="140%" height="200%"><feGaussianBlur stdDeviation="16"/></filter></defs>${land}${trees}${plane}
    <rect width="1080" height="${top - 10}" fill="#fff"/><g filter="url(#soft)" fill="#fff">${mist}</g></svg>`;

  return { svg, fields: shapes.map((shape, i) => ({ ...towns[i], area: area(shape), label: labelBox(shape, top) })) };
}

// The space inside a field, clear of its hedges and the picture's edge. Fields are four-sided and
// nearly square to the picture, so the two middle values on each axis are the inner sides.
function labelBox(shape: Shape, top: number): Box {
  const inner = (i: 0 | 1) => shape.map((p) => p[i]).sort((a, b) => a - b);
  const [xs, ys] = [inner(0), inner(1)];
  const left = Math.max(xs[1] + 24, 30);
  const right = Math.min(xs[xs.length - 2] - 24, 1050);
  const from = Math.max(ys[1] + 12, top + 30);
  const to = Math.min(ys[ys.length - 2] - 12, 1335);
  return { left, top: from, width: right - left, height: to - from };
}

const tree = ([x, y]: Point, s: number, dark: boolean) =>
  `<circle cx="${x + 7}" cy="${y + 8}" r="${s}" fill="#16331c" opacity=".35"/><circle cx="${x}" cy="${y}" r="${s}" fill="${dark ? "#2f6a35" : "#437f3d"}"/>`;
