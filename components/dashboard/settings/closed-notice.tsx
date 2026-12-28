"use client";

import { Loader2, Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { BillingActions } from "@/components/dashboard/settings/billing-actions";
import { closedNotice, type Plan } from "@/lib/plan-notice";

/** Says why they can only look, with what changes that right there. */
export function ClosedNotice({ plan }: { plan: Plan }) {
  const notice = closedNotice(plan);
  if (!notice) return null;

  return (
    <Card className="ring-2 ring-blue-600">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50">
            <Lock className="h-5 w-5 text-blue-700" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-gray-900">{notice.title}</h2>
            <p className="mt-1 text-sm text-gray-700">{notice.body}</p>
          </div>
        </div>
        <BillingActions status={plan.subscription_status} showStatus={false} />
      </CardContent>
    </Card>
  );
}

/** Shown on the way back from Stripe, until it has told us about the payment. */
export function ConfirmingPayment({ isLate }: { isLate: boolean }) {
  return (
    <Card role="status">
      <CardContent className="flex items-start gap-3 p-5 sm:p-6">
        <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-blue-700" aria-hidden="true" />
        <div>
          <p className="font-semibold text-gray-900">Confirming your payment</p>
          <p className="mt-1 text-sm text-gray-700">
            {isLate
              ? "This is taking longer than usual. Please don't pay again. Reload this page in a few minutes, or contact support if it stays like this."
              : "This usually takes a few seconds. You can carry on as soon as it's done."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
