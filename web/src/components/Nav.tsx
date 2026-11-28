import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Award,
  Bookmark,
  CalendarDays,
  Home,
  LogIn,
  LogOut,
  LayoutDashboard,
  Menu,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { useState } from "react";

import { useAccount } from "@/components/AccountProvider";
import { NotificationBell } from "@/components/NotificationBell";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { useMyProfile } from "@/lib/queries";
import { useTheme } from "@/lib/theme";

const BRAND = "EVOLVE";

export function Nav() {
  const { status, signOut } = useAccount();
  const signedIn = status === "signedIn";
  // Only to show the link; the database refuses admin actions for everyone else.
  const isAdmin = useQuery({
    queryKey: ["isAdmin", status],
    queryFn: api.admin.isAdmin,
    enabled: signedIn,
    staleTime: 5 * 60_000,
  });
  const isOrganizer = useMyProfile().data?.type === "organizer";
  // The theme is changed only in /settings; calling the hook here applies the saved one on every page.
  useTheme();
  const [open, setOpen] = useState(false);
  const item =
    "jitter flex items-center gap-3 border-[3px] border-ink bg-card px-4 py-3 font-heavy text-2xl transition-colors hover:bg-accent [&.active]:bg-primary [&.active]:text-primary-foreground";
  return (
    <header className="sticky top-0 z-30 border-b-[3px] border-ink bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" aria-label={BRAND} className="shrink-0 transition-transform hover:-rotate-1">
          {/* 960×284 source; width/height keep the layout from jumping while it loads. */}
          <img
            src="/logo.png"
            alt={BRAND}
            width={960}
            height={284}
            className="h-11 w-auto md:h-12"
          />
        </Link>
        <div className="flex items-center gap-3">
          <Link
            to="/calendar"
            aria-label="Календар"
            title="Календар"
            className="zine jitter grid h-11 w-11 place-items-center bg-secondary text-secondary-foreground"
          >
            <CalendarDays />
          </Link>
          <NotificationBell />
          <Link
            to={signedIn ? "/profile" : "/join"}
            className="zine-pink jitter hidden bg-ink px-4 py-1 font-heavy text-xl text-paper sm:block"
          >
            {signedIn ? "ПРОФИЛ" : "ВХОД"}
          </Link>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              aria-label="Меню"
              className="zine jitter grid h-11 w-11 place-items-center bg-secondary text-secondary-foreground"
            >
              <Menu />
            </SheetTrigger>
            <SheetContent className="w-80 overflow-y-auto border-l-[3px] border-ink bg-background p-5">
              <SheetTitle className="mb-6 font-display text-4xl text-primary">МЕНЮ</SheetTitle>
              <nav className="space-y-3" onClick={() => setOpen(false)}>
                <Link to="/" className={item} activeOptions={{ exact: true }}>
                  <Home />
                  Фийд
                </Link>
                <Link to="/calendar" className={item}>
                  <CalendarDays />
                  Календар
                </Link>
                {signedIn && (
                  <>
                    <Link to="/profile" className={item}>
                      <User />
                      Профил
                    </Link>
                    {isOrganizer && (
                      <Link to="/dashboard" className={item}>
                        <LayoutDashboard />
                        Табло
                      </Link>
                    )}
                    <Link to="/achievements" className={item}>
                      <Award />
                      Значки
                    </Link>
                    <Link to="/saved" className={item}>
                      <Bookmark />
                      Запазени
                    </Link>
                    {isAdmin.data && (
                      <Link to="/admin" className={item}>
                        <ShieldCheck />
                        Админ
                      </Link>
                    )}
                    <Link to="/settings" className={item}>
                      <Settings />
                      Настройки
                    </Link>
                    <button
                      type="button"
                      className={`${item} w-full`}
                      onClick={() => void signOut()}
                    >
                      <LogOut />
                      Изход
                    </button>
                  </>
                )}
                {!signedIn && (
                  <Link to="/join" className={item}>
                    <LogIn />
                    Вход / Регистрация
                  </Link>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
