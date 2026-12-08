// Withdraws the channel posts of jobs that lost Sponsorship offered after they were posted (design
// 2026-12-08 §7, founder 2026-12-08). A post under 48 hours old is deleted; an older one, or one Telegram
// won't delete, is edited to a short notice. Posts with no message ID (from before 2026-12-01) are listed
// for the founder to remove. A post Telegram can't find (deleted by hand) is recorded as already gone.
// Jobs still waiting for their AI check are left until the answer arrives. Each job is handled once:
// channel_withdrawn_at records it. Any other failed edit leaves it unrecorded, so the next run tries again.
import { and, asc, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { jobs } from "@/db/schema";
import { errorText } from "@/lib/error-text";
import { brand, fromJobs, type Db } from "@/lib/jobs/queries";
import { escapeHtml } from "./send";

export type Withdrawn = { id: number; title: string; employer: string; message_id: number | null; outcome: "deleted" | "edited" | "gone" | "needs_you" | "failed"; error?: string };
export type ChannelOps = { remove(messageId: number): Promise<void>; edit(messageId: number, html: string): Promise<void> };
export const DELETE_WITHIN_MS = 47 * 3_600_000; // Telegram allows deleting only within 48 hours: an hour spare

// The notice an old post is replaced with (founder 2026-12-08).
export const withdrawnPost = (title: string, employer: string) =>
  ["⚪ <b>No longer listed as offering sponsorship</b>", "", `<b>${escapeHtml(title)}</b>`, `🏢 ${escapeHtml(employer)}`, "", "This job no longer lists visa sponsorship."].join("\n");

export async function withdrawLostPosts(conn: Db, ops: ChannelOps, now: Date): Promise<Withdrawn[]> {
  const rows = (await fromJobs(conn, { id: jobs.id, title: jobs.title, employer: brand, message_id: jobs.channel_message_id, posted_at: jobs.channel_posted_at })
    .where(and(isNotNull(jobs.channel_posted_at), isNull(jobs.channel_withdrawn_at), ne(jobs.label, "sponsorship_offered"), ne(jobs.label_reason, "awaiting_check")))
    .orderBy(asc(jobs.id))) as { id: number; title: string; employer: string; message_id: number | null; posted_at: Date }[];

  const out: Withdrawn[] = [];
  for (const { posted_at, ...job } of rows) {
    const result: Pick<Withdrawn, "outcome" | "error"> =
      job.message_id === null ? { outcome: "needs_you" } : await withdraw(ops, job.message_id, now.getTime() - posted_at.getTime(), withdrawnPost(job.title, job.employer));
    if (result.outcome !== "failed") await conn.update(jobs).set({ channel_withdrawn_at: now }).where(eq(jobs.id, job.id));
    out.push({ ...job, ...result });
  }
  return out;
}

// Telegram's own words when the post no longer exists (deleted by hand), or already shows the notice.
// Telegram gives no stable error codes; if it rewords these, the post just fails and is retried as before.
const GONE = /message to (delete|edit) not found/i;
const UNCHANGED = /message is not modified/i;

async function withdraw(ops: ChannelOps, messageId: number, ageMs: number, notice: string): Promise<Pick<Withdrawn, "outcome" | "error">> {
  if (ageMs < DELETE_WITHIN_MS) {
    try {
      await ops.remove(messageId);
      return { outcome: "deleted" };
    } catch (e) {
      if (GONE.test(errorText(e))) return { outcome: "gone" };
      // Telegram refused: edit it instead.
    }
  }
  try {
    await ops.edit(messageId, notice);
    return { outcome: "edited" };
  } catch (e) {
    if (GONE.test(errorText(e))) return { outcome: "gone" };
    if (UNCHANGED.test(errorText(e))) return { outcome: "edited" };
    return { outcome: "failed", error: errorText(e) };
  }
}
