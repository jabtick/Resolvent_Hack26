import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";
import { TERMS } from "@/content/legal";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: `${TERMS.title} — EVOLVE` }] }),
  component: () => <LegalPage doc={TERMS} />,
});
