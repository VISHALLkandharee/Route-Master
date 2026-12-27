"use client";

import { useEffect, useSyncExternalStore } from "react";
import { onlineManager, useMutationState } from "@tanstack/react-query";
import { WifiOff } from "lucide-react";

/**
 * Tells the user when the device is offline. Changes made meanwhile wait in
 * this page's memory and are sent when the signal returns, so closing or
 * leaving the page would lose them.
 */
export function NoSignalBanner() {
  const isOnline = useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
    () => true,
  );
  const waiting = useMutationState({ filters: { predicate: (mutation) => mutation.state.isPaused } }).length;

  useEffect(() => {
    if (waiting === 0) return;
    const askFirst = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", askFirst);
    return () => window.removeEventListener("beforeunload", askFirst);
  }, [waiting]);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="sticky top-14 z-20 md:top-16 flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-950"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        {waiting === 0
          ? "No signal. What you see may be out of date."
          : `No signal. ${waiting === 1 ? "1 change is" : `${waiting} changes are`} waiting and will save when it's back. Keep this page open.`}
      </span>
    </div>
  );
}
