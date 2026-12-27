export interface StarterCategory {
  name: string;
  color: string;
}

export const DEFAULT_TIMEZONE = 'Africa/Lagos';

export const STARTER_CATEGORIES: readonly StarterCategory[] = [
  { name: 'Travel', color: '#0EA5E9' },
  { name: 'Career', color: '#6366F1' },
  { name: 'Learning', color: '#8B5CF6' },
  { name: 'Health', color: '#10B981' },
  { name: 'Money', color: '#F59E0B' },
  { name: 'Fun', color: '#EC4899' },
  { name: 'Personal', color: '#64748B' },
] as const;
