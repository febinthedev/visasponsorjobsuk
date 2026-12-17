// Every word on the slides and in the captions (design §3, §4.2 and §7).
import { fieldOf, type FieldKey } from "./fields";
import { JOBS_PER_POST } from "./pick";
import type { Design, NumbersFacts, PostFacts, RoundUpFacts, SlideJob } from "./types";

// Set to true when the founder says the current site is live: until then the address opens an old page.
const SITE_IS_LIVE = false;

// One slide's words. Each design uses the parts it has a place for.
export type SlideWords = {
  slide: "hook" | "job" | "last" | "total" | "join";
  big: string;
  line?: string;
  strip?: string; // the coloured top of the board
  pay?: string;
  pin?: string; // the town's sign on Landing
  hours?: string;
  where?: string; // town and hours together, for The chat
  says?: string; // whose words the quote below is
  sponsor?: string;
  them?: string; // the friend's small message in The chat
  me?: string;
  towns?: NumbersFacts["towns"];
  foot?: string; // opposite the site's name
};

const count = (n: number) => n.toLocaleString("en-GB");
const JOIN = "Tap the link in our bio to join";
const OPEN = "open to people who need a visa";

// "nursing jobs", "nursing job", or just "jobs" for Any field.
const jobsIn = (field: FieldKey, n = 2) => `${fieldOf(field).word} ${n === 1 ? "job" : "jobs"}`.trim();
const aJob = (field: FieldKey) => `${/^[aeiou]/.test(fieldOf(field).word) ? "an" : "a"} ${jobsIn(field, 1)}`;

const NHS_QUOTE = "“Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome…”";

// The ad's own words when they're short enough to read on a slide; the board only has room for a short line.
// A quote always says whose words it is: "We sponsor visas" must never read as if we do.
export function sponsorship(job: SlideJob, design: Design): Pick<SlideWords, "says" | "sponsor"> {
  const nhs = job.label_reason === "nhs_notice";
  if (design === "name_badge") return { sponsor: nhs ? "Visa applicants welcome" : "Offers visa sponsorship" };
  const landing = design === "landing";
  const says = landing ? "The employer’s ad says" : "Their ad says";
  if (nhs) return { says, sponsor: NHS_QUOTE };
  if (job.label_evidence && job.label_evidence.length <= 110) return { says, sponsor: `“${job.label_evidence}”` };
  return { sponsor: landing ? "The employer offers visa sponsorship" : "They offer visa sponsorship" };
}

export const slideWords = (facts: PostFacts, design: Design): SlideWords[] =>
  facts.kind === "round_up" ? roundUp(facts, design) : numbers(facts, design);

function roundUp({ field, place, jobs, more }: RoundUpFacts, design: Design): SlideWords[] {
  const inPlace = place ? ` in ${place}` : "";
  const n = jobs.length;
  // The sponsorship words go last in each job slide, after the question The chat asks about them.
  const shown = jobs.map((job) => ({ slide: "job" as const, big: job.title, line: job.employer, pay: job.pay }));
  const where = jobs.map((job) => (job.hours ? `${job.place}, ${job.hours.toLowerCase()}` : job.place));
  const noNumber = "More jobs on our Telegram channel";

  if (design === "name_badge") {
    return [
      { slide: "hook", strip: place ?? "United Kingdom", big: `${fieldOf(field).people} wanted`, line: `${n} jobs ${OPEN}` },
      ...shown.map((s, i) => ({ ...s, strip: jobs[i].place, hours: jobs[i].hours ?? undefined, ...sponsorship(jobs[i], design) })),
      { slide: "last", strip: "Telegram channel", big: more ? `${count(more)} more ${jobsIn(field, more)}${inPlace}` : noNumber, line: JOIN },
    ];
  }
  if (design === "landing") {
    return [
      { slide: "hook", big: `${n} ${jobsIn(field)}${inPlace} worth the flight`, line: `All ${OPEN}`, foot: "Swipe to see them" },
      ...shown.map((s, i) => ({ ...s, pin: jobs[i].place, hours: jobs[i].hours ?? undefined, ...sponsorship(jobs[i], design) })),
      { slide: "last", big: more ? `${count(more)} more on our Telegram channel` : noNumber, line: JOIN },
    ];
  }
  return [
    { slide: "hook", them: `Found you ${aJob(field)} in ${place ?? "the UK"} 🇬🇧`, big: "But do they sponsor visas?", foot: "Swipe for the reply" },
    ...shown.map((s, i) => ({ ...s, where: where[i], me: "Do they sponsor visas?", ...sponsorship(jobs[i], design) })),
    { slide: "last", me: "Where are you finding these??", big: `This Telegram channel. It has ${more ? `${count(more)} more` : "more jobs"}`, them: "Link’s in their bio" },
  ];
}

