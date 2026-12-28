"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { usePastVisits, useSettlePastVisits } from "@/lib/queries/jobs";
import { useCanChange } from "@/components/dashboard/plan-gate";

const COLLAPSED_COUNT = 5;

/**
 * Past visits still marked as pending. Until the user says what happened, we
 * can't tell a no-show from a forgotten tap, so nothing is assumed.
 */
export function PastVisitsCard() {
  const { data: visits, isError } = usePastVisits();
  const settle = useSettlePastVisits();
  const canChange = useCanChange();
  const [expanded, setExpanded] = useState(false);

  if (isError || !visits || visits.length === 0) return null;
  // The visits being saved, and what was answered.
  const saving = settle.isPending ? settle.variables : undefined;
  const isSaving = (id: string, happened: boolean) =>
    saving?.happened === happened && saving.visits.some((visit) => visit.id === id);
  const shown = expanded ? visits : visits.slice(0, COLLAPSED_COUNT);

  return (
    <Card className="border-blue-100">
      <CardContent className="p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-gray-900">
              <CalendarCheck className="h-4 w-4 text-blue-600" />
              Did these visits happen?
            </h2>
            <p className="mt-0.5 text-xs text-gray-500">
              They were never marked as done. Your answer keeps your rebooking list right.
            </p>
          </div>
          {shown.length > 1 && (
            <Button
              size="sm"
              variant="outline"
              disabled={settle.isPending}
              onClick={() => canChange() && settle.mutate({ visits: shown, happened: true })}
            >
              All {shown.length} happened
            </Button>
          )}
        </div>
        <ul className="space-y-2">
          {shown.map((visit) => (
            <li key={visit.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-gray-50 p-3 sm:flex-nowrap">
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-sm font-semibold text-gray-900">
                  {visit.client?.full_name ?? visit.title}
                </p>
                <p className="text-xs text-gray-500">{format(parseISO(visit.scheduled_date), "EEE, MMM d")}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={settle.isPending}
                  onClick={() => canChange() && settle.mutate({ visits: [visit], happened: false })}
                >
                  {isSaving(visit.id, false) ? "Saving…" : "No-show"}
                </Button>
                <Button
                  size="sm"
                  disabled={settle.isPending}
                  onClick={() => canChange() && settle.mutate({ visits: [visit], happened: true })}
                >
                  {isSaving(visit.id, true) ? "Saving…" : "Yes, done"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {visits.length > COLLAPSED_COUNT && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-3 text-xs font-medium text-blue-600 hover:underline"
          >
            {expanded ? "Show fewer" : `Show all ${visits.length}`}
          </button>
        )}
      </CardContent>
    </Card>
  );
}
