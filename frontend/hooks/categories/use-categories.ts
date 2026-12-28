"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { categoryKeys, meKeys, questKeys } from "@/constants/query-keys";
import {
  CreateCategoryApi,
  DeleteCategoryApi,
  GetCategoriesApi,
  UpdateCategoryApi,
} from "@/lib/api/categories.api";
import type {
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from "@/types/quest.types";

export const useCategories = () => {
  return useQuery({
    queryKey: categoryKeys.list(),
    queryFn: GetCategoriesApi,
  });
};

export const useCreateCategory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateCategoryPayload) => CreateCategoryApi(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.list() });
      queryClient.invalidateQueries({ queryKey: meKeys.profile() });
    },
  });
};

export const useUpdateCategory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateCategoryPayload;
    }) => UpdateCategoryApi(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.list() });
      queryClient.invalidateQueries({ queryKey: meKeys.profile() });
    },
  });
};

export const useDeleteCategory = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => DeleteCategoryApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.list() });
      queryClient.invalidateQueries({ queryKey: meKeys.profile() });
      queryClient.invalidateQueries({ queryKey: questKeys.list() });
    },
  });
};
