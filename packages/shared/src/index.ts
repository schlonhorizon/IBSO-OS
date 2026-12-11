import { z } from "zod";

export * from "./auth.ts";
export * from "./coins.ts";
export type { EventType } from "./events.ts";
export * from "./feed.ts";
export * from "./normen.ts";
export * from "./reset.ts";
export * from "./skins.ts";
export {
  type ContributedInfoTafel,
  type ContributedRankingRow,
  type ContributedTafel,
  cleanTafelText,
  defaultTafelDesign,
  normalizeTafelDesign,
  normalizeTafelFormat,
  normalizeTafelInfo,
  normalizeTafelTone,
  type TafelAuthor,
  type TafelCustomColor,
  type TafelCustomIcon,
  type TafelCustomPattern,
  type TafelDataSnapshot,
  type TafelDesign,
  type TafelFormat,
  type TafelNorm,
  type TafelProfile,
  type TafelSeries,
  type TafelTone,
  tafelAuthorSchema,
  tafelCustomColors,
  tafelCustomIcons,
  tafelCustomPatterns,
  tafelDesignSchema,
  tafelFormats,
  tafelInfoLimits,
  tafelInfoSchema,
  tafelNormListSchema,
  tafelNormSchema,
  tafelProfileListSchema,
  tafelProfileSchema,
  tafelSeriesListSchema,
  tafelSeriesSchema,
  tafelTextMaxLength,
  tafelTextSchema,
  tafelTones,
} from "./tafeln.ts";
export {
  clearanceLevelSchema,
  formatPersonnelNumber,
  TEAM_STATUSES,
  type TeamMember,
  type TeamNorm,
  type TeamStatus,
  teamMemberSchema,
  teamNormSchema,
  teamStatusSchema,
  type UpdateProfileDetailsInput,
  type UpdateProfileDetailsOutput,
  updateProfileDetailsSchema,
} from "./team.ts";

export * from "./werke.ts";

export const pingSchema = z.object({
  status: z.literal("ok"),
});

export type Ping = z.infer<typeof pingSchema>;
