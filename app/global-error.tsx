"use client";

import { useEffect } from "react";
import "./globals.css";

// Last resort: shown only if the app's outer frame (app/layout.tsx) itself
// fails. It replaces that frame, so it brings its own <html>, <body> and styles.
export default function GlobalError({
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
    <html lang="en">
      <body className="antialiased">
        <title>Something went wrong | Routemaster</title>
        <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
          <section className="w-full max-w-md rounded-xl border bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-semibold text-gray-900">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Routemaster didn&rsquo;t load. Nothing you saved has been lost.
              Please try again.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => unstable_retry()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Try again
              </button>
              {/* A full page load: the app's own navigation may be what broke. */}
              <button
                type="button"
                onClick={() => window.location.assign("/")}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-100"
              >
                Go to home page
              </button>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
