import { format, parseISO } from "date-fns";
import { AlertTriangle } from "lucide-react";
import { formatClock } from "@/lib/format";
import type { BookedVisit } from "@/lib/queries/jobs";

export interface VisitProblems {
  /** The visit's own date and time, when they are already over. */
  passed: { scheduled_date: string; scheduled_time: string } | null;
  overlaps: BookedVisit[];
}

export const hasProblems = ({ passed, overlaps }: VisitProblems) => !!passed || overlaps.length > 0;

/** What is wrong with the chosen time, in the form and again before saving. */
export function VisitProblemList({ passed, overlaps }: VisitProblems) {
  return (
    <div className="space-y-2 text-left text-sm text-amber-950">
      {passed && (
        <p className="font-semibold">
          This time has already passed: {format(parseISO(passed.scheduled_date), "EEE, MMM d")} at{" "}
          {formatClock(passed.scheduled_time)}.
        </p>
      )}
      {overlaps.length > 0 && (
        <div>
          <p className="font-semibold">You already have a visit at this time:</p>
          <ul className="mt-1 space-y-0.5">
            {overlaps.slice(0, 3).map((visit) => (
              <li key={visit.id}>
                {visit.client?.full_name ?? "Client"}, {format(parseISO(visit.scheduled_date), "MMM d")} at{" "}
                {formatClock(visit.scheduled_time)} for {visit.estimated_duration} min
                {visit.status === "completed" && " (done)"}
              </li>
            ))}
            {overlaps.length > 3 && <li>and {overlaps.length - 3} more</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export function VisitWarningBox(problems: VisitProblems) {
  if (!hasProblems(problems)) return null;
  return (
    <div role="alert" className="flex gap-3 rounded-lg border-2 border-amber-500 bg-amber-100 px-3 py-3">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
      <VisitProblemList {...problems} />
    </div>
  );
}
