import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { toast } from "sonner";

import { useAccount } from "@/components/AccountProvider";
import { AuthPage, Field, inputClass, SubmitButton, useBusy } from "@/components/forms";
import { InterestPicker } from "@/components/InterestPicker";
import { api } from "@/lib/api";
import { ORG_TYPE_LABEL, type AccountType, type OrgType } from "@/lib/auth";
import {
  isUnder14,
  formatBgDateInput,
  parseBgDate,
  validateDisplayName,
  validateEmail,
  validateOrgName,
  validateUsername,
} from "@/lib/validators";

export const Route = createFileRoute("/create-profile")({
  head: () => ({
    meta: [{ title: "Твоят профил — NO FUTURE?" }, { name: "robots", content: "noindex" }],
  }),
  component: CreateProfile,
});

type Errors = Partial<
  Record<
    "username" | "displayName" | "birth" | "guardianEmail" | "orgName" | "orgType",
    string | null
  >
>;

function CreateProfile() {
  const { side, createProfile } = useAccount();
  const { busy, run } = useBusy();
  const [type, setType] = useState<AccountType>(side ?? "student");
  const [birth, setBirth] = useState("");
  const [terms, setTerms] = useState(false);
  const [interests, setInterests] = useState<number[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const birthDate = parseBgDate(birth);
  const under14 = birthDate != null && isUnder14(birthDate, new Date());

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const username = String(d.get("username") ?? "").trim();
    const orgName = String(d.get("orgName") ?? "");
    // Organizations have no person's name: their display name is the org name.
    const displayName = type === "organizer" ? orgName : String(d.get("displayName") ?? "");
    const orgType = (String(d.get("orgType") ?? "") || null) as OrgType | null;
    const askParent = type === "student" && under14;
    const guardianEmail = String(d.get("guardianEmail") ?? "").trim();
    const next: Errors = {
      username: validateUsername(username),
      displayName: type === "student" ? validateDisplayName(displayName) : null,
      birth: type === "student" && !birthDate ? "Въведи дата като 01.05.2008 или 1.5.2008." : null,
      guardianEmail: askParent ? validateEmail(guardianEmail) : null,
      orgName: type === "organizer" ? validateOrgName(orgName) : null,
      orgType: type === "organizer" && !orgType ? "Избери вид." : null,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    await run(async () => {
      await createProfile({
        type,
        username,
        displayName,
        birthDate: type === "student" ? birthDate! : undefined,
        interests: type === "student" ? interests : undefined,
        orgName: type === "organizer" ? orgName : undefined,
        orgType: type === "organizer" ? orgType! : undefined,
      });
      // The profile exists now; asking the parent can fail on its own and be retried
      // from Settings, so it never undoes the sign-up.
      if (askParent) {
        try {
          await api.consent.request(guardianEmail);
          toast.success("Изпратихме писмо на родителя ти.");
        } catch (err) {
          toast.error(
            `${err instanceof Error ? err.message : "Писмото не се изпрати."} Можеш да опиташ пак от Настройки.`,
          );
        }
      }
    });
  }

  return (
    <AuthPage title="ТВОЯТ ПРОФИЛ">
      <div className="mb-4 flex gap-2" role="radiogroup" aria-label="Тип акаунт">
        {(["student", "organizer"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            onClick={() => setType(t)}
            className={`border-[3px] border-ink px-3 py-1 font-heavy text-lg transition-colors ${type === t ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}
          >
            {t === "student" ? "Ученик / студент" : "Организатор"}
          </button>
        ))}
      </div>
      <form noValidate className="space-y-4" onSubmit={(e) => void submit(e)}>
        <Field
          label="Потребителско име"
          name="username"
          autoComplete="username"
          placeholder="напр. ivan_99"
          error={errors.username}
        />
        {type === "student" ? (
          <>
            <Field label="Име" name="displayName" autoComplete="name" error={errors.displayName} />
            <Field
              label="Дата на раждане (ДД.ММ.ГГГГ)"
              name="birth"
              // "decimal" keeps a dot key on phones, for "1.5.2008"; the dots also go in by themselves.
              inputMode="decimal"
              autoComplete="bday"
              placeholder="01.05.2008"
              maxLength={10}
              value={birth}
              onChange={(e) =>
                setBirth(formatBgDateInput(e.target.value, e.target.value.length > birth.length))
              }
              error={errors.birth}
            />
            {under14 && (
              <div className="zine animate-in fade-in space-y-3 bg-accent p-3 text-accent-foreground">
                <p className="text-sm">
                  Под 14 г. си, затова по закон профилът ти е скрит, докато родител не даде
                  съгласие. Ще му пратим писмо с линк.
                </p>
                <Field
                  label="Имейл на родител"
                  name="guardianEmail"
                  type="email"
                  autoComplete="off"
                  placeholder="mama@example.com"
                  error={errors.guardianEmail}
                />
              </div>
            )}
            <InterestPicker value={interests} onChange={setInterests} />
          </>
        ) : (
          <>
            <Field
              label="Име на организацията"
              name="orgName"
              autoComplete="organization"
              error={errors.orgName}
            />
            <label className="block text-sm font-bold">
              Вид организация
              <select name="orgType" defaultValue="" className={inputClass}>
                <option value="" disabled>
                  избери…
                </option>
                {(Object.keys(ORG_TYPE_LABEL) as OrgType[]).map((t) => (
                  <option key={t} value={t}>
                    {ORG_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
              {errors.orgType && (
                <span className="mt-1 block text-sm font-normal text-destructive">
                  {errors.orgType}
                </span>
              )}
            </label>
            <p className="text-sm text-muted-foreground">
              Организаторите публикуват, след като ги проверим.
            </p>
          </>
        )}
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            className="mt-1 h-5 w-5 accent-[var(--primary)]"
          />
          <span>
            Приемам{" "}
            <a href="/terms" target="_blank" rel="noopener" className="underline">
              Условията за ползване
            </a>{" "}
            и{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="underline">
              Политиката за личните данни
            </a>
          </span>
        </label>
        <div className={terms ? "" : "pointer-events-none opacity-50"} aria-disabled={!terms}>
          <SubmitButton busy={busy || !terms}>СЪЗДАЙ ПРОФИЛ</SubmitButton>
        </div>
      </form>
    </AuthPage>
  );
}