const month = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
// "9 to 15 December", or "28 November to 4 December".
function dates(from: string, to: string): string {
  const [a, b] = [new Date(from), new Date(to)];
  const start = a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}` : `${a.getUTCDate()} ${month.format(a)}`;
  return `${start} to ${b.getUTCDate()} ${month.format(b)}`;
}

function numbers({ total, towns, from, to }: NumbersFacts, design: Design): SlideWords[] {
  if (design === "name_badge") {
    return [
      { slide: "total", strip: "New this week", big: count(total), line: `UK jobs ${OPEN}`, towns: towns.slice(0, 3) },
      { slide: "join", strip: "Telegram channel", big: "All on our Telegram channel", line: JOIN },
    ];
  }
  if (design === "landing") {
    return [
      { slide: "total", big: `${count(total)} new UK jobs this week`, line: `All ${OPEN}. These five places have the most.`, towns },
      { slide: "join", big: "All on our Telegram channel", line: JOIN },
    ];
  }
  return [
    {
      slide: "total", me: "How many UK jobs take people who need a visa?", big: count(total), them: "and that’s just the new ones this week",
      towns: towns.slice(0, 3), foot: dates(from, to),
    },
    { slide: "join", me: "Where are you finding these??", big: "This Telegram channel. They’re all on it", them: "Link’s in their bio" },
  ];
}

// What step 2 is checking: "6 nursing jobs in Leeds".
export const sixJobs = (field: FieldKey, place: string | null) => `${JOBS_PER_POST} ${jobsIn(field)}${place ? ` in ${place}` : ""}`;

// A slide's words in reading order, as one text for screen readers.
export function slideText(words: SlideWords): string {
  const parts = Object.entries(words).flatMap(([key, value]) =>
    key === "towns" ? (value as NumbersFacts["towns"]).map((t) => `${t.name}: ${count(t.n)}`) : key === "slide" || typeof value !== "string" ? [] : [value],
  );
  return parts.map((part) => (/[.?!…”]$/.test(part) ? part : `${part}.`)).join(" ");
}

const HASHTAGS = "#UKJobs #VisaSponsorship #SkilledWorkerVisa";

export function caption(facts: PostFacts): string {
  const parts = facts.kind === "round_up" ? roundUpCaption(facts) : numbersCaption(facts);
  const credit = "Contains public sector information licensed under the Open Government Licence v3.0.";
  const site = "Search every job at visasponsorjobsuk.com";
  return [...parts.text, SITE_IS_LIVE && site, facts.credit && credit, `${HASHTAGS} ${parts.tags}`].filter(Boolean).join("\n\n");
}

function roundUpCaption({ field, place, jobs, total, more }: RoundUpFacts) {
  const { word, title } = fieldOf(field);
  const inPlace = place ? ` in ${place}` : "";
  const found = more ? `We found ${count(total)} ${jobsIn(field)}${inPlace} like these. ` : "";
  return {
    text: [
      `Looking for ${aJob(field)} in ${place ?? "the UK"} and need a visa? All ${jobs.length} of these ads offer visa sponsorship or welcome people who need it.`,
      jobs.map((j, i) => `${i + 1}. ${j.title}, ${j.place}: ${j.pay}`).join("\n"),
      `${found}They’re on our Telegram channel: tap the link in our bio to join. To find one of these six, search the channel for its title.`,
      "Read the full ad before you apply. Only the employer decides who it sponsors.",
    ],
    tags: [word && `#${word[0].toUpperCase()}${word.slice(1)}Jobs`, title || field === "healthcare" ? "#NHSJobs" : "#JobsInUK"].filter(Boolean).join(" "),
  };
}

function numbersCaption({ total, towns }: NumbersFacts) {
  const [top, ...rest] = towns;
  const list = new Intl.ListFormat("en-GB").format(rest.map((t) => `${t.name} (${count(t.n)})`));
  return {
    text: [
      `${count(total)} new UK jobs this week are ${OPEN}.`,
      `${top.name} has the most with ${count(top.n)}, then ${list}.`,
      "We read the ads so you don’t have to open hundreds that won’t sponsor. The jobs are on our Telegram channel: tap the link in our bio to join.",
    ],
    tags: "#JobsInUK",
  };
}
