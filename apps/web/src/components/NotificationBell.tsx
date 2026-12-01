import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Crown, Swords, Trophy, Users, Bookmark } from "lucide-react";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
  type AppNotification,
} from "../queries/reactQueries";
import { timeAgo } from "../utils/format";

const ICON: Record<AppNotification["type"], typeof Bell> = {
  ARENA_DROP: Swords,
  LEAGUE_CHANGE: Crown,
  SESSION_RESULTS: Trophy,
  QUIZ_HOSTED: Users,
  QUIZ_SAVED: Bookmark,
};

// navbar bell: unread dot + dropdown list
export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: unread = 0 } = useUnreadCount();
  const list = useNotifications(open);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function openItem(n: AppNotification) {
    if (!n.read) markRead.mutate(n.id);
    setOpen(false);
    if (n.link) navigate(n.link);
  }

  const items = list.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className="text-primary/70 hover:text-pink transition-colors duration-300 relative"
      >
        <span>
          <Bell className="w-6 h-6" />
        </span>
        {unread > 0 && (
          <span className="absolute top-0 right-0 w-2 h-2 bg-pink rounded-full border-2 border-white"></span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full mt-3 w-96 bg-white rounded-xl shadow-xl border border-[#d3c2c8]/20 z-50 overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#d3c2c8]/30">
            <h4 className="font-bold text-primary">
              Notifications
              {unread > 0 && (
                <span className="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-pink text-white">
                  {unread}
                </span>
              )}
            </h4>
            <button
              type="button"
              disabled={unread === 0 || markAll.isPending}
              onClick={() => markAll.mutate()}
              className="flex items-center gap-1 text-xs font-bold text-primary hover:text-pink transition-colors disabled:opacity-40 disabled:hover:text-primary"
            >
              <CheckCheck className="w-4 h-4" /> Mark all as read
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {list.isLoading ? (
              <p className="px-5 py-6 text-sm text-[#504448]">Loading...</p>
            ) : list.isError ? (
              <p className="px-5 py-6 text-sm text-[#504448]">
                Couldn't load notifications.
              </p>
            ) : items.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Bell className="w-8 h-8 mx-auto mb-3 text-primary/30" />
                <p className="text-sm font-semibold text-primary">You're all caught up</p>
                <p className="text-xs text-[#504448] mt-1">
                  Session results, new arenas and league changes show up here.
                </p>
              </div>
            ) : (
              <ul>
                {items.map((n) => {
                  const Icon = ICON[n.type] ?? Bell;
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => openItem(n)}
                        className={`w-full text-left flex gap-3 px-5 py-4 transition-colors hover:bg-[#f6f4eb] ${
                          n.read ? "" : "bg-[#ffd9e4]/25"
                        }`}
                      >
                        <span className="w-9 h-9 shrink-0 rounded-full bg-[#e7e3ce] flex items-center justify-center text-primary">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-start justify-between gap-2">
                            <span className={`text-sm text-primary ${n.read ? "font-semibold" : "font-bold"}`}>
                              {n.title}
                            </span>
                            {!n.read && (
                              <span className="mt-1.5 w-2 h-2 shrink-0 rounded-full bg-pink" aria-label="unread" />
                            )}
                          </span>
                          <span className="block text-xs text-[#504448] mt-0.5 line-clamp-2">
                            {n.body}
                          </span>
                          <span className="block text-[10px] text-[#504448]/60 mt-1 uppercase tracking-wider">
                            {timeAgo(n.createdAt)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {list.hasNextPage && (
            <button
              type="button"
              disabled={list.isFetchingNextPage}
              onClick={() => list.fetchNextPage()}
              className="w-full py-3 text-xs font-bold text-primary border-t border-[#d3c2c8]/30 hover:bg-[#f6f4eb] transition-colors disabled:opacity-60"
            >
              {list.isFetchingNextPage ? "Loading..." : "Load more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
