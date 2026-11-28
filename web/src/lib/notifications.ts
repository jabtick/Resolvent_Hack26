// The bell: your notifications (new badge, a followed organizer published something) and
// following organizers. Notifications are written only by the database (triggers); the site
// reads them and marks them read.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { AppError, mapError } from "./errors";

type Db = SupabaseClient<Database>;

export type Notification = {
  id: number;
  kind: Database["public"]["Enums"]["notification_kind"];
  title: string;
  link: string | null;
  read: boolean;
  createdAt: string;
};

/** "преди 5 мин", "преди 3 ч", "вчера", "12 ное" */
export function timeAgo(iso: string, now = new Date()): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "сега";
  if (s < 3600) return `преди ${Math.floor(s / 60)} мин`;
  if (s < 86400) return `преди ${Math.floor(s / 3600)} ч`;
  if (s < 2 * 86400) return "вчера";
  return new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "short" });
}

/** Only site paths are followed (never an outside URL from the database). */
export function safeLink(link: string | null): string | null {
  return link && link.startsWith("/") && !link.startsWith("//") ? link : null;
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw mapError(e);
  }
}

export function createNotificationsApi(db: Db) {
  async function uid(): Promise<string> {
    const { data } = await db.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new AppError("Влез в профила си.");
    return id;
  }

  return {
    /** My latest 30, newest first. */
    list: () =>
      guard(async (): Promise<Notification[]> => {
        const { data, error } = await db
          .from("notifications")
          .select("id, kind, title, link, read_at, created_at")
          .order("created_at", { ascending: false })
          .limit(30);
        if (error) throw error;
        return (data ?? []).map((r) => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          link: r.link,
          read: r.read_at != null,
          createdAt: r.created_at,
        }));
      }),

    markAllRead: () =>
      guard(async () => {
        const { error } = await db
          .from("notifications")
          .update({ read_at: new Date().toISOString() })
          .is("read_at", null);
        if (error) throw error;
      }),

    isFollowing: (organizerId: string) =>
      guard(async (): Promise<boolean> => {
        const { data: s } = await db.auth.getSession();
        const me = s.session?.user.id;
        if (!me) return false;
        const { data, error } = await db
          .from("follows")
          .select("organizer_id")
          .eq("follower_id", me)
          .eq("organizer_id", organizerId)
          .maybeSingle();
        if (error) throw error;
        return data != null;
      }),

    setFollowing: (organizerId: string, follow: boolean) =>
      guard(async () => {
        const me = await uid();
        if (follow) {
          const { error } = await db
            .from("follows")
            .upsert(
              { follower_id: me, organizer_id: organizerId },
              { onConflict: "follower_id,organizer_id", ignoreDuplicates: true },
            );
          if (error) throw error;
        } else {
          const { error } = await db
            .from("follows")
            .delete()
            .eq("follower_id", me)
            .eq("organizer_id", organizerId);
          if (error) throw error;
        }
      }),

    followerCount: (organizerId: string) =>
      guard(async (): Promise<number> => {
        const { data, error } = await db.rpc("follower_count", { p_organizer: organizerId });
        if (error) throw error;
        return Number(data ?? 0);
      }),
  };
}
