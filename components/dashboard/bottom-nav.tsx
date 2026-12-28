"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { isActivePath, NAV_ITEMS } from "@/components/dashboard/sidebar-nav";
import { cn } from "@/lib/utils";

/** The pages used on the road, in thumb reach. */
const ON_THE_ROAD = ["/dashboard", "/dashboard/jobs", "/dashboard/routes", "/dashboard/clients"];
const ITEMS = ON_THE_ROAD.flatMap((href) => NAV_ITEMS.filter((item) => item.href === href));
const ITEM_CLASS = "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium";

/** Phone navigation. "More" opens the full menu. */
export function BottomNav({ onMore }: { onMore: () => void }) {
  const pathname = usePathname();
  const inMore = !ITEMS.some((item) => isActivePath(item.href, pathname));

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActivePath(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            prefetch
            aria-current={active ? "page" : undefined}
            className={cn(ITEM_CLASS, active ? "text-blue-700" : "text-gray-500")}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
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
