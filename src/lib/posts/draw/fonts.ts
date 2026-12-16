// The slides' fonts and emoji, kept in the project so drawing never needs the network.
// Licences are in the assets folder; the flag is in the public domain.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const asset = (name: string) => readFileSync(join(process.cwd(), "src/lib/posts/assets", name));

export const FONTS = {
  "badge-600": { name: "Atkinson", weight: 600, data: asset("AtkinsonHyperlegibleNext-600.ttf") },
  "badge-800": { name: "Atkinson", weight: 800, data: asset("AtkinsonHyperlegibleNext-800.ttf") },
  "landing-600": { name: "Familjen", weight: 600, data: asset("FamiljenGrotesk-600.ttf") },
  "landing-700": { name: "Familjen", weight: 700, data: asset("FamiljenGrotesk-700.ttf") },
} as const;
export type Font = keyof typeof FONTS;

export const svgUri = (svg: string | Buffer) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
export const EMOJI: Record<string, string> = { "🇬🇧": svgUri(asset("emoji-uk-flag.svg")) };

// Letter widths, read from the font file: "cmap" turns a character into a glyph, "hmtx" gives its width.
function letterWidths(font: Buffer): (char: string) => number {
  const tables = new Map<string, number>();
  for (let i = 0; i < font.readUInt16BE(4); i++) tables.set(font.toString("latin1", 12 + i * 16, 16 + i * 16), font.readUInt32BE(20 + i * 16));
  const [head, hhea, hmtx, cmap] = ["head", "hhea", "hmtx", "cmap"].map((t) => tables.get(t)!);
  const em = font.readUInt16BE(head + 18);
  const metrics = font.readUInt16BE(hhea + 34);

  let map = 0; // the table of ordinary (16-bit) characters, format 4
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 8 + i * 8);
    if (font.readUInt16BE(at) === 4) map = at;
  }
  const segments = font.readUInt16BE(map + 6); // twice the number of segments
  const glyph = (code: number) => {
    for (let i = 0; i < segments; i += 2) {
      if (font.readUInt16BE(map + 14 + i) < code) continue;
      const start = font.readUInt16BE(map + 16 + segments + i);
      if (start > code) return 0;
      const delta = font.readUInt16BE(map + 16 + 2 * segments + i);
      const rangeAt = map + 16 + 3 * segments + i;
      const range = font.readUInt16BE(rangeAt);
      const id = range === 0 ? code : font.readUInt16BE(rangeAt + range + 2 * (code - start));
      return id === 0 ? 0 : (id + delta) & 0xffff;
    }
    return 0;
  };
  return (char) => font.readUInt16BE(hmtx + 4 * Math.min(glyph(char.codePointAt(0)!), metrics - 1)) / em;
}

const cache = new Map<string, number>();
const readers = Object.fromEntries(Object.entries(FONTS).map(([key, f]) => [key, letterWidths(f.data)])) as Record<Font, (char: string) => number>;

// Width of one character at size 1.
export function letterWidth(char: string, font: Font): number {
  const key = font + char;
  if (!cache.has(key)) cache.set(key, readers[font](char));
  return cache.get(key)!;
}
