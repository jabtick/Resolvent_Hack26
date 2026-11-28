// Parental consent for students under 14, through the Edge Function `parental-consent`
// (the consent columns are server-only). See supabase/functions/parental-consent.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { AppError, mapError } from "./errors";
import { validateEmail } from "./validators";

type Db = SupabaseClient<Database>;

export type ConsentChild = { displayName: string; username: string; granted: boolean };

const FN = "parental-consent";

/** The function's error codes, in words for the screen. */
const MESSAGES: Record<string, string> = {
  invalid_email: "Провери имейла на родителя.",
  own_email: "Това е твоят имейл. Трябва имейлът на родител.",
  not_needed: "Съгласие трябва само под 14 години.",
  no_student_profile: "Само ученически профили искат съгласие.",
  invalid_token: "Линкът е невалиден или вече е използван.",
  email_not_configured: "Изпращането на писма към родители още не е включено.",
  email_failed: "Писмото не се изпрати. Опитай пак след малко.",
  rate_limited: "Твърде много опити. Опитай по-късно.",
  unauthorized: "Влез отново и опитай пак.",
};

async function call<T>(db: Db, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.functions.invoke(FN, { body });
  if (!error) return data as T;
  // FunctionsHttpError keeps the response; its JSON says which error it was.
  const res = (error as { context?: Response }).context;
  let code = "";
  try {
    code = ((await res?.clone().json()) as { error?: string } | undefined)?.error ?? "";
  } catch {
    /* not JSON */
  }
  const message = MESSAGES[code];
  if (message) throw new AppError(message);
  throw mapError(Object.assign(error, { status: res?.status }));
}

export function createConsentApi(db: Db) {
  return {
    /** The student asks a parent: the parent gets an email with a link. */
    request: async (guardianEmail: string) => {
      const problem = validateEmail(guardianEmail);
      if (problem) throw new AppError("Провери имейла на родителя.");
      return call<{ sent?: boolean; alreadyGranted?: boolean }>(db, {
        action: "request",
        guardianEmail: guardianEmail.trim(),
      });
    },
    /** Whose consent a link asks for (the parent's page). */
    preview: (token: string) => call<ConsentChild>(db, { action: "preview", token }),
    grant: (token: string) => call<ConsentChild>(db, { action: "grant", token }),
    decline: (token: string) => call<ConsentChild>(db, { action: "decline", token }),
  };
}

export type ConsentApi = ReturnType<typeof createConsentApi>;
