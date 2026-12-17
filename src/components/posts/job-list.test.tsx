import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The actions save to the database; these tests only look at what the list shows.
vi.mock("@/app/admin/posts/actions", () => ({ swapJobsAction: vi.fn(), pickAgainAction: vi.fn(), makeSlidesAction: vi.fn() }));

import { JobList } from "./job-list";

type Props = Parameters<typeof JobList>[0];
const job = (id: number): Props["jobs"][number] => ({
  id, title: `Staff Nurse ${id}`, employer: `Employer ${id}`, place: "Leeds", pay: "£32,073 to £39,043", hours: null,
  label_reason: "nhs_notice", label_evidence: null, apply_url: `https://example.org/ad/${id}`,
});
const SIX = [1, 2, 3, 4, 5, 6].map(job);
const render = (props: Partial<Props> = {}) =>
  renderToStaticMarkup(<JobList postId={5} heading="6 nursing jobs" pool={445} spare={20} jobs={SIX} gone={[]} {...props} />).replaceAll("<!-- -->", "");
// The attribute itself: the button's style names say "disabled" too.
const OFF = / disabled=""/;
const buttons = (page: string, words: string) => [...page.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].filter((b) => b[2] === words).map((b) => b[1]);

describe("step 2: check the jobs", () => {
  it("shows the six jobs, each linking to its ad, with a Swap button", () => {
    const page = render();
    expect(page).toContain("6 nursing jobs");
    expect(page).toContain("Picked from 445.");
    for (const { title, apply_url, employer } of SIX) {
      expect(page).toMatch(new RegExp(`<a[^>]*href="${apply_url}"[^>]*>${title}</a>`));
      expect(page).toContain(employer);
    }
    expect(page).toContain("Leeds, £32,073 to £39,043");
    expect(buttons(page, "Swap")).toHaveLength(6);
    expect(buttons(page, "Make the slides")[0]).not.toMatch(OFF);
  });

  it("says when no jobs are left to swap in", () => {
    const page = render({ spare: 0 });
    expect(buttons(page, "Swap")).toHaveLength(0);
    expect(buttons(page, "None left")).toHaveLength(6);
    expect(buttons(page, "None left").every((b) => OFF.test(b))).toBe(true);
    expect(buttons(page, "Not enough for 6 different jobs")[0]).toMatch(OFF);
  });

  it("names a job that has closed, and waits for it to be swapped", () => {
    const page = render({ gone: [3] });
    expect(page).toMatch(/Staff Nurse 3.*Closed or changed since it was picked/);
    expect(buttons(page, "Make the slides")[0]).toMatch(OFF);
  });

  it("offers to fill the place of a job that was deleted", () => {
    const page = render({ jobs: SIX.slice(0, 5) });
    expect(page).toContain("1 job was deleted after it was picked.");
    expect(buttons(page, "Pick a new job")).toHaveLength(1);
    expect(buttons(page, "Make the slides")[0]).toMatch(OFF);
  });
});
