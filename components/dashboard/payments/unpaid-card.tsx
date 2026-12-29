"use client";

import { useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { CheckCircle2, DollarSign, MessageSquare, Undo2, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useUndoPaymentRequest, useUnpaidJobs, UNPAID_LIMIT, type UnpaidJob } from "@/lib/queries/payments";
import { useProfile } from "@/lib/queries/profile";
import { formatMoney, hasPaymentOption } from "@/lib/payments";
import { useRequestPayment } from "@/components/dashboard/payments/use-request-payment";
import {
  MarkPaidDialog,
  type MarkPaidTarget,
} from "@/components/dashboard/payments/mark-paid-dialog";
import { PriceDialog } from "@/components/dashboard/payments/price-dialog";
import { useCanChange } from "@/components/dashboard/plan-gate";

const COLLAPSED_COUNT = 5;

/**
 * Completed visits with no payment recorded, newest first. Shown only when
 * there is money to collect.
 */
export function UnpaidCard() {
  const { data: jobs, isError } = useUnpaidJobs();
  const { data: profile } = useProfile();
  const requestPayment = useRequestPayment();
  const canChange = useCanChange();
  const undoAsked = useUndoPaymentRequest();
  const [expanded, setExpanded] = useState(false);
  const [pricing, setPricing] = useState<UnpaidJob | null>(null);
  const [paying, setPaying] = useState<MarkPaidTarget | null>(null);

  if (isError || !jobs || jobs.length === 0) return null;

  const total = jobs.reduce((sum, job) => sum + (job.price ?? 0), 0);
  const shown = expanded ? jobs : jobs.slice(0, COLLAPSED_COUNT);
  const priced = jobs.filter((job) => job.price !== null).length;
  const noPrice = jobs.length - priced;
  const more = jobs.length >= UNPAID_LIMIT;

  return (
    <Card className="border-amber-100">
      <CardContent className="p-5">
        <div className="mb-4">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-600" />
            Unpaid visits
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {more && priced > 0 ? "At least " : ""}
            {priced > 0 &&
              `${formatMoney(total)} to collect from ${priced}${more ? "+" : ""} completed visit${priced === 1 ? "" : "s"}`}
            {priced > 0 && noPrice > 0 && ". "}
            {noPrice > 0 && `${noPrice} finished visit${noPrice === 1 ? " has" : "s have"} no price yet`}
          </p>
          {profile && !hasPaymentOption(profile) && (
            <p className="text-xs text-amber-800 mt-2">
              <Link href="/dashboard/settings#payments" className="font-semibold underline">
                Add your Venmo, Cash App or PayPal
              </Link>{" "}
              to text clients a link with the amount filled in.
            </p>
          )}
        </div>

        <ul className="space-y-2">
          {shown.map((job) => (
            <li
              key={job.id}
              className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl flex-wrap sm:flex-nowrap"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">
                  {job.client?.full_name ?? job.title}
                </p>
                <p className="text-xs text-gray-500">
                  {format(parseISO(job.scheduled_date), "MMM d")} ·{" "}
                  {job.price === null ? "No price yet" : formatMoney(job.price)}
                </p>
                {job.payment_requested_at && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                    {`Asked ${format(new Date(job.payment_requested_at), "MMM d")}`}
                    <Button
                      size="xs"
                      variant="outline"
                      className="h-8 md:h-7"
                      aria-label={`Undo asked for ${job.client?.full_name ?? job.title}`}
                      disabled={undoAsked.isPending}
                      onClick={() => canChange() && undoAsked.mutate({ id: job.id, date: job.scheduled_date })}
                    >
                      <Undo2 aria-hidden="true" />
                      Undo
                    </Button>
                  </div>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                {job.price === null ? (
                  <Button size="sm" variant="outline" onClick={() => canChange() && setPricing(job)}>
                    <DollarSign className="w-3.5 h-3.5 mr-1" />
                    Add price
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => requestPayment(job)}>
                    <MessageSquare className="w-3.5 h-3.5 mr-1" />
                    {job.payment_requested_at ? "Remind" : "Request"}
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() =>
                    canChange() &&
                    setPaying({
                      id: job.id,
                      scheduled_date: job.scheduled_date,
                      price: job.price,
                      clientName: job.client?.full_name ?? job.title,
                    })
                  }
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  Paid
                </Button>
              </div>
            </li>
          ))}
        </ul>

        {jobs.length > COLLAPSED_COUNT && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-3 text-xs font-medium text-blue-600 hover:underline"
          >
            {expanded ? "Show fewer" : `Show all ${jobs.length}${more ? "+" : ""}`}
          </button>
        )}
      </CardContent>

      <PriceDialog key={pricing?.id} job={pricing} onClose={() => setPricing(null)} />
      <MarkPaidDialog job={paying} onClose={() => setPaying(null)} />
    </Card>
  );
}
