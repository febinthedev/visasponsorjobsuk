// A worker from the chin down, for The board. Faces are never drawn.
import type { Uniform } from "../fields";

export const LOOKS: Record<Uniform, { background: string; cloth: string; strip: string }> = {
  scrubs: { background: "#ff7d5a", cloth: "#1c84d6", strip: "#0b57a4" },
  hivis: { background: "#7fd0ff", cloth: "#ff5a1c", strip: "#14172b" },
  hoodie: { background: "#7be0bd", cloth: "#5a43c6", strip: "#2c1c78" },
  blazer: { background: "#ffcf4d", cloth: "#2c3f78", strip: "#1b2850" },
};
export const SKINS = ["#8a5536", "#c98f68", "#5e3a26", "#a86f4a"];

// Lighter (k > 0) or darker (k < 0).
function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const BODY = "M-20 1370V452C40 352 240 318 402 232L540 500 678 232C840 318 1040 352 1100 452V1370Z";

export function worker({ uniform, skin }: { uniform: Uniform; skin: string }): string {
  const { background, cloth } = LOOKS[uniform];
  const dark = tint(cloth, -0.32);
  const light = tint(cloth, 0.16);
  const { under = "", front = "", over } = UNIFORMS[uniform]({ cloth, dark, light });
  const line = (d: string, width: number, stroke: string, more = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${more}/>`;
  const lanyard = "M418 236L532 566M662 236L548 566";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350"><defs>
    <linearGradient id="cloth" x2="1" y2=".25"><stop stop-color="${light}"/><stop offset=".5" stop-color="${cloth}"/><stop offset="1" stop-color="${tint(cloth, -0.18)}"/></linearGradient>
    <linearGradient id="neck" x2="0" y2="1"><stop stop-color="${tint(skin, -0.5)}"/><stop offset=".42" stop-color="${tint(skin, -0.14)}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="20"/></filter><clipPath id="body"><path d="${BODY}"/></clipPath></defs>
    <rect width="1080" height="1350" fill="${background}"/>${uniform === "hoodie" ? hood(cloth, dark) : ""}
    <path d="M412-20C424 110 420 180 384 244L540 560 696 244C660 180 656 110 668-20Z" fill="url(#neck)"/>
    ${line("M470 250C500 290 525 300 540 330 555 300 580 290 610 250", 9, tint(skin, -0.3), `stroke-linecap="round" opacity=".55"`)}
    ${under}<path d="${BODY}" fill="url(#cloth)"/><g clip-path="url(#body)"><g filter="url(#soft)" opacity=".6">
    ${line("M130 380C190 620 120 900 170 1370", 26, dark)}${line("M950 380C890 620 960 900 910 1370", 26, dark)}${line("M40 760C90 900 60 1100 90 1370", 30, dark)}${line("M1040 760C990 900 1020 1100 990 1370", 30, dark)}</g>${front}</g>
    ${over}${line(lanyard, 34, "#14172b")}${line(lanyard, 3, "#fff", `opacity=".35"`)}<rect x="514" y="546" width="52" height="60" rx="12" fill="#c3ccd8"/><rect x="524" y="556" width="32" height="18" rx="6" fill="#7d8899"/></svg>`;
}

type Cloth = { cloth: string; dark: string; light: string };
// What each uniform adds: `under` the cloth (in the neckline), on its `front`, and `over` everything.
const UNIFORMS: Record<Uniform, (c: Cloth) => { under?: string; front?: string; over: string }> = {
  scrubs: ({ dark, light }) => ({
    over: `<g clip-path="url(#body)"><path d="M398 226L540 506 682 226" fill="none" stroke="${dark}" stroke-width="40"/><path d="M404 224L540 492 676 224" fill="none" stroke="${light}" stroke-width="26"/></g>
      <path d="M352 250C250 420 72 520 66 760S62 900 62 960M728 250C830 420 1010 520 1012 760S960 960 900 1000" fill="none" stroke="#182033" stroke-width="27" stroke-linecap="round"/>
      <path d="M346 262C250 420 78 530 72 760M734 262C830 420 1004 530 1006 760" fill="none" stroke="#5b6b8c" stroke-width="6" stroke-linecap="round"/>
      <circle cx="62" cy="1010" r="62" fill="#8d99aa"/><circle cx="62" cy="1010" r="50" fill="#dfe5ec"/><circle cx="62" cy="1010" r="34" fill="#b4bfcd"/><path d="M30 988a38 38 0 0 1 40-20" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`,
  }),
  hivis: ({ dark }) => {
    const band = (d: string) => [["#ffe94a", 118], ["#d9dee6", 74], ["#f4f6f9", 20]].map(([c, w]) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`).join("");
    return {
      front: `${band("M190 300C200 600 190 1000 190 1400")}${band("M890 300C880 600 890 1000 890 1400")}${band("M-20 1010H1100")}<path d="M540 490V1370" stroke="#2b2f3a" stroke-width="14"/>`,
      over: `<path d="M402 232L540 500 440 560 330 270Z" fill="${dark}"/><path d="M678 232L540 500 640 560 750 270Z" fill="${dark}"/>`,
    };
  },
  // A T-shirt in the neckline, the hood's edges folded round it, and two cords.
  hoodie: ({ dark, light }) => ({
    under: `<path d="M390 330C450 420 630 420 690 330L700 560H380Z" fill="#f3f1ea"/><path d="M398 318C452 408 628 408 682 318" fill="none" stroke="#d8d4c8" stroke-width="16"/>`,
    over: `<path d="M404 190C330 230 300 300 330 380 372 480 470 540 540 590L540 500C470 440 420 340 404 190Z" fill="${dark}"/><path d="M676 190C750 230 780 300 750 380 708 480 610 540 540 590L540 500C610 440 660 340 676 190Z" fill="${dark}"/>
      <path d="M386 214C322 250 308 310 336 376 376 470 466 530 530 574M694 214C758 250 772 310 744 376 704 470 614 530 550 574" fill="none" stroke="${light}" stroke-width="12" stroke-linecap="round"/>
      <path d="M420 486C400 600 408 700 396 800M660 486C680 600 672 700 684 800" fill="none" stroke="#f3f1ea" stroke-width="15" stroke-linecap="round"/>`,
  }),
  // A white shirt with an open collar under notched lapels.
  blazer: ({ dark, light }) => ({
    under: `<path d="M372 262L540 420 708 262 720 640H360Z" fill="#fbfcfe"/>`,
    over: `<path d="M396 214L540 424 452 506 340 262Z" fill="#fff" stroke="#cdd5e2" stroke-width="5" stroke-linejoin="round"/><path d="M684 214L540 424 628 506 740 262Z" fill="#fff" stroke="#cdd5e2" stroke-width="5" stroke-linejoin="round"/>
      <path d="M338 258L196 330 250 452 190 500 540 940 540 800Z" fill="${dark}"/><path d="M742 258L884 330 830 452 890 500 540 940 540 800Z" fill="${dark}"/>
      <path d="M196 330L250 452 190 500M884 330L830 452 890 500" fill="none" stroke="${light}" stroke-width="7" stroke-linejoin="round"/>`,
  }),
};

const hood = (cloth: string, dark: string) => `<path d="M300 330C270 190 340 70 540 70S810 190 780 330Z" fill="${cloth}"/><path d="M352 320C336 210 400 120 540 120S744 210 728 320Z" fill="${dark}"/>`;
