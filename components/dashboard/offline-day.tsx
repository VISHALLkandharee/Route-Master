"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { offlineStops, saveOfflineDay, type OfflineJob } from "@/lib/offline-day";
import { PET_COLUMNS } from "@/lib/pets";
import { createClient, getSignedInUserId } from "@/lib/supabase/client";

/**
 * Keeps today's and tomorrow's stops on this device, and installs the worker
 * that shows them when Routemaster is opened without signal.
 */
export function OfflineDay() {
  const supabase = createClient();
  const today = format(new Date(), "yyyy-MM-dd");
  const tomorrow = format(addDays(new Date(), 1), "yyyy-MM-dd");

  const { data, dataUpdatedAt } = useQuery({
    // Under "jobs", so any change to a visit saves a fresh copy.
    queryKey: ["jobs", "offline-day", today],
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const userId = await getSignedInUserId(supabase);
      if (!userId) return null;
      const { data: jobs, error } = await supabase
        .from("jobs")
        .select(
          `scheduled_date, scheduled_time, status, address, notes, pet_ids, client:clients(full_name, phone, notes, pets(${PET_COLUMNS}))`,
        )
        .gte("scheduled_date", today)
        .lte("scheduled_date", tomorrow)
        .is("deleted_at", null)
        .order("scheduled_date")
        .order("order_index")
        .order("scheduled_time");
      if (error) throw error;
      return { userId, jobs: jobs as unknown as OfflineJob[] };
    },
  });

  useEffect(() => {
    if (!data) return;
    let isCurrent = true;
    // They may have signed out while the visits were loading.
    void getSignedInUserId(supabase).then((userId) => {
      if (!isCurrent || userId !== data.userId) return;
      saveOfflineDay({ userId, savedAt: new Date(dataUpdatedAt).toISOString(), stops: offlineStops(data.jobs) });
    });
    return () => {
      isCurrent = false;
    };
  }, [data, dataUpdatedAt, supabase]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/dashboard", updateViaCache: "none" })
      .catch((error) => console.error("Could not prepare for no signal:", error));
  }, []);

  return null;
}
