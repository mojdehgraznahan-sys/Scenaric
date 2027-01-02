"use client";

// SideNav + NavItem — Tailwind/token-driven.
// Sections: (top) → SETUP → INPUTS → Matrix bridge → SCENARIOS → DECISIONS → ACCOUNT.
// Every method step carries its number (beta feedback 2027-01-01), from step-tracker.ts's
// stepNumber, so the nav, Home and the top bar always agree. Storyline is part of step 5.
import * as React from "react";
import { useStore } from "@/lib/store";
import { Icons } from "@/lib/icons";
import { cn } from "@/lib/utils";
import type { Navigate } from "@/lib/use-navigate";
import { avatarFgFor } from "@/lib/user-display";
import { ROLE_LABELS } from "@/lib/org-roles";
import { STEP_GROUP_LABELS, stepLabel, stepNumber } from "@/lib/step-tracker";
import { isGatedPage } from "@/lib/step-access";

const { useState, useEffect } = React;

interface NavItemData {
  id: string;
  label: string;
  icon: React.ReactNode;
  dot?: boolean;
  badge?: string;
  shortcut?: string;
  /** The method step's number (1–7). */
  step?: number;
  /** A page that belongs to the step above it (Storyline, under Futures): indented, no number. */
  sub?: boolean;
}
interface NavGroup {
  label: string | null;
  bridge?: boolean;
  items: NavItemData[];
}

const SEC_LABEL = "px-[11px] mt-3.5 mb-1.5 text-2xs font-medium uppercase tracking-[0.08em] text-text-3";

