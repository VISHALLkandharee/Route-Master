"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, Menu } from "lucide-react";
import { isActivePath, navItems, showClosedNotice } from "@/components/dashboard/sidebar-nav";
import { cn } from "@/lib/utils";

/** The pages used on the road, in thumb reach. */
const ON_THE_ROAD = ["Dashboard", "Jobs", "Routes", "Clients"];
const ITEM_CLASS = "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium";

/** Phone navigation. "More" opens the full menu. */
export function BottomNav({ isClosed, onMore }: { isClosed: boolean; onMore: () => void }) {
  const all = navItems(isClosed);
  const items = ON_THE_ROAD.flatMap((label) => all.filter((item) => item.label === label));
  const pathname = usePathname();
  const inMore = !items.some((item) => isActivePath(item.href, pathname));

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {items.map(({ href, label, isLocked, icon: Icon }) => {
        const active = isActivePath(href, pathname);
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(ITEM_CLASS, active ? "text-blue-700" : "text-gray-500")}
            onClick={isLocked ? showClosedNotice : undefined}
          >
            <span className="relative">
              <Icon className="h-5 w-5" aria-hidden="true" />
              {isLocked && (
                <Lock aria-label="needs a plan" className="absolute -right-2.5 -top-1 h-3 w-3 rounded-full bg-white" />
              )}
            </span>
            {label}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onMore}
        className={cn(ITEM_CLASS, inMore ? "text-blue-700" : "text-gray-500")}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
        More
      </button>
    </nav>
  );
}
