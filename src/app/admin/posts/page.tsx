import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ChooseForm } from "@/components/posts/choose-form";
import { db } from "@/db";
import { requireAdmin } from "@/lib/auth/session";
import { loadCandidates } from "@/lib/posts/candidates";
import { choices } from "@/lib/posts/pick";
import { suggestedDesign, unfinishedPost } from "@/lib/posts/store";

export const metadata: Metadata = { title: "New post" };

// Step 1 of making an Instagram post (design: docs/superpowers/specs/2026-12-15-instagram-posts-design.md §5).
export default function NewPostPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-8 pb-16">
      <h1 className="text-2xl font-semibold">New post</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Choose />
      </Suspense>
    </main>
  );
}

async function Choose() {
  await requireAdmin("/admin/posts");
  await connection(); // the counts are read fresh on every visit
  const [candidates, suggested, unfinished] = await Promise.all([loadCandidates(db), suggestedDesign(db), unfinishedPost(db)]);
  return <ChooseForm fields={choices(candidates)} suggested={suggested} unfinished={unfinished} />;
}
