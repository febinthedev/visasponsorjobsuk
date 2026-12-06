// One reader per hiring system we may read (blueprint §6).
import type { SOURCE_SYSTEMS } from "@/db/schema";
import { readAshby } from "./ashby";
import { readGreenhouse } from "./greenhouse";
import { readLever } from "./lever";
import { readNhsJobs } from "./nhs-jobs";
import { readRecruitee } from "./recruitee";
import { readSmartRecruiters } from "./smartrecruiters";
import { readTeachingVacancies } from "./teaching-vacancies";
import { readTeamtailor } from "./teamtailor";
import type { BoardReader } from "./types";
import { readWorkable } from "./workable";

export type SourceSystem = (typeof SOURCE_SYSTEMS)[number];

export const READERS: Partial<Record<SourceSystem, BoardReader>> = {
  greenhouse: readGreenhouse,
  smartrecruiters: readSmartRecruiters,
  lever: readLever,
  ashby: readAshby,
  workable: readWorkable,
  nhs_jobs: readNhsJobs,
  recruitee: readRecruitee,
  teamtailor: readTeamtailor,
  teaching_vacancies: readTeachingVacancies,
};
