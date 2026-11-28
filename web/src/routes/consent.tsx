import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { useBusy } from "@/components/forms";
import { Nav } from "@/components/Nav";
import { api } from "@/lib/api";
import type { ConsentChild } from "@/lib/consent";

// The page a parent opens from the consent email: /consent?token=...
export const Route = createFileRoute("/consent")({
  validateSearch: (s: Record<string, unknown>) => ({
    token: typeof s["token"] === "string" ? s["token"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Родителско съгласие — NO FUTURE?" },
      { name: "robots", content: "noindex" },
      // The token is in the URL: don't pass it on to other sites.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ConsentPage,
});

function ConsentPage() {
  const { token } = Route.useSearch();
  const { busy, run } = useBusy();
  const [answer, setAnswer] = useState<ConsentChild | null>(null);
  const child = useQuery({
    queryKey: ["consent", token],
    queryFn: () => api.consent.preview(token),
    enabled: token.length > 0,
    retry: false,
  });

  const name = answer?.displayName ?? child.data?.displayName ?? "";

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <p className="font-hand text-2xl text-primary">за родители</p>
        <h1 className="mb-6 font-heavy text-5xl">
          РОДИТЕЛСКО <span className="ransom">СЪГЛАСИЕ</span>
        </h1>
        <section className="zine space-y-4 bg-card p-5">
          {!token ? (
            <p>Линкът е непълен. Отворете го направо от писмото.</p>
          ) : child.isPending ? (
            <p>Зареждам…</p>
          ) : child.isError && !answer ? (
            <p role="alert">{child.error.message}</p>
          ) : answer ? (
            <p className="text-lg">
              {answer.granted
                ? `Благодарим! Профилът на ${name} вече може да се вижда, ако детето го направи публичен.`
                : `Записахме отказа. Профилът на ${name} остава скрит.`}
            </p>
          ) : child.data?.granted ? (
            <p className="text-lg">Съгласието за {name} вече е дадено. Не е нужно нищо повече.</p>
          ) : (
            <>
              <p className="text-lg">
                <b>{name}</b>
                {child.data?.username && (
                  <span className="text-muted-foreground"> (@{child.data.username})</span>
                )}{" "}
                си направи профил в NO FUTURE? — сайт за състезания, стипендии и стажове за ученици
                и студенти.
              </p>
              <p>
                Детето е под 14 години, затова по закон профилът му е скрит, докато родител не даде
                съгласие. Със съгласие детето може само да реши дали профилът му да е публичен.
                Публично се виждат името, снимката, „За мен“, училището, интересите и значките.
                Датата на раждане и имейлите не се показват на никого.
              </p>
              <p className="text-sm text-muted-foreground">
                Подробно:{" "}
                <Link to="/privacy" className="underline">
                  Политика за личните данни
                </Link>{" "}
                и{" "}
                <Link to="/terms" className="underline">
                  Условия за ползване
                </Link>
                .
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  disabled={busy}
                  onClick={() => void run(async () => setAnswer(await api.consent.grant(token)))}
                  className="zine jitter bg-primary px-4 py-2 font-heavy text-xl text-primary-foreground disabled:opacity-50"
                >
                  ДАВАМ СЪГЛАСИЕ
                </button>
                <button
                  disabled={busy}
                  onClick={() => void run(async () => setAnswer(await api.consent.decline(token)))}
                  className="border-[3px] border-ink px-4 py-2 font-heavy text-xl disabled:opacity-50"
                >
                  НЕ ДАВАМ
                </button>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
