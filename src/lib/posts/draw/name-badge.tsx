// The board: a worker with a board that says who is wanted.
import type { Uniform } from "../fields";
import type { SlideWords } from "../words";
import { fitSize, linesOf } from "./fit";
import { svgUri } from "./fonts";
import { Column, FACT, Picture, Slide, Text, Towns } from "./parts";
import { LOOKS, SKINS, worker } from "./worker";

const INK = "#14172b";
const PAD = 58;
const TIGHT = -0.035;
const TICK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6.8 12.4 3.6 3.6 7-8"/></svg>`;

// Where the board hangs: the more it says, the bigger it is.
const CARDS = {
  hook: { side: 92, top: 470, height: 820 },
  job: { side: 66, top: 206, height: 1084 },
  last: { side: 92, top: 497, height: 788 },
  join: { side: 92, top: 497, height: 788 },
  total: { side: 92, top: 356, height: 940 },
};
const STRIP = 146;
const INSIDE = { justifyContent: "space-between", flexGrow: 1, padding: `44px ${PAD}px 54px` } as const;

export function NameBadge({ words, uniform, turn }: { words: SlideWords; uniform: Uniform; turn: number }) {
  const card = CARDS[words.slide];
  const width = 1080 - 2 * card.side - 2 * PAD;
  return (
    <Slide color={INK}>
      <Picture svg={worker({ uniform, skin: SKINS[turn % SKINS.length] })} />
      <Column style={{ position: "absolute", left: 65, top: 54 }}>
        <Text font="badge-800" size={47} leading={1.08}>VisaSponsor</Text>
        <Text font="badge-800" size={47} leading={1.08}>JobsUK</Text>
      </Column>
      <div
        style={{
          position: "absolute", left: card.side, right: card.side, top: card.top, height: card.height, display: "flex", flexDirection: "column",
          background: "#fff", borderRadius: 48, overflow: "hidden", transform: "rotate(-2.5deg)", boxShadow: "0 26px 54px rgba(0,0,0,.45)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", height: STRIP, paddingTop: 32, background: LOOKS[uniform].strip, color: "#fff" }}>
          <div style={{ display: "flex", width: 140, height: 24, borderRadius: 22, background: "rgba(0,0,0,.32)", marginBottom: 22 }} />
          <Text font="badge-800" leading={1} size={fitSize(words.strip!, { font: "badge-800", width, height: 54, max: 54, min: FACT, leading: 1 })}>{words.strip!}</Text>
        </div>
        {words.slide === "job" ? <Job words={words} width={width} /> : <Message words={words} width={width} />}
      </div>
    </Slide>
  );
}

function Job({ words, width }: { words: SlideWords; width: number }) {
  // Everything but the title has a set size; the title gets the space that's left.
  const employer = { font: "badge-600", size: 52, width } as const;
  const below = linesOf(words.line!, employer) * 52 * 1.16 + 34 + 92 + (words.hours ? 66 : 0) + 30 + 80;
  const height = CARDS.job.height - STRIP - 44 - 54 - below - 46;
  return (
    <Column style={INSIDE}>
      <Column>
        <Text font="badge-800" leading={0.96} spacing={TIGHT} size={fitSize(words.big, { font: "badge-800", width, height, max: 122, min: FACT, leading: 0.96, spacing: TIGHT })}>{words.big}</Text>
        <Text font="badge-600" size={52} leading={1.16} style={{ marginTop: 34 }}>{words.line!}</Text>
      </Column>
      <Column>
        <Text font="badge-800" leading={1.1} spacing={-0.03} size={fitSize(words.pay!, { font: "badge-800", width, height: 92, max: 83, min: FACT, leading: 1.1, spacing: -0.03 })}>{words.pay!}</Text>
        {words.hours && <Text font="badge-600" size={52} style={{ marginTop: 4 }}>{words.hours}</Text>}
        <div style={{ display: "flex", alignItems: "center", marginTop: 30 }}>
          {/* The circle is a box, because next/og trims the edges of a picture on a tilted card. */}
          <div style={{ display: "flex", width: 80, height: 80, borderRadius: 40, background: "#0a8f4d", marginRight: 26 }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG, not a web page */}
            <img src={svgUri(TICK)} width={80} height={80} />
          </div>
          <Text font="badge-600" size={58}>{words.sponsor!}</Text>
        </div>
      </Column>
    </Column>
  );
}

function Message({ words, width }: { words: SlideWords; width: number }) {
  const big = { hook: { max: 196, height: 392, leading: 0.95 }, total: { max: 248, leading: 0.86 }, last: { max: 118, leading: 1.02 }, join: { max: 118, leading: 1.02 }, job: { max: 0, leading: 1 } }[words.slide];
  const line = { hook: 67, total: 62, last: 86, join: 86, job: 0 }[words.slide];
  const spacing = words.slide === "total" ? -0.05 : TIGHT;
  const lineSize = fitSize(words.line!, { font: "badge-600", width, height: 236, max: line, min: FACT, leading: 1.14 });
  return (
    <Column style={INSIDE}>
      <Column>
        <Text font="badge-800" leading={big.leading} spacing={spacing} size={fitSize(words.big, { font: "badge-800", width, height: 280, min: 60, spacing, ...big })} style={words.slide === "hook" ? { textWrap: "wrap" } : {}}>{words.big}</Text>
        {words.towns && <Text font="badge-600" size={lineSize} leading={1.14} style={{ marginTop: 28 }}>{words.line!}</Text>}
      </Column>
      {words.towns ? <Towns towns={words.towns} font="badge-800" size={65} leading={1.24} /> : <Text font="badge-600" size={lineSize} leading={1.14}>{words.line!}</Text>}
    </Column>
  );
}
