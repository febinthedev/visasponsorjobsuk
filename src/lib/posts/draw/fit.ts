// Finds the biggest size at which a text fits its space. Titles run from 10 to 70 characters, and
// nothing may be cut off.
import { letterWidth, type Font } from "./fonts";

type Space = { font: Font; width: number; spacing?: number }; // spacing is in ems, like CSS letter-spacing

export const textWidth = (text: string, font: Font, size: number, spacing = 0) =>
  [...text].reduce((sum, char) => sum + letterWidth(char, font) + spacing, 0) * size;

// "Nurse - Adult" may break after its hyphen but not before it.
export const keepHyphens = (text: string) => text.replace(/ (?=[–-] )/g, "\u00a0");

// The pieces a line can break between: after a space, hyphen or slash.
const pieces = (text: string) => keepHyphens(text).split(/(?<= )|(?<=[/–-])(?! )/);

export function linesOf(text: string, { font, size, width, spacing }: Space & { size: number }): number {
  let lines = 1;
  let used = 0;
  for (const piece of pieces(text)) {
    const w = textWidth(piece.trimEnd(), font, size, spacing);
    if (used > 0 && used + w > width) {
      lines++;
      used = 0;
    }
    // A word wider than the line is split over several.
    lines += Math.max(0, Math.ceil(w / width) - 1);
    used += textWidth(piece, font, size, spacing);
  }
  return lines;
}

export function fitSize(text: string, { font, width, height, max, min, leading, spacing }: Space & { height: number; max: number; min: number; leading: number }): number {
  const room = width * 0.98; // letter pairs can sit slightly wider than their own widths
  for (let size = max; size > min; size--) {
    const splitsAWord = pieces(text).some((p) => textWidth(p.trimEnd(), font, size, spacing) > room);
    if (!splitsAWord && linesOf(text, { font, size, width: room, spacing }) * size * leading <= height) return size;
  }
  return min;
}
