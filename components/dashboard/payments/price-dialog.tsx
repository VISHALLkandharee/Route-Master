"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parsePrice } from "@/lib/payments";
import { useSetJobPrice, type UnpaidJob } from "@/lib/queries/payments";

/** Add the price of a finished visit. 0 means it was free. */
export function PriceDialog({ job, onClose }: { job: UnpaidJob | null; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const save = useSetJobPrice();
  const price = parsePrice(amount);

  return (
    <Dialog open={!!job} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>What did this visit cost?</DialogTitle>
          <DialogDescription>
            {job ? `${job.client?.full_name ?? job.title} · ${format(parseISO(job.scheduled_date), "MMM d")}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!job || price === null) return;
            save.mutate({ id: job.id, date: job.scheduled_date, price }, { onSuccess: onClose });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="visit_price">Price ($)</Label>
            <Input
              id="visit_price"
              inputMode="decimal"
              placeholder="85.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            <p className="text-xs text-gray-500">Enter 0 if it was free.</p>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={price === null || save.isPending}>
              {save.isPending ? "Saving..." : "Save price"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
