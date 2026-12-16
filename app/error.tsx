"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

// Shown when a page outside the dashboard crashes (home page, sign-in,
// onboarding), or when the dashboard's own frame fails to load.
export default function AppError({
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
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <section className="w-full max-w-md rounded-xl border bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
          <AlertTriangle className="h-6 w-6 text-amber-600" />
        </div>
        <h1 className="text-lg font-semibold text-gray-900">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          This page didn&rsquo;t load. It may be a problem on our side or a
          weak signal. Nothing you saved has been lost. Please try again.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button size="lg" className="px-4" onClick={() => unstable_retry()}>
            Try again
          </Button>
          <Button size="lg" variant="outline" className="px-4" asChild>
            <Link href="/">Go to home page</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
