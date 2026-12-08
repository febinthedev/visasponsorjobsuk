// The label (founder 2026-12-01: two labels only). Every outcome names the rule that decided it
// (reason) and the phrase from the ad behind it (evidence), so any label can be checked.
import type { LABELS } from "@/db/schema";
import type { Sponsorship } from "./sponsorship";

export type DecideInput = { sponsor: { rating: string | null }; sponsorship: Sponsorship };
export type Decision = { label: (typeof LABELS)[number]; reason: string; evidence: string | null };

export function decideLabel({ sponsor, sponsorship }: DecideInput): Decision {
  const open = (reason: string, evidence: string | null = null): Decision => ({ label: "open_to_all", reason, evidence });

  // "No sponsorship" overrides everything else.
  if (sponsorship.result === "denied") return open(sponsorship.reason ?? "sponsorship_denied", sponsorship.evidence);
  // Sponsorship offered needs an A-rated licence (founder, 2026-11-16).
  if (sponsor.rating !== "a") return open("employer_not_a_rated");
  if (sponsorship.result === "offered") return { label: "sponsorship_offered", reason: sponsorship.reason ?? "sponsorship_offered", evidence: sponsorship.evidence };
  // The AI check's answers keep their own reason and checked quote (design 2026-12-08 §7).
  return open(sponsorship.reason ?? "no_offer", sponsorship.evidence);
}
