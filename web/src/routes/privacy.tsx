import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";
import { PRIVACY } from "@/content/legal";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: `${PRIVACY.title} — EVOLVE` }] }),
  component: () => <LegalPage doc={PRIVACY} />,
});
