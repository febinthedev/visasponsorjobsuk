import { expect, it } from "vitest";
import { Text } from "./parts";

// next/og 16.4 can hang when it both balances lines and breaks words: balancing tries narrower and
// narrower lines, and it never finishes placing a letter that's wider than the line. That would
// freeze the server, and a frozen test can't fail, so this checks the settings instead of drawing.
it("never balances a text whose words may be broken", () => {
  const style = (text: string) => {
    const { textWrap, wordBreak } = Text({ children: text, font: "badge-600", size: 58 }).props.style;
    return [textWrap, wordBreak];
  };
  for (const text of ["All on our Telegram channel", "6 UK nursing jobs open to people who need a visa"]) expect(style(text), text).toEqual(["balance", "normal"]);
  // A single word can't be balanced either: it would be measured at half its width.
  for (const text of ["a", "9", "London"]) expect(style(text), text).toEqual(["wrap", "normal"]);
  expect(style("Theatre Practitioner - OPERATINGDEPARTMENTPRACTITIONER")).toEqual(["wrap", "break-word"]);
});
