-- CreateEnum
CREATE TYPE "QuestType" AS ENUM ('ONCE', 'GROWTH', 'REPEAT');

-- CreateEnum
CREATE TYPE "QuestStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DONE');

-- CreateTable
CREATE TABLE "quest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "parentId" TEXT,
    "categoryId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "QuestType" NOT NULL DEFAULT 'ONCE',
    "status" "QuestStatus" NOT NULL DEFAULT 'ACTIVE',
    "timesPerWeek" INTEGER,
    "reminderTime" TEXT,
    "doneOn" DATE,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "deletedBatchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quest_userId_deletedAt_parentId_sortOrder_idx" ON "quest"("userId", "deletedAt", "parentId", "sortOrder");

-- CreateIndex
CREATE INDEX "quest_userId_deletedBatchId_idx" ON "quest"("userId", "deletedBatchId");

-- CreateIndex
CREATE INDEX "quest_categoryId_idx" ON "quest"("categoryId");

-- AddForeignKey
ALTER TABLE "quest" ADD CONSTRAINT "quest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quest" ADD CONSTRAINT "quest_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "quest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quest" ADD CONSTRAINT "quest_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
