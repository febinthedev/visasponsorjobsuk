// An error as one line for logs and the runs table. A failed database query's message is only the
// query; the database's own reason is in its cause (found 2026-12-07).
export function errorText(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause instanceof Error ? err.cause : null;
  if (!cause) return err.message;
  const code = (cause as { code?: unknown }).code;
  return `${err.message} — ${cause.message}${code ? ` (${code})` : ""}`;
}
