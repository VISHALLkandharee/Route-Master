import Link from "next/link";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Page not found",
};

// Shown for any address that doesn't exist, e.g. a mistyped or old link.
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <section className="w-full max-w-md rounded-xl border bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-100">
          <MapPin className="h-6 w-6 text-blue-600" />
        </div>
        <h1 className="text-lg font-semibold text-gray-900">
          We couldn&rsquo;t find that page
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          The link may be old or mistyped.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button size="lg" className="px-4" asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
          <Button size="lg" variant="outline" className="px-4" asChild>
            <Link href="/">Go to home page</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
