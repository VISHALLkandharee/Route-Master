import { format, parseISO } from "date-fns";
import { dueLabel, type ClientStanding as Standing } from "@/lib/rebooking";

/** Booked, due again or not due yet. The colour only backs up the words. */
export function ClientStanding({ standing }: { standing: Standing | null }) {
  if (!standing) return null;
  if (standing.kind === "due") {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
        {dueLabel(standing.daysOverdue)}
      </span>
    );
  }
  if (standing.kind === "booked" && standing.date === format(new Date(), "yyyy-MM-dd")) {
    return <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Visit today</span>;
  }
  const day = format(parseISO(standing.date), "MMM d");
  return standing.kind === "booked" ? (
    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Booked {day}</span>
  ) : (
    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">Due {day}</span>
  );
}
