import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-start gap-4 px-4 py-16">
      <h1 className="text-3xl font-bold tracking-tight">This page isn&rsquo;t here</h1>
      <p className="max-w-xl text-muted-foreground">
        If you followed a link to a job, the employer has probably closed it. Jobs leave the site when they leave the employer&rsquo;s careers page or NHS Jobs.
      </p>
      <Link href="/" className={buttonVariants()}>
        Search current jobs
      </Link>
    </main>
  );
}
