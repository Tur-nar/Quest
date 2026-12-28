import { z } from "zod";
import { apiClient } from "@/lib/api/client";
import {
  categoryDtoSchema,
  deleteCategoryResultSchema,
  type CategoryDto,
  type CreateCategoryPayload,
  type DeleteCategoryResult,
  type UpdateCategoryPayload,
} from "@/types/quest.types";

export async function GetCategoriesApi(): Promise<CategoryDto[]> {
  const data = await apiClient.get("/categories");
  return z.array(categoryDtoSchema).parse(data);
}

export async function CreateCategoryApi(
  payload: CreateCategoryPayload,
): Promise<CategoryDto> {
  const data = await apiClient.post("/categories", payload);
  return categoryDtoSchema.parse(data);
}

export async function UpdateCategoryApi(
  id: string,
  payload: UpdateCategoryPayload,
): Promise<CategoryDto> {
  const data = await apiClient.patch(`/categories/${id}`, payload);
  return categoryDtoSchema.parse(data);
}

export async function DeleteCategoryApi(
  id: string,
): Promise<DeleteCategoryResult> {
  const data = await apiClient.delete(`/categories/${id}`);
  return deleteCategoryResultSchema.parse(data);
}
