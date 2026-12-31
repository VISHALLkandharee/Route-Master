"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trackGoal } from "@/lib/analytics";
import { billingAction } from "@/lib/billing";
import { SUPPORT_EMAIL, paymentsOpen } from "@/lib/payments-open";

type Destination = "portal" | "monthly" | "yearly";

const PRICE_IDS = {
  monthly: process.env.NEXT_PUBLIC_STRIPE_MONTHLY_PRICE_ID,
  yearly: process.env.NEXT_PUBLIC_STRIPE_YEARLY_PRICE_ID,
};

/** Asks the server for a Stripe page to open. Throws a message to show. */
async function requestStripeUrl(destination: Destination): Promise<string> {
  const fallback =
    destination === "portal"
      ? "Could not open billing. Please try again, or contact support."
      : "Could not start checkout. You have not been charged. Please try again.";

  let response: Response;
  try {
    response =
      destination === "portal"
        ? await fetch("/api/stripe/portal", { method: "POST" })
        : await fetch("/api/stripe/create-checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              priceId: PRICE_IDS[destination],
              billingCycle: destination,
            }),
          });
  } catch {
    throw new Error(fallback);
  }

  // A server crash can answer with an empty or HTML body.
  const data: { url?: string; error?: string } | null = await response
    .json()
    .catch(() => null);
  if (!response.ok || !data?.url) throw new Error(data?.error ?? fallback);
  return data.url;
}

interface BillingActionsProps {
  status: string | undefined;
  /** Off where the page already says how the plan stands. */
  showStatus?: boolean;
}

export function BillingActions({ status, showStatus = true }: BillingActionsProps) {
  const [opening, setOpening] = useState<Destination | null>(null);

  const open = async (destination: Destination) => {
    setOpening(destination);
    try {
      const url = await requestStripeUrl(destination);
      if (destination !== "portal") {
        trackGoal("checkout_started", { cycle: destination });
      }
      window.location.href = url;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      setOpening(null);
    }
  };

  const label = (destination: Destination, text: string) =>
    opening === destination ? (
      <>
        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
        Opening...
      </>
    ) : (
      text
    );

  const action = billingAction(status);

  if (action === "manage") {
    return (
      <div className="space-y-4">
        <div className="bg-green-50 border border-green-100 rounded-xl px-4 py-3">
          <p className="text-sm font-semibold text-green-800">
            Active Subscription
          </p>
          <p className="text-xs text-green-600 mt-0.5">
            See your next payment, change your card or cancel in Manage Subscription
          </p>
        </div>
        <Button
          variant="outline"
          className="w-full"
          disabled={opening !== null}
          onClick={() => void open("portal")}
        >
          {label("portal", "Manage Subscription")}
        </Button>
      </div>
    );
  }

  if (action === "fix_payment") {
    return (
      <div className="space-y-4">
        {showStatus && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <p className="text-sm font-semibold text-red-800">Payment failed</p>
            <p className="text-xs text-red-600 mt-0.5">
              Update your card to keep your access. Your plan stays the same.
            </p>
          </div>
        )}
        <Button
          className="w-full"
          disabled={opening !== null}
          onClick={() => void open("portal")}
        >
          {label("portal", "Update card")}
        </Button>
      </div>
    );
  }

  // No checkout until a payment provider is live: a groomer would land on a
  // page that can't take their card.
  if (!paymentsOpen()) {
    return (
      <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
        <p className="text-sm font-semibold text-blue-900">
          Paid plans aren&apos;t open yet
        </p>
        <p className="text-xs text-blue-800 mt-0.5">
          Your free trial needs no card. Routemaster Pro will be $19 a month or
          $190 a year. Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
            {SUPPORT_EMAIL}
          </a>{" "}
          and we&apos;ll tell you as soon as you can subscribe.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {showStatus && (
        <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
          <p className="text-sm font-semibold text-amber-800">Free Trial</p>
          <p className="text-xs text-amber-600 mt-0.5">
            Upgrade to keep access to all features
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="border border-gray-200 rounded-xl p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">Monthly</p>
          <p className="text-2xl font-bold text-gray-900">$19</p>
          <p className="text-xs text-gray-400 mb-3">per month</p>
          <Button
            className="w-full"
            size="sm"
            disabled={opening !== null}
            onClick={() => void open("monthly")}
          >
            {label("monthly", "Upgrade")}
          </Button>
        </div>
        <div className="border-2 border-blue-600 rounded-xl p-4 text-center relative">
          <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
            <span className="bg-blue-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
              SAVE 17%
            </span>
          </div>
          <p className="text-xs text-gray-500 mb-1">Yearly</p>
          <p className="text-2xl font-bold text-gray-900">$190</p>
          <p className="text-xs text-gray-400 mb-3">per year</p>
          <Button
            className="w-full"
            size="sm"
            disabled={opening !== null}
            onClick={() => void open("yearly")}
          >
            {label("yearly", "Upgrade")}
          </Button>
        </div>
      </div>
    </div>
  );
}
