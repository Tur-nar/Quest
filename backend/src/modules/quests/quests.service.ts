import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DEFAULT_TIMEZONE } from '../../common/constants/starter-categories';
import type {
  Prisma,
  QuestStatus,
  QuestType,
} from '../../generated/prisma/client';
import { PrismaService } from '../../lib/prisma/prisma.service';
import type {
  CreateQuestInput,
  MoveQuestInput,
  UpdateQuestInput,
} from './dto/quests.schemas';

export interface QuestDto {
  id: string;
  parentId: string | null;
  categoryId: string | null;
  title: string;
  description: string | null;
  type: QuestType;
  status: QuestStatus;
  timesPerWeek: number | null;
  reminderTime: string | null;
  doneOn: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuestDetailDto extends QuestDto {
  directStepsTotal: number;
  directStepsDone: number;
}

export interface AffectedSiblingDto {
  id: string;
  parentId: string | null;
  sortOrder: number;
}

export interface MoveQuestResult {
  quest: QuestDto;
  affectedSiblings: AffectedSiblingDto[];
}

export interface TrashBatchDto {
  id: string;
  parentId: string | null;
  categoryId: string | null;
  title: string;
  type: QuestType;
  status: QuestStatus;
  deletedAt: string;
  deletedBatchId: string;
  descendantCount: number;
  totalCascadeCount: number;
}

export interface DeleteQuestResult {
  id: string;
  deletedBatchId: string;
  deletedCount: number;
}

export interface RestoreQuestResult {
  quest: QuestDto;
  restoredCount: number;
  promotedToRoot: boolean;
}

export interface PermanentDeleteResult {
  id: string;
  permanentlyDeleted: true;
}

const QUEST_SELECT = {
  id: true,
  parentId: true,
  categoryId: true,
  title: true,
  description: true,
  type: true,
  status: true,
  timesPerWeek: true,
  reminderTime: true,
  doneOn: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.QuestSelect;

type QuestRecord = Prisma.QuestGetPayload<{ select: typeof QUEST_SELECT }>;

function formatDateOnly(value: Date | null): string | null {
  if (!value) {
    return null;
  }
  return value.toISOString().slice(0, 10);
}

function parseUtcMidnight(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function getTodayDateString(
  timeZone: string | null | undefined,
): string {
  const candidate = timeZone && timeZone.trim() ? timeZone : DEFAULT_TIMEZONE;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: candidate,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
}

function toQuestDto(record: QuestRecord): QuestDto {
  return {
    id: record.id,
    parentId: record.parentId,
    categoryId: record.categoryId,
    title: record.title,
    description: record.description,
    type: record.type,
    status: record.status,
    timesPerWeek: record.timesPerWeek,
    reminderTime: record.reminderTime,
    doneOn: formatDateOnly(record.doneOn),
    sortOrder: record.sortOrder,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

@Injectable()
export class QuestsService {
  constructor(private readonly prisma: PrismaService) {}

  private async lockUserTree(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}::text, 0::bigint))`;
  }

  private async ensureCategoryOwned(
    tx: Prisma.TransactionClient,
    userId: string,
    categoryId: string,
  ): Promise<void> {
    const category = await tx.category.findFirst({
      where: { id: categoryId, userId },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Category not found.',
      });
    }
  }

  private async reindexSiblingSortOrders(
    tx: Prisma.TransactionClient,
    userId: string,
    parentId: string | null,
    orderedSiblings: { id: string; sortOrder: number }[],
  ): Promise<{ id: string; parentId: string | null; sortOrder: number }[]> {
    const changedIds: string[] = [];
    const changedSortOrders: number[] = [];
    const affected: {
      id: string;
      parentId: string | null;
      sortOrder: number;
    }[] = [];

    for (let index = 0; index < orderedSiblings.length; index += 1) {
      const sibling = orderedSiblings[index];
      if (sibling.sortOrder !== index) {
        changedIds.push(sibling.id);
        changedSortOrders.push(index);
        affected.push({ id: sibling.id, parentId, sortOrder: index });
      }
    }

    if (changedIds.length > 0) {
      await tx.$executeRaw`
        UPDATE "quest" AS q
        SET "sortOrder" = v."sortOrder",
            "updatedAt" = NOW()
        FROM (
          SELECT UNNEST(${changedIds}::text[]) AS "id",
                 UNNEST(${changedSortOrders}::int[]) AS "sortOrder"
        ) AS v
        WHERE q."id" = v."id" AND q."userId" = ${userId}
      `;
    }

    return affected;
  }

  private async getActiveSiblings(
    tx: Prisma.TransactionClient,
    userId: string,
    parentId: string | null,
    excludeId?: string,
  ): Promise<{ id: string; parentId: string | null; sortOrder: number }[]> {
    return tx.quest.findMany({
      where: {
        userId,
        deletedAt: null,
        parentId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true, parentId: true, sortOrder: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  async list(userId: string): Promise<QuestDto[]> {
    const rows = await this.prisma.quest.findMany({
      where: { userId, deletedAt: null },
      select: QUEST_SELECT,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return rows.map(toQuestDto);
  }

  async getById(userId: string, id: string): Promise<QuestDetailDto> {
    const [quest, directStepsTotal, directStepsDone] = await Promise.all([
      this.prisma.quest.findFirst({
        where: { id, userId, deletedAt: null },
        select: QUEST_SELECT,
      }),
      this.prisma.quest.count({
        where: { userId, parentId: id, deletedAt: null },
      }),
      this.prisma.quest.count({
        where: { userId, parentId: id, deletedAt: null, status: 'DONE' },
      }),
    ]);

    if (!quest) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Quest not found.',
      });
    }

    return {
      ...toQuestDto(quest),
      directStepsTotal,
      directStepsDone,
    };
  }

  async create(userId: string, input: CreateQuestInput): Promise<QuestDto> {
    const parentId = input.parentId ?? null;
    const categoryId = input.categoryId ?? null;
    const type: QuestType = input.type ?? 'ONCE';

    return this.prisma.$transaction(async (tx) => {
      await this.lockUserTree(tx, userId);

      if (parentId !== null) {
        const parent = await tx.quest.findFirst({
          where: { id: parentId, userId },
          select: { id: true, deletedAt: true },
        });
        if (!parent) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Parent quest not found.',
          });
        }
        if (parent.deletedAt !== null) {
          throw new ConflictException({
            code: 'PARENT_DELETED',
            message: 'Cannot add a step under a deleted quest.',
          });
        }
      }

      if (categoryId !== null) {
        await this.ensureCategoryOwned(tx, userId, categoryId);
      }

      const maxRow = await tx.quest.aggregate({
        where: { userId, parentId, deletedAt: null },
        _max: { sortOrder: true },
      });
      const sortOrder = (maxRow._max.sortOrder ?? -1) + 1;

      const created = await tx.quest.create({
        data: {
          userId,
          parentId,
          categoryId,
          title: input.title,
          description: input.description ?? null,
          type,
          status: 'ACTIVE',
          timesPerWeek: type === 'REPEAT' ? (input.timesPerWeek ?? 3) : null,
          reminderTime: type === 'REPEAT' ? (input.reminderTime ?? null) : null,
          doneOn: null,
          sortOrder,
        },
        select: QUEST_SELECT,
      });

      return toQuestDto(created);
    });
  }

  async update(
    userId: string,
    id: string,
    input: UpdateQuestInput,
  ): Promise<QuestDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUserTree(tx, userId);

      const existing = await tx.quest.findFirst({
        where: { id, userId, deletedAt: null },
        select: QUEST_SELECT,
      });

      if (!existing) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Quest not found.',
        });
      }

      if (Object.keys(input).length === 0) {
        return toQuestDto(existing);
      }

      if (input.categoryId !== undefined && input.categoryId !== null) {
        await this.ensureCategoryOwned(tx, userId, input.categoryId);
      }

      const nextType = input.type ?? existing.type;
      const nextStatus = input.status ?? existing.status;

      let nextTimesPerWeek = existing.timesPerWeek;
      let nextReminderTime = existing.reminderTime;

      if (nextType !== 'REPEAT') {
        if (input.timesPerWeek !== undefined && input.timesPerWeek !== null) {
          throw new UnprocessableEntityException({
            code: 'VALIDATION_ERROR',
            message: 'timesPerWeek is only allowed for REPEAT quests',
          });
        }
        if (input.reminderTime !== undefined && input.reminderTime !== null) {
          throw new UnprocessableEntityException({
            code: 'VALIDATION_ERROR',
            message: 'reminderTime is only allowed for REPEAT quests',
          });
        }
        nextTimesPerWeek = null;
        nextReminderTime = null;
      } else {
        if (input.timesPerWeek === undefined) {
          nextTimesPerWeek = existing.timesPerWeek ?? 3;
        } else if (input.timesPerWeek === null) {
          nextTimesPerWeek = 3;
        } else {
          nextTimesPerWeek = input.timesPerWeek;
        }

        if (input.reminderTime !== undefined) {
          nextReminderTime = input.reminderTime;
        }
      }

      let nextDoneOn = existing.doneOn;
      if (nextStatus !== 'DONE') {
        if (input.doneOn !== undefined && input.doneOn !== null) {
          throw new UnprocessableEntityException({
            code: 'VALIDATION_ERROR',
            message: 'doneOn is only allowed when status is DONE',
          });
        }
        nextDoneOn = null;
      } else {
        if (input.doneOn !== undefined && input.doneOn !== null) {
          nextDoneOn = parseUtcMidnight(input.doneOn);
        } else if (
          existing.status !== 'DONE' ||
          input.doneOn === null ||
          existing.doneOn === null
        ) {
          const settings = await tx.userSettings.findUnique({
            where: { userId },
            select: { timezone: true },
          });
          nextDoneOn = parseUtcMidnight(getTodayDateString(settings?.timezone));
        }
      }

      const updated = await tx.quest.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          type: nextType,
          status: nextStatus,
          timesPerWeek: nextTimesPerWeek,
          reminderTime: nextReminderTime,
          doneOn: nextDoneOn,
        },
        select: QUEST_SELECT,
      });

      return toQuestDto(updated);
    });
  }

  async move(
    userId: string,
    id: string,
    input: MoveQuestInput,
  ): Promise<MoveQuestResult> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUserTree(tx, userId);

      const target = await tx.quest.findFirst({
        where: { id, userId, deletedAt: null },
        select: QUEST_SELECT,
      });

      if (!target) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Quest not found.',
        });
      }

      const nextParentId = input.parentId;

      if (nextParentId !== null) {
        if (nextParentId === target.id) {
          throw new ConflictException({
            code: 'QUEST_CYCLE',
            message: 'A quest cannot be moved inside itself.',
          });
        }

        const parent = await tx.quest.findFirst({
          where: { id: nextParentId, userId },
          select: { id: true, deletedAt: true },
        });

        if (!parent) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Destination parent quest not found.',
          });
        }

        if (parent.deletedAt !== null) {
          throw new ConflictException({
            code: 'PARENT_DELETED',
            message: 'Cannot move a quest under a deleted quest.',
          });
        }

        const cycleHit = await tx.$queryRaw<{ found: number }[]>`
          WITH RECURSIVE descendants AS (
            SELECT "id" FROM "quest"
            WHERE "parentId" = ${target.id} AND "userId" = ${userId}
            UNION ALL
            SELECT q."id" FROM "quest" q
            INNER JOIN descendants d ON q."parentId" = d."id"
            WHERE q."userId" = ${userId}
          )
          SELECT 1 AS found FROM descendants WHERE "id" = ${nextParentId} LIMIT 1
        `;

        if (cycleHit.length > 0) {
          throw new ConflictException({
            code: 'QUEST_CYCLE',
            message: 'A quest cannot be moved inside one of its own steps.',
          });
        }
      }

      const sameParent = target.parentId === nextParentId;
      const oldSiblingsWithoutSelf = await this.getActiveSiblings(
        tx,
        userId,
        target.parentId,
        target.id,
      );
      const destSiblingsWithoutSelf = sameParent
        ? oldSiblingsWithoutSelf
        : await this.getActiveSiblings(tx, userId, nextParentId);

      const clampedIndex = Math.max(
        0,
        Math.min(input.sortOrder, destSiblingsWithoutSelf.length),
      );

      const destOrdered = [...destSiblingsWithoutSelf];
      destOrdered.splice(clampedIndex, 0, {
        id: target.id,
        parentId: nextParentId,
        sortOrder: target.sortOrder,
      });

      const affectedSiblings: AffectedSiblingDto[] = [];

      if (!sameParent) {
        const oldAffected = await this.reindexSiblingSortOrders(
          tx,
          userId,
          target.parentId,
          oldSiblingsWithoutSelf,
        );
        affectedSiblings.push(...oldAffected);
      }

      const destAffectedAll = await this.reindexSiblingSortOrders(
        tx,
        userId,
        nextParentId,
        destOrdered,
      );

      // Update moved quest explicitly if parentId changed or sortOrder changed
      const movedChanged =
        target.parentId !== nextParentId || target.sortOrder !== clampedIndex;

      let updatedQuest = target;
      if (movedChanged) {
        updatedQuest = await tx.quest.update({
          where: { id: target.id },
          data: {
            parentId: nextParentId,
            sortOrder: clampedIndex,
          },
          select: QUEST_SELECT,
        });
      }

      for (const row of destAffectedAll) {
        if (row.id !== target.id) {
          affectedSiblings.push(row);
        }
      }

      return {
        quest: toQuestDto(updatedQuest),
        affectedSiblings,
      };
    });
  }

  async softDelete(userId: string, id: string): Promise<DeleteQuestResult> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUserTree(tx, userId);

      const target = await tx.quest.findFirst({
        where: { id, userId, deletedAt: null },
        select: { id: true, parentId: true },
      });

      if (!target) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Quest not found.',
        });
      }

      const deletedAt = new Date();
      const deletedBatchId = randomUUID();

      const deletedRows = await tx.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE active_subtree AS (
          SELECT "id" FROM "quest"
          WHERE "id" = ${target.id} AND "userId" = ${userId} AND "deletedAt" IS NULL
          UNION ALL
          SELECT q."id" FROM "quest" q
          INNER JOIN active_subtree s ON q."parentId" = s."id"
          WHERE q."userId" = ${userId} AND q."deletedAt" IS NULL
        )
        UPDATE "quest" AS target
        SET "deletedAt" = ${deletedAt},
            "deletedBatchId" = ${deletedBatchId},
            "updatedAt" = NOW()
        FROM active_subtree
        WHERE target."id" = active_subtree."id"
        RETURNING target."id"
      `;

      const remainingSiblings = await this.getActiveSiblings(
        tx,
        userId,
        target.parentId,
      );
      await this.reindexSiblingSortOrders(
        tx,
        userId,
        target.parentId,
        remainingSiblings,
      );

      return {
        id: target.id,
        deletedBatchId,
        deletedCount: deletedRows.length,
      };
    });
  }

