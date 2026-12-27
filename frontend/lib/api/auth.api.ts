import { AUTH_ROUTES, APP_ROUTES } from "@/constants/routes";
import { apiClient } from "@/lib/api/client";
import { asSessionUser, authClient } from "@/lib/auth/auth-client";
import { getSafeNext, rememberPostAuthNext } from "@/lib/auth/safe-next";
import {
  authConfigSchema,
  type AuthConfig,
  type SessionUser,
  type SignInValues,
  type SignUpValues,
} from "@/types/auth.types";

export async function GetSessionApi(): Promise<SessionUser | null> {
  const { data, error } = await authClient.getSession();
  if (error) {
    return null;
  }
  return asSessionUser(data?.user);
}

export async function GetAuthConfigApi(): Promise<AuthConfig> {
  const data = await apiClient.get("/config/auth");
  return authConfigSchema.parse(data);
}

export async function SignInEmailApi(payload: SignInValues) {
  const { data, error } = await authClient.signIn.email({
    email: payload.email,
    password: payload.password,
  });
  if (error) {
    throw new Error(error.message || "Could not sign in.");
  }
  return data;
}

export async function SignUpEmailApi(payload: SignUpValues) {
  const { data, error } = await authClient.signUp.email({
    name: payload.name,
    email: payload.email,
    password: payload.password,
  });
  if (error) {
    throw new Error(error.message || "Could not create your account.");
  }
  return data;
}

export async function SignInGoogleApi(next?: string | null) {
  const safeNext = getSafeNext(next, APP_ROUTES.QUESTS);
  if (next) {
    rememberPostAuthNext(safeNext);
  }
  const { data, error } = await authClient.signIn.social({
    provider: "google",
    callbackURL: safeNext,
    newUserCallbackURL: AUTH_ROUTES.ONBOARDING,
    errorCallbackURL: `${AUTH_ROUTES.SIGN_IN}?error=google_auth_failed`,
  });
  if (error) {
    throw new Error(error.message || "Could not start Google sign in.");
  }
  return data;
}

export async function SignOutApi() {
  const { error } = await authClient.signOut();
  if (error) {
    throw new Error(error.message || "Could not sign out.");
  }
}

export async function VerifyEmailApi(token: string) {
  const { data, error } = await authClient.verifyEmail({
    query: { token },
  });
  if (error) {
    throw new Error(error.message || "This verification link is invalid or expired.");
  }
  return data;
}

export async function ResendVerificationEmailApi(email: string) {
  const { data, error } = await authClient.sendVerificationEmail({
    email,
    callbackURL: AUTH_ROUTES.ONBOARDING,
  });
  if (error) {
    throw new Error(error.message || "Could not resend verification email.");
  }
  return data;
}

export async function RequestPasswordResetApi(email: string) {
  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}${AUTH_ROUTES.RESET_PASSWORD}`
      : AUTH_ROUTES.RESET_PASSWORD;
  const { data, error } = await authClient.requestPasswordReset({
    email,
    redirectTo,
  });
  if (error) {
    throw new Error(error.message || "Could not send password reset email.");
  }
  return data;
}

export async function ResetPasswordApi(payload: {
  token: string;
  newPassword: string;
}) {
  const { data, error } = await authClient.resetPassword({
    token: payload.token,
    newPassword: payload.newPassword,
  });
  if (error) {
    throw new Error(error.message || "Could not reset password.");
  }
  return data;
}
