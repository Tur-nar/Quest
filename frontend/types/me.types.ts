import { z } from "zod";

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a #RRGGBB hex value.");

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
});

export const starterCategorySchema = z.object({
  name: z.string(),
  color: z.string(),
});

export const settingsSchema = z.object({
  timezone: z.string(),
  aiEnabled: z.boolean(),
});

export const meResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    emailVerified: z.boolean(),
    image: z.string().nullable(),
    onboarded: z.boolean(),
  }),
  settings: settingsSchema,
  categories: z.array(categorySchema),
  starterCategories: z.array(starterCategorySchema).optional(),
});

export const onboardingPayloadSchema = z.object({
  timezone: z.string().trim().min(1, "Choose your timezone."),
  categories: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, "Category name cannot be empty.")
          .max(40, "Category name must be 40 characters or fewer."),
        color: hexColorSchema.optional(),
      }),
    )
    .min(1, "Keep at least one category.")
    .max(30, "Choose up to 30 categories."),
});

export const onboardingResponseSchema = z.object({
  user: z.object({
    onboarded: z.literal(true),
  }),
  settings: settingsSchema,
  categories: z.array(categorySchema),
});

export const updateSettingsPayloadSchema = z.object({
  timezone: z.string().trim().min(1).optional(),
  aiEnabled: z.boolean().optional(),
});

export type CategoryItem = z.infer<typeof categorySchema>;
export type StarterCategory = z.infer<typeof starterCategorySchema>;
export type UserSettings = z.infer<typeof settingsSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
export type OnboardingPayload = z.infer<typeof onboardingPayloadSchema>;
export type OnboardingResponse = z.infer<typeof onboardingResponseSchema>;
export type UpdateSettingsPayload = z.infer<typeof updateSettingsPayloadSchema>;
