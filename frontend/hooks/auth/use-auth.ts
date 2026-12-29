"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  authKeys,
  categoryKeys,
  meKeys,
  questKeys,
} from "@/constants/query-keys";
import {
  GetAuthConfigApi,
  GetSessionApi,
  RequestPasswordResetApi,
  ResendVerificationEmailApi,
  ResetPasswordApi,
  SignInEmailApi,
  SignInGoogleApi,
  SignOutApi,
  SignUpEmailApi,
  VerifyEmailApi,
} from "@/lib/api/auth.api";
import type { SignInValues, SignUpValues } from "@/types/auth.types";

export const useSession = () => {
  return useQuery({
    queryKey: authKeys.session(),
    queryFn: GetSessionApi,
  });
};

export const useAuthConfig = () => {
  return useQuery({
    queryKey: authKeys.config(),
    queryFn: GetAuthConfigApi,
    staleTime: 5 * 60_000,
  });
};

export const useSignInEmail = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SignInValues) => SignInEmailApi(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({ queryKey: meKeys.all }),
      ]);
    },
  });
};

export const useSignUpEmail = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SignUpValues) => SignUpEmailApi(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({ queryKey: meKeys.all }),
      ]);
    },
  });
};

export const useSignInGoogle = () => {
  return useMutation({
    mutationFn: (next?: string | null) => SignInGoogleApi(next),
  });
};

export const useSignOut = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => SignOutApi(),
    onSuccess: async () => {
      queryClient.setQueryData(authKeys.session(), null);
      queryClient.removeQueries({ queryKey: meKeys.all });
      queryClient.removeQueries({ queryKey: questKeys.all });
      queryClient.removeQueries({ queryKey: categoryKeys.all });
      await queryClient.invalidateQueries({ queryKey: authKeys.session() });
    },
  });
};

export const useVerifyEmail = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (token: string) => VerifyEmailApi(token),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({ queryKey: meKeys.all }),
      ]);
    },
  });
};

export const useResendVerificationEmail = () => {
  return useMutation({
    mutationFn: (email: string) => ResendVerificationEmailApi(email),
  });
};

export const useRequestPasswordReset = () => {
  return useMutation({
    mutationFn: (email: string) => RequestPasswordResetApi(email),
  });
};

export const useResetPassword = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { token: string; newPassword: string }) =>
      ResetPasswordApi(payload),
    onSuccess: async () => {
      queryClient.setQueryData(authKeys.session(), null);
      queryClient.removeQueries({ queryKey: meKeys.all });
      queryClient.removeQueries({ queryKey: questKeys.all });
      queryClient.removeQueries({ queryKey: categoryKeys.all });
      await queryClient.invalidateQueries({ queryKey: authKeys.session() });
    },
  });
};
