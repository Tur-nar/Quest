"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authKeys, meKeys } from "@/constants/query-keys";
import {
  CompleteOnboardingApi,
  GetMeApi,
  UpdateSettingsApi,
} from "@/lib/api/me.api";
import type {
  OnboardingPayload,
  UpdateSettingsPayload,
} from "@/types/me.types";

export const useMe = () => {
  return useQuery({
    queryKey: meKeys.profile(),
    queryFn: GetMeApi,
  });
};

export const useCompleteOnboarding = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: OnboardingPayload) => CompleteOnboardingApi(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({ queryKey: meKeys.all }),
      ]);
    },
  });
};

export const useUpdateSettings = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSettingsPayload) => UpdateSettingsApi(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: meKeys.profile() });
    },
  });
};
