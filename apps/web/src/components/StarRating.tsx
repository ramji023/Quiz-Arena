import { useState } from "react";
import { StarIcon } from "lucide-react";
import { useRateQuiz } from "../queries/reactQueries";
import useErrorStore from "../stores/errorStore";
import useSuccessStore from "../stores/SuccessStore";

// average rating + (for non-owners) a 1..5 star picker
export default function StarRating({
  quizId,
  ratingAvg,
  ratingCount,
  myRating,
  canRate,
}: {
  quizId: string;
  ratingAvg: number;
  ratingCount: number;
  myRating: number | null;
  canRate: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const rate = useRateQuiz(quizId);
  const setError = useErrorStore((s) => s.setError);
  const setMessage = useSuccessStore((s) => s.setMessage);
  const shown = hover ?? myRating ?? 0;

  function submit(value: number) {
    if (rate.isPending || value === myRating) return;
    rate.mutate(value, {
      onSuccess: () => setMessage("Thanks for rating this quiz!"),
      onError: () =>
        setError("notification", "Server Error", "Couldn't save your rating"),
    });
  }

  return (
    <div>
      <p className="text-xs text-[#504448] uppercase tracking-wider font-bold">
        Rating
      </p>
      <div className="flex items-center gap-4 flex-wrap">
        <span className="flex items-center gap-1 text-primary font-semibold">
          <StarIcon className="w-4 h-4 fill-yellow-500 stroke-yellow-500" />
          {ratingCount > 0 ? (
            <>
              {ratingAvg.toFixed(1)}
              <span className="text-[#504448] font-normal text-sm">
                ({ratingCount} rating{ratingCount === 1 ? "" : "s"})
              </span>
            </>
          ) : (
            <span className="text-[#504448] font-normal text-sm">
              No ratings yet
            </span>
          )}
        </span>

        {canRate && (
          <div
            className="flex items-center gap-1"
            role="radiogroup"
            aria-label="Your rating"
            onMouseLeave={() => setHover(null)}
          >
            <span className="text-xs text-[#504448] mr-1">
              {myRating ? "Your rating:" : "Rate it:"}
            </span>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={myRating === value}
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                disabled={rate.isPending}
                onMouseEnter={() => setHover(value)}
                onFocus={() => setHover(value)}
                onBlur={() => setHover(null)}
                onClick={() => submit(value)}
                className="transition-transform hover:scale-110 active:scale-95 disabled:opacity-60"
              >
                <StarIcon
                  className={`w-5 h-5 ${
                    value <= shown
                      ? "fill-yellow-500 stroke-yellow-500"
                      : "stroke-[#504448]/40"
                  }`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
