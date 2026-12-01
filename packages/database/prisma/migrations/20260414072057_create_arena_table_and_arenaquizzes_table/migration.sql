-- AlterTable
ALTER TABLE "HostedQuizzes" ADD COLUMN     "arenaQuizId" TEXT;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "arenaQuizId" TEXT;

-- CreateTable
CREATE TABLE "Arena" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "thumbnail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Arena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArenaQuiz" (
    "id" TEXT NOT NULL,
    "difficulty" "Difficulty" NOT NULL DEFAULT 'easy',
    "arenaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArenaQuiz_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_arenaQuizId_fkey" FOREIGN KEY ("arenaQuizId") REFERENCES "ArenaQuiz"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HostedQuizzes" ADD CONSTRAINT "HostedQuizzes_arenaQuizId_fkey" FOREIGN KEY ("arenaQuizId") REFERENCES "ArenaQuiz"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArenaQuiz" ADD CONSTRAINT "ArenaQuiz_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE CASCADE ON UPDATE CASCADE;
