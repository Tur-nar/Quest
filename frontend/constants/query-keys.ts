export const authKeys = {
  all: ["auth"] as const,
  session: () => [...authKeys.all, "session"] as const,
  config: () => [...authKeys.all, "config"] as const,
};

export const meKeys = {
  all: ["me"] as const,
  profile: () => [...meKeys.all, "profile"] as const,
};

export const questKeys = {
  all: ["quests"] as const,
  list: () => [...questKeys.all, "list"] as const,
  detail: (id: string) => [...questKeys.all, "detail", id] as const,
  trash: () => [...questKeys.all, "trash"] as const,
};

export const categoryKeys = {
  all: ["categories"] as const,
  list: () => [...categoryKeys.all, "list"] as const,
};
