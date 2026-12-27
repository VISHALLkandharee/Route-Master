"use client";

import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useEffect, useState } from "react";
import { onSignedInUserChange } from "@/lib/session-user";

export default function QueryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () => {
      const client: QueryClient = new QueryClient({
        mutationCache: new MutationCache({
          // The dashboard sums up everything else, so any saved change can
          // make it out of date. It reloads at once if it is on screen,
          // otherwise the next time it opens.
          onSuccess: () => {
            for (const key of ["dashboard", "rebooking", "unpaid", "past-visits"]) {
              void client.invalidateQueries({ queryKey: [key] });
            }
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 2 * 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      });
      return client;
    },
  );

  // This provider outlives sign-out, so without this the next person to sign in
  // on the same tab would see the previous account's clients and schedule.
  useEffect(
    () => onSignedInUserChange(() => queryClient.clear()),
    [queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
