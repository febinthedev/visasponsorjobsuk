import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The actions save to the database; these tests only look at what the page shows.
vi.mock("@/app/admin/posts/actions", () => ({
  swapJobsAction: vi.fn(), saveCaptionAction: vi.fn(), markPostedAction: vi.fn(), unmarkPostedAction: vi.fn(),
}));

import { SharePost } from "./share-post";

type Props = Parameters<typeof SharePost>[0];
const SLIDES = Array.from({ length: 8 }, (_, i) => `The words on slide ${i + 1}.`);
const CAPTION = "Looking for a nursing job in the UK and need a visa?";
const render = (props: Partial<Props> = {}) =>
  renderToStaticMarkup(<SharePost postId={5} slides={SLIDES} caption={CAPTION} postedOn={null} gone={[]} {...props} />).replaceAll("<!-- -->", "");
const buttons = (page: string) => [...page.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((b) => b[1]);

describe("step 3: save and post", () => {
  it("shows every slide with its words, and the caption to copy", () => {
    const page = render();
    expect(page).toContain("Your post is ready");
    for (const words of SLIDES) expect(page).toContain(`aria-label="${words}"`);
    expect(page).toMatch(/<textarea[^>]*id="caption"/);
    expect(page).toContain(`>${CAPTION}</textarea>`);
    expect(buttons(page)).toEqual(expect.arrayContaining(["Save 8 slides to photos", "Copy caption", "Mark as posted"]));
  });

  it("waits for the slides before it offers to save them", () => {
    expect(render()).toMatch(/<button[^>]* disabled=""[^>]*>Save 8 slides to photos<\/button>/);
  });

  it("names a job that has closed since it was picked, and offers to swap it", () => {
    const page = render({ gone: [{ id: 3, title: "Staff Nurse 3" }] });
    expect(page).toContain("“Staff Nurse 3” has closed or changed since it was picked.");
    expect(buttons(page)).toContain("Swap it");
  });

  it("can undo marking it as posted", () => {
    const page = render({ postedOn: "17 December", gone: [{ id: 3, title: "Staff Nurse 3" }] });
    expect(page).toContain("Posted on 17 December");
    expect(buttons(page)).toContain("Undo");
    expect(buttons(page)).not.toContain("Mark as posted");
    expect(buttons(page)).not.toContain("Swap it"); // a posted post can't change
  });
});
