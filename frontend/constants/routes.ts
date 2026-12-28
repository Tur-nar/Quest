export const AUTH_ROUTES = {
  SIGN_IN: "/sign-in",
  SIGN_UP: "/sign-up",
  VERIFY_EMAIL: "/verify-email",
  FORGOT_PASSWORD: "/forgot-password",
  RESET_PASSWORD: "/reset-password",
  ONBOARDING: "/onboarding",
} as const;

export const APP_ROUTES = {
  HOME: "/",
  QUESTS: "/quests",
  TRASH: "/trash",
} as const;

export const PUBLIC_PATHS: readonly string[] = [
  APP_ROUTES.HOME,
  AUTH_ROUTES.SIGN_IN,
  AUTH_ROUTES.SIGN_UP,
  AUTH_ROUTES.VERIFY_EMAIL,
  AUTH_ROUTES.FORGOT_PASSWORD,
  AUTH_ROUTES.RESET_PASSWORD,
];

export const UNVERIFIED_ALLOWED_PATHS: readonly string[] = [
  AUTH_ROUTES.VERIFY_EMAIL,
  AUTH_ROUTES.FORGOT_PASSWORD,
  AUTH_ROUTES.RESET_PASSWORD,
];

export const READY_REDIRECT_PATHS: readonly string[] = [
  APP_ROUTES.HOME,
  AUTH_ROUTES.SIGN_IN,
  AUTH_ROUTES.SIGN_UP,
  AUTH_ROUTES.VERIFY_EMAIL,
  AUTH_ROUTES.ONBOARDING,
];
