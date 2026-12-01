import { prisma } from "@repo/database";
import type { QuizData } from "../types";

// a session left "live" longer than this is considered abandoned
export const STALE_SESSION_HOURS = 6;

/*
 * load the quiz to host from the database (not from the client),
 * so the questions/answers/points are exactly what the creator saved
 */
export async function loadQuizForHosting(
  quizId: string,
): Promise<QuizData | null> {
  if (!quizId) return null;
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: {
      id: true,
      title: true,
      // same (insertion) order as the quiz detail page shows
      questions: {
        select: {
          question: true,
          points: true,
          options: { select: { text: true, isCorrect: true } },
        },
      },
    },
  });
  return quiz;
}

type hostQuizData = {
  quiz_id: string;
  hostId: string;
  totalPoints: number;
  totalQuestions: number;
};
// create entry in HostedQuizzes table (status "live" + snapshot of the quiz totals)
export async function createHostedQuizEntry(hostQuizData: hostQuizData) {
  try {
    return await prisma.hostedQuizzes.create({
      data: {
        quizId: hostQuizData.quiz_id,
        hostId: hostQuizData.hostId,
        status: "live",
        totalPoints: hostQuizData.totalPoints,
        totalQuestions: hostQuizData.totalQuestions,
      },
    });
  } catch (error) {
    console.log(error);
  }
}

export type FinalPlayer = {
  playerId: string;
  name: string;
  score: number;
  correctAnswers: number;
  answeredCount: number;
};

/*
 * game over (completed, or host left for good):
 * save every player's result, mark the session ended and notify people.
 * Safe to call more than once for the same session.
 */
export async function finishSession({
  hostedQuizId,
  players,
  completed,
}: {
  hostedQuizId: string;
  players: FinalPlayer[];
  completed: boolean; // false = ended early (host left)
}) {
  try {
    const session = await prisma.$transaction(async (tx) => {
      // upsert so a retry/duplicate call never fails on the unique key
      for (const p of players) {
        await tx.quizPlayer.upsert({
          where: {
            host_quiz_id_playerId: {
              host_quiz_id: hostedQuizId,
              playerId: p.playerId,
            },
          },
          update: {
            score: p.score,
            correctAnswers: p.correctAnswers,
            answeredCount: p.answeredCount,
          },
          create: {
            host_quiz_id: hostedQuizId,
            playerId: p.playerId,
            fullName: p.name,
            score: p.score,
            correctAnswers: p.correctAnswers,
            answeredCount: p.answeredCount,
          },
        });
      }
      return tx.hostedQuizzes.update({
        where: { id: hostedQuizId },
        data: { status: "ended", endedAt: new Date() },
        select: {
          id: true,
          hostId: true,
          quiz_id: { select: { title: true, userId: true } },
        },
      });
    });

    await notifySessionEnded({ ...session, players, completed });
  } catch (err) {
    console.error("failed to save session results:", err);
  }
}

// notifications: results for the host, and "your quiz was played" for its creator
async function notifySessionEnded({
  id,
  hostId,
  quiz_id,
  players,
  completed,
}: {
  id: string;
  hostId: string;
  quiz_id: { title: string; userId: string };
  players: FinalPlayer[];
  completed: boolean;
}) {
  if (players.length === 0) return; // nobody played, nothing to report
  const count = `${players.length} player${players.length === 1 ? "" : "s"}`;
  const notifications: {
    userId: string;
    type: "SESSION_RESULTS" | "QUIZ_HOSTED";
    title: string;
    body: string;
    link: string;
  }[] = [
    {
      userId: hostId,
      type: "SESSION_RESULTS",
      title: completed ? "Your session results are ready" : "Session ended early",
      body: `"${quiz_id.title}" — ${count}. See who topped the leaderboard.`,
      link: `/home/hostQuiz/${id}`,
    },
  ];
  if (quiz_id.userId !== hostId) {
    notifications.push({
      userId: quiz_id.userId,
      type: "QUIZ_HOSTED",
      title: "Someone hosted your quiz",
      body: `"${quiz_id.title}" was just played by ${count}.`,
      link: `/home/your-quizzes`,
    });
  }
  try {
    await prisma.notification.createMany({ data: notifications });
  } catch (err) {
    console.error("failed to create notifications:", err);
  }
}

/*
 * games live in memory, so after a restart no "live" session can continue.
 * olderThanHours = 0 -> end all of them (used on boot)
 */
export async function endStaleSessions(olderThanHours: number) {
  try {
    const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
    const result = await prisma.hostedQuizzes.updateMany({
      where: { status: "live", start_date: { lte: cutoff } },
      data: { status: "ended", endedAt: new Date() },
    });
    if (result.count > 0) {
      console.log(`marked ${result.count} abandoned session(s) as ended`);
    }
  } catch (err) {
    console.error("failed to end stale sessions:", err);
  }
}
