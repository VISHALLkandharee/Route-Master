"use client";

import { useEffect, useRef } from "react";
import { Loader2, Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { BillingActions } from "@/components/dashboard/settings/billing-actions";
import { CLOSED_NOTICE_ID, pageLabel } from "@/components/dashboard/sidebar-nav";
import { closedNotice, type Plan } from "@/lib/plan-notice";

interface ClosedNoticeProps {
  plan: Plan;
  /** The page they tried to open, from the address. */
  from: string | null;
}

/** Says why the rest of the app is closed, with what opens it right there. */
export function ClosedNotice({ plan, from }: ClosedNoticeProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const page = pageLabel(from);

  // They were sent here from another page: bring the reason into view.
  useEffect(() => {
    if (page) heading.current?.focus();
  }, [page]);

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
            <h2
              ref={heading}
              id={CLOSED_NOTICE_ID}
              tabIndex={-1}
              className="scroll-mt-28 text-lg font-bold text-gray-900 outline-none"
            >
              {notice.title}
            </h2>
            {page && <p className="mt-1 text-sm font-medium text-gray-900">That&apos;s why {page} didn&apos;t open.</p>}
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
              : "This usually takes a few seconds. Your clients and jobs open as soon as it's done."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
