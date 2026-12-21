"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Search, Settings } from "lucide-react";
import type { UserProfile } from "@/types/invotize";
import { CommandPaletteModal } from "./CommandPaletteModal";
import { WorkspaceSettingsModal } from "./WorkspaceSettingsModal";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/estimates", label: "Estimates" },
  { href: "/invoices", label: "Invoices" },
  { href: "/clients", label: "Clients" },
];

export function AppShell({
  user: initialUser,
  children,
}: {
  user: UserProfile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(initialUser);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  // Global Ctrl+K / Cmd+K shortcut for Quick Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-[#111214]">
      <header className="sticky top-0 z-30 border-b border-black/[0.04] bg-[#f5f6f8]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          {/* Left: Minimalist Brand Mark (serene.ai vibe from ideas-2.png) */}
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111214] text-white transition group-hover:scale-105">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 17L12 5l7 12" />
                <path d="M8.5 14h7" />
              </svg>
            </span>
            <span className="text-lg font-medium tracking-tight text-[#111214]">
              invotize<span className="font-light text-[#8b909a]">.id</span>
            </span>
          </Link>

          {/* Center: Separated Floating White Pills + Ink Black Active Pill (ideas-2.png) */}
          <nav
            aria-label="Primary navigation"
            className="flex flex-wrap items-center gap-2"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`rounded-full px-5 py-2.5 text-sm transition-all ${
                    isActive
                      ? "bg-[#111214] font-medium text-white shadow-[0_6px_18px_rgba(17,18,20,0.18)]"
                      : "border border-black/[0.05] bg-white font-normal text-[#5c6068] hover:border-black/[0.12] hover:text-[#111214]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Quick Search (Ctrl+K), Workspace Settings, Profile & Sign Out */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Quick search (Ctrl + K)"
              aria-label="Quick search"
              className="flex h-10 items-center gap-2 rounded-full border border-black/[0.06] bg-white px-3 text-[#5c6068] transition hover:border-black/20 hover:text-[#111214]"
            >
              <Search className="h-4 w-4" />
              <kbd className="hidden rounded-md bg-[#f5f6f8] px-1.5 py-0.5 text-[10px] font-medium text-[#8b909a] sm:inline">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Workspace settings"
              aria-label="Workspace settings"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.06] bg-white text-[#5c6068] transition hover:border-black/20 hover:text-[#111214]"
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-2.5 rounded-full border border-black/[0.06] bg-white py-1 pl-1.5 pr-3 text-left transition hover:border-black/15"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111214] text-xs font-medium text-white">
                {initials}
              </div>
              <div className="hidden leading-tight md:block">
                <div className="text-xs font-medium text-[#111214]">{user.name}</div>
                <div className="text-[11px] text-[#8b909a]">{user.companyName}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.06] bg-white text-[#5c6068] transition hover:bg-[#111214] hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] px-5 pb-16 pt-6 sm:px-8">
        {children}
      </main>

      <CommandPaletteModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
      <WorkspaceSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        user={user}
        onSaved={(updated) => {
          setUser(updated);
          router.refresh();
        }}
      />
    </div>
  );
}
