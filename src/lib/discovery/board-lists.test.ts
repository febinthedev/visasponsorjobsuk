import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { ARCHIVE_SYSTEMS, archiveBoardKeys, boardKeyFromUrl } from "./board-lists";

describe("archiveBoardKeys", () => {
  const INDEXES = "https://data.commoncrawl.org/cc-index/collections/CC-MAIN-2026-47/indexes";
  // Three blocks of one index file, as the crawl stores them: sorted addresses (reversed hosts), each block gzipped.
  const block = (lines: string[]) => gzipSync(lines.map((l) => `${l} 20261101000000 {"url": "https://${l.split(")")[0].split(",").reverse().join(".")}${l.slice(l.indexOf(")") + 1)}"}`).join("\n") + "\n");
  const blocks = [
    block(["com,aaa)/", "com,ashbyhq,jobs)/deliveroo/1", "com,ashbyhq,jobs)/deliveroo/2"]),
    block(["com,ashbyhq,jobs)/zeta", "com,recruitee,acme)/{connect-url}", "com,recruitee,famly)/o/x", "com,recruitee,www)/"]), // "{" seen in a real address, 2026-12-05
    block(["com,zzz)/"]),
  ];
  const starts = [0, blocks[0].length, blocks[0].length + blocks[1].length];
  const cluster = ["com,aaa)/", "com,ashbyhq,jobs)/zeta", "com,zzz)/"].map((key, i) => `${key} 20261101000000\tcdx-00010.gz\t${starts[i]}\t${blocks[i].length}\t${i + 1}`).join("\n") + "\n";

  function archive(blockStatus = 206) {
    const read: number[] = [];
    const fetchFn = vi.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
      if (url === "https://index.commoncrawl.org/collinfo.json") return new Response(JSON.stringify([{ id: "CC-MAIN-2026-47" }]));
      if (url === `${INDEXES}/cluster.idx`) return new Response(cluster);
      if (url === `${INDEXES}/cdx-00010.gz`) {
        const [from, to] = /bytes=(\d+)-(\d+)/.exec(init!.headers!.Range)!.slice(1).map(Number);
        read.push(from);
        return new Response(blockStatus === 206 ? Buffer.concat(blocks).subarray(from, to + 1) : "", { status: blockStatus });
      }
      throw new Error(`unexpected ${url}`);
    }) as unknown as typeof fetch;
    return { fetchFn, read };
  }

  it("collects each system's board names from the crawl's index blocks that hold its addresses", async () => {
    const { fetchFn, read } = archive();
    const lists = await archiveBoardKeys(["ashby", "recruitee"], fetchFn);
    expect([...lists.get("ashby")!].sort()).toEqual(["deliveroo", "zeta"]);
    expect([...lists.get("recruitee")!]).toEqual(["acme", "famly"]);
    expect(read).not.toContain(starts[2]); // the block of other addresses isn't downloaded
  });

  // The index search server used before returned 136 of 3,863 Workable boards (2026-12-05).
  it("fails loudly when a block can't be read, instead of reporting fewer boards", async () => {
    await expect(archiveBoardKeys(["ashby"], archive(503).fetchFn)).rejects.toThrow(/503/);
  });
});

describe("boardKeyFromUrl", () => {
  it.each([
    ["greenhouse", "https://boards.greenhouse.io/monzo/jobs/6531234", "monzo"],
    ["greenhouse", "https://job-boards.greenhouse.io/Deliveroo", "deliveroo"],
    ["greenhouse", "https://job-boards.eu.greenhouse.io/acme/jobs/1", "acme"],
    ["greenhouse", "https://boards.greenhouse.io/embed/job_board?for=monzo&b=x", "monzo"],
    ["lever", "https://jobs.lever.co/palantir/ac978161-6f46", "palantir"],
    ["lever", "https://jobs.eu.lever.co/acme-ltd", "acme-ltd"],
    ["ashby", "https://jobs.ashbyhq.com/deliveroo/759660a2", "deliveroo"],
    ["workable", "https://apply.workable.com/1000heads/j/060E78B054/", "1000heads"],
    ["smartrecruiters", "https://jobs.smartrecruiters.com/Wise/744000161866279-senior-designer", "wise"],
    ["smartrecruiters", "https://careers.smartrecruiters.com/Wise", "wise"],
    ["recruitee", "https://famly.recruitee.com/o/senior-enterprise-lead", "famly"],
    ["teamtailor", "https://approvalmax.teamtailor.com/jobs/8683780-director", "approvalmax"],
  ] as const)("%s: %s → %s", (system, url, key) => {
    expect(boardKeyFromUrl(system, url)).toBe(key);
  });

  it.each([
    ["greenhouse", "https://boards.greenhouse.io/embed/job_app?token=1"],
    ["workable", "https://apply.workable.com/j/060E78B054"],
    ["workable", "https://apply.workable.com/api/v1/widget/accounts/x"],
    ["lever", "https://example.com/palantir"],
    ["greenhouse", "https://boards.greenhouse.io/"],
    ["recruitee", "https://www.recruitee.com/pricing"],
    ["teamtailor", "https://app.teamtailor.com/companies/1"],
    ["teamtailor", "https://teamtailor.com/jobs"],
  ] as const)("%s: %s isn't a board", (system, url) => {
    expect(boardKeyFromUrl(system, url)).toBeNull();
  });
});

describe("ARCHIVE_SYSTEMS", () => {
  it("covers each hiring system we may read", () => {
    expect([...ARCHIVE_SYSTEMS].sort()).toEqual(["ashby", "greenhouse", "lever", "recruitee", "smartrecruiters", "teamtailor", "workable"]);
  });
});
