import { describe, expect, it } from "vitest";
import { jobPost } from "./job-post";

const base = {
  title: "Senior Data Engineer",
  employer: "Accurx",
  locations: ["London, England, United Kingdom"],
  is_remote: false,
  salary_min: 85000,
  salary_max: 105000,
  employment_types: [] as string[],
  contract_months: null as number | null,
  hours_text: null as string | null,
  apply_url: "https://jobs.ashbyhq.com/accurx/123",
  label_evidence: null as string | null,
  description_text: "",
  min_years_experience: null as number | null,
};

describe("jobPost", () => {
  // Only Sponsorship offered jobs are posted (founder 2026-12-01).
  it("writes a Sponsorship offered job with the ad's own words and the employer's apply link", () => {
    const post = jobPost({ ...base, label_evidence: "Visa sponsorship: We do sponsor visas!" });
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

  // NHS Jobs' terms (10.2) ask for a link to it and the Open Government Licence's credit.
  it("sends applicants to NHS Jobs for its ads, and credits it", () => {
    const post = jobPost({ ...base, apply_url: "https://beta.jobs.nhs.uk/candidate/jobadvert/C9325-26-1" });
    expect(post.split("\n").slice(-2)).toEqual([
      '👉 <a href="https://beta.jobs.nhs.uk/candidate/jobadvert/C9325-26-1">Apply on NHS Jobs</a>',
      'Contains public sector information licensed under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</a>.',
    ]);
  });

  // Teaching Vacancies' listings are reused under the same licence (terms read 2026-12-06).
  it("sends applicants to Teaching Vacancies for school ads, and credits it", () => {
    const post = jobPost({ ...base, apply_url: "https://teaching-vacancies.service.gov.uk/jobs/teacher-of-maths" });
    expect(post.split("\n").slice(-2)).toEqual([
      '👉 <a href="https://teaching-vacancies.service.gov.uk/jobs/teacher-of-maths">Apply on Teaching Vacancies</a>',
      'Contains public sector information licensed under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</a>.',
    ]);
  });

  // The key facts to publish include job type and hours (founder 2026-12-03).
  it("adds the job type and hours after the salary, when the ad gives them", () => {
    expect(jobPost({ ...base, employment_types: ["full_time"], hours_text: "37.5 hours per week" })).toContain("💷 £85,000 to £105,000\n🕒 Full-time, 37.5 hours per week\n");
    expect(jobPost({ ...base, hours_text: "20 hours a week" })).toContain("🕒 20 hours a week\n");
    expect(jobPost(base)).not.toContain("🕒");
  });

  // Founder 2026-11-30: show what the employer asks for next to the visa label.
  it("adds what the ad asks of candidates after the salary", () => {
    const post = jobPost({ ...base, min_years_experience: 3, description_text: "- Food Safety Lvl 4\n- HACCP Lvl 3" });
    expect(post).toContain("💷 £85,000 to £105,000\n🎓 Asks for: 3+ years' experience, Food Safety Level 4, HACCP Level 3\n");
  });

  it("leaves the line out when the ad names no requirements", () => {
    expect(jobPost(base)).not.toContain("🎓");
  });

  it("escapes the employer's text so it can't break the message", () => {
    const post = jobPost({ ...base, title: "R&D <Lead>", employer: "A & B" });
    expect(post).toContain("<b>R&amp;D &lt;Lead&gt;</b>");
    expect(post).toContain("🏢 A &amp; B");
  });

  it("leaves out a salary line when there's no salary, and shortens a long quote", () => {
    const post = jobPost({ ...base, salary_min: null, salary_max: null, label_evidence: "We sponsor visas. ".repeat(30) });
    expect(post).not.toContain("💷");
    expect(post).toMatch(/💬 “[^”]{1,200}…”/);
  });
});
