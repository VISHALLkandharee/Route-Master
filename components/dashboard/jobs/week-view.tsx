"use client";

import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DateJump } from "@/components/dashboard/date-jump";
import { formatClock } from "@/lib/format";
import { useWeekVisits } from "@/lib/queries/jobs";

interface WeekViewProps {
  date: string;
  onDateChange: (date: string) => void;
  onOpenDay: (date: string) => void;
}

/** Seven days at a glance. Tap a day to see and change its visits. */
export function WeekView({ date, onDateChange, onOpenDay }: WeekViewProps) {
  const start = startOfWeek(parseISO(date));
  const days = Array.from({ length: 7 }, (_, index) => format(addDays(start, index), "yyyy-MM-dd"));
  const today = format(new Date(), "yyyy-MM-dd");
  const { data: visits, isLoading, isError } = useWeekVisits(days[0], days[6]);
  const move = (offset: number) => onDateChange(format(addDays(parseISO(date), offset), "yyyy-MM-dd"));

  return (
    <div>
      <div className="flex items-center justify-between bg-white border border-gray-100 rounded-xl p-3 mb-6">
        <Button variant="ghost" size="icon" aria-label="Previous week" onClick={() => move(-7)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <div className="text-center">
          <p className="font-semibold text-gray-900">
            {format(parseISO(days[0]), "MMM d")} to {format(parseISO(days[6]), "MMM d")}
          </p>
          <DateJump value={date} onChange={onDateChange} />
        </div>
        <Button variant="ghost" size="icon" aria-label="Next week" onClick={() => move(7)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      {isError && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          Could not load this week. Check your connection and try again.
        </p>
      )}
      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <ul className="space-y-2">
          {days.map((day) => {
            const list = (visits ?? []).filter((visit) => visit.scheduled_date === day);
            const open = list.filter((visit) => visit.status !== "cancelled");
            return (
              <li key={day}>
                <button
                  type="button"
                  onClick={() => onOpenDay(day)}
                  className={`flex w-full items-start gap-4 rounded-xl border bg-white p-4 text-left hover:border-blue-300 ${
                    day === today ? "border-blue-400" : "border-gray-100"
                  }`}
                >
                  <span className="w-12 shrink-0 text-center">
                    <span className="block text-xs text-gray-500">{format(parseISO(day), "EEE")}</span>
                    <span className="block text-lg font-semibold text-gray-900">{format(parseISO(day), "d")}</span>
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    {list.length === 0 ? (
                      <span className="text-gray-400">No visits</span>
                    ) : (
                      list.map((visit) => (
                        <span
                          key={visit.id}
                          className={`block truncate ${
                            visit.status === "cancelled"
                              ? "text-gray-400 line-through"
                              : visit.status === "completed"
                                ? "text-green-700"
                                : "text-gray-900"
                          }`}
                        >
                          {formatClock(visit.scheduled_time)} {visit.client?.full_name ?? visit.title}
                          {visit.status === "completed" && " · done"}
                        </span>
                      ))
                    )}
                  </span>
                  {open.length > 0 && (
                    <span className="shrink-0 text-xs text-gray-500">
                      {open.length} visit{open.length === 1 ? "" : "s"}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
