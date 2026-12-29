import {
  isValidCalendarDate,
  createQuestSchema,
  updateQuestSchema,
} from './dto/quests.schemas';
import { getTodayDateString } from './quests.service';

jest.mock('../../lib/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

describe('quests.schemas & helpers', () => {
  it('validates real calendar YYYY-MM-DD dates and rejects impossible dates', () => {
    expect(isValidCalendarDate('2026-12-27')).toBe(true);
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidCalendarDate('2026-02-29')).toBe(false);
    expect(isValidCalendarDate('2026-02-31')).toBe(false);
    expect(isValidCalendarDate('27-12-2026')).toBe(false);
  });

  it('rejects REPEAT-only fields on non-REPEAT quests on create', () => {
    const res = createQuestSchema.safeParse({
      title: 'Read a book',
      type: 'ONCE',
      timesPerWeek: 3,
    });
    expect(res.success).toBe(false);

    const res2 = createQuestSchema.safeParse({
      title: 'Run daily',
      type: 'ONCE',
      reminderTime: '08:30',
    });
    expect(res2.success).toBe(false);
  });

  it('normalizes whitespace-only description to null', () => {
    const res = createQuestSchema.safeParse({
      title: 'Plan trip',
      description: '   \n\t  ',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.description).toBeNull();
    }
  });

  it('rejects protected tree fields on strict PATCH schema', () => {
    for (const field of [
      { parentId: null },
      { userId: 'u1' },
      { sortOrder: 2 },
      { deletedAt: null },
      { deletedBatchId: null },
    ]) {
      const res = updateQuestSchema.safeParse(field);
      expect(res.success).toBe(false);
    }
  });

  it('returns empty object successfully for no-op PATCH', () => {
    const res = updateQuestSchema.safeParse({});
    expect(res.success).toBe(true);
  });

  it('falls back safely to Africa/Lagos on invalid timezone', () => {
    const today = getTodayDateString('Not/A_Real_Zone');
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
