// Board names from the Common Crawl web archive: every careers-page address the latest crawl saw on
// each hiring system's domain. Free and quick, but incomplete (it misses boards the crawl didn't
// visit), so it's a head start alongside name-guessing, not a replacement.
// Read from the crawl's own index files: cluster.idx (about 100 MB, once per run) says which blocks
// of the index hold a system's addresses, and only those blocks are downloaded. The index search
// server isn't used: it fails too often (2026-12-05: it returned 136 of 3,863 Workable boards).
import { gunzipSync } from "node:zlib";
import { USER_AGENT } from "@/lib/sources/http";

export type ArchiveSystem = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee" | "teamtailor";

// Where each system's boards live: the first path segment on these hosts, or a subdomain of this domain.
const WHERE: Record<ArchiveSystem, { hosts: string[] } | { domain: string }> = {
  greenhouse: { hosts: ["boards.greenhouse.io", "job-boards.greenhouse.io", "job-boards.eu.greenhouse.io", "boards.eu.greenhouse.io"] },
  lever: { hosts: ["jobs.lever.co", "jobs.eu.lever.co"] },
  ashby: { hosts: ["jobs.ashbyhq.com"] },
  workable: { hosts: ["apply.workable.com"] },
  smartrecruiters: { hosts: ["jobs.smartrecruiters.com", "careers.smartrecruiters.com"] },
  recruitee: { domain: "recruitee.com" },
  teamtailor: { domain: "teamtailor.com" },
};
export const ARCHIVE_SYSTEMS = Object.keys(WHERE) as ArchiveSystem[];

// First path segments that are part of the site, not a board name; subdomains that aren't boards.
const NOT_BOARDS = new Set(["embed", "j", "api", "v1", "jobs", "careers", "static", "assets", "oneclick-ui"]);
const NOT_SUBDOMAINS = new Set(["www", "app", "api"]);
const VALID_KEY = /^[a-z0-9][a-z0-9_-]*$/;

export function boardKeyFromUrl(system: ArchiveSystem, url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const where = WHERE[system];
  if ("domain" in where) {
    const sub = u.hostname.endsWith(`.${where.domain}`) ? u.hostname.slice(0, -where.domain.length - 1) : "";
    return VALID_KEY.test(sub) && !NOT_SUBDOMAINS.has(sub) ? sub : null;
  }
  if (!where.hosts.includes(u.hostname)) return null;
  const segment = u.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  // Greenhouse's embeddable board: /embed/job_board?for=<board>
  if (system === "greenhouse" && segment === "embed") {
    const forKey = u.pathname.includes("job_board") ? u.searchParams.get("for")?.toLowerCase() : undefined;
    return forKey && VALID_KEY.test(forKey) ? forKey : null;
  }
  if (!segment || NOT_BOARDS.has(segment) || !VALID_KEY.test(segment)) return null;
  return segment;
}

// The index stores addresses with the host reversed: "apply.workable.com/x" is "com,workable,apply)/x"
// and "famly.recruitee.com" is "com,recruitee,famly)/".
const reversed = (host: string) => host.split(".").reverse().join(",");
function prefixes(system: ArchiveSystem): string[] {
  const where = WHERE[system];
  return "domain" in where ? [`${reversed(where.domain)},`] : where.hosts.map((h) => `${reversed(h)})/`);
}

type Block = { first: string; file: string; offset: number; length: number };

// The index is sorted, so a prefix's addresses are in the last block starting before it (which may
// run into it) and every block starting inside it.
function blocksFor(blocks: Block[], prefix: string): Block[] {
  let i = blocks.findIndex((b) => b.first >= prefix);
  if (i === -1) i = blocks.length;
  const found = i > 0 ? [blocks[i - 1]] : [];
  for (; i < blocks.length && blocks[i].first.startsWith(prefix); i++) found.push(blocks[i]);
  return found;
}

const COLLINFO = "https://index.commoncrawl.org/collinfo.json";
const INDEXES = (crawl: string) => `https://data.commoncrawl.org/cc-index/collections/${crawl}/indexes`;

// Any failure throws, so a run never mistakes an outage for "no boards". Long timeout: cluster.idx is big.
async function download(url: string, fetchFn: typeof fetch, range?: string): Promise<Response> {
  const res = await fetchFn(url, { headers: { "User-Agent": USER_AGENT, ...(range ? { Range: range } : {}) }, signal: AbortSignal.timeout(10 * 60_000) });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
  return res;
}

// All board names the latest crawl has, for each system asked for.
export async function archiveBoardKeys(systems: ArchiveSystem[], fetchFn: typeof fetch = fetch): Promise<Map<ArchiveSystem, Set<string>>> {
  const crawl = ((await (await download(COLLINFO, fetchFn)).json()) as { id?: string }[])[0]?.id;
  if (!crawl) throw new Error("Common Crawl index list unavailable");
  // cluster.idx lines: "<first address> <timestamp>\t<file>\t<offset>\t<length>\t<block number>"
  const blocks = (await (await download(`${INDEXES(crawl)}/cluster.idx`, fetchFn)).text())
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [first, file, offset, length] = line.split("\t");
      return { first: first.split(" ")[0], file, offset: Number(offset), length: Number(length) };
    });

  const lists = new Map<ArchiveSystem, Set<string>>();
  for (const system of systems) {
    const keys = new Set<string>();
    for (const prefix of prefixes(system)) {
      for (const b of blocksFor(blocks, prefix)) {
        const gz = await download(`${INDEXES(crawl)}/${b.file}`, fetchFn, `bytes=${b.offset}-${b.offset + b.length - 1}`);
        // Block lines: "<address> <timestamp> {json with "url"}"; the address may hold a "{" too.
        for (const line of gunzipSync(Buffer.from(await gz.arrayBuffer())).toString("utf8").split("\n")) {
          if (!line.startsWith(prefix)) continue;
          const json = line.slice(line.indexOf(" ", line.indexOf(" ") + 1) + 1);
          const key = boardKeyFromUrl(system, (JSON.parse(json) as { url: string }).url);
          if (key) keys.add(key);
        }
      }
    }
    lists.set(system, keys);
  }
  return lists;
}
