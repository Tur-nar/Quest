import { APP_ROUTES } from "@/constants/routes";

const POST_AUTH_NEXT_KEY = "quest:post_auth_next";

export function getSafeNext(
  raw: string | null | undefined,
  fallback: string = APP_ROUTES.QUESTS,
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\")) return fallback;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function rememberPostAuthNext(raw: string | null | undefined): void {
  if (typeof window === "undefined") return;
  const safe = getSafeNext(raw, "");
  if (!safe) return;
  window.sessionStorage.setItem(POST_AUTH_NEXT_KEY, safe);
}

export function consumePostAuthNext(
  fallback: string = APP_ROUTES.QUESTS,
): string {
  if (typeof window === "undefined") return fallback;
  const stored = window.sessionStorage.getItem(POST_AUTH_NEXT_KEY);
  if (stored) {
    window.sessionStorage.removeItem(POST_AUTH_NEXT_KEY);
  }
  return getSafeNext(stored, fallback);
}
