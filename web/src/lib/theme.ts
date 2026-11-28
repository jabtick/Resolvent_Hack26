import { useEffect, useState } from "react";

// Two themes: light ("zine", the default) and dark. Changed only from /settings ("Тема");
// Nav still calls useTheme() so the saved choice is applied on every page.
export type Theme = "zine" | "dark";
export const THEMES: { id: Theme; label: string }[] = [
  { id: "zine", label: "Светла" },
  { id: "dark", label: "Тъмна" },
];

/** A stored value that is no longer offered (e.g. the old "acid" theme) falls back to light. */
function stored(): Theme {
  try {
    return localStorage.getItem("theme") === "dark" ? "dark" : "zine";
  } catch {
    return "zine";
  }
}

export function applyTheme(t: Theme) {
  const el = document.documentElement;
  el.classList.remove("dark", "acid");
  if (t === "dark") el.classList.add("dark");
  try {
    localStorage.setItem("theme", t);
  } catch {
    /* private mode: the theme still applies for this visit */
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("zine");
  useEffect(() => {
    const t = stored();
    setTheme(t);
    applyTheme(t);
  }, []);
  return [
    theme,
    (t: Theme) => {
      setTheme(t);
      applyTheme(t);
    },
  ] as const;
}
