// What the AI sponsorship check sends: the instructions (cached for an hour), the answer schema, and
// one request per ad. The instructions and examples are the ones used in the 2026-12-08 check
// (design appendix A); changing them means changing CHECK_VERSION in ./ai-check.
import type Anthropic from "@anthropic-ai/sdk";
import { MODELS, type Stage } from "./ai-check";

// [sentence, decision, why]. Includes the founder's rulings on Apolitical's and Niantic's wording (2026-12-08).
const EXAMPLES: [string, "offered" | "not_offered", string][] = [
  ["Visa sponsorship: We do sponsor visas!", "offered", ""],
  ["- Relocation support, including visa sponsorship and allowance", "offered", "a benefit"],
  ["Visa Sponsorship: Available for the right candidate", "offered", "conditional, still an offer"],
  ["ControlAI can provide visa assistance for exceptional candidates we hire into the UK, but not the US.", "offered", ""],
  ["We can sponsor visas for the UK (not Spain).", "offered", "UK offered"],
  ["Visa sponsorship: We do sponsor visas! However, we aren't able to successfully sponsor visas for every role and every candidate.", "offered", "a caveat, not a refusal"],
  ["We welcome applications from candidates who require visa sponsorship.", "offered", "invites people who need sponsorship"],
  ["We do not sponsor visas.", "not_offered", "refusal"],
  ["Please note this role is subject to a DBS check and you must have the right to work in the UK.", "not_offered", "must already be allowed to work"],
  ["Lincoln International is not currently hiring individuals for this position who now or in the future require sponsorship for employment visa status.", "not_offered", "refusal"],
  ["- Having an existing right to work in the UK", "not_offered", "must already be allowed to work"],
  ["- Own visa sponsorship, renewals, and international relocations", "not_offered", "the job's own duties"],
  ["- Familiarity with UK HR compliance and visa sponsorship", "not_offered", "a skill the applicant needs"],
  ["- Company-sponsored sports teams and fitness events", "not_offered", "another meaning of sponsor"],
  ["We sponsor H-1B visas for this role.", "not_offered", "a US visa only"],
  ["Candidates who may require visa sponsorship should discuss this with the hiring manager.", "not_offered", "leaves it open"],
  ["Visa sponsorship: UK national or visa holder preferred, but not a dealbreaker", "not_offered", "a preference, not a promise to sponsor"],
  ["Employment is subject to satisfactory right to work checks.", "not_offered", "a routine check, says nothing either way"],
  ["We cannot support GMC sponsorship for doctors joining us.", "not_offered", "registration as a doctor, not a visa"],
  ["- Unable to sponsor or obtain export licenses for this role.", "not_offered", "export control, not visas"],
];

export const INSTRUCTIONS = `You check job ads for a UK job board that lists jobs at employers licensed to sponsor UK work visas. For each ad, decide whether the employer offers UK visa sponsorship to the person who gets this job.

Reply with:
- evidence: the one sentence your decision rests on, copied exactly, character for character, from the ad (keep its punctuation and any leading bullet). Use an empty string only when the ad says nothing about sponsoring a visa for the applicant.
- decision: offered, not_offered or unclear.
- confidence: how sure you are that your decision is correct, from 0 to 100. 100 means certain, 50 means it could go either way. A clear refusal, or an ad that never mentions visas, is a certain not_offered (high confidence), not a low number.

offered: the ad tells applicants the employer can sponsor or support a UK work visa for this job. Brief or conditional offers count: "Visa sponsorship available", "- Full visa sponsorship" in a list of benefits, "visa sponsorship for exceptional candidates", "may be considered", "where applicable", "available for the right candidate", "we can provide visa assistance".

not_offered, when either:
1. The ad refuses: the employer can't or won't sponsor, or applicants must already have the right to work in the UK, or must not need sponsorship now or in the future. A refusal for this job wins over a general offer elsewhere in the ad (for example a company-wide "we sponsor visas" plus "this role is not eligible for sponsorship"). A caveat such as "we can't sponsor every role and every candidate" next to an offer is not a refusal.
2. The ad never says the employer will sponsor the applicant. Sponsorship mentioned only in these ways is not an offer:
   - the work of the job itself: running the employer's sponsor licence, assigning Certificates of Sponsorship, visa casework, immigration compliance, HR or global mobility duties;
   - a skill or experience the applicant should have, such as "knowledge of UK visa sponsorship";
   - a heading on its own, such as "Immigration & Visa Sponsorship", unless the text under it offers sponsorship to applicants;
   - other meanings of sponsor: events, sports teams, marketing or brand sponsorship, clinical trial sponsors, GMC sponsorship for doctors, export licences;
   - visas for other countries only (US H-1B, green card, UAE residence, EU Blue Card), unless UK sponsorship is offered too;
   - routine checks such as "subject to right to work checks" or "you will be asked for right to work documents": neither an offer nor a refusal;
   - a preference such as "UK nationals preferred", or telling applicants to discuss sponsorship with the hiring manager, that it is decided role by role or only for certain roles, or pointing them to government guidance: this leaves it open, so not_offered.

unclear: only when the wording genuinely could be read either way and you cannot decide.

Examples (sentence, decision, why):
${EXAMPLES.map(([s, d, why]) => `- ${JSON.stringify(s)} -> ${d}${why ? ` (${why})` : ""}`).join("\n")}`;

export const SCHEMA = {
  type: "object",
  properties: { evidence: { type: "string" }, decision: { type: "string", enum: ["offered", "not_offered", "unclear"] }, confidence: { type: "integer" } },
  required: ["evidence", "decision", "confidence"],
  additionalProperties: false,
};

export function requestFor(stage: Stage, text: string): Anthropic.Messages.MessageCreateParamsNonStreaming {
  return {
    model: MODELS[stage],
    max_tokens: 4000,
    system: [{ type: "text", text: INSTRUCTIONS, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages: [{ role: "user", content: `<ad>\n${text}\n</ad>` }],
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
  };
}
