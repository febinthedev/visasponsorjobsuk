// Cuts land into fields. Shared by the two Landing pictures.
export type Point = readonly [number, number];
export type Shape = readonly Point[];

// Random numbers that are the same every time for the same seed, so a post's pictures never change.
export function randomFrom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const edges = (p: Shape) => p.map((a, i) => [a, p[(i + 1) % p.length]] as const);

export const area = (p: Shape) => Math.abs(edges(p).reduce((sum, [[x, y], [u, v]]) => sum + x * v - u * y, 0)) / 2;

export function centre(p: Shape): Point {
  let [a, cx, cy] = [0, 0, 0];
  for (const [[x, y], [u, v]] of edges(p)) {
    const c = x * v - u * y;
    a += c;
    cx += (x + u) * c;
    cy += (y + v) * c;
  }
  return [cx / (3 * a), cy / (3 * a)];
}

// The part of a shape on one side of the line at distance `o` along the direction (nx, ny).
export function clip(p: Shape, nx: number, ny: number, o: number, side: 1 | -1): Point[] {
  const out: Point[] = [];
  for (const [a, b] of edges(p)) {
    const da = (a[0] * nx + a[1] * ny - o) * side;
    const db = (b[0] * nx + b[1] * ny - o) * side;
    if (da >= 0) out.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function reach(p: Shape, angle: number) {
  const [nx, ny] = [Math.cos(angle), Math.sin(angle)];
  const along = p.map(([x, y]) => x * nx + y * ny);
  return { nx, ny, low: Math.min(...along), high: Math.max(...along) };
}

// Cuts a shape in two with a straight line, giving the first piece the share asked for.
export function split(p: Shape, share: number, angle: number): [Point[], Point[]] {
  const { nx, ny, ...range } = reach(p, angle);
  let { low, high } = range;
  const whole = area(p);
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (area(clip(p, nx, ny, middle, -1)) / whole < share) low = middle;
    else high = middle;
  }
  return [clip(p, nx, ny, low, -1), clip(p, nx, ny, low, 1)];
}

export const longAxis = (p: Shape) => {
  const size = (i: 0 | 1) => Math.max(...p.map((q) => q[i])) - Math.min(...p.map((q) => q[i]));
  return size(0) > size(1) ? 0 : Math.PI / 2;
};

export const points = (p: Shape) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
export const alongEdge = ([a, b]: readonly [Point, Point], t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export { edges };
