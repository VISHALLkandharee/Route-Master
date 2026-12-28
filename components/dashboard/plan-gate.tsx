"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { billingAction } from "@/lib/billing";
import { onPlanEnded } from "@/lib/plan-ended";
import { closedNotice, type Plan } from "@/lib/plan-notice";

interface PlanGateValue {
  isReadOnly: boolean;
  canChange: () => boolean;
}

const PlanGateContext = createContext<PlanGateValue>({ isReadOnly: false, canChange: () => true });

const NO_ACCESS: Plan = { subscription_status: "trial", trial_ends_at: null };

/**
 * After a trial or plan ends, people can look at their data but not change it.
 * The database enforces that; this explains it at the button they pressed.
 */
export function PlanGate({ plan, children }: { plan: Plan; children: React.ReactNode }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const notice = closedNotice(plan);

  useEffect(
    () =>
      onPlanEnded(() => {
        setIsOpen(true);
        // This page was opened before the plan ended.
        router.refresh();
      }),
    [router],
  );

  const canChange = () => {
    // Asked at the press, because a trial can end while the page is open.
    if (closedNotice(plan) === null) return true;
    setIsOpen(true);
    return false;
  };

  const shown = notice ?? closedNotice(NO_ACCESS);

  return (
    <PlanGateContext.Provider value={{ isReadOnly: notice !== null, canChange }}>
      {children}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{shown?.title}</DialogTitle>
            <DialogDescription>{shown?.body}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Keep looking
            </Button>
            <Button asChild>
              <Link href="/dashboard/settings?upgrade=true" onClick={() => setIsOpen(false)}>
                {billingAction(plan.subscription_status) === "fix_payment" ? "Update card" : "See plans"}
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PlanGateContext.Provider>
  );
}

/** True when this person can only look. */
export const useIsReadOnly = () => useContext(PlanGateContext).isReadOnly;

/**
 * Returns a check to run before anything that changes data or writes to a
 * client. When the plan has ended it says so and returns false.
 */
export const useCanChange = () => useContext(PlanGateContext).canChange;

/** For links that open a form: stays on the page when the form can't be used. */
export function useFormLink() {
  const canChange = useCanChange();
  return (event: React.MouseEvent) => {
    if (!canChange()) event.preventDefault();
  };
}
