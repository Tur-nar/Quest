import { z } from "zod";

export const questTypeSchema = z.enum(["ONCE", "GROWTH", "REPEAT"]);
export const questStatusSchema = z.enum(["ACTIVE", "PAUSED", "DONE"]);

export type QuestType = z.infer<typeof questTypeSchema>;
export type QuestStatus = z.infer<typeof questStatusSchema>;

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a #RRGGBB hex value.");

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const questDtoSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  categoryId: z.string().nullable(),
  title: z.string(),
  description: z.string().nullable(),
  type: questTypeSchema,
  status: questStatusSchema,
  timesPerWeek: z.number().int().nullable(),
  reminderTime: z.string().nullable(),
  doneOn: z.string().nullable(),
  sortOrder: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const questDetailDtoSchema = questDtoSchema.extend({
  directStepsTotal: z.number().int(),
  directStepsDone: z.number().int(),
});

export const affectedSiblingSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  sortOrder: z.number().int(),
});

export const moveQuestResultSchema = z.object({
  quest: questDtoSchema,
  affectedSiblings: z.array(affectedSiblingSchema),
});

export const trashBatchDtoSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  categoryId: z.string().nullable(),
  title: z.string(),
  type: questTypeSchema,
  status: questStatusSchema,
  deletedAt: z.string(),
  deletedBatchId: z.string(),
  descendantCount: z.number().int(),
  totalCascadeCount: z.number().int(),
});

export const deleteQuestResultSchema = z.object({
  id: z.string(),
  deletedBatchId: z.string(),
  deletedCount: z.number().int(),
});

export const restoreQuestResultSchema = z.object({
  quest: questDtoSchema,
  restoredCount: z.number().int(),
  promotedToRoot: z.boolean(),
});

export const permanentDeleteResultSchema = z.object({
  id: z.string(),
  permanentlyDeleted: z.literal(true),
});

export const createQuestPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(120, "Title must be 120 characters or fewer."),
  parentId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  type: questTypeSchema.optional(),
  timesPerWeek: z.number().int().min(1).max(7).nullable().optional(),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24 hour HH:mm format.")
    .nullable()
    .optional(),
});

export const updateQuestPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(120, "Title must be 120 characters or fewer.")
    .optional(),
  description: z
    .string()
    .max(2000, "Description must be 2000 characters or fewer.")
    .nullable()
    .optional(),
  categoryId: z.string().uuid().nullable().optional(),
  type: questTypeSchema.optional(),
  status: questStatusSchema.optional(),
  timesPerWeek: z.number().int().min(1).max(7).nullable().optional(),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24 hour HH:mm format.")
    .nullable()
    .optional(),
  doneOn: z
    .string()
    .refine(isValidCalendarDate, "Enter a valid YYYY-MM-DD date.")
    .nullable()
    .optional(),
});

export const moveQuestPayloadSchema = z.object({
  parentId: z.string().uuid().nullable(),
  sortOrder: z.number().int().min(0),
});

export const categoryDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
});

export const createCategoryPayloadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(40, "Category name must be 40 characters or fewer."),
  color: hexColorSchema.optional(),
});

export const updateCategoryPayloadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(40, "Category name must be 40 characters or fewer.")
    .optional(),
  color: hexColorSchema.optional(),
});

export const deleteCategoryResultSchema = z.object({
  id: z.string(),
  deleted: z.literal(true),
});

export type QuestDto = z.infer<typeof questDtoSchema>;
export type QuestDetailDto = z.infer<typeof questDetailDtoSchema>;
export type AffectedSiblingDto = z.infer<typeof affectedSiblingSchema>;
export type MoveQuestResult = z.infer<typeof moveQuestResultSchema>;
export type TrashBatchDto = z.infer<typeof trashBatchDtoSchema>;
export type DeleteQuestResult = z.infer<typeof deleteQuestResultSchema>;
export type RestoreQuestResult = z.infer<typeof restoreQuestResultSchema>;
export type PermanentDeleteResult = z.infer<typeof permanentDeleteResultSchema>;
export type CreateQuestPayload = z.infer<typeof createQuestPayloadSchema>;
export type UpdateQuestPayload = z.infer<typeof updateQuestPayloadSchema>;
export type MoveQuestPayload = z.infer<typeof moveQuestPayloadSchema>;
export type CategoryDto = z.infer<typeof categoryDtoSchema>;
export type CreateCategoryPayload = z.infer<typeof createCategoryPayloadSchema>;
export type UpdateCategoryPayload = z.infer<typeof updateCategoryPayloadSchema>;
export type DeleteCategoryResult = z.infer<typeof deleteCategoryResultSchema>;

export interface QuestTreeNode {
  quest: QuestDto;
  depth: number;
  children: QuestTreeNode[];
  directStepsTotal: number;
  directStepsDone: number;
}

export interface QuestFilters {
  search: string;
  categoryId: string; // "ALL" | "UNCATEGORIZED" | category UUID
  type: "ALL" | QuestType;
  status: "ALL" | QuestStatus;
}

export const DEFAULT_QUEST_FILTERS: QuestFilters = {
  search: "",
  categoryId: "ALL",
  type: "ALL",
  status: "ALL",
};

export const CATEGORY_SWATCHES = [
  "#0EA5E9",
  "#6366F1",
  "#8B5CF6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#F43F5E",
  "#64748B",
] as const;

export const MAX_VISUAL_TREE_DEPTH = 6;