export function SideNav({ navigate, page }: { navigate: Navigate; page: string }) {
  const store = useStore();
  const collapsed = store.navCollapsed;

  const groups: NavGroup[] = [
    {
      label: null,
      items: [{ id: "home", label: "Home", icon: <Icons.Layers size={14} /> }],
    },
    // Step names and numbers come from step-tracker.ts so the nav and the Home tracker always match.
    {
      label: STEP_GROUP_LABELS.setup,
      items: [{ id: "setup", label: stepLabel("focal_question"), icon: <Icons.Settings size={14} />, step: stepNumber("focal_question") }],
    },
    {
      label: STEP_GROUP_LABELS.inputs,
      items: [
        { id: "knowledge", label: stepLabel("knowledge"), icon: <Icons.Database size={14} />, step: stepNumber("knowledge") },
        { id: "signals", label: stepLabel("signals"), icon: <Icons.Radio size={14} />, step: stepNumber("signals") },
      ],
    },
    {
      // Matrix is the diagnostic step between inputs and scenarios.
      label: null,
      bridge: true,
      items: [{ id: "matrix", label: stepLabel("matrix"), icon: <Icons.Grid size={14} />, step: stepNumber("matrix") }],
    },
    {
      // Futures + Storyline (design/storyline_handoff/) replace Canvas, the old Storyline,
      // Narrative, and Event chains — all four retired now that these two are live.
      // Storyline is a page but not a methodology step.
      label: STEP_GROUP_LABELS.scenarios,
      items: [
        { id: "futures", label: stepLabel("futures"), icon: <Icons.Map size={14} />, step: stepNumber("futures") },
        { id: "storyline", label: "Storyline", icon: <Icons.Trending size={14} />, shortcut: "2", sub: true },
      ],
    },
    {
      label: STEP_GROUP_LABELS.decisions,
      items: [
        { id: "monitoring", label: stepLabel("monitoring"), icon: <Icons.Activity size={14} />, step: stepNumber("monitoring") },
        { id: "strategy", label: stepLabel("strategy"), icon: <Icons.Target size={14} />, step: stepNumber("strategy") },
      ],
    },
  ];

  return (
    <aside
      className={cn(
        "relative flex flex-shrink-0 flex-col border-r border-border bg-white transition-[width] duration-200",
        collapsed ? "w-nav-collapsed" : "w-nav"
      )}
    >
      {/* Collapse / expand toggle — half-hangs off the right edge */}
      <button
        onClick={() => store.setNavCollapsed(!collapsed)}
        title={collapsed ? "Expand" : "Collapse"}
        aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
        className="absolute -right-3 top-[60px] z-20 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-white p-0 text-muted-foreground shadow-card transition-colors hover:text-brand-dark"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {collapsed ? <polyline points="9 18 15 12 9 6" /> : <polyline points="15 18 9 12 15 6" />}
        </svg>
      </button>

      {/* Logo row */}
      <div className={cn("flex h-[52px] items-center gap-2 border-b border-border", collapsed ? "px-3" : "px-[11px]")}>
        <Icons.Logo size={28} />
        {!collapsed && <span className="text-body font-semibold">Scenaric.ai</span>}
      </div>

      {/* Project picker */}
      {!collapsed && (
        <div className="px-[11px] pb-1 pt-[11px]">
          <button
            onClick={() => navigate("/projects")}
            className="flex h-[34px] w-full items-center gap-2 rounded-[7px] border border-border bg-white px-[9px] text-left text-body font-medium text-brand-dark"
          >
            <span className="font-mono text-meta text-brand-orange">‹</span>
            All projects
          </button>
          {page !== "projects" && (
            <div className="mt-[7px] px-[9px] py-1.5">
              <div className="text-body font-semibold tracking-[-0.01em] text-brand-dark">{store.project.name}</div>
              <div className="mt-0.5 font-mono text-2xs text-text-3">
                OWNED BY {(store.user.name || store.user.email).toUpperCase()}
              </div>
            </div>
          )}
        </div>
      )}

      <nav className="scroll-y flex-1 overflow-y-auto pb-2">
        {groups.map((g, gi) => (
          <React.Fragment key={g.label || `group-${gi}`}>
            {!collapsed && g.label && (
              <div className={cn(SEC_LABEL, gi === 0 && "mt-0")}>{g.label}</div>
            )}
            {!collapsed && g.bridge && <div className="h-3" />}
            {g.items.map((item, ii) => {
              // A step that isn't open yet (step-access.ts) is greyed out with what it needs first.
              const access = store.stepAccess;
              const locked = page !== "projects" && access && isGatedPage(item.id) && !access.open[item.id] ? `First: ${access.need[item.id]?.text ?? "finish the step before."}` : undefined;
              return (
                <NavItem
                  key={item.id}
                  item={item}
                  active={page === item.id}
                  collapsed={collapsed}
                  onClick={() => navigate("/" + item.id)}
                  groupStart={collapsed && !!g.bridge && ii === 0}
                  disabled={page === "projects"}
                  locked={locked}
                />
              );
            })}
          </React.Fragment>
        ))}

        {!collapsed && <div className={SEC_LABEL}>ACCOUNT</div>}
        {/* What the method's words mean (glossary.ts); open on every page, projects list included. */}
        <NavItem
          item={{ id: "glossary", label: "Glossary", icon: <Icons.File size={14} /> }}
          active={page === "glossary"}
          collapsed={collapsed}
          onClick={() => navigate("/glossary")}
          groupStart={collapsed}
        />
        <NavItem
          item={{ id: "settings", label: "Settings", icon: <Icons.Settings size={14} /> }}
          active={page === "settings"}
          collapsed={collapsed}
          onClick={() => navigate("/settings")}
          disabled={page === "projects"}
        />
        {store.user.isSuperAdmin && (
          <NavItem
            item={{ id: "admin", label: "Admin", icon: <Icons.Eye size={14} /> }}
            active={page === "admin"}
            collapsed={collapsed}
            onClick={() => navigate("/admin")}
          />
        )}
      </nav>

      {/* User row: opens the account menu (sign out). */}
      <UserMenu collapsed={collapsed} />
    </aside>
  );
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    setSigningOut(true);
    await store.signOut({ redirectTo: "/login" });
  };

  return (
    <div ref={ref} className="relative border-t border-border">
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute bottom-[calc(100%+6px)] z-50 w-[220px] rounded-lg border border-border bg-card p-1 shadow-menu",
            collapsed ? "left-[7px]" : "left-[7px] right-[7px] w-auto"
          )}
        >
          <div className="truncate px-2.5 pb-1.5 pt-1 text-xs text-muted-foreground" title={store.user.email}>
            Signed in as <span className="font-medium text-brand-dark">{store.user.email}</span>
          </div>
          <button
            role="menuitem"
            onClick={signOut}
            disabled={signingOut}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-body font-medium text-text-1 hover:bg-hairline disabled:opacity-40"
          >
            <Icons.LogOut size={14} />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? "Account" : undefined}
        className={cn(
          "flex min-h-[52px] w-full items-center gap-2 px-[11px] text-left transition-colors hover:bg-subtle",
          collapsed && "justify-center"
        )}
      >
        <div
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-meta font-semibold"
          style={{ background: store.user.avatarColor || "#E5E7EB", color: store.user.avatarColor ? avatarFgFor(store.user.avatarColor) : "#6B7280" }}
        >
          {store.user.initials}
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-ui font-semibold text-brand-dark">{store.user.name || store.user.email}</div>
            <div className="flex items-center gap-1.5 font-mono text-2xs text-text-3">
              {store.user.orgRole ? ROLE_LABELS[store.user.orgRole].toUpperCase() : ""}
              {store.user.orgRole === "viewer" && (
                <span className="rounded bg-hairline px-1 py-px text-[9.5px] font-semibold text-muted-foreground">VIEW ONLY</span>
              )}
              {store.user.isSuperAdmin && (
                <span className="rounded bg-brand-orangeLight px-1 py-px text-[9.5px] font-semibold text-brand-orange700">SUPER ADMIN</span>
              )}
            </div>
          </div>
        )}
        {!collapsed && <Icons.ChevronDown size={13} className="flex-shrink-0 rotate-180 text-text-3" />}
      </button>
    </div>
  );
}

