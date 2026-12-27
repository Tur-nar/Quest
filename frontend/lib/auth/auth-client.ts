import { createAuthClient } from "better-auth/react";
import type { SessionUser } from "@/types/auth.types";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  fetchOptions: {
    credentials: "include",
  },
});

export function asSessionUser(user: unknown): SessionUser | null {
  if (!user || typeof user !== "object") return null;
  const candidate = user as Record<string, unknown>;
  if (typeof candidate.id !== "string" || typeof candidate.email !== "string") {
    return null;
  }
  return {
    id: candidate.id,
    name: typeof candidate.name === "string" ? candidate.name : "",
    email: candidate.email,
    emailVerified: Boolean(candidate.emailVerified),
    image: typeof candidate.image === "string" ? candidate.image : null,
    onboarded: Boolean(candidate.onboarded),
  };
}
