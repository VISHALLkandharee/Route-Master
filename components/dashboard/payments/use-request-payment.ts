"use client";

import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { useProfile } from "@/lib/queries/profile";
import { useRecordPaymentRequest, type PayableJob } from "@/lib/queries/payments";
import { paymentLinks, paymentNote, paymentRequestMessage } from "@/lib/payments";
import { smsHref } from "@/lib/sms/link";
import { trackGoal } from "@/lib/analytics";

/**
 * Opens the user's messaging app with the visit total and their payment
 * links filled in. The text goes from their own phone number.
 */
export function useRequestPayment() {
  const { data: profile } = useProfile();
  const record = useRecordPaymentRequest();
  const router = useRouter();

  return (job: PayableJob) => {
    if (!profile) return;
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

    const href = smsHref(
      job.client?.phone ?? "",
      paymentRequestMessage({
        clientName: job.client?.full_name ?? "",
        businessName,
        amount: job.price,
        visitDate: job.scheduled_date,
        today: format(new Date(), "yyyy-MM-dd"),
        links,
      }),
    );
    if (!href) {
      toast.error("This client's phone number can't receive texts.");
      return;
    }

    trackGoal("payment_request_opened");
    record.mutate({ id: job.id, date: job.scheduled_date });
    window.location.href = href;
  };
}
