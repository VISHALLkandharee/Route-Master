"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Lock,
  MapPin,
  Package,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/clients", label: "Clients", icon: Users },
  { href: "/dashboard/jobs", label: "Jobs", icon: Briefcase },
  { href: "/dashboard/routes", label: "Routes", icon: MapPin },
  { href: "/dashboard/supplies", label: "Supplies", icon: Package },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function isActivePath(href: string, pathname: string) {
  return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
}

export const CLOSED_NOTICE_ID = "closed-notice";

/** The name of the page in ?from=, or null when it isn't one of ours. */
export function pageLabel(from: string | null): string | null {
  return NAV_ITEMS.find((item) => item.href === `/dashboard/${from}`)?.label ?? null;
}

/**
 * The menu for someone whose trial or plan has ended. Every page but Settings
 * leads to the reason, and a second tap brings the reason back into view.
 */
export function navItems(isClosed: boolean) {
  return NAV_ITEMS.map((item) => {
    const isLocked = isClosed && item.href !== "/dashboard/settings";
    const from = item.href.split("/")[2];
    return {
      ...item,
      isLocked,
      href: isLocked ? `/dashboard/settings?upgrade=true${from ? `&from=${from}` : ""}` : item.href,
    };
  });
}

export const showClosedNotice = () => document.getElementById(CLOSED_NOTICE_ID)?.focus();

interface SidebarNavProps {
  isClosed: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarNav({ isClosed, collapsed, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1 px-3">
      {navItems(isClosed).map((item) => {
        const isActive = isActivePath(item.href, pathname);

        const Icon = item.icon;

        return (
          <Link
            key={item.label}
            href={item.href}
            onClick={(e) => {
              if (isActive) {
                e.preventDefault();
                return;
              }
              if (item.isLocked) showClosedNotice();
              onNavigate?.();
            }}
            title={collapsed ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150",
              isActive
                ? "bg-blue-50 text-blue-700 cursor-default"
                : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
              collapsed && "justify-center px-2",
            )}
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            {!collapsed && <span>{item.label}</span>}
            {item.isLocked && (
              <Lock aria-label="needs a plan" className={cn("h-3.5 w-3.5 text-gray-400", !collapsed && "ml-auto")} />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