  async listTrash(userId: string): Promise<TrashBatchDto[]> {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        parentId: string | null;
        categoryId: string | null;
        title: string;
        type: QuestType;
        status: QuestStatus;
        deletedAt: Date;
        deletedBatchId: string;
        descendantCount: number;
        totalCascadeCount: number;
      }[]
    >`
      WITH RECURSIVE roots AS (
        SELECT
          q."id",
          q."parentId",
          q."categoryId",
          q."title",
          q."type",
          q."status",
          q."deletedAt",
          q."deletedBatchId"
        FROM "quest" q
        LEFT JOIN "quest" p ON p."id" = q."parentId" AND p."userId" = ${userId}
        WHERE q."userId" = ${userId}
          AND q."deletedAt" IS NOT NULL
          AND q."deletedBatchId" IS NOT NULL
          AND (
            q."parentId" IS NULL
            OR p."id" IS NULL
            OR p."deletedAt" IS NULL
            OR p."deletedBatchId" IS DISTINCT FROM q."deletedBatchId"
          )
      ),
      tree AS (
        SELECT
          r."id" AS "rootId",
          r."deletedBatchId" AS "rootBatchId",
          c."id" AS "nodeId",
          c."deletedBatchId" AS "nodeBatchId"
        FROM roots r
        INNER JOIN "quest" c ON c."parentId" = r."id" AND c."userId" = ${userId}
        UNION ALL
        SELECT
          t."rootId",
          t."rootBatchId",
          c."id" AS "nodeId",
          c."deletedBatchId" AS "nodeBatchId"
        FROM tree t
        INNER JOIN "quest" c ON c."parentId" = t."nodeId" AND c."userId" = ${userId}
      ),
      counts AS (
        SELECT
          "rootId",
          COUNT(*) FILTER (WHERE "nodeBatchId" = "rootBatchId")::int AS "descendantCount",
          COUNT(*)::int AS "totalCascadeCount"
        FROM tree
        GROUP BY "rootId"
      )
      SELECT
        r."id",
        r."parentId",
        r."categoryId",
        r."title",
        r."type",
        r."status",
        r."deletedAt",
        r."deletedBatchId",
        COALESCE(c."descendantCount", 0)::int AS "descendantCount",
        COALESCE(c."totalCascadeCount", 0)::int AS "totalCascadeCount"
      FROM roots r
      LEFT JOIN counts c ON c."rootId" = r."id"
      ORDER BY r."deletedAt" DESC, r."id" ASC
    `;

