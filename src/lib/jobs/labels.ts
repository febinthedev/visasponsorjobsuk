// What each label means, and why a job got its label, in plain words for job seekers. The
// explanation is built from what the labeller stored (reason + evidence), so it always matches
// the rule that actually decided the label.
import type { Label } from "./filters";

// Two labels only (founder 2026-12-01).
export const LABEL_INFO: Record<Label, { name: string; short: string; meaning: string }> = {
  sponsorship_offered: { name: "Sponsorship offered", short: "Sponsorship offered", meaning: "The ad offers visa sponsorship, or welcomes applicants who need it." },
  open_to_all: { name: "Open to all", short: "Open to all", meaning: "For people who already have the right to work in the UK." },
};

export function explainLabel({ reason, evidence }: { reason: string; evidence: string | null }): { text: string; quote: string | null } {
  const say = (text: string, quote: string | null = null) => ({ text, quote });

  switch (reason) {
    case "sponsorship_offered":
    case "ai_offered":
      return say("The ad says the employer can sponsor a visa.", evidence);
    // The AI sponsorship check's other answers (design 2026-12-08 §7).
    case "ai_not_offered":
      return say("The ad doesn't say the employer can sponsor a visa.", evidence);
    case "ai_unclear":
    case "ai_failed":
      return say("The ad's wording on visa sponsorship isn't clear, so we don't list it as offering sponsorship.");
    case "awaiting_check":
      return say("We're still checking what this ad says about visa sponsorship.");
    case "nhs_notice":
      return say("The ad says applicants who need visa sponsorship are welcome.", evidence);
    case "nhs_low_band":
      return say("NHS jobs in Bands 2 to 4 usually can't be sponsored.");
    case "sponsorship_denied":
      return say("The ad says the employer won't sponsor a visa, or that you must already have the right to work in the UK.", evidence);
    case "employer_not_a_rated":
      return say("The employer's sponsor licence isn't A-rated, so it can't currently sponsor new workers.");
    default: // no_offer
      return say("The ad doesn't say the employer can sponsor a visa.");
  }
}
