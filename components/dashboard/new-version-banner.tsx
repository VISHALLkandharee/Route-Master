"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_VERSION, isOutdated } from "@/lib/app-version";

const MINUTE = 60_000;

/**
 * Offers a refresh when this tab runs an older version. It never reloads by
 * itself: that would wipe whatever is being typed.
 */
export function NewVersionBanner() {
  const { data: live } = useQuery({
    queryKey: ["app-version"],
    queryFn: async (): Promise<string | null> => {
      const response = await fetch("/api/version", { cache: "no-store" });
      if (!response.ok) return null;
      return ((await response.json()) as { version?: string }).version ?? null;
    },
    staleTime: MINUTE,
    refetchInterval: 10 * MINUTE,
    refetchOnWindowFocus: true,
    retry: false,
  });

  if (!isOutdated(APP_VERSION, live)) return null;

  return (
    <div
      role="status"
      className="sticky top-14 z-20 md:top-16 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-950"
    >
      <span>A new version of Routemaster is ready. Save what you&apos;re typing first, then refresh.</span>
      <Button size="sm" onClick={() => window.location.reload()}>
        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
        Refresh
      </Button>
    </div>
  );
}
