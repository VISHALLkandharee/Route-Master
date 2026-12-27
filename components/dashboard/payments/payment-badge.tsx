import { Badge } from "@/components/ui/badge";
import {
  PAYMENT_METHOD_LABELS,
  paymentState,
  type PaymentFields,
  type PaymentMethod,
} from "@/lib/payments";

/** "Paid · Venmo", "Unpaid", "Payment asked" or "No price"; nothing when there is nothing to collect. */
export function PaymentBadge({
  job,
  trackedSince,
}: {
  job: PaymentFields & {
    payment_method: PaymentMethod | null;
    payment_requested_at: string | null;
  };
  trackedSince: string | null | undefined;
}) {
  const state = paymentState(job, trackedSince);

  if (state === "paid") {
    return (
      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
        Paid{job.payment_method ? ` · ${PAYMENT_METHOD_LABELS[job.payment_method]}` : ""}
      </Badge>
    );
  }
  if (state === "unpaid") {
    return (
      <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
        {job.payment_requested_at ? "Payment asked" : "Unpaid"}
      </Badge>
    );
  }
  if (state === "no_price") {
    return (
      <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
        No price
      </Badge>
    );
  }
  return null;
}
