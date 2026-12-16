// Shapes shared by the Instagram post maker (design: docs/superpowers/specs/2026-12-15-instagram-posts-design.md).
import { POST_DESIGNS } from "@/db/schema";
import type { FieldKey } from "./fields";

export const DESIGNS = POST_DESIGNS;
export type Design = (typeof DESIGNS)[number];

// One live Sponsorship offered job that is on the Telegram channel: what picking and counting work from.
export type Candidate = {
  id: number;
  sponsor_id: number;
  title: string;
  employer: string;
  category: string | null;
  locations: string[];
  salary_min: number | null;
  salary_max: number | null;
  employment_types: string[];
  posted: Date;
  apply_url: string;
  system: string;
  label_reason: string;
  label_evidence: string | null;
  used: boolean; // already in a post marked as posted
};

// What a slide shows of one job.
export type SlideJob = {
  id: number;
  title: string;
  employer: string;
  place: string;
  pay: string;
  hours: string | null;
  label_reason: string;
  label_evidence: string | null;
};

// What a post shows. Copied into the post when its slides are made, so all its images agree.
export type RoundUpFacts = { kind: "round_up"; field: FieldKey; place: string | null; jobs: SlideJob[]; total: number; more: number; credit: boolean };
export type NumbersFacts = { kind: "weekly_numbers"; total: number; towns: { name: string; n: number }[]; from: string; to: string; credit: boolean };
export type PostFacts = RoundUpFacts | NumbersFacts;
