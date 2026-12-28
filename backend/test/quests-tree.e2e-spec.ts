import { randomUUID } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client';
import type { PrismaService } from '../src/lib/prisma/prisma.service';

jest.mock('../src/lib/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { CategoriesService } from '../src/modules/categories/categories.service';
import { QuestsService } from '../src/modules/quests/quests.service';

dotenv.config({ path: ['.env.local', '.env'] });

describe('Quests & Categories PostgreSQL integration', () => {
  let prisma: PrismaClient;
  let categories: CategoriesService;
  let quests: QuestsService;
  const userA = `test-user-a-${randomUUID()}`;
  const userB = `test-user-b-${randomUUID()}`;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL must be set to run integration tests');
    }

    const adapter = new PrismaPg({ connectionString: databaseUrl, max: 10 });
    prisma = new PrismaClient({ adapter });
    await prisma.$connect();

    const prismaService = prisma as unknown as PrismaService;
    categories = new CategoriesService(prismaService);
    quests = new QuestsService(prismaService);

    await prisma.user.createMany({
      data: [
        {
          id: userA,
          name: 'User A',
          email: `${userA}@example.test`,
          emailVerified: true,
          onboarded: true,
        },
        {
          id: userB,
          name: 'User B',
          email: `${userB}@example.test`,
          emailVerified: true,
          onboarded: true,
        },
      ],
    });
    await prisma.userSettings.createMany({
      data: [
        { userId: userA, timezone: 'Pacific/Auckland', aiEnabled: true },
        { userId: userB, timezone: 'Africa/Lagos', aiEnabled: true },
      ],
    });
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({ where: { id: { in: [userA, userB] } } });
      await prisma.$disconnect();
    }
  });

  it('enforces case-insensitive category uniqueness (409) and SetNull on delete', async () => {
    const cat = await categories.create(userA, {
      name: 'Fitness',
      color: '#10b981',
    });
    expect(cat.color).toBe('#10B981');

    await expect(
      categories.create(userA, { name: 'fitness' }),
    ).rejects.toThrow(ConflictException);

    const quest = await quests.create(userA, {
      title: 'Morning run',
      categoryId: cat.id,
      type: 'REPEAT',
    });
    expect(quest.timesPerWeek).toBe(3);

    // Deleting category keeps quest as uncategorized (null)
    await categories.remove(userA, cat.id);
    const afterDelete = await quests.getById(userA, quest.id);
    expect(afterDelete.categoryId).toBeNull();
  });

  it('blocks cross-user access and foreign parentId/categoryId with 404', async () => {
    const catA = await categories.create(userA, { name: 'SecretCat' });
    const qA = await quests.create(userA, { title: 'Private quest' });

    await expect(quests.getById(userB, qA.id)).rejects.toThrow(NotFoundException);
    await expect(
      quests.update(userB, qA.id, { title: 'Hijacked' }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      quests.move(userB, qA.id, { parentId: null, sortOrder: 0 }),
    ).rejects.toThrow(NotFoundException);
    await expect(quests.softDelete(userB, qA.id)).rejects.toThrow(NotFoundException);
    await expect(quests.restore(userB, qA.id)).rejects.toThrow(NotFoundException);
    await expect(quests.permanentDelete(userB, qA.id)).rejects.toThrow(NotFoundException);
    await expect(
      quests.create(userB, { title: 'Bad parent', parentId: qA.id }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      quests.create(userB, { title: 'Bad cat', categoryId: catA.id }),
    ).rejects.toThrow(NotFoundException);
  });

  it('handles REPEAT defaulting/clearing and DONE doneOn defaulting', async () => {
    const q = await quests.create(userA, { title: 'Guitar', type: 'ONCE' });
    const repeated = await quests.update(userA, q.id, {
      type: 'REPEAT',
      reminderTime: '19:30',
    });
    expect(repeated.timesPerWeek).toBe(3);
    expect(repeated.reminderTime).toBe('19:30');

    const backToOnce = await quests.update(userA, q.id, { type: 'ONCE' });
    expect(backToOnce.timesPerWeek).toBeNull();
    expect(backToOnce.reminderTime).toBeNull();

    const done = await quests.update(userA, q.id, { status: 'DONE' });
    expect(done.doneOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const active = await quests.update(userA, q.id, { status: 'ACTIVE' });
    expect(active.doneOn).toBeNull();
  });

  it('rejects self/descendant cycles and serializes concurrent opposite moves', async () => {
    const a = await quests.create(userA, { title: 'Node A' });
    const b = await quests.create(userA, { title: 'Node B' });
    const c = await quests.create(userA, { title: 'Node C', parentId: a.id });

    await expect(
      quests.move(userA, a.id, { parentId: a.id, sortOrder: 0 }),
    ).rejects.toThrow(ConflictException);
    await expect(
      quests.move(userA, a.id, { parentId: c.id, sortOrder: 0 }),
    ).rejects.toThrow(ConflictException);

    // Concurrent opposite moves: A -> inside B, B -> inside A
    const [res1, res2] = await Promise.allSettled([
      quests.move(userA, a.id, { parentId: b.id, sortOrder: 0 }),
      quests.move(userA, b.id, { parentId: a.id, sortOrder: 0 }),
    ]);

    const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
    const rejected = [res1, res2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it('scopes soft delete/restore to deletedBatchId, promotes orphans, and guards permanent delete', async () => {
    const parent = await quests.create(userA, { title: 'Trip' });
    const childEarlier = await quests.create(userA, {
      title: 'Old step',
      parentId: parent.id,
    });
    const childWithParent = await quests.create(userA, {
      title: 'Active step',
      parentId: parent.id,
    });

    // Permanent delete on active quest returns 409
    await expect(quests.permanentDelete(userA, parent.id)).rejects.toThrow(
      ConflictException,
    );

    // Delete childEarlier first
    await quests.softDelete(userA, childEarlier.id);
    // Then delete parent (captures parent + childWithParent only)
    const parentDel = await quests.softDelete(userA, parent.id);
    expect(parentDel.deletedCount).toBe(2);

    // Trash shows parent with descendantCount=1, totalCascadeCount=2
    const trash = await quests.listTrash(userA);
    const parentBatch = trash.find((t) => t.id === parent.id);
    expect(parentBatch).toBeDefined();
    expect(parentBatch?.descendantCount).toBe(1);
    expect(parentBatch?.totalCascadeCount).toBe(2);

    // Non-batch-root restore is rejected with 409
    await expect(quests.restore(userA, childWithParent.id)).rejects.toThrow(
      ConflictException,
    );

    // Restoring childEarlier while parent is still trashed promotes it to root
    const orphanRestore = await quests.restore(userA, childEarlier.id);
    expect(orphanRestore.promotedToRoot).toBe(true);
    expect(orphanRestore.quest.parentId).toBeNull();

    // Restoring parent restores childWithParent too
    const parentRestore = await quests.restore(userA, parent.id);
    expect(parentRestore.restoredCount).toBe(2);
    expect(parentRestore.promotedToRoot).toBe(false);

    // Soft delete again and permanently delete
    await quests.softDelete(userA, parent.id);
    const perm = await quests.permanentDelete(userA, parent.id);
    expect(perm.permanentlyDeleted).toBe(true);
    await expect(quests.getById(userA, childWithParent.id)).rejects.toThrow(
      NotFoundException,
    );
  });
});
