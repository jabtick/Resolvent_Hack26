import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Field, useBusy } from "@/components/forms";
import { api } from "@/lib/api";
import { validateEmail } from "@/lib/validators";

/**
 * For a student under 14 without consent: send (or send again) the email that lets a parent
 * agree. The parent's email is server-only, so after a reload we can't show where it went.
 */
export function ConsentRequest() {
  const { busy, run } = useBusy();
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("guardianEmail") ?? "").trim();
    const problem = validateEmail(email);
    setError(problem);
    if (problem) return;
    await run(async () => {
      await api.consent.request(email);
      setSentTo(email);
      toast.success("Писмото до родителя е изпратено.");
    });
  }

  return (
    <form noValidate className="space-y-3" onSubmit={(e) => void submit(e)}>
      {sentTo && (
        <p className="text-sm">
          Изпратихме писмо до <b>{sentTo}</b>. Профилът ти ще се отключи, когато родителят натисне
          линка в него.
        </p>
      )}
      <Field
        label="Имейл на родител"
        name="guardianEmail"
        type="email"
        autoComplete="off"
        placeholder="mama@example.com"
        error={error}
      />
      <button
        type="submit"
        disabled={busy}
        className="zine jitter bg-secondary px-4 py-2 font-heavy text-lg text-secondary-foreground disabled:opacity-50"
      >
        {busy ? "ИЗПРАЩАМ…" : sentTo ? "ИЗПРАТИ ПАК" : "ПОИСКАЙ СЪГЛАСИЕ"}
      </button>
    </form>
  );
}
