// The chat: a friend sends a job, and you ask whether they sponsor visas.
import type { ReactNode } from "react";
import type { SlideWords } from "../words";
import { fitSize, linesOf } from "./fit";
import { Column, FACT, SITE, Slide, Text, TextWithEmoji, Towns } from "./parts";

const INK = "#1d1433";
const PURPLE = "#4a1fb8";
const ROOM = 950;

type BubbleProps = { children: ReactNode; me?: boolean; corner?: number; padding: string; width?: number };
const Bubble = ({ children, me, corner = 65, padding, width }: BubbleProps) => (
  <div
    style={{
      display: "flex", flexDirection: "column", alignSelf: me ? "flex-end" : "flex-start", maxWidth: ROOM, padding, ...(width && { width }), // next/og fails on an undefined style
      background: me ? PURPLE : "#fff", color: me ? "#fff" : INK, borderRadius: me ? `${corner}px ${corner}px 16px ${corner}px` : `${corner}px ${corner}px ${corner}px 16px`,
    }}
  >
    {children}
  </div>
);

const Small = ({ text, me }: { text: string; me?: boolean }) => (
  <Bubble me={me} padding="36px 52px 42px"><div style={{ display: "flex", maxWidth: 740 }}><TextWithEmoji font="badge-600" size={58} leading={1.2}>{text}</TextWithEmoji></div></Bubble>
);

const THREE_LINES = 3 * 126 * 0.98;

// A message big enough to read while scrolling.
function Big({ text, me, max, height }: { text: string; me?: boolean; max: number; height: number }) {
  const space = { font: "badge-800", width: ROOM - 140, spacing: -0.035 } as const;
  return (
    <Bubble me={me} corner={97} padding="60px 70px 78px">
      <Text {...space} leading={0.98} size={fitSize(text, { ...space, height, max, min: 70, leading: 0.98 })} style={{ textWrap: "wrap" }}>{text}</Text>
    </Bubble>
  );
}

export function Chat({ words }: { words: SlideWords }) {
  return (
    <Slide background="#ffb21a" color={INK}>
      <Messages words={words} />
      <div style={{ position: "absolute", left: 80, right: 80, bottom: 52, display: "flex", justifyContent: "space-between" }}>
        <Text font="badge-800" size={SITE}>VisaSponsorJobsUK</Text>
        {words.foot && <Text font="badge-800" size={SITE}>{words.foot}</Text>}
      </div>
    </Slide>
  );
}

const Thread = ({ children }: { children: ReactNode }) => (
  <Column style={{ position: "absolute", left: 65, right: 65, top: 44, bottom: 130, justifyContent: "flex-end", gap: 24 }}>{children}</Column>
);

function Messages({ words }: { words: SlideWords }) {
  if (words.slide === "hook") return <Thread><Small text={words.them!} /><Big me text={words.big} max={178} height={720} /></Thread>;
  if (words.slide === "job") return <JobThread words={words} />;
  if (words.slide === "total") {
    return (
      <Thread>
        <Small me text={words.me!} />
        <Bubble corner={97} padding="38px 76px 54px"><Text font="badge-800" size={238} leading={0.96} spacing={-0.04}>{words.big}</Text></Bubble>
        <Small text={words.them!} />
        <Bubble padding="38px 52px 44px"><Towns towns={words.towns!} font="badge-800" size={58} leading={1.28} /></Bubble>
      </Thread>
    );
  }
  return <Thread><Reply text={words.me!} /><Big text={words.big} max={126} height={THREE_LINES} /><Small text={words.them!} /></Thread>;
}

// `tight` leaves more room for the job, and keeps the question on one line.
const Reply = ({ text, tight }: { text: string; tight?: boolean }) => (
  <Bubble me padding={tight ? "30px 50px 36px" : "40px 56px 48px"}><div style={{ display: "flex", maxWidth: tight ? 850 : 700 }}><Text font="badge-800" size={tight ? 72 : 84} leading={1.02} spacing={-0.025}>{text}</Text></div></Bubble>
);

// The job, your question, and what the ad says about visas.
function JobThread({ words }: { words: SlideWords }) {
  const width = 838;
  const bubble = width + 112;
  const fact = { font: "badge-600", width, size: 48 } as const;
  const quote = 212; // room for the longest one; a short one is drawn bigger
  // The title gets the space left once everything else has its own.
  const below = (linesOf(words.line!, fact) + linesOf(words.where!, fact)) * 48 * 1.2 + 74 + 18 + 18 + 4;
  const height = 1350 - 44 - 130 - 2 * 24 - 140 - (74 + 62 + quote) - 88 - below;
  return (
    <Thread>
      <Bubble padding="40px 56px 48px" width={bubble}>
        <Text font="badge-800" leading={1} spacing={-0.025} size={fitSize(words.big, { font: "badge-800", width, height, max: 92, min: FACT, leading: 1, spacing: -0.025 })}>{words.big}</Text>
        <Text font="badge-600" size={48} style={{ marginTop: 18 }}>{words.line!}</Text>
        <Text font="badge-800" size={67} leading={1.1} spacing={-0.02} style={{ marginTop: 18 }}>{words.pay!}</Text>
        <Text font="badge-600" size={48} style={{ marginTop: 4 }}>{words.where!}</Text>
      </Bubble>
      <Reply tight text={words.me!} />
      <Bubble padding="32px 56px 42px" width={bubble}>
        {words.says && <Text font="badge-600" size={46} style={{ color: "#5d4f86", marginBottom: 6 }}>{words.says}</Text>}
        <Text font="badge-800" leading={1.14} spacing={-0.01} size={fitSize(words.sponsor!, { font: "badge-800", width, height: quote, max: 72, min: FACT, leading: 1.14, spacing: -0.01 })}>{words.sponsor!}</Text>
      </Bubble>
    </Thread>
  );
}
