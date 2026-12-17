"use client";

import { useState, useTransition } from "react";
import { makeSlidesAction, pickAgainAction, swapJobsAction } from "@/app/admin/posts/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { JOBS_PER_POST } from "@/lib/posts/pick";
import type { SlideJob } from "@/lib/posts/types";

type Job = SlideJob & { apply_url: string };

const NONE_LEFT = "There are no more jobs to swap in. Start a new post to choose again.";
const big = "h-12 text-base";

// Step 2 (design §5): the six jobs, any of which can be swapped.
export function JobList({ postId, heading, pool, spare, jobs, gone }: { postId: number; heading: string; pool: number; spare: number; jobs: Job[]; gone: number[] }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [making, startMaking] = useTransition();
  const [picking, startPicking] = useTransition();
  const missing = JOBS_PER_POST - jobs.length; // deleted after they were picked
  const busy = making || picking;

  // Runs an action that gives false when it can't be done, and says why.
  const run = (start: typeof startMaking, action: () => Promise<boolean>, failure: string) =>
    start(async () => {
      setProblem(null);
      if (!(await action())) setProblem(failure);
    });

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{heading}</h1>
        <p className="text-sm text-muted-foreground">{`Picked from ${pool.toLocaleString("en-GB")}. Tap a title to read the ad.`}</p>
      </header>

      {missing > 0 && (
        <Alert className="flex flex-col gap-3 p-4">
          <AlertDescription className="text-base text-foreground">
            {missing === 1 ? "1 job was deleted after it was picked." : `${missing} jobs were deleted after they were picked.`}
          </AlertDescription>
          <Button variant="outline" className="h-11" disabled={busy} onClick={() => run(startPicking, () => swapJobsAction(postId, []), NONE_LEFT)}>
            {missing === 1 ? "Pick a new job" : "Pick new jobs"}
          </Button>
        </Alert>
      )}

      <ul className="divide-y rounded-xl border bg-card">
        {jobs.map((job) => (
          <JobItem key={job.id} postId={postId} job={job} gone={gone.includes(job.id)} spare={spare} onFail={setProblem} />
        ))}
      </ul>

      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          className={big}
          disabled={busy || missing > 0 || gone.length > 0}
          onClick={() => run(startMaking, () => makeSlidesAction(postId), "A job can’t be used any more. Swap it, then try again.")}
        >
          {making ? "Making the slides…" : "Make the slides"}
        </Button>
        <Button variant="outline" size="lg" className={big} disabled={busy || spare < JOBS_PER_POST} onClick={() => run(startPicking, () => pickAgainAction(postId), NONE_LEFT)}>
          {spare < JOBS_PER_POST ? "Not enough for 6 different jobs" : picking ? "Picking…" : "Pick 6 different jobs"}
        </Button>
      </div>
    </div>
  );
}

// One job. Its Swap shows that it's working without stopping the others.
function JobItem({ postId, job, gone, spare, onFail }: { postId: number; job: Job; gone: boolean; spare: number; onFail: (problem: string | null) => void }) {
  const [swapping, startSwap] = useTransition();
  const swap = () =>
    startSwap(async () => {
      onFail(null);
      if (!(await swapJobsAction(postId, [job.id]))) onFail(NONE_LEFT);
    });

  return (
    <li className="flex items-center gap-3 p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <a
          href={job.apply_url}
          target="_blank"
          rel="noreferrer"
          className="rounded-sm font-semibold leading-snug underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {job.title}
        </a>
        <p className="text-sm text-muted-foreground">{job.employer}</p>
        <p className="text-sm font-medium tabular-nums">{`${job.place}, ${job.pay}`}</p>
        {gone && <p className="text-sm font-medium text-destructive">Closed or changed since it was picked</p>}
      </div>
      <Button variant="outline" className="h-11 px-4" disabled={swapping || spare === 0} onClick={swap}>
        {spare === 0 ? "None left" : swapping ? "Swapping…" : "Swap"}
      </Button>
    </li>
  );
}
