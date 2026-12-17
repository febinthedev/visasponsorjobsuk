"use server";
// Every change the post maker makes (design §5). Anyone can call an action directly, so each one
// first checks that the caller is an admin, then that its input is something the page could send.
// Anything else throws. "false" means there weren't enough jobs to do it.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { POST_KINDS } from "@/db/schema";
import { isAdmin } from "@/lib/auth/admin";
import { loadCandidates } from "@/lib/posts/candidates";
import { FIELDS, type FieldKey } from "@/lib/posts/fields";
import { choices, JOBS_PER_POST } from "@/lib/posts/pick";
import * as store from "@/lib/posts/store";
import { DESIGNS, type Design } from "@/lib/posts/types";

const CAPTION_LIMIT = 2200; // Instagram's

function check(ok: boolean) {
  if (!ok) throw new Error("Bad request");
}
const isId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

async function allow() {
  if (!(await isAdmin())) throw new Error("Not allowed");
}

// The admin check, then the post's ID.
async function allowPost(postId: unknown): Promise<number> {
  await allow();
  check(isId(postId));
  return postId as number;
}

// Shows the change on the page straight away.
function done<T>(result: T): T {
  refresh();
  return result;
}

type Start = { kind: "round_up"; design: Design; field: FieldKey; place: string | null } | { kind: "weekly_numbers"; design: Design };

// Opens the new post, or gives false when its field and place don't have enough jobs.
export async function startPostAction(input: Start): Promise<false> {
  await allow();
  check(typeof input === "object" && input !== null && DESIGNS.includes(input.design) && POST_KINDS.includes(input.kind));
  let id: number | null;
  if (input.kind === "round_up") {
    const { field, place } = input;
    check(FIELDS.some((f) => f.key === field) && (place === null || typeof place === "string"));
    // Only what the page offers: enough jobs in the field, and a place only from its list.
    const offered = choices(await loadCandidates(db)).find((f) => f.key === field);
    if (!offered || (place === null ? field === "any" : !offered.towns.some((town) => town.name === place))) return false;
    id = await store.startPost(db, { kind: "round_up", design: input.design, field, place });
  } else {
    id = await store.startPost(db, { kind: "weekly_numbers", design: input.design });
  }
  if (id === null) return false;
  redirect(`/admin/posts/${id}`);
}

export async function swapJobsAction(postId: number, jobIds: number[]): Promise<boolean> {
  const id = await allowPost(postId);
  check(Array.isArray(jobIds) && jobIds.length <= JOBS_PER_POST && jobIds.every(isId));
  return done(await store.swapJobs(db, id, jobIds));
}

export async function pickAgainAction(postId: number): Promise<boolean> {
  return done(await store.pickAgain(db, await allowPost(postId)));
}

export async function makeSlidesAction(postId: number): Promise<boolean> {
  return done(await store.makeSlides(db, await allowPost(postId)));
}

export async function saveCaptionAction(postId: number, caption: string): Promise<void> {
  const id = await allowPost(postId);
  check(typeof caption === "string" && caption.length <= CAPTION_LIMIT);
  done(await store.saveCaption(db, id, caption));
}

export async function markPostedAction(postId: number): Promise<void> {
  done(await store.markPosted(db, await allowPost(postId)));
}

export async function unmarkPostedAction(postId: number): Promise<void> {
  done(await store.unmarkPosted(db, await allowPost(postId)));
}
