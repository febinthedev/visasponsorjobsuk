import { describe, expect, it } from "vitest";
import { slideJob } from "./facts";
import { FIELDS, type FieldKey } from "./fields";
import { candidate } from "./fixtures/candidate";
import { DESIGNS, type Design, type NumbersFacts, type RoundUpFacts } from "./types";
import { caption, sixJobs, slideText, slideWords, sponsorship } from "./words";

const roundUp = (change: Partial<RoundUpFacts> = {}): RoundUpFacts => ({
  kind: "round_up", field: "nursing", place: null, total: 463, more: 457, credit: true,
  jobs: Array.from({ length: 6 }, (_, i) => slideJob(candidate({ id: i + 1, title: `Staff Nurse ${i + 1}` }))),
  ...change,
});
const numbers = (change: Partial<NumbersFacts> = {}): NumbersFacts => ({
  kind: "weekly_numbers", total: 1229, from: "2026-12-09", to: "2026-12-15", credit: true,
  towns: [["London", 171], ["Manchester", 49], ["Birmingham", 36], ["Bristol", 23], ["Liverpool", 21]].map(([name, n]) => ({ name: name as string, n: n as number })),
  ...change,
});
const first = (field: FieldKey, place: string | null, design: Design) => slideWords(roundUp({ field, place }), design)[0];
const last = (change: Partial<RoundUpFacts>, design: Design) => slideWords(roundUp(change), design)[7];

describe("the first slide", () => {
  // Word for each field, with "a" or "an", and the people it wants.
  const WORDS: [FieldKey, string, string, string][] = [
    ["nursing", "a", "nursing", "Nurses"], ["midwives", "a", "midwifery", "Midwives"], ["therapists", "a", "therapy", "Therapists"],
    ["psychology", "a", "psychology", "Psychologists"], ["pharmacy", "a", "pharmacy", "Pharmacy staff"], ["imaging", "a", "radiography", "Radiographers"],
    ["doctors", "a", "doctor", "Doctors"], ["healthcare", "a", "healthcare", "Healthcare staff"], ["business", "a", "business", "Business staff"],
    ["software_it", "a", "tech", "Tech staff"], ["finance", "a", "finance", "Finance staff"], ["engineering", "an", "engineering", "Engineers"],
    ["education", "an", "education", "Education staff"], ["sales", "a", "sales", "Sales staff"], ["marketing", "a", "marketing", "Marketing staff"],
    ["design", "a", "design", "Designers"],
  ];
  it("has a word for every field", () => expect(WORDS.map((w) => w[0]).sort()).toEqual(FIELDS.map((f) => f.key).filter((k) => k !== "any").sort()));

  it.each(WORDS)("%s reads correctly in every design", (field, a, word, people) => {
    expect(first(field, null, "name_badge")).toMatchObject({ strip: "United Kingdom", big: `${people} wanted`, line: "6 jobs open to people who need a visa" });
    expect(first(field, null, "landing")).toMatchObject({ big: `6 ${word} jobs worth the flight`, line: "All open to people who need a visa" });
    expect(first(field, null, "chat")).toMatchObject({ them: `Found you ${a} ${word} job in the UK 🇬🇧`, big: "But do they sponsor visas?" });
    expect(first(field, "Leeds", "name_badge")).toMatchObject({ strip: "Leeds", big: `${people} wanted`, line: "6 jobs open to people who need a visa" });
    expect(first(field, "Leeds", "landing").big).toBe(`6 ${word} jobs in Leeds worth the flight`);
    expect(first(field, "Leeds", "chat").them).toBe(`Found you ${a} ${word} job in Leeds 🇬🇧`);
  });

  it("drops the word for Any field", () => {
    expect(first("any", "Leeds", "name_badge")).toMatchObject({ strip: "Leeds", big: "Staff wanted", line: "6 jobs open to people who need a visa" });
    expect(first("any", "Leeds", "landing").big).toBe("6 jobs in Leeds worth the flight");
    expect(first("any", "Leeds", "chat").them).toBe("Found you a job in Leeds 🇬🇧");
  });
});

