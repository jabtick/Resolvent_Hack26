// POST /functions/v1/parental-consent
// Parental consent for students under 14 (GDPR / Bulgarian law: under 14 needs a parent).
//
// The consent columns of student_details (guardian_email, consent_token_hash,
// consent_granted_at) are server-only, so the whole flow lives here.
//
// Body, one of:
//   { "action": "request", "guardianEmail": "..." }  signed-in student under 14:
//       stores the parent's email and a hash of a fresh token, emails the parent a link
//       to <SITE_URL>/consent?token=<token>. A new request replaces the old link.
//   { "action": "preview", "token": "..." }  anyone with the link: whose consent is asked.
//   { "action": "grant",   "token": "..." }  the parent agrees: consent_granted_at = now().
//   { "action": "decline", "token": "..." }  the parent refuses: the link stops working.
//
// Only the SHA-256 of the token is stored, so a database leak can't be used to consent.
//
// Secrets (supabase secrets set ...):
//   RESEND_API_KEY      email sending (resend.com); without it "request" answers 503.
//   CONSENT_FROM_EMAIL  sender, e.g. "EVOLVE <consent@your-domain>" (domain verified in Resend).
//   SITE_URL            the site's address for the link, e.g. https://<site>.netlify.app
//
// Deploy without JWT verification (the parent has no account; the publishable key is not a
// JWT): supabase functions deploy parental-consent --no-verify-jwt
// "request" checks the caller itself with requireUser().

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { handler, HttpError, json, readJson } from "../_shared/http.ts";
import { adminClient, clientIp, rateLimit, requireUser } from "../_shared/supabase.ts";

type Body = { action?: string; guardianEmail?: string; token?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Whole years between the birth date and today (UTC is close enough for a 14-year limit). */
function ageOn(birth: string, today = new Date()): number {
  const [y, m, d] = birth.split("-").map(Number);
  let age = today.getUTCFullYear() - y;
  const beforeBirthday = today.getUTCMonth() + 1 < m ||
    (today.getUTCMonth() + 1 === m && today.getUTCDate() < d);
  if (beforeBirthday) age--;
  return age;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

async function sendEmail(to: string, childName: string, link: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("CONSENT_FROM_EMAIL");
  if (!key || !from) {
    throw new HttpError(503, "email_not_configured", "Consent emails are not set up yet.");
  }
  const name = escapeHtml(childName);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      subject: `${childName} иска съгласието ви за профил в EVOLVE`,
      html: `<p>Здравейте,</p>
<p><b>${name}</b> си направи профил в EVOLVE — сайт за състезания, стипендии и стажове за ученици. Понеже е под 14 години, профилът е скрит, докато родител не даде съгласие.</p>
<p><a href="${link}">Вижте и отговорете тук</a></p>
<p>Ако не познавате това дете, просто игнорирайте писмото.</p>`,
    }),
  });
  if (!res.ok) {
    console.error("resend", res.status, await res.text());
    throw new HttpError(502, "email_failed", "The email could not be sent.");
  }
}

/** The student row a consent link points to, or 404. */
async function byToken(token: unknown) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) {
    throw new HttpError(404, "invalid_token", "This link is not valid.");
  }
  const { data, error } = await adminClient()
    .from("student_details")
    .select("profile_id, consent_granted_at, profiles(display_name, username)")
    .eq("consent_token_hash", await sha256Hex(token))
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "invalid_token", "This link is not valid.");
  return data as unknown as {
    profile_id: string;
    consent_granted_at: string | null;
    profiles: { display_name: string; username: string } | null;
  };
}

Deno.serve(handler(["POST"], async (req) => {
  const body = await readJson<Body>(req);
  const db = adminClient();

  if (body.action === "request") {
    const user = await requireUser(req);
    await rateLimit(`consent-request:${user.id}`, 5, 3600);

    const guardian = String(body.guardianEmail ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(guardian) || guardian.length > 254) {
      throw new HttpError(400, "invalid_email", "Invalid email.");
    }
    if (guardian === user.email?.toLowerCase()) {
      throw new HttpError(400, "own_email", "The parent's email must be different.");
    }

    const { data: s, error } = await db
      .from("student_details")
      .select("birth_date, consent_granted_at, profiles(display_name)")
      .eq("profile_id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!s) throw new HttpError(404, "no_student_profile", "No student profile.");
    const row = s as unknown as {
      birth_date: string;
      consent_granted_at: string | null;
      profiles: { display_name: string } | null;
    };
    if (row.consent_granted_at) return json({ alreadyGranted: true });
    if (ageOn(row.birth_date) >= 14) {
      throw new HttpError(400, "not_needed", "Consent is only needed under 14.");
    }

    const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/+$/, "");
    if (!site) throw new HttpError(503, "email_not_configured", "SITE_URL is not set.");
    const token = newToken();
    const { error: upd } = await db
      .from("student_details")
      .update({ guardian_email: guardian, consent_token_hash: await sha256Hex(token) })
      .eq("profile_id", user.id);
    if (upd) throw upd;

    await sendEmail(
      guardian,
      row.profiles?.display_name ?? "Вашето дете",
      `${site}/consent?token=${encodeURIComponent(token)}`,
    );
    return json({ sent: true });
  }

  if (body.action === "preview" || body.action === "grant" || body.action === "decline") {
    // Tokens are 256-bit random, but still: no guessing at scale.
    // The IP comes from a header a client can fake, so a per-IP limit alone can be dodged;
    // the overall cap below holds no matter what IP is claimed.
    await rateLimit("consent-link:all", 2000, 3600);
    await rateLimit(`consent-link:${clientIp(req)}`, 30, 3600);
    const row = await byToken(body.token);
    const child = {
      displayName: row.profiles?.display_name ?? "",
      username: row.profiles?.username ?? "",
    };

    if (body.action === "preview") {
      return json({ ...child, granted: row.consent_granted_at != null });
    }

    const patch = body.action === "grant"
      ? { consent_granted_at: new Date().toISOString(), consent_token_hash: null }
      : { consent_token_hash: null, guardian_email: null };
    const { error } = await db
      .from("student_details")
      .update(patch)
      .eq("profile_id", row.profile_id);
    if (error) throw error;
    return json({ ...child, granted: body.action === "grant" });
  }

  throw new HttpError(400, "invalid_action", "Unknown action.");
}));
