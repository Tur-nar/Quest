import { z } from 'zod';

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a #RRGGBB hex value');

export const categoryNameSchema = z
  .string()
  .trim()
  .min(1, 'Category name is required')
  .max(40, 'Category name must be at most 40 characters');

export const createCategorySchema = z
  .object({
    name: categoryNameSchema,
    color: hexColorSchema.optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    color: hexColorSchema.optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
