// Runs the AI sponsorship check over the hand-checked set (src/lib/label/sponsorship.checkset.json)
// and compares its final answers with the expected ones (design 2026-12-08 §11). Sends only what
// production would send: entries the rules don't refuse, with visa words. Uses the Message Batches
// API like the scheduled check, so it costs real money (about $0.50 a run): run it by hand, after
// changing the instructions, examples, models or thresholds.
//
//   npm run check:eval
//
// Needs ANTHROPIC_API_KEY. Exits with code 1 if any ad the set doesn't call an offer comes back
// "offered". No unit test: it is a by-hand tool over parts that are already tested (ai-check.ts,
// ai-prompt.ts, ai-client.ts).
import { readFileSync } from "node:fs";
import { checkForJob, costOf, nextStep, readResult, type CheckResult, type Stage } from "@/lib/label/ai-check";
import { anthropicBatches } from "@/lib/label/ai-client";
import { requestFor } from "@/lib/label/ai-prompt";

type Entry = { ads: string; expected: "offered" | "denied" | "none"; text: string };
type Item = { i: number; entry: Entry; text: string; stage: Stage; attempts: number; final?: CheckResult; evidence?: string | null };

const POLL_MS = 30_000;

async function main(): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  const entries = JSON.parse(readFileSync("src/lib/label/sponsorship.checkset.json", "utf8")) as Entry[];
  const items: Item[] = [];
  for (const [i, entry] of entries.entries()) {
    // The check set stores only the ad's sponsorship sentences, without a title.
    const check = checkForJob({ title: "", description_text: entry.text }, { rating: "a" });
    if (check) items.push({ i, entry, text: check.text, stage: check.first, attempts: 0 });
  }
  console.log(`${items.length} of ${entries.length} entries would be checked in production`);

  const client = anthropicBatches();
  let cost = 0;
  for (;;) {
    const due = items.filter((x) => !x.final);
    if (!due.length) break;
    const byId = new Map(due.map((x) => [`eval-${x.i}`, x]));
    const batchId = await client.create(due.map((x) => ({ custom_id: `eval-${x.i}`, params: requestFor(x.stage, x.text) })));
    console.log(`Sent ${due.length} (${due.filter((x) => x.stage === "haiku").length} to Haiku, ${due.filter((x) => x.stage === "sonnet").length} to Sonnet), waiting…`);
    while (!(await client.ended(batchId))) await new Promise((r) => setTimeout(r, POLL_MS));
    for await (const { custom_id, result } of client.results(batchId)) {
      const x = byId.get(custom_id);
      if (!x) continue;
      const r = readResult(x.stage, x.text, result);
      cost += costOf(x.stage, r.usage);
      const next = nextStep(r, x.attempts);
      if ("final" in next) {
        x.final = next.final;
        x.evidence = next.evidence;
      } else if ("ask" in next) {
        x.stage = "sonnet";
        x.attempts = 0;
      } else if (next.counts) x.attempts++;
    }
  }

  // Refused and silent ads are both "not offered": only Sponsorship offered or not matters to the label.
  const wrongOffers = items.filter((x) => x.final === "offered" && x.entry.expected !== "offered");
  const misses = items.filter((x) => x.final !== "offered" && x.entry.expected === "offered");
  for (const [name, list] of [["WRONG OFFER", wrongOffers], ["MISSED", misses]] as const)
    for (const x of list) console.log(`${name} ${x.entry.ads}: expected ${x.entry.expected}, got ${x.final}${x.evidence ? ` — "${x.evidence}"` : ""}\n    ${x.text.slice(0, 300)}`);

  const totals: Record<string, number> = {};
  for (const x of items) totals[x.final!] = (totals[x.final!] ?? 0) + 1;
  console.log({ checked: items.length, ...totals, wrong_offers: wrongOffers.length, misses: misses.length, cost: `$${cost.toFixed(2)}` });
  return wrongOffers.length ? 1 : 0;
}

main()
  .then((code) => (process.exitCode = code))
  .catch((err) => {
    console.error(`FAILED: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
