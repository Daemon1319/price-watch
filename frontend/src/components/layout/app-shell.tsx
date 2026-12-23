"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ThemeToggle } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui";
import { TrackProductSheet } from "@/features/items/track-product-sheet";
import { cn } from "@/lib/format";
import { useMounted } from "@/lib/hooks/use-mounted";

type TrackModalContextValue = {
  openTrackSheet: () => void;
};

const TrackModalContext = createContext<TrackModalContextValue>({
  openTrackSheet: () => {},
});

export function useTrackModal() {
  return useContext(TrackModalContext);
}

const nav = [
  { href: "/", label: "Dashboard", short: "Home" },
  { href: "/items", label: "Watchlist", short: "Watchlist" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { authenticated, user, logout, ready } = useAuth();
  const mounted = useMounted();
  const [trackOpen, setTrackOpen] = useState(false);

  const openTrackSheet = useCallback(() => setTrackOpen(true), []);

  const isAuthPage = pathname === "/login" || pathname === "/register";
  const showAuthChrome = mounted && ready && authenticated && !isAuthPage;

  async function onLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <TrackModalContext.Provider value={{ openTrackSheet }}>
      <div className="flex min-h-dvh flex-1 flex-col bg-[var(--background)] text-[var(--foreground)]">
        <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 sm:gap-6">
              <Link
                href={showAuthChrome ? "/" : "/login"}
                className="flex items-center gap-2.5 font-bold tracking-tight"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt=""
                  width={32}
                  height={32}
                  className="size-8 rounded-xl shadow-xs"
                />
                <span className="text-base">PriceWatch</span>
              </Link>

              {showAuthChrome && (
                <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
                  {nav.map((item) => {
                    const active =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                          active
                            ? "bg-[var(--surface-muted)] text-[var(--foreground)] font-semibold"
                            : "text-[var(--muted)] hover:bg-[var(--surface-muted)]/60 hover:text-[var(--foreground)]",
                        )}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              )}
            </div>

            <div className="flex items-center gap-2">
              {showAuthChrome && (
                <Button
                  size="sm"
                  onClick={openTrackSheet}
                  className="hidden sm:inline-flex"
                >
                  <IconPlus />
                  Track SKU
                </Button>
              )}

              <ThemeToggle />

              {showAuthChrome && (
                <>
                  {user?.email && (
                    <span
                      title={user.email}
                      className="hidden max-w-44 truncate rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-1.5 text-xs font-medium text-[var(--muted)] lg:inline-block"
                    >
                      {user.email}
                    </span>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onLogout}
                    className="px-2.5 sm:px-3"
                  >
                    <span className="hidden sm:inline">Log out</span>
                    <IconLogout className="sm:hidden" />
                  </Button>
                </>
              )}
            </div>
          </div>
        </header>

        <main
          className={cn(
            "mx-auto w-full flex-1 px-4 py-5 sm:px-6 sm:py-8",
            isAuthPage ? "max-w-md" : "max-w-6xl",
            showAuthChrome && "pb-28 md:pb-10",
          )}
        >
          {children}
        </main>

        {/* Mobile bottom navigation bar with center "+ Track" action */}
        {showAuthChrome && (
          <nav
            className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md md:hidden"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
            aria-label="Bottom navigation"
          >
            <div className="mx-auto grid max-w-md grid-cols-3 items-center gap-1 px-3 py-1.5">
              <MobileTab
                href="/"
                active={pathname === "/"}
                label="Home"
                icon={<IconHome active={pathname === "/"} />}
              />

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={openTrackSheet}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-xs font-bold text-white shadow-[var(--shadow-md)] transition-transform active:scale-95"
                >
                  <IconPlus />
                  Track
                </button>
              </div>

              <MobileTab
                href="/items"
                active={pathname.startsWith("/items")}
                label="Watchlist"
                icon={<IconList active={pathname.startsWith("/items")} />}
              />
            </div>
          </nav>
        )}

        {showAuthChrome && (
          <TrackProductSheet
            open={trackOpen}
            onClose={() => setTrackOpen(false)}
          />
        )}

        <footer className="hidden border-t border-[var(--border)] py-5 text-center text-xs text-[var(--muted)] md:block">
          PriceWatch · Uniqlo SKU price &amp; restock tracker
        </footer>
      </div>
    </TrackModalContext.Provider>
  );
}

function MobileTab({
  href,
  active,
  label,
  icon,
}: {
  href: string;
  active: boolean;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.68rem] font-semibold transition-colors",
        active ? "text-[var(--accent)]" : "text-[var(--muted)]",
      )}
    >
      {icon}
      {label}
    </Link>
  );
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconLogout({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function IconHome({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z" strokeLinejoin="round" />
    </svg>
  );
}

function IconList({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? "2.5" : "2"} aria-hidden>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" strokeLinecap="round" />
    </svg>
  );
}
