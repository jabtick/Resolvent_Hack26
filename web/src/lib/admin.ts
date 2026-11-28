// Admin tools: verifying organizers. Who is an admin lives in the database
// (private.admins, set by SQL only); every function below is refused there for non-admins,
// so hiding the page in the site is only for convenience, not the protection.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import type { OrgType } from "./auth";
import { mapError } from "./errors";

type Db = SupabaseClient<Database>;
export type VerificationStatus = Database["public"]["Enums"]["verification_status"];

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  pending: "Чака проверка",
  verified: "Проверена",
  rejected: "Отказана",
};

export type OrganizerToReview = {
  profileId: string;
  username: string;
  displayName: string;
  email: string | null;
  orgName: string;
  orgType: OrgType;
  website: string | null;
  status: VerificationStatus;
  verifiedAt: string | null;
  createdAt: string;
};

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw mapError(e);
  }
}

export function createAdminApi(db: Db) {
  return {
    /** True only for admins; false when signed out or on any error. */
    isAdmin: async (): Promise<boolean> => {
      const { data, error } = await db.rpc("is_admin");
      return !error && data === true;
    },

    /** Organizers with this status, newest first. */
    listOrganizers: (status: VerificationStatus) =>
      guard(async (): Promise<OrganizerToReview[]> => {
        const { data, error } = await db.rpc("admin_list_organizers", { p_status: status });
        if (error) throw error;
        return (data ?? []).map((r) => ({
          profileId: r.profile_id,
          username: r.username,
          displayName: r.display_name,
          email: r.email,
          orgName: r.org_name,
          orgType: r.org_type,
          website: r.website,
          status: r.verification_status,
          verifiedAt: r.verified_at,
          createdAt: r.created_at,
        }));
      }),

    setVerification: (profileId: string, status: VerificationStatus) =>
      guard(async () => {
        const { error } = await db.rpc("admin_set_verification", {
          p_profile_id: profileId,
          p_status: status,
        });
        if (error) throw error;
      }),
  };
}
