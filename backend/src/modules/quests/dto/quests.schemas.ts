import { z } from 'zod';

export const questTypeSchema = z.enum(['ONCE', 'GROWTH', 'REPEAT']);
export const questStatusSchema = z.enum(['ACTIVE', 'PAUSED', 'DONE']);

export const questTitleSchema = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(120, 'Title must be at most 120 characters');

export const questDescriptionSchema = z
  .string()
  .max(2000, 'Description must be at most 2000 characters')
  .transform((value) => (value.trim() === '' ? null : value));

export const timesPerWeekSchema = z
  .number()
  .int('Times per week must be a whole number')
  .min(1, 'Times per week must be between 1 and 7')
  .max(7, 'Times per week must be between 1 and 7');

export const reminderTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Reminder time must be 24 hour HH:mm');

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const doneOnSchema = z
  .string()
  .refine(isValidCalendarDate, 'Date must be a real YYYY-MM-DD calendar date');

export const createQuestSchema = z
  .object({
    title: questTitleSchema,
    parentId: z
      .string()
      .uuid('Invalid parent identifier')
      .nullable()
      .optional(),
    categoryId: z
      .string()
      .uuid('Invalid category identifier')
      .nullable()
      .optional(),
    description: questDescriptionSchema.nullable().optional(),
    type: questTypeSchema.optional(),
    timesPerWeek: timesPerWeekSchema.nullable().optional(),
    reminderTime: reminderTimeSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const resolvedType = data.type ?? 'ONCE';
    if (resolvedType !== 'REPEAT') {
      if (data.timesPerWeek !== undefined && data.timesPerWeek !== null) {
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerWeek'],
          message: 'timesPerWeek is only allowed for REPEAT quests',
        });
      }
      if (data.reminderTime !== undefined && data.reminderTime !== null) {
        ctx.addIssue({
          code: 'custom',
          path: ['reminderTime'],
          message: 'reminderTime is only allowed for REPEAT quests',
        });
      }
    }
  });

export const updateQuestSchema = z
  .object({
    title: questTitleSchema.optional(),
    description: questDescriptionSchema.nullable().optional(),
    categoryId: z
      .string()
      .uuid('Invalid category identifier')
      .nullable()
      .optional(),
    type: questTypeSchema.optional(),
    status: questStatusSchema.optional(),
    timesPerWeek: timesPerWeekSchema.nullable().optional(),
    reminderTime: reminderTimeSchema.nullable().optional(),
    doneOn: doneOnSchema.nullable().optional(),
  })
  .strict();

export const moveQuestSchema = z
  .object({
    parentId: z.string().uuid('Invalid parent identifier').nullable(),
    sortOrder: z
      .number()
      .int('sortOrder must be an integer')
      .min(0, 'sortOrder must be 0 or greater'),
  })
  .strict();

export type CreateQuestInput = z.infer<typeof createQuestSchema>;
export type UpdateQuestInput = z.infer<typeof updateQuestSchema>;
export type MoveQuestInput = z.infer<typeof moveQuestSchema>;
