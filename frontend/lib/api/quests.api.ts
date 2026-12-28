import { z } from "zod";
import { apiClient } from "@/lib/api/client";
import {
  deleteQuestResultSchema,
  moveQuestResultSchema,
  permanentDeleteResultSchema,
  questDetailDtoSchema,
  questDtoSchema,
  restoreQuestResultSchema,
  trashBatchDtoSchema,
  type CreateQuestPayload,
  type DeleteQuestResult,
  type MoveQuestPayload,
  type MoveQuestResult,
  type PermanentDeleteResult,
  type QuestDetailDto,
  type QuestDto,
  type RestoreQuestResult,
  type TrashBatchDto,
  type UpdateQuestPayload,
} from "@/types/quest.types";

export async function GetQuestsApi(): Promise<QuestDto[]> {
  const data = await apiClient.get("/quests");
  return z.array(questDtoSchema).parse(data);
}

export async function GetQuestDetailApi(id: string): Promise<QuestDetailDto> {
  const data = await apiClient.get(`/quests/${id}`);
  return questDetailDtoSchema.parse(data);
}

export async function CreateQuestApi(
  payload: CreateQuestPayload,
): Promise<QuestDto> {
  const data = await apiClient.post("/quests", payload);
  return questDtoSchema.parse(data);
}

export async function UpdateQuestApi(
  id: string,
  payload: UpdateQuestPayload,
): Promise<QuestDto> {
  const data = await apiClient.patch(`/quests/${id}`, payload);
  return questDtoSchema.parse(data);
}

export async function MoveQuestApi(
  id: string,
  payload: MoveQuestPayload,
): Promise<MoveQuestResult> {
  const data = await apiClient.post(`/quests/${id}/move`, payload);
  return moveQuestResultSchema.parse(data);
}

export async function DeleteQuestApi(id: string): Promise<DeleteQuestResult> {
  const data = await apiClient.delete(`/quests/${id}`);
  return deleteQuestResultSchema.parse(data);
}

export async function GetTrashApi(): Promise<TrashBatchDto[]> {
  const data = await apiClient.get("/quests/trash");
  return z.array(trashBatchDtoSchema).parse(data);
}

export async function RestoreQuestApi(id: string): Promise<RestoreQuestResult> {
  const data = await apiClient.post(`/quests/${id}/restore`);
  return restoreQuestResultSchema.parse(data);
}

export async function PermanentDeleteQuestApi(
  id: string,
): Promise<PermanentDeleteResult> {
  const data = await apiClient.delete(`/quests/${id}/permanent`);
  return permanentDeleteResultSchema.parse(data);
}
