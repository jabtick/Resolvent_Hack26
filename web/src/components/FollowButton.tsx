import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bell, BellOff } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useAccount } from "@/components/AccountProvider";
import { api } from "@/lib/api";

/** Follow an organizer to get a notification when they publish. */
export function FollowButton({ organizerId }: { organizerId: string }) {
  const { status } = useAccount();
  const signedIn = status === "signedIn";
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const following = useQuery({
    queryKey: ["following", organizerId, status],
    queryFn: () => api.notifications.isFollowing(organizerId),
    enabled: signedIn,
  });
  const count = useQuery({
    queryKey: ["followers", organizerId],
    queryFn: () => api.notifications.followerCount(organizerId),
  });
  const on = following.data === true;

  async function toggle() {
    if (!signedIn) return void navigate({ to: "/join" });
    setBusy(true);
    try {
      await api.notifications.setFollowing(organizerId, !on);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["following", organizerId] }),
        cache.invalidateQueries({ queryKey: ["followers", organizerId] }),
      ]);
      toast.success(on ? "Вече не следваш." : "Следваш! Ще ти кажем, когато публикуват.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Нещо се обърка.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={on}
      className={`jitter flex items-center gap-2 border-[3px] border-ink px-3 py-1 font-heavy text-lg disabled:opacity-50 ${on ? "bg-card" : "zine-pink bg-ink text-paper"}`}
    >
      {on ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
      {on ? "СЛЕДВАШ" : "СЛЕДВАЙ"}
      {count.data ? <span className="font-mono text-sm">· {count.data}</span> : null}
    </button>
  );
}
