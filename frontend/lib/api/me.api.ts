import { apiClient } from "@/lib/api/client";
import {
  meResponseSchema,
  onboardingResponseSchema,
  settingsSchema,
  type MeResponse,
  type OnboardingPayload,
  type OnboardingResponse,
  type UpdateSettingsPayload,
  type UserSettings,
} from "@/types/me.types";

export async function GetMeApi(): Promise<MeResponse> {
  const data = await apiClient.get("/me");
  return meResponseSchema.parse(data);
}

export async function CompleteOnboardingApi(
  payload: OnboardingPayload,
): Promise<OnboardingResponse> {
  const data = await apiClient.post("/me/onboarding", payload);
  return onboardingResponseSchema.parse(data);
}

export async function UpdateSettingsApi(
  payload: UpdateSettingsPayload,
): Promise<UserSettings> {
  const data = await apiClient.patch("/me/settings", payload);
  return settingsSchema.parse(data);
}
