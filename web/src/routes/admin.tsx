import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, ShieldCheck, ShieldX, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useAccount } from "@/components/AccountProvider";
import { Nav } from "@/components/Nav";
import { type OrganizerToReview, VERIFICATION_LABEL, type VerificationStatus } from "@/lib/admin";
import { api } from "@/lib/api";
import { ORG_TYPE_LABEL } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Админ — NO FUTURE?" }, { name: "robots", content: "noindex" }],
  }),
  component: Admin,
});

const TABS: VerificationStatus[] = ["pending", "verified", "rejected"];

function Admin() {
  const { status } = useAccount();
  const isAdmin = useQuery({
    queryKey: ["isAdmin", status],
    queryFn: api.admin.isAdmin,
    enabled: status === "signedIn",
  });
  const [tab, setTab] = useState<VerificationStatus>("pending");
  const list = useQuery({
    queryKey: ["adminOrgs", tab],
    queryFn: () => api.admin.listOrganizers(tab),
    enabled: isAdmin.data === true,
  });
  const cache = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(o: OrganizerToReview, next: VerificationStatus) {
    setBusy(o.profileId);
    try {
      await api.admin.setVerification(o.profileId, next);
      await cache.invalidateQueries({ queryKey: ["adminOrgs"] });
      toast.success(`${o.orgName}: ${VERIFICATION_LABEL[next].toLowerCase()}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Нещо се обърка.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen">
      <Nav />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="mb-6 font-heavy text-6xl">
          <span className="ransom">АДМИН</span> организатори
        </h1>
        {status !== "signedIn" || isAdmin.isPending ? (
          <div className="zine h-32 animate-pulse bg-muted" aria-busy="true" />
        ) : !isAdmin.data ? (
          <div className="zine bg-card p-8 text-center">
            <p className="font-display text-4xl">САМО ЗА АДМИНИ</p>
            <Link to="/" className="mt-3 inline-block font-bold underline">
              към фийда
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-6 flex gap-2" role="tablist">
              {TABS.map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`jitter border-[3px] border-ink px-3 py-1 font-heavy text-lg ${tab === t ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}
                >
                  {VERIFICATION_LABEL[t]}
                </button>
              ))}
            </div>
            {list.isPending ? (
              <div className="zine h-32 animate-pulse bg-muted" aria-busy="true" />
            ) : list.isError ? (
              <p className="zine bg-card p-4" role="alert">
                Списъкът не се зареди.{" "}
                <button onClick={() => void list.refetch()} className="font-bold underline">
                  Пак
                </button>
              </p>
            ) : !list.data?.length ? (
              <p className="zine bg-card p-6 font-hand text-2xl">Няма организатори тук.</p>
            ) : (
              <ul className="space-y-4">
                {list.data.map((o) => (
                  <li key={o.profileId} className="zine bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-heavy text-2xl leading-tight">{o.orgName}</p>
                        <p className="text-sm text-muted-foreground">
                          {ORG_TYPE_LABEL[o.orgType]} · @{o.username} · {o.displayName}
                        </p>
                        <p className="mt-1 break-all text-sm">{o.email ?? "без имейл"}</p>
                        {o.website && (
                          <a
                            href={o.website}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="mt-1 inline-flex items-center gap-1 break-all text-sm font-bold underline"
                          >
                            <ExternalLink className="h-4 w-4 shrink-0" />
                            {o.website}
                          </a>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">
                          регистриран {new Date(o.createdAt).toLocaleDateString("bg-BG")}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {o.status !== "verified" && (
                          <button
                            disabled={busy === o.profileId}
                            onClick={() => void decide(o, "verified")}
                            className="zine jitter flex items-center gap-1 bg-secondary px-3 py-1 font-heavy text-lg text-secondary-foreground disabled:opacity-50"
                          >
                            <ShieldCheck className="h-5 w-5" />
                            ПОТВЪРДИ
                          </button>
                        )}
                        {o.status !== "rejected" && (
                          <button
                            disabled={busy === o.profileId}
                            onClick={() => void decide(o, "rejected")}
                            className="jitter flex items-center gap-1 border-[3px] border-ink px-3 py-1 font-heavy text-lg disabled:opacity-50"
                          >
                            <ShieldX className="h-5 w-5" />
                            ОТКАЖИ
                          </button>
                        )}
                        {o.status !== "pending" && (
                          <button
                            disabled={busy === o.profileId}
                            onClick={() => void decide(o, "pending")}
                            className="jitter flex items-center gap-1 border-[3px] border-ink px-3 py-1 font-heavy text-lg disabled:opacity-50"
                          >
                            <Undo2 className="h-5 w-5" />
                            ВЪРНИ
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}
