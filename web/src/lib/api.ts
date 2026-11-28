// One place where the site's data APIs are built on the shared Supabase client.
import { supabase } from "@/integrations/supabase/client";

import { createAchievementsApi } from "./achievements";
import { createAdminApi } from "./admin";
import { createAuthApi } from "./auth";
import { createConsentApi } from "./consent";
import { createNotificationsApi } from "./notifications";
import { createOppsApi } from "./opps";
import { createProfilesApi } from "./profiles";
import { createResultsApi } from "./results";

export const api = {
  auth: createAuthApi(supabase),
  profiles: createProfilesApi(supabase),
  opps: createOppsApi(supabase),
  achievements: createAchievementsApi(supabase),
  consent: createConsentApi(supabase),
  admin: createAdminApi(supabase),
  results: createResultsApi(supabase),
  notifications: createNotificationsApi(supabase),
};
