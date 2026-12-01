import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useHostQuiz } from "../queries/reactQueries";
import { useQuizStore } from "../stores/quizStore";
import useErrorStore from "../stores/errorStore";

/*
 * start the normal host flow for a quiz id:
 * load full quiz -> store it -> theme selection (/home/themes)
 * used by Host Session, Quick Game, Re-Play, Quick Play
 */
export default function useStartHosting() {
  const navigate = useNavigate();
  const loadQuiz = useHostQuiz();
  const setQuiz = useQuizStore((s) => s.setQuiz);
  const setError = useErrorStore((s) => s.setError);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function startHosting(quizId: string) {
    if (pendingId) return;
    setPendingId(quizId);
    try {
      const quiz = await loadQuiz(quizId);
      if (!quiz.questions?.length) {
        setError(
          "notification",
          "Quiz Error",
          "This quiz has no questions yet. Add some before hosting.",
        );
        return;
      }
      setQuiz(quiz);
      navigate("/home/themes");
    } catch {
      setError("notification", "Server Error", "Couldn't load this quiz");
    } finally {
      setPendingId(null);
    }
  }

  return { startHosting, pendingId };
}
