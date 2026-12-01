-- AlterTable
ALTER TABLE "HostedQuizzes" ADD COLUMN     "answersTracked" BOOLEAN NOT NULL DEFAULT true;


-- sessions that already exist were played before correctAnswers/answeredCount were saved
UPDATE "HostedQuizzes" SET "answersTracked" = false;
