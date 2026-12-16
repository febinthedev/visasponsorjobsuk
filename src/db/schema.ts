import { sql, type SQL } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import type { FieldKey } from "../lib/posts/fields";
import type { PostFacts } from "../lib/posts/types";

// Allowed values for text columns (kept as text + check constraint, easier to change than enums).
export const RATINGS = ["a", "b", "provisional"] as const;
export const SOURCE_SYSTEMS = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "workday", "nhs_jobs", "trac", "recruitee", "teamtailor", "teaching_vacancies"] as const;
export const SOURCE_STATUSES = ["active", "not_found", "error", "ambiguous"] as const;
export const DISCOVERY_RESULTS = ["not_found", "no_name", "no_uk_jobs", "no_match", "ambiguous", "matched", "error"] as const;
export const CATEGORIES = ["healthcare", "software_it", "engineering", "finance", "business", "marketing", "sales", "design", "education", "other"] as const;
// Empty list = the ad did not say. Combinations are allowed, e.g. {full_time, fixed_term}.
export const EMPLOYMENT_TYPES = ["full_time", "part_time", "fixed_term", "zero_hours", "freelance", "early_careers"] as const;
export const SENIORITIES = ["graduate", "junior", "mid", "senior", "lead", "unknown"] as const;
// Two labels only (founder 2026-12-01): Likely eligible and its new-entrant version were dropped.
export const LABELS = ["sponsorship_offered", "open_to_all"] as const;
export const ROLES = ["user", "admin"] as const;
export const EDUCATION_LEVELS = ["gcse", "a_level", "bachelors", "masters", "phd", "other"] as const;
export const VISA_STATUSES = ["student", "graduate", "skilled_worker", "other_visa", "no_visa_needed"] as const;
export const PASS_KINDS = ["week", "month", "lifetime"] as const;
export const RUN_KINDS = ["register", "discovery", "jobs", "alerts", "reminders", "checks"] as const;
export const RUN_STATUSES = ["running", "succeeded", "failed"] as const;
// The AI sponsorship check (design 2026-12-08): which model reads next, and the final answers.
export const CHECK_STAGES = ["haiku", "sonnet"] as const;
export const CHECK_RESULTS = ["offered", "not_offered", "unclear", "failed"] as const;
// The Instagram post maker (design 2026-12-15).
export const POST_PLATFORMS = ["instagram"] as const;
export const POST_KINDS = ["round_up", "weekly_numbers"] as const;
export const POST_DESIGNS = ["name_badge", "landing", "chat"] as const;

