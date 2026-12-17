"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { startPostAction } from "@/app/admin/posts/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import type { FieldKey } from "@/lib/posts/fields";
import type { choices } from "@/lib/posts/pick";
import type { Design } from "@/lib/posts/types";

type Choice = ReturnType<typeof choices>[number];

const KINDS = [
  { key: "round_up", name: "Round-up" },
  { key: "weekly_numbers", name: "Weekly numbers" },
] as const;
type Kind = (typeof KINDS)[number]["key"];

const DESIGNS: { key: Design; name: string }[] = [
  { key: "name_badge", name: "The board" },
  { key: "landing", name: "Landing" },
  { key: "chat", name: "The chat" },
];

const count = (n: number) => n.toLocaleString("en-GB");
// The radio buttons are hidden and their labels drawn instead, so keyboards and screen readers still work.
const focus = "has-focus-visible:ring-3 has-focus-visible:ring-ring/50";
const heading = "mb-3 text-base font-semibold";

// Step 1 (design §5): what the post is about, and its design. The choices come with the page, so
// changing the field changes the towns at once.
export function ChooseForm({ fields, suggested, unfinished }: { fields: Choice[]; suggested: Design; unfinished: number | null }) {
  const [kind, setKind] = useState<Kind>("round_up");
  const [field, setField] = useState<FieldKey | undefined>(fields[0]?.key);
  const [place, setPlace] = useState<string | null>(null);
  const [design, setDesign] = useState(suggested);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const roundUp = kind === "round_up";
  const towns = fields.find((f) => f.key === field)?.towns ?? [];
  const needsPlace = roundUp && field === "any" && !place;

  function chooseField(key: FieldKey) {
    setField(key);
    // A town stays chosen only if the new field has enough jobs there.
    if (!fields.find((f) => f.key === key)?.towns.some((t) => t.name === place)) setPlace(null);
  }

  function start(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    startTransition(async () => {
      const ask = kind === "round_up" ? { kind, design, field: field!, place } : { kind, design };
      // On success the action opens the new post.
      if ((await startPostAction(ask)) === false) setFailed(true);
    });
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-7">
      {unfinished && (
        <Link href={`/admin/posts/${unfinished}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 text-base")}>
          Continue your last post
        </Link>
      )}

      <fieldset className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        <legend className="sr-only">Kind of post</legend>
        {KINDS.map((k) => (
          <label
            key={k.key}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted-foreground has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm",
              focus,
            )}
          >
            <input type="radio" name="kind" value={k.key} checked={kind === k.key} onChange={() => setKind(k.key)} className="sr-only" />
            {k.name}
          </label>
        ))}
      </fieldset>

      {roundUp && (
        <>
          <fieldset>
            <legend className={heading}>Field</legend>
            {fields.length ? (
              <div className="flex flex-wrap gap-2">
                {fields.map((f) => (
                  <label
                    key={f.key}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground",
                      focus,
                    )}
                  >
                    <input type="radio" name="field" value={f.key} checked={field === f.key} onChange={() => chooseField(f.key)} className="sr-only" />
                    {f.name}
                    <span className="text-xs tabular-nums opacity-70">{count(f.n)}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No field has 6 jobs to post right now.</p>
            )}
          </fieldset>

          <div className="flex flex-col">
            <label htmlFor="place" className={heading}>
              Place
            </label>
            <select
              id="place"
              value={place ?? ""}
              onChange={(event) => setPlace(event.target.value || null)}
              className="h-11 rounded-lg border bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {field === "any" ? (
                <option value="" disabled>
                  Choose a place
                </option>
              ) : (
                <option value="">Anywhere in the UK</option>
              )}
              {towns.map((t) => (
                <option key={t.name} value={t.name}>{`${t.name} (${count(t.n)})`}</option>
              ))}
            </select>
          </div>
        </>
      )}

      <fieldset>
        <legend className={heading}>Design</legend>
        <div className="grid grid-cols-3 gap-3">
          {DESIGNS.map((d) => (
            <label key={d.key} className="flex cursor-pointer flex-col gap-1.5 text-sm font-medium">
              <input type="radio" name="design" value={d.key} checked={design === d.key} onChange={() => setDesign(d.key)} className="peer sr-only" />
              <Image
                src={`/post-designs/${d.key}.jpg`}
                alt=""
                width={240}
                height={300}
                unoptimized
                className="w-full rounded-lg ring-offset-2 ring-offset-background peer-checked:ring-3 peer-checked:ring-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring"
              />
              {d.name}
              {d.key === suggested && <span className="text-xs font-normal text-muted-foreground">Not used lately</span>}
            </label>
          ))}
        </div>
      </fieldset>

      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {roundUp ? "There aren’t 6 jobs for this any more. Choose again." : "There aren’t enough new jobs this week for the numbers."}
        </p>
      )}
      <Button type="submit" size="lg" className="h-12 text-base" disabled={pending || needsPlace || (roundUp && !field)}>
        {pending ? "Working…" : needsPlace ? "Choose a place" : roundUp ? "Pick 6 jobs" : "Make the slides"}
      </Button>
    </form>
  );
}
