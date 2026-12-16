import { describe, expect, it } from "vitest";
import { is } from "drizzle-orm";
import { getTableConfig, PgDialect, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";

const dialect = new PgDialect();

const tables = Object.values(schema as Record<string, unknown>).filter((v): v is PgTable => is(v, PgTable));
const cfg = (t: PgTable) => getTableConfig(t);
const byName = (name: string) => {
  const t = tables.find((t) => cfg(t).name === name);
  if (!t) throw new Error(`table ${name} not found`);
  return cfg(t);
};
const column = (table: string, col: string) => {
  const c = byName(table).columns.find((c) => c.name === col);
  if (!c) throw new Error(`column ${table}.${col} not found`);
  return c;
};
const checkSql = (table: string, checkName: string) => {
  const c = byName(table).checks.find((c) => c.name === checkName);
  if (!c) throw new Error(`check ${checkName} not found on ${table}`);
  return dialect.sqlToQuery(c.value).sql;
};
const uniqueCols = (table: string) => {
  const t = byName(table);
  return [
    ...t.uniqueConstraints.map((u) => u.columns.map((c) => c.name).join(",")),
    ...t.indexes.filter((i) => i.config.unique).map((i) =>
      i.config.columns.map((c) => ("name" in c ? c.name : "?")).join(","),
    ),
    ...t.columns.filter((c) => c.isUnique).map((c) => c.name),
  ];
};
const fk = (table: string, col: string) => {
  const f = byName(table).foreignKeys.find((f) => f.reference().columns[0].name === col);
  if (!f) throw new Error(`no foreign key on ${table}.${col}`);
  const ref = f.reference();
  return { to: getTableConfig(ref.foreignTable).name, onDelete: f.onDelete };
};
const pkCols = (table: string) => {
  const t = byName(table);
  const composite = t.primaryKeys.flatMap((p) => p.columns.map((c) => c.name));
  return composite.length ? composite : t.columns.filter((c) => c.primary).map((c) => c.name);
};

describe("schema", () => {
  // The going-rate and job-title tables went with Likely eligible (founder 2026-12-01); the AI
  // sponsorship check's table came with the founder's approval of its design (2026-12-08), and the
  // Instagram post maker's two with theirs (2026-12-15).
  it("has exactly the 12 approved tables", () => {
    expect(tables.map((t) => cfg(t).name).sort()).toEqual(
      ["alerts_sent", "discovery_checks", "job_sources", "jobs", "passes", "profiles", "runs", "saved_jobs", "social_post_jobs", "social_posts", "sponsorship_checks", "sponsors"].sort(),
    );
  });

  describe("sponsorship_checks", () => {
    it("stores one AI check per ad text and check version", () => {
      expect(uniqueCols("sponsorship_checks")).toContain("text_hash,check_version");
    });

    it("only allows known models and final answers", () => {
      const waiting = checkSql("sponsorship_checks", "sponsorship_checks_waiting_for_check");
      for (const v of ["haiku", "sonnet"]) expect(waiting).toContain(`'${v}'`);
      const result = checkSql("sponsorship_checks", "sponsorship_checks_result_check");
      for (const v of ["offered", "not_offered", "unclear", "failed"]) expect(result).toContain(`'${v}'`);
    });
  });

  describe("discovery_checks", () => {
    it("has one row per board name tried on each system", () => {
      expect(pkCols("discovery_checks")).toEqual(["system", "board_key"]);
    });

    it("records the result, the board's company name and when it was checked", () => {
      expect(column("discovery_checks", "checked_at").notNull).toBe(true);
      expect(column("discovery_checks", "result").notNull).toBe(true);
      expect(column("discovery_checks", "company_name").notNull).toBe(false);
      const s = checkSql("discovery_checks", "discovery_checks_result_check");
      for (const v of ["not_found", "no_name", "no_uk_jobs", "no_match", "ambiguous", "matched", "error"]) {
        expect(s).toContain(`'${v}'`);
      }
    });

    it("only allows known hiring systems", () => {
      expect(checkSql("discovery_checks", "discovery_checks_system_check")).toContain("'greenhouse'");
    });
  });

  it("enables row level security on every table, with no policies", () => {
    for (const t of tables) {
      expect(cfg(t).enableRLS, cfg(t).name).toBe(true);
      expect(cfg(t).policies, cfg(t).name).toHaveLength(0);
    }
  });

  describe("sponsors", () => {
    it("stores the Worker licence rating as a / b / provisional (optional)", () => {
      expect(column("sponsors", "rating").notNull).toBe(false);
      const s = checkSql("sponsors", "sponsors_rating_check");
      for (const v of ["a", "b", "provisional"]) expect(s).toContain(`'${v}'`);
    });

    it("is unique on normalised name + town, treating a blank town as a value", () => {
      const u = byName("sponsors").uniqueConstraints.find(
        (u) => u.columns.map((c) => c.name).join(",") === "name_normalised,town",
      );
      expect(u?.nullsNotDistinct).toBe(true);
    });

    // A Companies House lookup was never built (founder 2026-12-02: remove).
    it("has no Companies House columns", () => {
      for (const c of ["company_number", "company_number_status", "company_checked_at"]) {
        expect(() => column("sponsors", c), c).toThrow(/not found/);
      }
    });

    it("keeps agency flag and reason", () => {
      expect(column("sponsors", "is_agency").notNull).toBe(true);
      expect(column("sponsors", "agency_reason")).toBeDefined();
    });
  });

  describe("job_sources", () => {
    it("lets one board belong to only one sponsor", () => {
      expect(uniqueCols("job_sources")).toContain("system,board_key");
    });

    it("allows the ambiguous status", () => {
      expect(checkSql("job_sources", "job_sources_status_check")).toContain("'ambiguous'");
    });

    it("cascades when the sponsor is deleted", () => {
      expect(fk("job_sources", "sponsor_id")).toEqual({ to: "sponsors", onDelete: "cascade" });
    });
  });

  describe("jobs", () => {
    it("records each job's AI check fingerprint and when a lost channel post was withdrawn (design 2026-12-08)", () => {
      expect(column("jobs", "check_hash").notNull).toBe(false);
      expect(column("jobs", "channel_withdrawn_at").notNull).toBe(false);
    });

    it("is unique per source + external id", () => {
      expect(uniqueCols("jobs")).toContain("source_id,external_id");
    });

    it("has the two labels only (founder 2026-12-01)", () => {
      const s = checkSql("jobs", "jobs_label_check");
      for (const v of ["sponsorship_offered", "open_to_all"]) expect(s).toContain(`'${v}'`);
      for (const v of ["likely_eligible", "excluded"]) expect(s).not.toContain(v);
    });

    it("records why a label was given and by which labeller version", () => {
      for (const c of ["label_reason", "rules_version", "labelled_at", "label_evidence"]) {
        expect(column("jobs", c), c).toBeDefined();
      }
    });

    it("lets jobs be collected before they're labelled (label fields optional; unlabelled jobs stay hidden)", () => {
      for (const c of ["label", "label_reason", "rules_version", "labelled_at", "category"]) {
        expect(column("jobs", c).notNull, c).toBe(false);
      }
    });

    it("stores job type as one list column instead of work pattern + contract type", () => {
      const names = byName("jobs").columns.map((c) => c.name);
      expect(names).not.toContain("work_pattern");
      expect(names).not.toContain("contract_type");
      const c = column("jobs", "employment_types");
      expect(c.notNull).toBe(true);
      expect(c.getSQLType()).toBe("text");
      expect(c.dimensions).toBe(1);
      expect(column("jobs", "contract_months")).toBeDefined();
    });

    it("allows only the six approved job types", () => {
      const s = checkSql("jobs", "jobs_employment_types_check");
      for (const v of ["full_time", "part_time", "fixed_term", "zero_hours", "freelance", "early_careers"]) {
        expect(s).toContain(`'${v}'`);
      }
      expect(s).toContain("<@");
    });

    it("has a generated full-text search column", () => {
      expect(column("jobs", "search_vector").generated).toBeDefined();
    });

    it("has no occupation code (removed with Likely eligible)", () => {
      expect(() => column("jobs", "soc_code")).toThrow(/not found/);
    });

    // Weekly hours were stored but never read; the hours as written are what the job page shows.
    it("keeps the hours as written, without the weekly hours worked out from them", () => {
      expect(column("jobs", "hours_text")).toBeDefined();
      expect(() => column("jobs", "hours_per_week")).toThrow(/not found/);
    });

    it("cascades from its source and sponsor", () => {
      expect(fk("jobs", "source_id")).toEqual({ to: "job_sources", onDelete: "cascade" });
      expect(fk("jobs", "sponsor_id")).toEqual({ to: "sponsors", onDelete: "cascade" });
    });
  });

  describe("profiles", () => {
    it("is keyed by the Supabase auth user and deleted with it", () => {
      expect(pkCols("profiles")).toEqual(["user_id"]);
      expect(fk("profiles", "user_id")).toEqual({ to: "users", onDelete: "cascade" });
    });

    it("defaults role to user and allows only user / admin", () => {
      expect(column("profiles", "role").default).toBe("user");
      const s = checkSql("profiles", "profiles_role_check");
      expect(s).toContain("'user'");
      expect(s).toContain("'admin'");
    });

    // Only "under 26" new entrants needed it, and Likely eligible went (founder 2026-12-01).
    it("has no birth month", () => {
      expect(() => column("profiles", "birth_month")).toThrow(/not found/);
    });

    it("makes premium fields optional", () => {
      for (const c of ["education_level", "years_experience", "visa_status"]) {
        expect(column("profiles", c).notNull, c).toBe(false);
      }
    });

    it("has a unique Telegram chat and link token", () => {
      expect(uniqueCols("profiles")).toEqual(expect.arrayContaining(["telegram_chat_id", "telegram_link_token"]));
    });
  });

  describe("passes", () => {
    it("can't be created twice from one Stripe checkout", () => {
      expect(uniqueCols("passes")).toContain("stripe_checkout_session_id");
    });

    it("has no end date only for lifetime passes", () => {
      expect(checkSql("passes", "passes_lifetime_end_check")).toContain("lifetime");
    });
  });

  describe.each(["saved_jobs", "alerts_sent"])("%s", (table) => {
    it("is one row per user + job", () => {
      expect(pkCols(table)).toEqual(["user_id", "job_id"]);
    });

    it("is deleted when the job is deleted (closed jobs go after a week)", () => {
      expect(fk(table, "job_id")).toEqual({ to: "jobs", onDelete: "cascade" });
      expect(fk(table, "user_id")).toEqual({ to: "profiles", onDelete: "cascade" });
    });
  });

  describe("social_posts", () => {
    it("only allows known platforms, kinds and designs", () => {
      expect(checkSql("social_posts", "social_posts_platform_check")).toContain("'instagram'");
      const kind = checkSql("social_posts", "social_posts_kind_check");
      for (const v of ["round_up", "weekly_numbers"]) expect(kind).toContain(`'${v}'`);
      const design = checkSql("social_posts", "social_posts_design_check");
      for (const v of ["name_badge", "landing", "chat"]) expect(design).toContain(`'${v}'`);
    });

    it("has no slides or caption until they're made", () => {
      for (const c of ["facts", "caption", "posted_at"]) expect(column("social_posts", c).notNull, c).toBe(false);
    });
  });

  describe("social_post_jobs", () => {
    it("holds each job once, and one job in each place", () => {
      expect(pkCols("social_post_jobs")).toEqual(["post_id", "job_id"]);
      expect(uniqueCols("social_post_jobs")).toContain("post_id,position");
    });

    it("goes with its post, and with its job", () => {
      expect(fk("social_post_jobs", "post_id")).toEqual({ to: "social_posts", onDelete: "cascade" });
      expect(fk("social_post_jobs", "job_id")).toEqual({ to: "jobs", onDelete: "cascade" });
    });
  });

  it("indexes every foreign key column", () => {
    for (const t of tables) {
      const c = cfg(t);
      const leading = new Set([
        ...c.indexes.map((i) => {
          const first = i.config.columns[0];
          return "name" in first ? first.name : "";
        }),
        ...c.uniqueConstraints.map((u) => u.columns[0].name),
        ...c.primaryKeys.map((p) => p.columns[0].name),
        ...c.columns.filter((col) => col.primary).map((col) => col.name),
      ]);
      for (const f of c.foreignKeys) {
        const col = f.reference().columns[0].name;
        expect(leading.has(col), `${c.name}.${col}`).toBe(true);
      }
    }
  });

  describe("runs", () => {
    it("allows the kinds of run that exist or are planned, and no Companies House lookup", () => {
      const s = checkSql("runs", "runs_kind_check");
      for (const v of ["register", "discovery", "jobs", "alerts", "reminders", "checks"]) expect(s).toContain(`'${v}'`);
      expect(s).not.toContain("companies_house");
    });
  });
});