    return rows.map((row) => ({
      id: row.id,
      parentId: row.parentId,
      categoryId: row.categoryId,
      title: row.title,
      type: row.type,
      status: row.status,
      deletedAt: row.deletedAt.toISOString(),
      deletedBatchId: row.deletedBatchId,
      descendantCount: Number(row.descendantCount),
      totalCascadeCount: Number(row.totalCascadeCount),
    }));
  }

  async restore(userId: string, id: string): Promise<RestoreQuestResult> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUserTree(tx, userId);

      const target = await tx.quest.findFirst({
        where: { id, userId },
        select: {
          id: true,
          parentId: true,
          deletedAt: true,
          deletedBatchId: true,
        },
      });

      if (!target) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Quest not found.',
        });
      }

      if (target.deletedAt === null || target.deletedBatchId === null) {
        throw new ConflictException({
          code: 'QUEST_NOT_DELETED',
          message: 'Quest is not in Trash.',
        });
      }

      let promotedToRoot = false;
      let nextParentId = target.parentId;

      if (target.parentId !== null) {
        const parent = await tx.quest.findFirst({
          where: { id: target.parentId, userId },
          select: { id: true, deletedAt: true, deletedBatchId: true },
        });

        if (parent && parent.deletedBatchId === target.deletedBatchId) {
          throw new ConflictException({
            code: 'NOT_BATCH_ROOT',
            message:
              'Restore the parent quest that was deleted with this step.',
          });
        }

        if (!parent || parent.deletedAt !== null) {
          promotedToRoot = true;
          nextParentId = null;
        }
      }

      const maxRow = await tx.quest.aggregate({
        where: { userId, parentId: nextParentId, deletedAt: null },
        _max: { sortOrder: true },
      });
      const nextSortOrder = (maxRow._max.sortOrder ?? -1) + 1;

      const restored = await tx.quest.updateMany({
        where: {
          userId,
          deletedBatchId: target.deletedBatchId,
        },
        data: {
          deletedAt: null,
          deletedBatchId: null,
        },
      });

      const updatedTarget = await tx.quest.update({
        where: { id: target.id },
        data: {
          parentId: nextParentId,
          sortOrder: nextSortOrder,
        },
        select: QUEST_SELECT,
      });

      return {
        quest: toQuestDto(updatedTarget),
        restoredCount: restored.count,
        promotedToRoot,
      };
    });
  }

  async permanentDelete(
    userId: string,
    id: string,
  ): Promise<PermanentDeleteResult> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockUserTree(tx, userId);

      const target = await tx.quest.findFirst({
        where: { id, userId },
        select: { id: true, deletedAt: true },
      });

      if (!target) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Quest not found.',
        });
      }

      if (target.deletedAt === null) {
        throw new ConflictException({
          code: 'QUEST_NOT_DELETED',
          message: 'Move this quest to Trash before deleting it forever.',
        });
      }

      await tx.quest.delete({ where: { id: target.id } });

      return { id: target.id, permanentlyDeleted: true };
    });
  }
}
