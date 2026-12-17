import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The action saves to the database; these tests only look at what the form shows.
vi.mock("@/app/admin/posts/actions", () => ({ startPostAction: vi.fn() }));

import { ChooseForm } from "./choose-form";

type Props = Parameters<typeof ChooseForm>[0];
const NURSING: Props["fields"][number] = { key: "nursing", name: "Nursing", n: 445, towns: [{ name: "Leeds", n: 12 }] };
const ANY: Props["fields"][number] = { key: "any", name: "Any field", n: 2900, towns: [{ name: "London", n: 300 }] };
// Without React's markers between pieces of text.
const render = (props: Partial<Props> = {}) =>
  renderToStaticMarkup(<ChooseForm fields={[NURSING, ANY]} suggested="landing" unfinished={null} {...props} />).replaceAll("<!-- -->", "");
// The attribute itself: the button's style names say "disabled" too.
const OFF = / disabled=""/;
const radio = (value: string) => new RegExp(`<input[^>]*value="${value}"[^>]*>`);
const button = (page: string) => page.match(/<button[^>]*type="submit"[^>]*>(.*?)<\/button>/)!;

describe("step 1: choose", () => {
  it("offers only the fields it's given, with how many jobs each has", () => {
    const page = render();
    expect(page).toMatch(/Nursing.*445/);
    expect(page).toMatch(/Any field.*2,900/);
    expect(page).not.toContain("Business");
  });

  it("offers the chosen field's towns, and anywhere in the UK", () => {
    const page = render();
    expect(page).toContain(">Anywhere in the UK</option>");
    expect(page).toContain(">Leeds (12)</option>");
    expect(page).not.toContain("London");
  });

  it("has the suggested design chosen", () => {
    const page = render();
    expect(page.match(radio("landing"))![0]).toContain("checked");
    expect(page.match(radio("name_badge"))![0]).not.toContain("checked");
  });

  it("starts with a round-up of six jobs", () => {
    expect(button(render())[1]).toBe("Pick 6 jobs");
  });

  // A post about any field needs a town: "6 jobs in the UK" says nothing.
  it("asks for a place before a post about any field", () => {
    const page = render({ fields: [ANY] });
    expect(page).not.toContain("Anywhere in the UK");
    const [tag, words] = button(page);
    expect(words).toBe("Choose a place");
    expect(tag).toMatch(OFF);
  });

  it("links to the last unfinished post", () => {
    expect(render({ unfinished: 7 })).toMatch(/<a[^>]*href="\/admin\/posts\/7"[^>]*>Continue your last post<\/a>/);
    expect(render()).not.toContain("Continue your last post");
  });
});
