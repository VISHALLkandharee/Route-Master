"use client";

import { format, parseISO } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useMarkJobPaid } from "@/lib/queries/payments";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatMoney,
} from "@/lib/payments";

export interface MarkPaidTarget {
  id: string;
  scheduled_date: string;
  price: number | null;
  clientName: string;
}

/** Record how the client paid for a visit. */
export function MarkPaidDialog({
  job,
  onClose,
}: {
  job: MarkPaidTarget | null;
  onClose: () => void;
}) {
  const markPaid = useMarkJobPaid();

  return (
    <Dialog open={!!job} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>How did they pay?</DialogTitle>
          <DialogDescription>
            {job
              ? `${job.clientName} · ${format(parseISO(job.scheduled_date), "MMM d")}${
                  job.price ? ` · ${formatMoney(job.price)}` : ""
                }`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_METHODS.map((method) => (
            <Button
              key={method}
              variant="outline"
              disabled={markPaid.isPending}
              onClick={() => {
                if (!job) return;
                markPaid.mutate(
                  { id: job.id, date: job.scheduled_date, method },
                  { onSuccess: onClose },
                );
              }}
            >
              {PAYMENT_METHOD_LABELS[method]}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
