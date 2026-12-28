"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMarkJobPaid } from "@/lib/queries/payments";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatMoney,
  parsePrice,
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
  const [amount, setAmount] = useState("");
  const askAmount = !!job && job.price === null;
  const price = parsePrice(amount);

  const close = () => {
    setAmount("");
    onClose();
  };

  return (
    <Dialog open={!!job} onOpenChange={(open) => !open && close()}>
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
        {askAmount && (
          <div className="space-y-1.5">
            <Label htmlFor="paid_amount">How much? ($)</Label>
            <Input
              id="paid_amount"
              inputMode="decimal"
              placeholder="85.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            <p className="text-xs text-gray-500">This visit has no price yet. Without one, it won’t count in your income.</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_METHODS.map((method) => (
            <Button
              key={method}
              variant="outline"
              disabled={markPaid.isPending || (askAmount && amount.trim() !== "" && price === null)}
              onClick={() => {
                if (!job) return;
                markPaid.mutate(
                  { id: job.id, date: job.scheduled_date, method, ...(askAmount && price !== null ? { price } : {}) },
                  { onSuccess: close },
                );
              }}
            >
              {markPaid.isPending && markPaid.variables.method === method
                ? "Saving..."
                : PAYMENT_METHOD_LABELS[method]}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
