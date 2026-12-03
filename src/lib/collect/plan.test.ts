import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { BoardJob } from "@/lib/sources/types";
import { planBoard, ukJobRows, type ExistingJob } from "./plan";

const job = (id: string, extra: Partial<BoardJob> = {}): BoardJob => ({
  external_id: id,
  title: `Engineer ${id}`,
  description_html: "<p>Build things</p>",
  description_text: "Build things",
  apply_url: `https://example.com/jobs/${id}`,
  locations: ["London, UK"],
  countries: [],
  remote: null,
  posted_at: new Date("2026-11-01T00:00:00Z"),
  ...extra,
});

describe("ukJobRows", () => {
  it("keeps only UK jobs, showing only their UK places", () => {
    const { rows, dropped } = ukJobRows([
      job("1", { locations: ["London, UK", "New York, NY"] }),
      job("2", { locations: ["Berlin, Germany"] }),
      job("3", { locations: ["Remote"] }), // unclear never counts as UK
    ]);
    expect(rows.map((r) => r.external_id)).toEqual(["1"]);
    expect(rows[0].locations).toEqual(["London, UK"]);
    expect(dropped).toBe(2);
  });

  it("stores the remote flag as true/false (unknown = false)", () => {
    const { rows } = ukJobRows([job("1", { remote: true }), job("2", { remote: null })]);
    expect(rows.map((r) => r.is_remote)).toEqual([true, false]);
  });

  it("gives the same fingerprint for the same ad, and a new one when the ad is edited", () => {
    const [a] = ukJobRows([job("1")]).rows;
    const [b] = ukJobRows([job("1")]).rows;
    const [c] = ukJobRows([job("1", { description_html: "<p>Build other things</p>" })]).rows;
    expect(a.content_hash).toBe(b.content_hash);
    expect(c.content_hash).not.toBe(a.content_hash);
  });

  it("keeps the salary the hiring system lists, and treats a change to it as an edit", () => {
    const [a] = ukJobRows([job("1", { listed_salary: "Salary: £50,000 - £60,000 per year" })]).rows;
    const [b] = ukJobRows([job("1", { listed_salary: "Salary: £55,000 - £65,000 per year" })]).rows;
    expect(a.listed_salary).toBe("Salary: £50,000 - £60,000 per year");
    expect(b.content_hash).not.toBe(a.content_hash);
  });

  it("doesn't change the fingerprint of jobs with no listed salary (no mass re-update)", () => {
    const [row] = ukJobRows([job("1")]).rows;
    const before = createHash("sha256")
      .update(JSON.stringify([row.title, row.description_html, row.apply_url, row.locations, row.is_remote, row.posted_at]))
      .digest("hex");
    expect(row.listed_salary).toBeNull();
    expect(row.content_hash).toBe(before);
  });

  it("leaves out unpaid volunteer roles (founder decision 2026-11-28) and ads without a title or apply link", () => {
    const { rows, excluded } = ukJobRows([
      job("1", { title: "Conference Volunteer" }),
      job("2", { title: "Volunteering Coordinator" }), // a paid job running volunteers: kept
      job("3", { title: "  " }),
      job("4", { apply_url: "" }),
      job("5"),
    ]);
    expect(rows.map((r) => r.external_id)).toEqual(["2", "5"]);
    expect(excluded).toBe(3);
  });

  // Real titles from collected boards (2026-11-29). Founder decision 2026-11-29.
  it.each([
    "General Application",
    "Open Applications",
    "Marketing General Application",
    "Join Our Talent Community (United Kingdom)",
    "Software Engineer Talent Pool (all grades)",
    "Future Opportunities – Join Our Talent Pipeline",
    "[Expression of Interest] Research Engineer / Scientist, Alignment - London",
    "Senior Sales Opportunities Globally: Register Your Interest",
    "French Speaking - Private Client Stylist - Future Opportunities",
    "TEST",
    "Testing Job Test",
    "Test Job C",
    "Test Job VAsu1",
    "We're Hiring!",
    "Join Our Team",
  ])("leaves out placeholder ads that aren't a real vacancy: %s", (title) => {
    expect(ukJobRows([job("1", { title })]).excluded).toBe(1);
  });

  it.each([
    "Product Hiring Lead",
    "Enterprise Account Executive - U.K. (Evergreen Role)",
    "2027 Hiring Opportunities – Senior/Principal Statistician Consultant",
    "Test Automation Engineer",
    "Talent Acquisition Partner",
  ])("keeps real jobs that look similar: %s", (title) => {
    expect(ukJobRows([job("1", { title })]).excluded).toBe(0);
  });

  // Anduril's UAE role, listed as London (found 2026-11-30).
  it("leaves out jobs whose ad places them abroad, even when the listed location is in the UK", () => {
    const uae = job("5308294007", {
      title: "Flight Test Engineer UAE, Omen",
      locations: ["London, England, United Kingdom"],
      description_text: "You will be based in Abu Dhabi and travel regularly within the UAE.\n- Right to work in the UAE",
    });
    const { rows, dropped } = ukJobRows([uae, job("2")]);
    expect(rows.map((r) => r.external_id)).toEqual(["2"]);
    expect(dropped).toBe(1);
  });

  it("uses the hiring system's office as supporting evidence", () => {
    const uae = job("1", { title: "Flight Test Engineer UAE", locations: ["London, UK"], offices: ["Abu Dhabi, UAE (UAE-01)"] });
    expect(ukJobRows([uae]).rows).toEqual([]);
  });

  it("stores an ad posted several times for the same place once, keeping the lowest ID (founder 2026-11-30)", () => {
    const copy = (id: string) => job(id, { title: "Flight Test Engineer", description_text: "Same ad", locations: ["London, UK"] });
    const { rows, excluded } = ukJobRows([copy("5309508007"), copy("5308294007"), copy("5308296007")]);
    expect(rows.map((r) => r.external_id)).toEqual(["5308294007"]);
    expect(excluded).toBe(2);
  });

  it("keeps one role recruited in several towns as separate jobs, each with its own apply link", () => {
    const town = (id: string, place: string) => job(id, { title: "Temporary Sales Assistant", description_text: "Same ad", locations: [`${place}, UK`] });
    expect(ukJobRows([town("1", "York"), town("2", "Gloucester")]).rows).toHaveLength(2);
  });

  // Private Equity Insights (2026-11-30): one ad posted 495 times under different titles
  // ("Head of Investor Relations", "Head of Investor Engagement", …). Founder: "do what is best".
  describe("one ad reposted under many titles", () => {
    const ad = "Investor Relations at Private Equity Insights. ".repeat(10);
    const spin = (id: string, title: string, extra: Partial<BoardJob> = {}) => job(id, { title, description_text: ad, locations: ["London, United Kingdom"], ...extra });

    it("is shown once (lowest ID) when 4 or more titles share the same full ad and places", () => {
      const { rows, excluded } = ukJobRows([
        spin("30", "Head of Investor Relations"),
        spin("12", "Head of Investor Engagement"),
        spin("25", "Head of Investor Development"),
        spin("40", "Head of Investor Recruitment"),
      ]);
      expect(rows.map((r) => r.external_id)).toEqual(["12"]);
      expect(excluded).toBe(3);
    });

    it("keeps up to 3 different roles that share one ad (Data Analyst / Fraud Analyst)", () => {
      expect(ukJobRows([spin("1", "Data Analyst"), spin("2", "Fraud Analyst"), spin("3", "Risk Analyst")]).rows).toHaveLength(3);
    });

    it("keeps shops named in the title apart (Blank Street baristas listed as 'London, UK')", () => {
      const shops = ["Ealing", "Holborn", "Manchester", "Birmingham", "Leeds"].map((s, i) => spin(String(i), `Barista | ${s}`));
      expect(ukJobRows(shops).rows).toHaveLength(5);
      // London shops that aren't towns: the part after " | " names the shop.
      const london = ["Marble Arch", "Covent Garden", "Battersea Power Station", "Kensington High Street", "Westfield White City"].map((s, i) => spin(String(i), `Barista | ${s}`));
      expect(ukJobRows(london).rows).toHaveLength(5);
    });

    it("keeps ads whose description is empty or too short to tell (Cezanne HR lists no text)", () => {
      const empty = ["Supervisor", "QA Engineer", "Chef", "Driver"].map((t, i) => job(String(i), { title: t, description_text: "", locations: ["London, UK"] }));
      expect(ukJobRows(empty).rows).toHaveLength(4);
    });

    it("keeps the same ad in different places separate (one role recruited in several towns)", () => {
      const towns = ["York", "Leeds", "Hull", "Bath"].map((t, i) => spin(String(i), `Care Assistant ${i}`, { locations: [`${t}, UK`] }));
      expect(ukJobRows(towns).rows).toHaveLength(4);
    });
  });

  it("keeps the first copy when a board lists the same job twice", () => {
    const { rows } = ukJobRows([job("1"), job("1", { title: "Duplicate" })]);
    expect(rows.map((r) => r.title)).toEqual(["Engineer 1"]);
  });
});

