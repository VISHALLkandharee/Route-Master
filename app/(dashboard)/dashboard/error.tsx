"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

// Shown inside the dashboard (menu and top bar stay) when a dashboard page
// crashes. Installed to a home screen there is no browser reload button, so
// this page must always offer a way back.
export default function DashboardError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="max-w-md mx-auto px-4 py-16 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
        <AlertTriangle className="h-6 w-6 text-amber-600" />
      </div>
      <h1 className="text-lg font-semibold text-gray-900">
        This page didn&rsquo;t load
      </h1>
      <p className="mt-2 text-sm text-gray-600">
        Something went wrong on our side, or your signal dropped. Nothing you
        saved has been lost. Please try again.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button size="lg" className="px-4" onClick={() => unstable_retry()}>
          Try again
        </Button>
        {/* A full page load clears whatever state broke this page. */}
        <Button size="lg" variant="outline" className="px-4" asChild>
          <a href="/dashboard">Back to dashboard</a>
        </Button>
      </div>
    </div>
  );
}
