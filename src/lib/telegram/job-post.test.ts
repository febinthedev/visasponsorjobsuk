import { describe, expect, it } from "vitest";
import { jobPost } from "./job-post";

const base = {
  title: "Senior Data Engineer",
  employer: "Accurx",
  locations: ["London, England, United Kingdom"],
  is_remote: false,
  salary_min: 85000,
  salary_max: 105000,
  apply_url: "https://jobs.ashbyhq.com/accurx/123",
  label_evidence: null as string | null,
  description_text: "",
  min_years_experience: null as number | null,
};

describe("jobPost", () => {
  it("writes a Sponsorship offered job with the ad's own words and the employer's apply link", () => {
    const post = jobPost({ ...base, label: "sponsorship_offered", label_evidence: "Visa sponsorship: We do sponsor visas!" });
    expect(post).toBe(
      [
        "🟢 <b>Sponsorship offered</b>",
        "",
        "<b>Senior Data Engineer</b>",
        "🏢 Accurx",
        "📍 London",
        "💷 £85,000 to £105,000",
        "",
        "💬 “Visa sponsorship: We do sponsor visas!”",
        "",
        '👉 <a href="https://jobs.ashbyhq.com/accurx/123">Apply on the employer’s site</a>',
      ].join("\n"),
    );
  });

  // Founder 2026-11-30: show what the employer asks for next to the visa label.
  it("adds what the ad asks of candidates after the salary", () => {
    const post = jobPost({ ...base, label: "likely_eligible_new_entrant", min_years_experience: 3, description_text: "- Food Safety Lvl 4\n- HACCP Lvl 3" });
    expect(post).toContain("💷 £85,000 to £105,000\n🎓 Asks for: 3+ years' experience, Food Safety Level 4, HACCP Level 3\n");
  });

  it("leaves the line out when the ad names no requirements", () => {
    expect(jobPost({ ...base, label: "likely_eligible" })).not.toContain("🎓");
  });

  it("explains Likely eligible in plain words, since the ad doesn't mention sponsorship", () => {
    const post = jobPost({ ...base, label: "likely_eligible" });
    expect(post).toContain("🔵 <b>Likely eligible</b>");
    expect(post).toContain("The ad doesn't mention sponsorship, but the job and its salary meet the Skilled Worker visa rules.");
  });

  it("explains who counts as a new entrant", () => {
    const post = jobPost({ ...base, label: "likely_eligible_new_entrant" });
    expect(post).toContain("🟣 <b>Likely eligible for new entrants</b>");
    expect(post).toContain("under 26");
  });

  it("escapes the employer's text so it can't break the message", () => {
    const post = jobPost({ ...base, title: "R&D <Lead>", employer: "A & B", label: "likely_eligible" });
    expect(post).toContain("<b>R&amp;D &lt;Lead&gt;</b>");
    expect(post).toContain("🏢 A &amp; B");
  });

  it("leaves out a salary line when there's no salary, and shortens a long quote", () => {
    const post = jobPost({ ...base, salary_min: null, salary_max: null, label: "sponsorship_offered", label_evidence: "We sponsor visas. ".repeat(30) });
    expect(post).not.toContain("💷");
    expect(post).toMatch(/💬 “[^”]{1,200}…”/);
  });
});
