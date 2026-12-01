import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { useGetAllArenas } from "../../queries/reactQueries";
import useListParams from "../../hooks/useListParams";
import Pagination from "../../components/list/Pagination";
import ArenaCard, { ArenaCardPlaceholder } from "../../components/ArenaCard";

const PAGE_SIZE = 9;

// /home/arenas — every weekly arena, newest first ("View All" on home)
export default function ArenasPage() {
  const { page, setPage } = useListParams({ sorts: ["newest"] as const });
  const { data, isLoading, error, isPlaceholderData, refetch } =
    useGetAllArenas(page, PAGE_SIZE);
  const topRef = useRef<HTMLDivElement>(null);

  const totalPages = data?.meta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  const lastPage = useRef(page);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [page]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="text-text-body py-3" ref={topRef}>
        {/* header (same style as the other section pages) */}
        <div className="py-5">
          <div className="mb-16 relative">
            <div className="absolute -left-8 top-0 w-1 h-28 bg-pink"></div>
            <h2 className="font-logo-secondary font-bold text-5xl text-primary mb-4 tracking-tight">
              Featured Arenas
            </h2>
            <p className="max-w-md leading-relaxed ">
              Fresh themed arenas arrive every Monday, each with an easy, medium
              and hard quiz. Pick one and host it for your players.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[...Array(6)].map((_, i) => (
              <ArenaCardPlaceholder key={i} />
            ))}
          </div>
        ) : error && !data ? (
          <div className="text-center py-16">
            <p className="text-xl text-primary font-bold mb-6">
              Couldn't load the arenas
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:opacity-90 transition-opacity"
            >
              Try again
            </button>
          </div>
        ) : !data || data.data.length === 0 ? (
          <p className="text-center text-2xl text-primary font-logo-secondary font-bold py-16">
            The first arenas are being prepared. Check back soon!
          </p>
        ) : (
          <>
            <div
              aria-busy={isPlaceholderData}
              className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 transition-opacity ${
                isPlaceholderData ? "opacity-60 pointer-events-none" : ""
              }`}
            >
              {data.data.map((arena, index) => (
                <ArenaCard
                  key={arena.id}
                  arena={arena}
                  variant={index % 2 === 1 ? "light" : "pink"}
                />
              ))}
            </div>
            <Pagination
              meta={data.meta}
              onPageChange={setPage}
              itemLabel="arenas"
              className="mt-10 rounded-xl"
            />
          </>
        )}
      </div>
    </motion.div>
  );
}
