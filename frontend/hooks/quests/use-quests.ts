"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { questKeys } from "@/constants/query-keys";
import {
  CreateQuestApi,
  DeleteQuestApi,
  GetQuestDetailApi,
  GetQuestsApi,
  GetTrashApi,
  MoveQuestApi,
  PermanentDeleteQuestApi,
  RestoreQuestApi,
  UpdateQuestApi,
} from "@/lib/api/quests.api";
import { compareQuests } from "@/lib/quest-tree";
import type {
  CreateQuestPayload,
  MoveQuestPayload,
  QuestDto,
  UpdateQuestPayload,
} from "@/types/quest.types";

export const useQuests = () => {
  return useQuery({
    queryKey: questKeys.list(),
    queryFn: GetQuestsApi,
  });
};

export const useQuestDetail = (id: string | null) => {
  return useQuery({
    queryKey: questKeys.detail(id ?? ""),
    queryFn: () => GetQuestDetailApi(id!),
    enabled: Boolean(id),
  });
};

export const useTrash = (enabled = true) => {
  return useQuery({
    queryKey: questKeys.trash(),
    queryFn: GetTrashApi,
    enabled,
  });
};

export const useCreateQuest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateQuestPayload) => CreateQuestApi(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: questKeys.list() });
      if (created.parentId) {
        queryClient.invalidateQueries({
          queryKey: questKeys.detail(created.parentId),
        });
      }
    },
  });
};

export const useUpdateQuest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateQuestPayload;
    }) => UpdateQuestApi(id, payload),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: questKeys.list() });
      const previous = queryClient.getQueryData<QuestDto[]>(questKeys.list());
      if (previous && payload.status !== undefined) {
        queryClient.setQueryData<QuestDto[]>(
          questKeys.list(),
          previous.map((item) =>
            item.id === id ? { ...item, status: payload.status! } : item,
          ),
        );
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(questKeys.list(), context.previous);
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<QuestDto[]>(questKeys.list(), (current) => {
        if (!current) {
          return current;
        }
        return current
          .map((item) => (item.id === updated.id ? updated : item))
          .sort(compareQuests);
      });
      queryClient.invalidateQueries({ queryKey: questKeys.detail(updated.id) });
      if (updated.parentId) {
        queryClient.invalidateQueries({
          queryKey: questKeys.detail(updated.parentId),
        });
      }
    },
  });
};

export const useMoveQuest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: MoveQuestPayload }) =>
      MoveQuestApi(id, payload),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: questKeys.list() });
      const previous = queryClient.getQueryData<QuestDto[]>(questKeys.list());
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(questKeys.list(), context.previous);
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData<QuestDto[]>(questKeys.list(), (current) => {
        if (!current) {
          return [result.quest];
        }
        const siblingMap = new Map(
          result.affectedSiblings.map((sibling) => [sibling.id, sibling]),
        );
        return current
          .map((item) => {
            if (item.id === result.quest.id) {
              return result.quest;
            }
            const patch = siblingMap.get(item.id);
            if (patch) {
              return {
                ...item,
                parentId: patch.parentId,
                sortOrder: patch.sortOrder,
              };
            }
            return item;
          })
          .sort(compareQuests);
      });
      queryClient.invalidateQueries({
        queryKey: questKeys.detail(result.quest.id),
      });
    },
  });
};

export const useDeleteQuest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => DeleteQuestApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.list() });
      queryClient.invalidateQueries({ queryKey: questKeys.trash() });
    },
  });
};

export const useRestoreQuest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => RestoreQuestApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.list() });
      queryClient.invalidateQueries({ queryKey: questKeys.trash() });
    },
  });
};

export const usePermanentDeleteQuest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => PermanentDeleteQuestApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.trash() });
    },
  });
};