const oneOf = (col: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${col} in (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

const id = () => bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity();
const ts = () => timestamp({ withTimezone: true });
const createdAt = () => ts().notNull().defaultNow();

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

// ── A. Employers and sources ────────────────────────────────────────────────

export const sponsors = pgTable.withRLS(
  "sponsors",
  {
    // Internal row ID.
    id: id(),
    // Employer name exactly as written on the Home Office register.
    name: text().notNull(),
    // Lowercased name with noise like "Ltd"/"Limited" removed; used for matching.
    name_normalised: text().notNull(),
    // Town from the register (can be blank).
    town: text(),
    // County from the register (can be blank).
    county: text(),
    // Visa routes the licence covers, e.g. {"Skilled Worker"}.
    routes: text().array().notNull().default(sql`'{}'`),
    // Rating of the Worker licence (the one covering Skilled Worker): a (incl. Premium / SME+),
    // b (downgraded; generally can't sponsor new workers) or provisional (UK Expansion Worker).
    // Empty = only a Temporary Worker licence, or a rating we didn't recognise. Only "a" can earn
    // the Sponsorship offered label.
    rating: text(),
    // True if this employer is a recruitment/staffing agency; agencies are never scraped.
    is_agency: boolean().notNull().default(false),
    // Which rule flagged it as an agency, so a wrong flag can be traced and fixed.
    agency_reason: text(),
    // When this employer first appeared on the register.
    first_seen_at: createdAt(),
    // When this employer was last seen on the register.
    last_seen_at: createdAt(),
    // When the employer dropped off the register (empty = still licensed).
    removed_at: ts(),
  },
  (t) => [
    unique().on(t.name_normalised, t.town).nullsNotDistinct(),
    check("sponsors_rating_check", oneOf(t.rating, RATINGS)),
  ],
);

export const job_sources = pgTable.withRLS(
  "job_sources",
  {
    // Internal row ID.
    id: id(),
    // The employer this careers board belongs to.
    sponsor_id: bigint({ mode: "number" }).notNull().references(() => sponsors.id, { onDelete: "cascade" }),
    // Hiring system the board runs on, e.g. greenhouse, lever, workday, nhs_jobs.
    system: text().notNull(),
    // The employer's board name/ID on that system (used to build the feed URL).
    board_key: text().notNull(),
    // active, not_found (no board there), error (last read failed) or ambiguous (can't tell which employer owns it; skipped).
    status: text().notNull().default("active"),
    // When we last tried to read this board.
    last_checked_at: ts(),
    // When we last read this board successfully.
    last_success_at: ts(),
    // Error message from the last failed read.
    last_error: text(),
    // When this board was first discovered.
    created_at: createdAt(),
  },
  (t) => [
    unique().on(t.system, t.board_key),
    index().on(t.sponsor_id),
    check("job_sources_system_check", oneOf(t.system, SOURCE_SYSTEMS)),
    check("job_sources_status_check", oneOf(t.status, SOURCE_STATUSES)),
  ],
);

export const discovery_checks = pgTable.withRLS(
  "discovery_checks",
  {
    // Hiring system the board name was tried on.
    system: text().notNull(),
    // The board name tried (e.g. "monzo"); with system, identifies one check.
    board_key: text().notNull(),
    // not_found (no board), no_name (board gives no company name), no_uk_jobs, no_match (name fits
    // no employer), ambiguous (fits several), matched (added to job_sources) or error (read failed).
    result: text().notNull(),
    // The company name the board showed, if any, so it can be re-matched without asking again.
    company_name: text(),
    // When it was last checked; old checks can be retried later.
    checked_at: ts().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.system, t.board_key] }),
    check("discovery_checks_system_check", oneOf(t.system, SOURCE_SYSTEMS)),
    check("discovery_checks_result_check", oneOf(t.result, DISCOVERY_RESULTS)),
  ],
);

// ── B. Jobs ─────────────────────────────────────────────────────────────────

