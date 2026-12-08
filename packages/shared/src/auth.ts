import { z } from "zod";

export const rudolfSlug = "rudolf";

export const pinSchema = z.string().regex(/^[0-9]{4}$/);
export const profileSlugSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9-]+$/);
export const profileNameSchema = z.string().trim().min(1).max(80);

export const pinLoginSchema = z.object({
  slug: profileSlugSchema,
  pin: pinSchema,
});
export const pinChangeSchema = z.object({
  pin: pinSchema,
  currentPin: pinSchema.optional(),
});
export const profilePhotoSize = 600;
export const profilePhotoMaxBytes = 512 * 1024;
export const createProfileSchema = z.object({
  name: profileNameSchema,
  pin: pinSchema,
  photo: z
    .base64()
    .min(1)
    .max(Math.ceil(profilePhotoMaxBytes / 3) * 4),
});

export interface LoginProfile {
  slug: string;
  name: string;
  photo: string;
  skin: string;
}

export interface SessionProfile extends Omit<LoginProfile, "skin"> {
  skin?: string;
  id: number;
  isAdmin: boolean;
  pinMustChange: boolean;
}