describe("a round-up", () => {
  it.each(DESIGNS)("%s has a first slide, six jobs and a last slide", (design) => {
    expect(slideWords(roundUp(), design).map((s) => s.slide)).toEqual(["hook", "job", "job", "job", "job", "job", "job", "last"]);
  });

  it.each(DESIGNS)("%s shows each job's title, employer, town, pay, hours and sponsorship line", (design) => {
    const slide = slideWords(roundUp(), design)[1];
    expect(slide).toMatchObject({ big: "Staff Nurse 1", line: "Testtown NHS Trust", pay: "£32,073 to £39,043" });
    expect(`${slide.strip ?? ""} ${slide.pin ?? ""} ${slide.where ?? ""}`).toContain("Shrewsbury");
    expect(JSON.stringify(slide)).toMatch(/full-time/i);
    expect(slide.sponsor).toBeTruthy();
  });

  it("asks about visas under each job in The chat", () => {
    const slide = slideWords(roundUp(), "chat")[1];
    expect(slide).toMatchObject({ me: "Do they sponsor visas?", says: "Their ad says" });
    expect(slide.them).toBeUndefined();
  });

  it("ends by sending people to the channel", () => {
    expect(last({}, "name_badge")).toMatchObject({ big: "457 more nursing jobs", line: "Tap the link in our bio to join" });
    expect(last({ place: "Leeds" }, "name_badge").big).toBe("457 more nursing jobs in Leeds");
    expect(last({ place: "Leeds", field: "any" }, "name_badge").big).toBe("457 more jobs in Leeds");
    expect(last({}, "landing")).toMatchObject({ big: "457 more on our Telegram channel", line: "Tap the link in our bio to join" });
    expect(last({}, "chat")).toMatchObject({ me: "Where are you finding these??", big: "This Telegram channel. It has 457 more", them: "Link’s in their bio" });
  });

  it("writes big numbers with a comma, and one job as a job", () => {
    expect(last({ more: 1642 }, "landing").big).toBe("1,642 more on our Telegram channel");
    expect(last({ more: 1 }, "name_badge").big).toBe("1 more nursing job");
    expect(last({ more: 1 }, "chat").big).toBe("This Telegram channel. It has 1 more");
  });

  it("drops the number when there are no more", () => {
    expect(last({ more: 0 }, "name_badge").big).toBe("More jobs on our Telegram channel");
    expect(last({ more: 0 }, "landing").big).toBe("More jobs on our Telegram channel");
    expect(last({ more: 0 }, "chat").big).toBe("This Telegram channel. It has more jobs");
  });
});

describe("the weekly numbers", () => {
  it("gives the count and the top towns, then the channel", () => {
    const [badge, badgeJoin] = slideWords(numbers(), "name_badge");
    expect(badge).toMatchObject({ slide: "total", strip: "New this week", big: "1,229", line: "UK jobs open to people who need a visa" });
    expect(badge.towns).toHaveLength(3);
    expect(badgeJoin).toMatchObject({ slide: "join", big: "All on our Telegram channel", line: "Tap the link in our bio to join" });

    const [land, landJoin] = slideWords(numbers(), "landing");
    expect(land).toMatchObject({ big: "1,229 new UK jobs this week", line: "All open to people who need a visa. These five places have the most." });
    expect(land.towns).toHaveLength(5);
    expect(landJoin.big).toBe("All on our Telegram channel");

    const [chat, chatJoin] = slideWords(numbers(), "chat");
    expect(chat).toMatchObject({ me: "How many UK jobs take people who need a visa?", big: "1,229", them: "and that’s just the new ones this week", foot: "9 to 15 December" });
    expect(chat.towns).toHaveLength(3);
    expect(chatJoin).toMatchObject({ me: "Where are you finding these??", big: "This Telegram channel. They’re all on it", them: "Link’s in their bio" });
  });

  it("names both months when the week crosses into a new one", () => {
    expect(slideWords(numbers({ from: "2026-11-28", to: "2026-12-04" }), "chat")[0].foot).toBe("28 November to 4 December");
  });
});

describe("sponsorship", () => {
  const offered = (label_evidence: string | null) => slideJob(candidate({ label_reason: "ai_offered", label_evidence }));

  it("always shortens the NHS notice", () => {
    const nhs = slideJob(candidate());
    const quote = "“Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome…”";
    expect(sponsorship(nhs, "landing").sponsor).toBe(quote);
    expect(sponsorship(nhs, "chat").sponsor).toBe(quote);
    expect(sponsorship(nhs, "name_badge")).toEqual({ sponsor: "Visa applicants welcome" });
  });

  // Without this, "We sponsor visas" above our name reads as if we are the sponsor.
  it("says whose words a quote is", () => {
    expect(sponsorship(offered("We sponsor visas"), "landing")).toEqual({ says: "The employer’s ad says", sponsor: "“We sponsor visas”" });
    expect(sponsorship(offered("We sponsor visas"), "chat")).toEqual({ says: "Their ad says", sponsor: "“We sponsor visas”" });
    expect(sponsorship(offered("We sponsor visas"), "name_badge")).toEqual({ sponsor: "Offers visa sponsorship" });
  });

  it("quotes up to 110 characters, and says it plainly when there's no short quote", () => {
    expect(sponsorship(offered("x".repeat(110)), "chat").sponsor).toBe(`“${"x".repeat(110)}”`);
    for (const job of [offered("x".repeat(111)), offered(null)]) {
      expect(sponsorship(job, "landing")).toEqual({ sponsor: "The employer offers visa sponsorship" });
      expect(sponsorship(job, "chat")).toEqual({ sponsor: "They offer visa sponsorship" });
    }
  });
});