function NavItem({
  item,
  active,
  collapsed,
  onClick,
  groupStart,
  disabled,
  locked,
}: {
  item: NavItemData;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
  groupStart?: boolean;
  disabled?: boolean;
  /** Set when the step isn't open yet: what has to happen first. */
  locked?: string;
}) {
  const [hover, setHover] = useState(false);
  // Compute the modifier key after mount to avoid SSR/client hydration mismatch.
  const [modKey, setModKey] = useState("Ctrl+");
  useEffect(() => {
    const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
    setModKey(isMac ? "⌘" : "Ctrl+");
  }, []);

  const shortcutHint = item.shortcut ? `${modKey}${item.shortcut}` : null;
  const titleAttr = disabled ? "Select a project first" : locked ? locked : !collapsed && shortcutHint ? `${item.label} · ${shortcutHint}` : undefined;
  // "Step 3: Signals" for screen readers; the number is shown, the word "Step" isn't.
  const spokenLabel = (item.step ? `Step ${item.step}: ${item.label}` : item.label) + (locked ? `. Locked. ${locked}` : "");
  const off = disabled || !!locked;

  return (
    <div
      className={cn("relative", collapsed && groupStart && "mt-3")}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        onClick={off ? undefined : onClick}
        title={titleAttr}
        aria-label={spokenLabel}
        aria-disabled={off || undefined}
        className={cn(
          "relative my-0.5 flex h-nav-item items-center gap-2.5 rounded-[7px] border-0 text-left text-body font-medium transition-[background,color] [transition-duration:120ms]",
          collapsed ? "mx-[7px] w-[38px] justify-center px-0" : cn("mx-[7px] w-[calc(100%-14px)]", item.sub ? "pl-[31px] pr-[9px]" : "px-[9px]"),
          active
            ? "bg-brand-orange text-white"
            : "bg-transparent text-muted-foreground hover:bg-hairline hover:text-foreground",
          disabled && "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground",
          locked && !active && "cursor-not-allowed text-text-3 opacity-60 hover:bg-transparent hover:text-text-3"
        )}
      >
        {!collapsed && item.step != null && (
          <span aria-hidden className={cn("w-3 flex-shrink-0 text-center font-mono text-meta font-semibold", active ? "text-white" : "text-text-3")}>
            {item.step}
          </span>
        )}
        {item.icon}
        {!collapsed && <span>{item.label}</span>}
        {collapsed && item.step != null && (
          <span
            aria-hidden
            className={cn(
              "absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-[3px] font-mono text-[9px] font-semibold leading-none",
              active ? "bg-white text-brand-orange700" : "bg-hairline text-text-2"
            )}
          >
            {item.step}
          </span>
        )}
        {!collapsed && item.badge && (
          <span className="ml-auto rounded border border-brand-orange100 bg-brand-orangeLight px-1.5 py-px font-mono text-[9px] font-semibold tracking-[0.06em] text-brand-orange700">
            {item.badge}
          </span>
        )}
        {!collapsed && item.dot && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />}
        {!collapsed && locked && <Icons.Lock size={12} className="ml-auto flex-shrink-0" />}
      </button>

      {/* Tooltip — collapsed state only, appears to the right */}
      {collapsed && hover && (
        <div className="pointer-events-none absolute left-[calc(100%+4px)] top-1/2 z-50 flex -translate-y-1/2 items-center gap-1.5 rounded-md bg-brand-dark px-2 py-1 text-xs font-medium text-white shadow-menu whitespace-nowrap">
          {disabled ? "Select a project first" : item.step ? `${item.step} · ${item.label}` : item.label}
          {!disabled && locked && <span className="font-normal text-text-3">· locked</span>}
          {!disabled && shortcutHint && <span className="font-mono text-2xs text-text-3">{shortcutHint}</span>}
          {!disabled && item.badge && (
            <span className="rounded-[3px] bg-brand-orange/[0.22] px-[5px] font-mono text-[8.5px] font-semibold tracking-[0.06em] text-[#FDBA74]">
              {item.badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
