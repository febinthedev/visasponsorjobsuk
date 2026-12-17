"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "cn";
import { markPostedAction, saveCaptionAction, swapJobsAction, unmarkPostedAction } from "@/app/admin/posts/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  postId: number;
  slides: string[]; // each slide's words, as its alternative text
  caption: string;
  postedOn: string | null;
  gone: { id: number; title: string }[];
};

const big = "h-12 text-base";
const slide = "aspect-[4/5] w-4/5 shrink-0 snap-center rounded-lg";

// Fetches every slide once. The same files are shown and saved, so what's posted is exactly what was checked.
function useSlides(postId: number, n: number) {
  const [files, setFiles] = useState<{ file: File; url: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    const load = async (i: number) => {
      const res = await fetch(`/admin/posts/${postId}/slides/${i + 1}`);
      if (!res.ok) throw new Error(`Slide ${i + 1}: ${res.status}`);
      const file = new File([await res.blob()], `post-${postId}-slide-${i + 1}.png`, { type: "image/png" });
      const url = URL.createObjectURL(file);
      urls.push(url);
      return { file, url };
    };
    Promise.all(Array.from({ length: n }, (_, i) => load(i))).then(
      (loaded) => live && setFiles(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [postId, n]);
  return { files, failed };
}

// Step 3 (design §5): the slides to check and save, and the caption to copy.
export function SharePost({ postId, slides, caption, postedOn, gone }: Props) {
  const { files, failed } = useSlides(postId, slides.length);
  const [shareFailed, setShareFailed] = useState(false);
  const [text, setText] = useState(caption);
  const [copy, setCopy] = useState<"ready" | "copied" | "failed">("ready");
  const [swapFailed, setSwapFailed] = useState(false);
  const [changing, startChange] = useTransition();
  const saved = useRef(caption);
  const area = useRef<HTMLTextAreaElement>(null);

  // Phones refuse to share files fetched after the tap, so this waits until every slide is here.
  const canShare = !!files && !shareFailed && typeof navigator.canShare === "function" && navigator.canShare({ files: files.map((f) => f.file) });

  async function save() {
    try {
      await navigator.share({ files: files!.map((f) => f.file) });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setShareFailed(true); // AbortError: closed without choosing
    }
  }

  function keepCaption() {
    if (text === saved.current) return;
    saved.current = text;
    startChange(() => saveCaptionAction(postId, text));
  }

  async function copyCaption() {
    keepCaption();
    try {
      await navigator.clipboard.writeText(text);
      setCopy("copied");
    } catch {
      area.current?.select();
      setCopy("failed");
    }
  }

  const swapGone = () =>
    startChange(async () => {
      if (!(await swapJobsAction(postId, gone.map((job) => job.id)))) setSwapFailed(true);
    });

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{postedOn ? `Posted on ${postedOn}` : "Your post is ready"}</h1>
        <p className="text-sm text-muted-foreground">{`${slides.length} slides. Swipe to check them.`}</p>
      </header>

      {!postedOn && gone.length > 0 && (
        <Alert variant="destructive" className="flex flex-col gap-3 p-4">
          <AlertDescription className="text-base">
            {gone.map((job) => (
              <p key={job.id}>{`“${job.title}” has closed or changed since it was picked.`}</p>
            ))}
            {swapFailed && <p>There are no more jobs to swap in. Start a new post to choose again.</p>}
          </AlertDescription>
          <Button className="h-11" disabled={changing} onClick={swapGone}>
            {gone.length === 1 ? "Swap it" : "Swap them"}
          </Button>
        </Alert>
      )}

      <div
        role="region"
        aria-label="Slides"
        tabIndex={0}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {slides.map((words, i) =>
          files ? (
            <Image key={i} src={files[i].url} alt={words} width={1080} height={1350} unoptimized className={slide} />
          ) : (
            <Skeleton key={i} role="img" aria-label={words} className={slide} />
          ),
        )}
      </div>

      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          The slides didn’t load. Refresh the page to try again.
        </p>
      ) : files && !canShare ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">This browser can’t save all the slides at once. Save each one:</p>
          <div className="grid grid-cols-2 gap-2">
            {files.map(({ file, url }, i) => (
              <a key={url} href={url} download={file.name} className={cn(buttonVariants({ variant: "outline" }), "h-11")}>
                {`Save slide ${i + 1}`}
              </a>
            ))}
          </div>
        </div>
      ) : (
        <Button size="lg" className={big} disabled={!files} onClick={save}>
          {`Save ${slides.length} slides to photos`}
        </Button>
      )}

      <div className="flex flex-col gap-3">
        <label htmlFor="caption" className="text-base font-semibold">
          Caption
        </label>
        <Textarea
          id="caption"
          ref={area}
          value={text}
          maxLength={2200}
          rows={10}
          onChange={(event) => {
            setText(event.target.value);
            setCopy("ready");
          }}
          onBlur={keepCaption}
          className="max-h-80 bg-card"
        />
        {copy === "failed" && (
          <p role="alert" className="text-sm text-destructive">
            Copying didn’t work. The caption is selected: copy it by hand.
          </p>
        )}
        <Button size="lg" className={big} onClick={copyCaption}>
          {copy === "copied" ? "Copied" : "Copy caption"}
        </Button>
        {postedOn ? (
          <Button variant="outline" size="lg" className={big} disabled={changing} onClick={() => startChange(() => unmarkPostedAction(postId))}>
            Undo
          </Button>
        ) : (
          <Button variant="outline" size="lg" className={big} disabled={changing} onClick={() => startChange(() => markPostedAction(postId))}>
            Mark as posted
          </Button>
        )}
      </div>
    </div>
  );
}
