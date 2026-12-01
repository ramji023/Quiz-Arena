-- CreateEnum
CREATE TYPE "Role" AS ENUM ('user', 'system');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('live', 'ended');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ARENA_DROP', 'LEAGUE_CHANGE', 'QUIZ_HOSTED', 'QUIZ_SAVED', 'SESSION_RESULTS');

-- DropForeignKey
ALTER TABLE "ArenaQuiz" DROP CONSTRAINT "ArenaQuiz_arenaId_fkey";

-- DropForeignKey
ALTER TABLE "HostedQuizzes" DROP CONSTRAINT "HostedQuizzes_arenaQuizId_fkey";

-- DropForeignKey
ALTER TABLE "Question" DROP CONSTRAINT "Question_arenaQuizId_fkey";

-- AlterTable
ALTER TABLE "Arena" ADD COLUMN     "slot" INTEGER NOT NULL,
ADD COLUMN     "weekKey" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "HostedQuizzes" DROP COLUMN "arenaQuizId",
ADD COLUMN     "endedAt" TIMESTAMP(3),
ADD COLUMN     "shareToken" TEXT,
ADD COLUMN     "status" "SessionStatus" NOT NULL DEFAULT 'live',
ADD COLUMN     "totalPoints" INTEGER,
ADD COLUMN     "totalQuestions" INTEGER;

-- AlterTable
ALTER TABLE "Question" DROP COLUMN "arenaQuizId";

-- AlterTable
ALTER TABLE "Quiz" ADD COLUMN     "arenaId" TEXT;

-- AlterTable
ALTER TABLE "QuizPlayer" ADD COLUMN     "correctAnswers" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "role" "Role" NOT NULL DEFAULT 'user';

-- DropTable
DROP TABLE "ArenaQuiz";

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_userId_read_createdAt_idx" ON "Notification"("userId", "read", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Arena_weekKey_slot_key" ON "Arena"("weekKey", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "HostedQuizzes_shareToken_key" ON "HostedQuizzes"("shareToken");

-- CreateIndex
CREATE INDEX "HostedQuizzes_hostId_start_date_idx" ON "HostedQuizzes"("hostId", "start_date");

-- CreateIndex
CREATE INDEX "HostedQuizzes_status_idx" ON "HostedQuizzes"("status");

-- CreateIndex
CREATE INDEX "Quiz_arenaId_idx" ON "Quiz"("arenaId");

-- CreateIndex
CREATE INDEX "Quiz_userId_createdAt_idx" ON "Quiz"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Quiz_difficulty_createdAt_idx" ON "Quiz"("difficulty", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SavedQuiz_userId_quizId_key" ON "SavedQuiz"("userId", "quizId");

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: sessions created before this migration are finished games
UPDATE "HostedQuizzes" SET "status" = 'ended', "endedAt" = "start_date";

-- Backfill: snapshot quiz totals for existing sessions
UPDATE "HostedQuizzes" h
SET "totalPoints" = t.points, "totalQuestions" = t.questions
FROM (
  SELECT "quizId", COALESCE(SUM("points"), 0)::INTEGER AS points, COUNT(*)::INTEGER AS questions
  FROM "Question" GROUP BY "quizId"
) t
WHERE t."quizId" = h."quizId";