describe("planBoard", () => {
  const rows = (...jobs: BoardJob[]) => ukJobRows(jobs).rows;
  const hashOf = (j: BoardJob) => rows(j)[0].content_hash;
  const existing = (id: number, external_id: string, content_hash: string, closed_at: Date | null = null): ExistingJob => ({
    id,
    external_id,
    content_hash,
    closed_at,
  });

  it("adds new jobs, updates edited ones, marks unchanged ones as seen and closes missing ones", () => {
    const plan = planBoard(
      [
        existing(10, "same", hashOf(job("same"))),
        existing(11, "edited", "old-hash"),
        existing(12, "gone", "h"),
      ],
      rows(job("same"), job("edited"), job("new")),
    );
    expect(plan.insert.map((r) => r.external_id)).toEqual(["new"]);
    expect(plan.update.map((r) => [r.id, r.external_id])).toEqual([[11, "edited"]]);
    expect(plan.seenIds).toEqual([10]);
    expect(plan.closeIds).toEqual([12]);
  });

  it("reopens a closed job that comes back, and doesn't close an already closed one again", () => {
    const closed = new Date("2026-11-10");
    const plan = planBoard(
      [existing(20, "back", hashOf(job("back")), closed), existing(21, "still-gone", "h", closed)],
      rows(job("back")),
    );
    expect(plan.seenIds).toEqual([20]); // seen again: closed_at is cleared
    expect(plan.closeIds).toEqual([]);
  });
});
