import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { JobList } from "@/components/posts/job-list";
import { SharePost } from "@/components/posts/share-post";
import { db } from "@/db";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/jobs/format";
import { loadCandidates } from "@/lib/posts/candidates";
import { room } from "@/lib/posts/pick";
import { getPost } from "@/lib/posts/store";
import { sixJobs, slideText, slideWords } from "@/lib/posts/words";

export const metadata: Metadata = { title: "Your post" };

// Steps 2 and 3 of making an Instagram post (design §5).
export default function PostPage({ params }: PageProps<"/admin/posts/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-8 pb-16">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Step params={params} />
      </Suspense>
    </main>
  );
}

// Step 2 until the slides are made, then step 3, so a refresh, or coming back from Instagram, opens the right one.
async function Step({ params }: Pick<PageProps<"/admin/posts/[id]">, "params">) {
  const { id } = await params;
  await requireAdmin(`/admin/posts/${id}`);
  await connection(); // the post and its jobs are read fresh on every visit
  const post = /^[1-9]\d{0,8}$/.test(id) ? await getPost(db, Number(id)) : null;
  if (!post) notFound();

  if (!post.facts) {
    // Only a round-up waits for its slides, and a round-up always has a field.
    const ask = { field: post.field!, place: post.place, skip: post.skipped_job_ids, keep: post.jobs.map((job) => job.id) };
    const { pool, spare } = room(await loadCandidates(db), ask);
    return <JobList postId={post.id} heading={sixJobs(ask.field, ask.place)} pool={pool} spare={spare} jobs={post.jobs} gone={post.gone.map((job) => job.id)} />;
  }

  // A swap makes new slides: the new key loads them again and shows the new caption.
  const version = post.facts.kind === "round_up" ? post.facts.jobs.map((job) => job.id).join() : "numbers";
  return (
    <SharePost
      key={version}
      postId={post.id}
      slides={slideWords(post.facts, post.design).map(slideText)}
      caption={post.caption!}
      postedOn={post.posted_at && formatDate(post.posted_at)}
      gone={post.gone}
    />
  );
}