describe("caption", () => {
  it("lists the six jobs and says how to find them", () => {
    expect(caption(roundUp())).toBe(
      [
        "Looking for a nursing job in the UK and need a visa? All 6 of these ads offer visa sponsorship or welcome people who need it.",
        [1, 2, 3, 4, 5, 6].map((n) => `${n}. Staff Nurse ${n}, Shrewsbury: £32,073 to £39,043`).join("\n"),
        "We found 463 nursing jobs like these. They’re on our Telegram channel: tap the link in our bio to join. To find one of these six, search the channel for its title.",
        "Read the full ad before you apply. Only the employer decides who it sponsors.",
        "Contains public sector information licensed under the Open Government Licence v3.0.",
        "#UKJobs #VisaSponsorship #SkilledWorkerVisa #NursingJobs #NHSJobs",
      ].join("\n\n"),
    );
  });

  it("names the place, and drops the count when the six are all there are", () => {
    expect(caption(roundUp({ place: "Leeds", field: "engineering" }))).toContain("Looking for an engineering job in Leeds and need a visa?");
    expect(caption(roundUp({ place: "Leeds", field: "any" }))).toContain("Looking for a job in Leeds and need a visa?");
    expect(caption(roundUp({ place: "Leeds", field: "any" }))).toContain("We found 463 jobs in Leeds like these.");
    expect(caption(roundUp({ more: 0, total: 6 }))).toContain("\n\nThey’re on our Telegram channel: tap");
  });

  it("gives the week's count and its top towns", () => {
    expect(caption(numbers())).toBe(
      [
        "1,229 new UK jobs this week are open to people who need a visa.",
        "London has the most with 171, then Manchester (49), Birmingham (36), Bristol (23) and Liverpool (21).",
        "We read the ads so you don’t have to open hundreds that won’t sponsor. The jobs are on our Telegram channel: tap the link in our bio to join.",
        "Contains public sector information licensed under the Open Government Licence v3.0.",
        "#UKJobs #VisaSponsorship #SkilledWorkerVisa #JobsInUK",
      ].join("\n\n"),
    );
  });

  it("gives the licence credit only when it's needed", () => {
    expect(caption(roundUp({ credit: false }))).not.toContain("Licence");
    expect(caption(numbers({ credit: false }))).not.toContain("Licence");
  });

  // The address opens an old page until the founder puts the current site live.
  it("leaves the website out for now", () => {
    expect(caption(roundUp()) + caption(numbers())).not.toContain("visasponsorjobsuk.com");
  });

  it("fits Instagram's limits for every field, with the longest titles", () => {
    const jobs = Array.from({ length: 6 }, (_, i) => slideJob(candidate({ id: i, title: "x".repeat(70), locations: ["Newcastle upon Tyne", "Leeds", "York"] })));
    for (const { key } of FIELDS) {
      const text = caption(roundUp({ field: key, place: "Newcastle upon Tyne", jobs }));
      expect(text.length).toBeLessThanOrEqual(2200);
      expect(text.match(/#\w+/g)!.length).toBeLessThanOrEqual(5);
    }
  });
});

// The design's first anti-goal: sponsorship is the employer's decision, so nothing promises it.
it("never says guarantee, on any slide or in any caption", () => {
  const all = [roundUp(), roundUp({ more: 0 }), numbers()].flatMap((f) => [caption(f), ...DESIGNS.map((d) => JSON.stringify(slideWords(f, d)))]);
  expect(all.join(" ")).not.toMatch(/guarantee/i);
});

describe("sixJobs", () => {
  it("names what step 2 is checking", () => {
    expect(sixJobs("nursing", null)).toBe("6 nursing jobs");
    expect(sixJobs("engineering", "Leeds")).toBe("6 engineering jobs in Leeds");
    expect(sixJobs("any", "Leeds")).toBe("6 jobs in Leeds");
  });
});

describe("slideText", () => {
  // The page shows each slide with its words as alternative text, for screen readers.
  it("has every word on the slide, each sentence ended once", () => {
    expect(slideText(first("nursing", null, "name_badge"))).toBe("United Kingdom. Nurses wanted. 6 jobs open to people who need a visa.");
    const job = slideWords(roundUp(), "chat")[1];
    expect(slideText(job)).toContain("Do they sponsor visas? Their ad says.");
  });

  it("lists the towns on the weekly numbers", () => {
    expect(slideText(slideWords(numbers(), "landing")[0])).toContain("London: 171. Manchester: 49.");
  });
});
