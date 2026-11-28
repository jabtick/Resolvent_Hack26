import { Link } from "@tanstack/react-router";

import { Nav } from "@/components/Nav";
import type { LegalDoc } from "@/content/legal";

/** A legal text from content/legal.ts, or a "being prepared" note while it is empty. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  const ready = doc.sections.length > 0;
  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-2 font-heavy text-5xl">{doc.title.toUpperCase()}</h1>
        {ready && doc.updated && (
          <p className="mb-6 text-sm text-muted-foreground">
            В сила от {doc.updated.split("-").reverse().join(".")}
          </p>
        )}
        <article className="zine space-y-6 bg-card p-6">
          {ready ? (
            doc.sections.map((s) => (
              <section key={s.heading} className="space-y-2">
                <h2 className="font-heavy text-2xl">{s.heading}</h2>
                {s.body.map((para, i) => (
                  <p key={i} className="leading-relaxed">
                    {para}
                  </p>
                ))}
              </section>
            ))
          ) : (
            <p className="text-lg">Текстът се подготвя и ще бъде публикуван тук скоро.</p>
          )}
        </article>
        <p className="mt-6 text-sm">
          <Link to="/terms" className="underline">
            Условия за ползване
          </Link>
          {" · "}
          <Link to="/privacy" className="underline">
            Политика за личните данни
          </Link>
        </p>
      </main>
    </div>
  );
}