export const jobs = pgTable.withRLS(
  "jobs",
  {
    // Internal row ID.
    id: id(),
    // The careers board this job was collected from.
    source_id: bigint({ mode: "number" }).notNull().references(() => job_sources.id, { onDelete: "cascade" }),
    // The employer that posted the job.
    sponsor_id: bigint({ mode: "number" }).notNull().references(() => sponsors.id, { onDelete: "cascade" }),
    // The job's own ID on the employer's hiring system.
    external_id: text().notNull(),

    // Job title as written in the ad.
    title: text().notNull(),
    // Full job description as the employer wrote it (shown on the site).
    description_html: text().notNull(),
    // Plain-text version of the description, used for reading the ad and search.
    description_text: text().notNull(),
    // Link to apply on the employer's own site.
    apply_url: text().notNull(),

    // UK places the job is based in (non-UK places are dropped).
    locations: text().array().notNull(),
    // True if the job can be done remotely within the UK.
    is_remote: boolean().notNull().default(false),

    // Job category for browsing, e.g. healthcare, software_it (empty until the job is read/labelled).
    category: text(),
    // Salary the hiring system stores apart from the ad (Ashby, Lever), e.g.
    // "Salary: £95,796 - £177,907 per year"; the labeller reads it before the ad text.
    listed_salary: text(),
    // Salary exactly as written in the ad (or the listed salary, when there is one).
    salary_text: text(),
    // Lower end of the salary, converted to £ per year (used for the threshold check).
    salary_min: integer(),
    // Upper end of the salary, converted to £ per year.
    salary_max: integer(),
    // Working hours as written in the ad.
    hours_text: text(),
    // Job type(s): full_time, part_time, fixed_term, zero_hours, freelance, early_careers (empty = not stated).
    employment_types: text().array().notNull().default(sql`'{}'`),
    // Length of a fixed-term contract in months (for the 12-month rule).
    contract_months: integer(),
    // Level: graduate, junior, mid, senior, lead or unknown.
    seniority: text().notNull().default("unknown"),
    // Years of experience the ad asks for, if stated.
    min_years_experience: integer(),

    // Sponsorship label: sponsorship_offered or open_to_all.
    // Empty = collected but not yet labelled; unlabelled jobs are hidden everywhere on the site.
    label: text(),
    // Which rule decided the label.
    label_reason: text(),
    // The phrase from the ad that triggered the label, if any.
    label_evidence: text(),
    // Which version of the labeller labelled this job (LABELLER_VERSION in src/lib/label/label-job.ts).
    rules_version: text(),
    // When the label was last worked out.
    labelled_at: ts(),

    // Posting date given by the employer, if any.
    posted_at: ts(),
    // When we first collected this job.
    first_seen_at: createdAt(),
    // When we last saw this job on the employer's feed.
    last_seen_at: createdAt(),
    // When the job disappeared from the feed (empty = live). Deleted 7 days later.
    closed_at: ts(),
    // When the job was posted to the Telegram channel (empty = not posted). Only Sponsorship offered
    // jobs are posted (founder 2026-12-01).
    channel_posted_at: ts(),
    // The post's message ID in the channel, so the post can be deleted later. Empty for jobs posted
    // before 2026-12-01, when IDs weren't kept.
    channel_message_id: integer(),
    // When the channel post was deleted or edited (or handed to the founder) because the job lost
    // Sponsorship offered (founder 2026-12-08).
    channel_withdrawn_at: ts(),
    // Fingerprint of the ad's content, to spot when the employer edits it.
    content_hash: text().notNull(),
    // Fingerprint of the text the AI sponsorship check reads (src/lib/label/ai-check.ts); empty when
    // the rules settle the label alone.
    check_hash: text(),

    // Search index built automatically from the title and description.
    search_vector: tsvector().generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('english', ${jobs.title}), 'A') || setweight(to_tsvector('english', ${jobs.description_text}), 'B')`,
    ),
  },
  (t) => [
    unique().on(t.source_id, t.external_id),
    index().on(t.sponsor_id),
    index("jobs_live_label_posted_idx").on(t.label, t.posted_at.desc()).where(sql`${t.closed_at} is null`),
    index("jobs_live_category_idx").on(t.category).where(sql`${t.closed_at} is null`),
    index("jobs_closed_at_idx").on(t.closed_at).where(sql`${t.closed_at} is not null`),
    index("jobs_live_check_hash_idx").on(t.check_hash).where(sql`${t.closed_at} is null and ${t.check_hash} is not null`),
    index("jobs_search_idx").using("gin", t.search_vector),
    check("jobs_category_check", oneOf(t.category, CATEGORIES)),
    check(
      "jobs_employment_types_check",
      sql`${t.employment_types} <@ array[${sql.raw(EMPLOYMENT_TYPES.map((v) => `'${v}'`).join(", "))}]::text[]`,
    ),
    check("jobs_seniority_check", oneOf(t.seniority, SENIORITIES)),
    check("jobs_label_check", oneOf(t.label, LABELS)),
    check("jobs_salary_range_check", sql`${t.salary_max} is null or ${t.salary_min} is null or ${t.salary_max} >= ${t.salary_min}`),
  ],
);

// ── C. AI sponsorship checks ────────────────────────────────────────────────

// One AI check per ad text (design: docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md).
export const sponsorship_checks = pgTable.withRLS(
  "sponsorship_checks",
  {
    // Internal row ID (batch requests use "check-<id>").
    id: id(),
    // SHA-256 of the exact text sent: the job title plus the description.
    text_hash: text().notNull(),
    // CHECK_VERSION (src/lib/label/ai-check.ts) when this check was made.
    check_version: text().notNull(),
    // Which model reads next (haiku or sonnet); empty once the answer is final.
    waiting_for: text(),
    // The batch the next reading was sent in; empty until it is sent.
    batch_id: text(),
    // Failed attempts at the current reading (errors, cut-off or unreadable replies).
    attempts: integer().notNull().default(0),
    // The last failure, if any.
    last_error: text(),
    // Every reading so far: model, decision, confidence, quote, whether the quote passed, error, cost.
    readings: jsonb().notNull().default([]),
    // The final answer: offered, not_offered, unclear or failed (empty until final).
    result: text(),
    // The quote behind the final answer, only if it passed the quote check.
    evidence: text(),
    // When the check was created, and when its answer became final.
    created_at: createdAt(),
    finished_at: ts(),
  },
  (t) => [
    unique().on(t.text_hash, t.check_version),
    index("sponsorship_checks_batch_idx").on(t.batch_id).where(sql`${t.batch_id} is not null`),
    check("sponsorship_checks_waiting_for_check", oneOf(t.waiting_for, CHECK_STAGES)),
    check("sponsorship_checks_result_check", oneOf(t.result, CHECK_RESULTS)),
  ],
);

// ── D. Users, payments and alerts ───────────────────────────────────────────

export const profiles = pgTable.withRLS(
  "profiles",
  {
    // The user's Supabase login ID.
    user_id: uuid().primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
    // user or admin.
    role: text().notNull().default("user"),
    // Highest qualification: gcse, a_level, bachelors, masters, phd or other.
    education_level: text(),
    // Subject of that qualification.
    education_subject: text(),
    // Total years of professional experience.
    years_experience: integer(),
    // Job titles the user has held or wants (used for matching).
    job_titles: text().array().notNull().default(sql`'{}'`),
    // Job categories the user is interested in.
    categories: text().array().notNull().default(sql`'{}'`),
    // Current situation: student, graduate, skilled_worker, other_visa or no_visa_needed.
    visa_status: text(),
    // The user's Telegram chat, once linked; alerts are sent here.
    telegram_chat_id: bigint({ mode: "number" }).unique(),
    // One-time code used to link the user's Telegram account.
    telegram_link_token: text().unique(),
    // When Telegram was linked.
    telegram_linked_at: ts(),
    // When the profile was created.
    created_at: createdAt(),
    // When the profile was last changed.
    updated_at: createdAt().$onUpdate(() => new Date()),
  },
  (t) => [
    check("profiles_role_check", oneOf(t.role, ROLES)),
    check("profiles_education_level_check", oneOf(t.education_level, EDUCATION_LEVELS)),
    check("profiles_visa_status_check", oneOf(t.visa_status, VISA_STATUSES)),
    check("profiles_years_experience_check", sql`${t.years_experience} >= 0`),
  ],
);

export const passes = pgTable.withRLS(
  "passes",
  {
    // Internal row ID.
    id: id(),
    // Who bought the pass.
    user_id: uuid().notNull().references(() => profiles.user_id, { onDelete: "cascade" }),
    // week, month or lifetime.
    kind: text().notNull(),
    // Price paid, in pence.
    amount_pence: integer().notNull(),
    // Stripe payment reference; unique so one payment can't create two passes.
    stripe_checkout_session_id: text().notNull().unique(),
    // When the pass starts (later than now if added on to an active pass).
    starts_at: ts().notNull(),
    // When the pass ends (empty for lifetime).
    ends_at: ts(),
    // When the 1-day expiry reminder was sent.
    reminder_sent_at: ts(),
    // When the pass was bought.
    created_at: createdAt(),
  },
  (t) => [
    index().on(t.user_id),
    check("passes_kind_check", oneOf(t.kind, PASS_KINDS)),
    check("passes_lifetime_end_check", sql`(${t.kind} = 'lifetime') = (${t.ends_at} is null)`),
    check("passes_ends_after_starts_check", sql`${t.ends_at} is null or ${t.ends_at} > ${t.starts_at}`),
  ],
);

export const saved_jobs = pgTable.withRLS(
  "saved_jobs",
  {
    // Who saved the job.
    user_id: uuid().notNull().references(() => profiles.user_id, { onDelete: "cascade" }),
    // The saved job.
    job_id: bigint({ mode: "number" }).notNull().references(() => jobs.id, { onDelete: "cascade" }),
    // When it was saved.
    saved_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.job_id] }), index().on(t.job_id)],
);

export const alerts_sent = pgTable.withRLS(
  "alerts_sent",
  {
    // Who was alerted.
    user_id: uuid().notNull().references(() => profiles.user_id, { onDelete: "cascade" }),
    // The job they were alerted about.
    job_id: bigint({ mode: "number" }).notNull().references(() => jobs.id, { onDelete: "cascade" }),
    // When the Telegram alert was sent.
    sent_at: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.job_id] }), index().on(t.job_id)],
);

// ── E. Social media posts ───────────────────────────────────────────────────

// Posts an admin makes with the post maker and publishes by hand
// (design: docs/superpowers/specs/2026-12-15-instagram-posts-design.md).
export const social_posts = pgTable.withRLS(
  "social_posts",
  {
    // Internal row ID; also sets each post's pictures (src/lib/posts/draw).
    id: id(),
    // Where it will be published: instagram.
    platform: text().notNull().default("instagram"),
    // round_up (six jobs) or weekly_numbers.
    kind: text({ enum: POST_KINDS }).notNull(),
    // How it looks: name_badge (shown as "The board"), landing or chat.
    design: text({ enum: POST_DESIGNS }).notNull(),
    // What a round-up is about: a key from FIELDS in src/lib/posts/fields.ts (empty for weekly numbers).
    field: text().$type<FieldKey>(),
    // The town a round-up is about (empty = anywhere in the UK, and for weekly numbers).
    place: text(),
    // Jobs swapped out of this post, so they don't come back into it.
    skipped_job_ids: bigint({ mode: "number" }).array().notNull().default(sql`'{}'`),
    // What the slides show, copied in when they're made so later changes to a job don't alter them
    // (PostFacts in src/lib/posts/types.ts). Empty until then.
    facts: jsonb().$type<PostFacts>(),
    // The caption, with any edits. Empty until the slides are made.
    caption: text(),
    // When the post was started.
    created_at: createdAt(),
    // When the founder marked it as posted (empty = not posted).
    posted_at: ts(),
  },
  (t) => [
    check("social_posts_platform_check", oneOf(t.platform, POST_PLATFORMS)),
    check("social_posts_kind_check", oneOf(t.kind, POST_KINDS)),
    check("social_posts_design_check", oneOf(t.design, POST_DESIGNS)),
    check("social_posts_field_check", sql`(${t.kind} = 'round_up') = (${t.field} is not null)`),
    // The slides and the caption are made together, and only a finished post can be marked as posted.
    check("social_posts_slides_check", sql`(${t.facts} is null) = (${t.caption} is null) and (${t.posted_at} is null or ${t.facts} is not null)`),
  ],
);

export const social_post_jobs = pgTable.withRLS(
  "social_post_jobs",
  {
    // The post.
    post_id: bigint({ mode: "number" }).notNull().references(() => social_posts.id, { onDelete: "cascade" }),
    // A job in it.
    job_id: bigint({ mode: "number" }).notNull().references(() => jobs.id, { onDelete: "cascade" }),
    // Its place in the list, from 1. The slides have their own order: highest pay first.
    position: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.post_id, t.job_id] }), unique().on(t.post_id, t.position), index().on(t.job_id)],
);

// ── F. Operations ───────────────────────────────────────────────────────────

export const runs = pgTable.withRLS(
  "runs",
  {
    // Internal row ID.
    id: id(),
    // What ran: register, discovery, jobs, alerts or reminders.
    kind: text().notNull(),
    // When the run started.
    started_at: createdAt(),
    // When it finished (empty = still running or crashed).
    finished_at: ts(),
    // running, succeeded or failed.
    status: text().notNull().default("running"),
    // Counts from the run, e.g. jobs added, closed, dropped as agency/non-UK.
    stats: jsonb().notNull().default({}),
    // Error message if the run failed.
    error: text(),
  },
  (t) => [
    index().on(t.kind, t.started_at.desc()),
    check("runs_kind_check", oneOf(t.kind, RUN_KINDS)),
    check("runs_status_check", oneOf(t.status, RUN_STATUSES)),
  ],
);
