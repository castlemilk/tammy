import type { MouseEvent } from "react";

import {
  IconAccounts,
  IconBanking,
  IconContacts,
  IconDocuments,
  IconGstBas,
  IconInvoices,
  IconJournals,
  IconLink,
  IconOverview,
  IconSettings,
  IconTrialBalance,
  IconVault,
} from "../components/icons";

export const PRIMARY_NAVIGATION = Object.freeze([
  { href: "/overview", icon: IconOverview, label: "Overview" },
  { href: "/documents", icon: IconDocuments, label: "Documents" },
  { href: "/invoices", icon: IconInvoices, label: "Invoices" },
  { href: "/banking", icon: IconBanking, label: "Banking" },
  { href: "/accounting/chart", icon: IconAccounts, label: "Chart of accounts" },
  { href: "/accounting/journals", icon: IconJournals, label: "Journals" },
  { href: "/accounting/trial-balance", icon: IconTrialBalance, label: "Trial balance" },
  { href: "/gst-bas", icon: IconGstBas, label: "GST & BAS" },
  { href: "/audit", icon: IconVault, label: "Audit trail" },
  { href: "/settings", icon: IconSettings, label: "Settings" },
] as const);
const SETTINGS_NAVIGATION = PRIMARY_NAVIGATION[9];
const SETTINGS_ROUTES = Object.freeze([
  { href: "/settings/organisation", icon: IconContacts, label: "Organisation" },
  { href: "/settings/sbr", icon: IconLink, label: "SBR readiness" },
] as const);

interface NavigationProps {
  readonly activePath: string;
  readonly onNavigate: (path: string) => void;
}

export function Navigation({ activePath, onNavigate }: NavigationProps) {
  return (
    <nav
      aria-label="Primary"
      className="flex min-h-0 flex-1 flex-col px-3 pb-4 pt-1 max-[900px]:px-2"
    >
      <div className="min-h-0 overflow-y-auto">
        {[
          { label: "Workspace", items: PRIMARY_NAVIGATION.slice(0, 3) },
          { label: "Accounting", items: PRIMARY_NAVIGATION.slice(3, 7) },
          { label: "Activity", items: PRIMARY_NAVIGATION.slice(7, 9) },
        ].map((group) => (
          <div className="mb-5" key={group.label}>
            <p className="work-eyebrow mb-2 px-3 max-[900px]:sr-only">{group.label}</p>
            <ul className="m-0 grid list-none gap-1 p-0">
              {group.items.map((item) => (
                <NavigationItem
                  activePath={activePath}
                  item={item}
                  key={item.href}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
      <ul className="m-0 mt-auto list-none border-t border-border px-0 pb-0 pt-3">
        <NavigationItem
          activePath={activePath}
          item={SETTINGS_NAVIGATION}
          onNavigate={onNavigate}
        />
        {activePath.startsWith("/settings") ? (
          <li>
            <ul
              aria-label="Settings"
              className="m-0 mt-1 grid list-none gap-1 p-0 pl-3 max-[900px]:pl-0"
            >
              {SETTINGS_ROUTES.map((item) => (
                <NavigationItem
                  activePath={activePath}
                  item={item}
                  key={item.href}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

function NavigationItem({
  activePath,
  item,
  onNavigate,
}: {
  readonly activePath: string;
  readonly item: (typeof PRIMARY_NAVIGATION)[number] | (typeof SETTINGS_ROUTES)[number];
  readonly onNavigate: (path: string) => void;
}) {
  const path = activePath.split("?", 1)[0] ?? activePath;
  const current = path === item.href;
  const active = current || path.startsWith(`${item.href}/`);
  // Settings opens its own list, so the page inside it is the key that lights up.
  const lit = current || (active && item !== SETTINGS_NAVIGATION);
  const Icon = item.icon;
  const navigate = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onNavigate(item.href);
  };

  return (
    <li>
      <a
        aria-current={current ? "page" : undefined}
        className={`focus-ring flex min-h-11 items-center gap-3 rounded-[4px] px-3 text-[14px] font-medium leading-4 no-underline transition-colors max-[900px]:justify-center max-[900px]:px-1 ${
          lit
            ? "tm-nav-active bg-[var(--surface-inverse)] text-[var(--on-inverse)]"
            : active
              ? "tm-nav-active text-foreground hover:bg-surface"
              : "text-muted-foreground hover:bg-surface hover:text-foreground"
        }`}
        href={item.href}
        onClick={navigate}
        title={item.label}
      >
        <Icon aria-hidden="true" className="size-[18px] shrink-0" />
        <span className="max-[900px]:sr-only">{item.label}</span>
      </a>
    </li>
  );
}
