import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Award, Bell, Megaphone } from "lucide-react";
import { useState } from "react";

import { useAccount } from "@/components/AccountProvider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { safeLink, timeAgo } from "@/lib/notifications";

/** The bell next to the calendar: unread count, the latest notifications. Signed-in only. */
export function NotificationBell() {
  const { status } = useAccount();
  const signedIn = status === "signedIn";
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: ["notifications", status],
    queryFn: api.notifications.list,
    enabled: signedIn,
    refetchInterval: 60_000,
  });
  if (!signedIn) return null;

  const items = list.data ?? [];
  const unread = items.filter((n) => !n.read).length;

  async function onOpenChange(v: boolean) {
    setOpen(v);
    // Opening the list counts as reading it.
    if (v && unread > 0) {
      try {
        await api.notifications.markAllRead();
      } finally {
        void cache.invalidateQueries({ queryKey: ["notifications"] });
      }
    }
  }

  return (
    <Popover open={open} onOpenChange={(v) => void onOpenChange(v)}>
      <PopoverTrigger
        aria-label={unread ? `Известия, ${unread} нови` : "Известия"}
        title="Известия"
        className="zine jitter relative grid h-11 w-11 place-items-center bg-secondary text-secondary-foreground"
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-ink bg-primary px-1 font-heavy text-xs text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)] border-[3px] border-ink bg-card p-0"
      >
        <p className="border-b-[3px] border-ink px-4 py-2 font-heavy text-2xl">ИЗВЕСТИЯ</p>
        {list.isPending ? (
          <div className="h-24 animate-pulse bg-muted" aria-busy="true" />
        ) : !items.length ? (
          <p className="p-4 text-sm">
            Още нищо. Тук ще видиш новите си значки и обявите на организаторите, които следваш.
          </p>
        ) : (
          <ul className="max-h-96 divide-y-2 divide-ink/30 overflow-y-auto">
            {items.map((n) => {
              const to = safeLink(n.link);
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    disabled={!to}
                    onClick={() => {
                      setOpen(false);
                      if (to) void navigate({ to });
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent ${n.read ? "" : "bg-accent/40"}`}
                  >
                    {n.kind === "badge" ? (
                      <Award className="mt-0.5 size-5 shrink-0 text-primary" />
                    ) : (
                      <Megaphone className="mt-0.5 size-5 shrink-0 text-primary" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.read ? "" : "font-bold"}`}>
                        {n.title}
                      </span>
                      <span className="text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
