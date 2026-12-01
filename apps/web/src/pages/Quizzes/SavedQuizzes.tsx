import { motion } from "motion/react";
import QuizCard from "@repo/ui/components/ui/QuizCard";
import { useGetSavedQuizzes, useToggleSave } from "../../queries/reactQueries";
import { useNavigate } from "react-router-dom";
import useShowLoader from "../../hooks/useShowLoader";
import QuizCardSkeleton from "../LoadingComponents/CardSkeleton";
import ErrorPage from "../ErrorPages/ErrorPage";
import useErrorStore from "../../stores/errorStore";

export default function SavedQuizzes() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const query = useGetSavedQuizzes(); // fetch all saved quizzes
  const { isLoading, data, error } = useShowLoader(query, 500);
  const toggleSave = useToggleSave(); // un-bookmark from this page

  // if query is in loading state
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 py-6">
        {[...Array(8)].map((_, i) => (
          <QuizCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  // if there is something wrong while processing saved quizzes
  if (error) {
    setError(
      "page",
      "Server Error",
      "Something went wrong while processing your Saved Quizzes",
    );
    return <ErrorPage />;
  }
  // handle navigation when user click to button see details
  function navigation(id: string) {
    navigate(`/home/quiz/${id}`);
  }
  if (data) {
    return (
      <>
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        >
          <div className="text-text-body py-3">
            <SubSection />
            {data.length === 0 ? (
              <>
                <div className="items-center justify-center flex text-2xl text-center">
                  You haven't saved any Quiz yet.
                </div>
              </>
            ) : (
              <>
                {/* if there is quiz available  */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {data.map((quiz) => (
                    <QuizCard
                      key={quiz.id}
                      quiz={quiz}
                      navigation={navigation}
                      onToggleSave={(quizId, save) =>
                        toggleSave.mutate({ quizId, save })
                      }
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </motion.div>
      </>
    );
  }
}

function SubSection() {
  return (
    <>
      <div className="py-5">
        <div className="mb-16 relative">
          <div className="absolute -left-8 top-0 w-1 h-24 bg-pink"></div>
          <h2 className="font-logo-secondary font-bold text-5xl text-primary mb-4 tracking-tight">
            Saved Quizzes
          </h2>
          <p className="text-xl text-[#504448] font-light italic max-w-2xl">
            Your saved quizzes, ready to revisit.
          </p>
        </div>
      </div>
    </>
  );
}
