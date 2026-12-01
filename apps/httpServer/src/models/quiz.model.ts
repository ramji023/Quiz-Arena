import { prisma } from "@repo/database"; // import prisma client instance from @repo/database package
import { decorateQuizCards, quizCardSelect } from "./library.model";
import { QuizFormState } from "../validations/quizForm.validation"; // import QuizFormState zod schema type from quiz form validation file

// define type of QuizFormType by extending QuizFormState with userId field
type QuizFormType = QuizFormState & {
  userId: string;
};

//create quiz in quiz table
export async function createNewQuiz(quiz: QuizFormType) {
  try {
    return await prisma.quiz.create({
      data: {
        title: quiz.title,
        description: quiz.description,
        difficulty: quiz.difficulty,
        userId: quiz.userId,
        questions: {
          create: quiz.quiz.map((q) => ({
            question: q.question,
            points: q.points,
            options: {
              create: q.options.map((opt) => ({
                text: opt.text,
                isCorrect: opt.isCorrect,
              })),
            },
          })),
        },
      },
      include: {
        questions: {
          include: {
            options: true,
          },
        },
      },
    });
  } catch (err) {
    console.error("Error creating quiz:", err);
    throw err;
  }
}
//find quiz by quizId
export async function findQuizById(quizId: string) {
  try {
    return await prisma.quiz.findUnique({
      where: { id: quizId },
      select: {
        id: true,
        title: true,
        description: true,
        thumbnails: true,
        difficulty: true,
        userId: true,
        ratingAvg: true,
        ratingCount: true,
        createdBy: {
          select: {
            username: true,
          },
        },
        questions: {
          select: {
            question: true,
            points: true,
            options: {
              select: {
                text: true,
                isCorrect: true,
              },
            },
          },
        },
        hostedQuizzes: {
          select: {
            _count: {
              select: {
                players: true,
              },
            },
          },
        },
      },
    });
  } catch (err) {
    console.log(err);
    throw err;
  }
}

//get all quizzes from quiz table
export async function getAllQuizs() {
  try {
    return await prisma.quiz.findMany({
      select: {
        id: true,
        title: true,
        thumbnails: true,
        difficulty: true,
        _count: {
          select: {
            questions: true,
          },
        },
        hostedQuizzes: {
          select: {
            _count: {
              select: {
                players: true,
              },
            },
          },
        },
      },
    });
  } catch (err) {
    console.error("Error creating quiz:", err);
    throw err;
  }
}

// get all hosted quizzes from hosted quiz table
export async function allHostedQuizzes(id: string) {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return await prisma.hostedQuizzes.findMany({
      where: {
        hostId: id,
        // start_date: {
        //   gte: sevenDaysAgo,
        // },
      },
      select: {
        id: true,
        start_date: true,
        quiz_id: {
          select: {
            id: true,
            title: true,
            thumbnails: true,
            difficulty: true,
            _count: {
              select: {
                questions: true,
              },
            },
          },
        },
        _count: {
          select: {
            players: true,
          },
        },
      },
      orderBy: {
        start_date: "desc",
      },
    });
  } catch (error) {
    console.log(error);
  }
}

// get all the saved Quizzes (card shape, newest bookmark first)
export async function allSavedQuizzes(userId: string) {
  const saved = await prisma.savedQuiz.findMany({
    where: { userId: userId },
    orderBy: { id: "desc" },
    select: { quiz: { select: quizCardSelect } },
  });
  return decorateQuizCards(
    saved.map((s) => s.quiz),
    userId,
  );
}

// get all the quizzes created by you (card shape, newest first)
export async function allYourQuizzes(userId: string) {
  const quizzes = await prisma.quiz.findMany({
    where: { userId: userId },
    orderBy: { createdAt: "desc" },
    select: quizCardSelect,
  });
  return decorateQuizCards(quizzes, userId);
}

//delete quiz from quiz table
export function deleteQuiz() {}
