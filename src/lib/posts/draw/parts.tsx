// Small pieces the three designs share. Everything is flexbox with inline styles, because that's all
// next/og draws. Sizes are pixels on a 1080 × 1350 slide.
import type { CSSProperties, ReactNode } from "react";
import { keepHyphens } from "./fit";
import { EMOJI, FONTS, svgUri, type Font } from "./fonts";

export const WIDTH = 1080;
export const HEIGHT = 1350;
export const FACT = 45; // the smallest size for anything about a job: readable on a phone (design §4)
export const SITE = 38; // the smallest size for anything at all

export const Slide = ({ children, background = "#fff", color }: { children: ReactNode; background?: string; color: string }) => (
  <div style={{ position: "relative", display: "flex", width: WIDTH, height: HEIGHT, overflow: "hidden", background, color }}>{children}</div>
);

export const Picture = ({ svg }: { svg: string }) => (
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG, not a web page
  <img src={svgUri(svg)} width={WIDTH} height={HEIGHT} style={{ position: "absolute", left: 0, top: 0 }} />
);

// Use this, not a fragment: next/og puts a fragment's children side by side.
export const Column = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => <div style={{ display: "flex", flexDirection: "column", ...style }}>{children}</div>;

type TextProps = { children: string; font: Font; size: number; leading?: number; spacing?: number; style?: CSSProperties };
// Lines of even length, unless a word is too long for any line and has to be broken. Never both:
// next/og can hang (see the test). Nor for a single word, which it would measure at half its width.
export const Text = ({ children, font, size, leading = 1.2, spacing = 0, style }: TextProps) => {
  const words = children.split(" ");
  const breaks = words.some((word) => word.length > 24);
  return (
    <div
      style={{
        display: "flex", fontFamily: FONTS[font].name, fontWeight: FONTS[font].weight, fontSize: size, lineHeight: leading, letterSpacing: size * spacing,
        textWrap: breaks || words.length === 1 ? "wrap" : "balance", wordBreak: breaks ? "break-word" : "normal", ...style,
      }}
    >
      {keepHyphens(children)}
    </div>
  );
};

// A short text that may hold our one emoji, the UK flag. Each word is its own box so the picture can sit in the line.
export const TextWithEmoji = ({ children, size, ...text }: TextProps) => (
  <div style={{ display: "flex", flexWrap: "wrap", columnGap: size * 0.25 }}>
    {children.split(" ").map((word, i) =>
      EMOJI[word] ? (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG, not a web page
        <img key={i} src={EMOJI[word]} width={size * 1.1} height={size * 1.1} style={{ marginTop: size * 0.05 }} />
      ) : (
        <Text key={i} size={size} {...text}>{word}</Text>
      ),
    )}
  </div>
);

// Town names and their counts, in two columns.
export const Towns = ({ towns, size, font, leading }: { towns: { name: string; n: number }[]; size: number; font: Font; leading: number }) => (
  <div style={{ display: "flex", flexDirection: "column" }}>
    {towns.map((t) => (
      <div key={t.name} style={{ display: "flex", justifyContent: "space-between", columnGap: 80 }}>
        <Text font={font} size={size} leading={leading}>{t.name}</Text>
        <Text font={font} size={size} leading={leading}>{t.n.toLocaleString("en-GB")}</Text>
      </div>
    ))}
  </div>
);
