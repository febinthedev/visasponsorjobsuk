// Draws one slide of a post as a PNG, 1080 × 1350 (Instagram's portrait size).
import { ImageResponse } from "next/og";
import { fieldOf } from "../fields";
import type { Design, PostFacts } from "../types";
import { slideWords } from "../words";
import { Chat } from "./chat";
import { FONTS } from "./fonts";
import { Landing } from "./landing";
import { NameBadge } from "./name-badge";
import { HEIGHT, WIDTH } from "./parts";

const fonts = Object.values(FONTS).map((f) => ({ ...f, style: "normal" as const }));

export async function renderSlide(facts: PostFacts, design: Design, postId: number, n: number): Promise<Buffer> {
  const words = slideWords(facts, design)[n - 1];
  if (!words) throw new Error(`This post has no slide ${n}`);
  const uniform = facts.kind === "round_up" ? fieldOf(facts.field).uniform : "hivis";
  const slide = {
    name_badge: <NameBadge words={words} uniform={uniform} turn={postId + n} />,
    landing: <Landing words={words} seed={postId * 10 + n} />,
    chat: <Chat words={words} />,
  }[design];
  const image = new ImageResponse(slide, { width: WIDTH, height: HEIGHT, fonts });
  return Buffer.from(await image.arrayBuffer());
}
