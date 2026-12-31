import { useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useMatch } from "react-router-dom";
import { ExternalLink, LayoutList, LogOut, Plus, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useAuth } from "../auth";
import logo from "../assets/logo-red.webp";
import { ConfirmSheet, IconButton } from "./ui";

// The public site; empty = same origin (production, where the panel is /admin/).
const SITE_URL = (import.meta.env.VITE_SITE_URL || "").replace(/\/$/, "") + "/";

const NAV = [
  { to: "/", label: "منو", icon: UtensilsCrossed, end: true },
  { to: "/categories", label: "دسته‌ها", icon: LayoutList },
];

/** Sidebar on large screens; a top bar and a tab bar on phones. */
export default function Layout() {
  const { username, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  // The item editor brings its own top bar and save bar.
  const editing = useMatch("/items/*");

  return (
    <div className="min-h-dvh lg:ps-64">
      <ScrollRestoration />

      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-line bg-white p-4 lg:flex">
        <Brand className="px-2 pb-7 pt-3" />
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex h-12 items-center gap-3 rounded-xl px-4 text-sm font-semibold transition-colors ${
                  isActive || (n.end && editing) ? "bg-brand text-white shadow-brand" : "text-muted hover:bg-brand-soft hover:text-brand"
                }`
              }
            >
              <n.icon className="h-5 w-5" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-line pt-4">
          <a
            href={SITE_URL}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center gap-3 rounded-xl px-4 text-sm font-medium text-muted transition-colors hover:bg-black/5 hover:text-ink"
          >
            <ExternalLink className="h-5 w-5" />
            مشاهدهٔ سایت
          </a>
          <button
            type="button"
            onClick={() => setLeaving(true)}
            className="flex h-11 items-center gap-3 rounded-xl px-4 text-sm font-medium text-muted transition-colors hover:bg-black/5 hover:text-ink"
          >
            <LogOut className="h-5 w-5" />
            خروج {username && <span className="ms-auto text-xs text-muted/70">{username}</span>}
          </button>
        </div>
      </aside>

      {!editing && (
        <header className="flex items-center justify-between bg-white px-4 pb-1 pt-[calc(0.5rem+env(safe-area-inset-top))] lg:hidden">
          <Brand small />
          <div className="flex">
            <a
              href={SITE_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="مشاهدهٔ سایت"
              className="grid h-11 w-11 place-items-center rounded-xl text-muted"
            >
              <ExternalLink className="h-5 w-5" />
            </a>
            <IconButton label="خروج" onClick={() => setLeaving(true)}>
              <LogOut className="h-5 w-5" />
            </IconButton>
          </div>
        </header>
      )}

      <Outlet />

      {!editing && (
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 items-center border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          <Tab {...NAV[0]} />
          <Link to="/items/new" className="flex flex-col items-center gap-0.5 pb-1.5 text-[11px] font-semibold text-brand">
            <span className="-mt-5 grid h-14 w-14 place-items-center rounded-full border-4 border-white bg-brand text-white shadow-brand">
              <Plus className="h-6 w-6" />
            </span>
            آیتم جدید
          </Link>
          <Tab {...NAV[1]} />
        </nav>
      )}

      {leaving && (
        <ConfirmSheet
          title="خروج از پنل"
          message="برای ورود دوباره به نام کاربری و رمز عبور نیاز دارید."
          confirmLabel="خروج"
          onConfirm={logout}
          onCancel={() => setLeaving(false)}
        />
      )}
    </div>
  );
}

function Brand({ small, className = "" }: { small?: boolean; className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <img src={logo} alt="" className={small ? "h-10 w-auto" : "h-14 w-auto"} />
      <div>
        <div className={`font-display leading-none text-brand ${small ? "text-2xl" : "text-3xl"}`}>برگِرد</div>
        <div className="mt-1 text-[11px] font-medium text-muted">مدیریت منو</div>
      </div>
    </div>
  );
}

function Tab({ to, label, icon: Icon, end }: { to: string; label: string; icon: LucideIcon; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
          isActive ? "text-brand" : "text-muted"
        }`
      }
    >
      <Icon className="h-6 w-6" />
      {label}
    </NavLink>
  );
}
