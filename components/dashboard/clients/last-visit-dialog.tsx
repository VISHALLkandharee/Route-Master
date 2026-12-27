"use client";

import { useState } from "react";
import { format, subWeeks } from "date-fns";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSaveLastVisits } from "@/lib/queries/clients";

const WEEKS_AGO = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20];

function weeksAgoLabel(weeks: number) {
  if (weeks === 0) return "This week";
  return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
}

interface LastVisitDialogProps {
  open: boolean;
  clients: { id: string; full_name: string }[];
  onClose: () => void;
}

/**
 * One quick list, so "who's due" works on the first day. A rough answer is
 * enough: weeks, not exact dates. Clients left on "Not sure" are skipped.
 */
export function LastVisitDialog({ open, clients, onClose }: LastVisitDialogProps) {
  const [weeksById, setWeeksById] = useState<Record<string, string>>({});
  const save = useSaveLastVisits();
  const answered = clients.filter((client) => weeksById[client.id]);

  const close = () => {
    if (save.isPending) return;
    setWeeksById({});
    onClose();
  };

  const handleSave = () => {
    const today = new Date();
    save.mutate(
      answered.map((client) => ({
        id: client.id,
        last_visit_on: format(subWeeks(today, Number(weeksById[client.id])), "yyyy-MM-dd"),
      })),
      {
        onSuccess: () => {
          setWeeksById({});
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-md">
        <DialogHeader>
          <DialogTitle>When did you last see them?</DialogTitle>
          <DialogDescription>
            A rough answer is fine. We use it to show who’s due. Skip anyone you’re not sure about.
          </DialogDescription>
        </DialogHeader>

        <ul className="-mx-1 min-h-0 flex-1 divide-y overflow-y-auto px-1">
          {clients.map((client) => (
            <li key={client.id} className="flex items-center justify-between gap-3 py-2">
              <label htmlFor={`last_visit_${client.id}`} className="min-w-0 truncate text-sm text-gray-900">
                {client.full_name}
              </label>
              {/* The phone's own picker is the fastest way through a long list. */}
              <select
                id={`last_visit_${client.id}`}
                className="h-10 shrink-0 rounded-md border border-gray-300 bg-white px-2 text-base sm:text-sm"
                value={weeksById[client.id] ?? ""}
                onChange={(event) =>
                  setWeeksById((current) => ({ ...current, [client.id]: event.target.value }))
                }
              >
                <option value="">Not sure</option>
                {WEEKS_AGO.map((weeks) => (
                  <option key={weeks} value={weeks}>
                    {weeksAgoLabel(weeks)}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={save.isPending}>
            Skip for now
          </Button>
          <Button type="button" onClick={handleSave} disabled={answered.length === 0 || save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {answered.length === 0 ? "Save" : `Save ${answered.length}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
