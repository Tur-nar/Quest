import { z } from 'zod';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidIanaTimezone(timezone: string): boolean {
  const trimmed = timezone.trim();
  if (!trimmed) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z
  .string()
  .trim()
  .min(1, 'Timezone is required')
  .max(64, 'Timezone is too long')
  .refine(isValidIanaTimezone, {
    message: 'Please provide a valid IANA timezone',
  });

export const onboardingCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name cannot be empty')
    .max(40, 'Category name must be 40 characters or fewer'),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_RE, 'Color must be a #RRGGBB hex value')
    .optional(),
});

export const onboardingSchema = z.object({
  timezone: timezoneSchema,
  categories: z
    .array(onboardingCategorySchema)
    .min(1, 'Choose at least one category')
    .max(30, 'You can add up to 30 categories during onboarding'),
});

export const updateSettingsSchema = z
  .object({
    timezone: timezoneSchema.optional(),
    aiEnabled: z.boolean().optional(),
  })
  .refine((v) => v.timezone !== undefined || v.aiEnabled !== undefined, {
    message: 'Provide at least one setting to update',
  });

export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
