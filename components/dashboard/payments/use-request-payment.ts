"use client";

import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { useTextClient } from "@/components/dashboard/use-text-client";
import { useCanChange } from "@/components/dashboard/plan-gate";
import { useProfile } from "@/lib/queries/profile";
import { useRecordPaymentRequest, type PayableJob } from "@/lib/queries/payments";
import { paymentLinks, paymentNote, paymentRequestMessage } from "@/lib/payments";
import { trackGoal } from "@/lib/analytics";

/**
 * Writes a text with the visit total and the user's payment links, to send
 * from their own phone. The visit counts as asked for once the text was
 * opened or copied, not before.
 */
export function useRequestPayment() {
  const { data: profile } = useProfile();
  const record = useRecordPaymentRequest();
  const router = useRouter();
  const canChange = useCanChange();
  const textClient = useTextClient();

  return (job: PayableJob) => {
    if (!canChange()) return;
    if (!profile) {
      toast.error("Your details are still loading. Try again in a moment.");
      return;
    }
    if (!job.price || job.price <= 0) {
      toast.error("Add a price to this job first: open it in Jobs and choose Edit.");
      return;
    }

    const businessName = profile.business_name || profile.full_name;
    const links = paymentLinks(profile, job.price, paymentNote(businessName, job.scheduled_date));
    if (links.length === 0) {
      toast.info("Add how clients can pay you (Venmo, Cash App, PayPal or a link) in Settings first.", {
        action: { label: "Open Settings", onClick: () => router.push("/dashboard/settings#payments") },
      });
      return;
    }

    const askedAt = job.payment_requested_at;
    const name = job.client?.full_name ?? "this client";
    textClient({
      title: askedAt ? `Remind ${name} to pay` : `Ask ${name} to pay`,
      note: askedAt ? `You last asked on ${format(new Date(askedAt), "MMM d")}.` : undefined,
      clientName: name,
      phone: job.client?.phone ?? "",
      message: paymentRequestMessage({
        clientName: job.client?.full_name ?? "",
        businessName,
        amount: job.price,
        visitDate: job.scheduled_date,
        today: format(new Date(), "yyyy-MM-dd"),
        askedBefore: !!askedAt,
        links,
      }),
      onHandedOver: () => {
        trackGoal("payment_request_opened");
        record.mutate({ id: job.id, date: job.scheduled_date });
      },
    });
  };
}
