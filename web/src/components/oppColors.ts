import type { OppColor } from "@/lib/opps";

/** Card colours by item (no logo). */
export const bg: Record<OppColor, string> = {
  primary: "bg-primary text-primary-foreground",
  secondary: "bg-secondary text-secondary-foreground",
  accent: "bg-accent text-accent-foreground",
};

// Fixed colours on purpose: the backdrop must suit the logo, not the site theme.
export const backdrop = {
  dark: "bg-neutral-950 text-white",
  light: "bg-white text-neutral-950",
} as const;
