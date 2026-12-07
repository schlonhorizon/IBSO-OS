import { z } from "zod";

export * from "./auth.ts";
export type { EventType } from "./events.ts";
export * from "./normen.ts";
export {
  type TafelAuthor,
  type TafelDataSnapshot,
  type TafelNorm,
  type TafelProfile,
  type TafelSeries,
  tafelAuthorSchema,
  tafelNormListSchema,
  tafelNormSchema,
  tafelProfileListSchema,
  tafelProfileSchema,
  tafelSeriesListSchema,
  tafelSeriesSchema,
} from "./tafeln.ts";
export {
  clearanceLevelSchema,
  formatPersonnelNumber,
  TEAM_STATUSES,
  type TeamMember,
  type TeamStatus,
  teamMemberSchema,
  teamStatusSchema,
  type UpdateProfileDetailsInput,
  type UpdateProfileDetailsOutput,
  updateProfileDetailsSchema,
} from "./team.ts";

export const pingSchema = z.object({
  status: z.literal("ok"),
});

export type Ping = z.infer<typeof pingSchema>;
