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
      <div className="mb-5 flex items-center justify-between rounded-xl border border-gray-200 bg-white p-3">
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
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white lg:grid lg:grid-cols-7 lg:divide-x lg:divide-y-0">
          {days.map((day) => {
            const list = (visits ?? []).filter((visit) => visit.scheduled_date === day);
            const open = list.filter((visit) => visit.status !== "cancelled");
            const isToday = day === today;
            return (
              <li key={day} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenDay(day)}
                  aria-current={isToday ? "date" : undefined}
                  className={`flex h-full w-full items-start gap-4 p-4 text-left transition-colors hover:bg-blue-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 lg:min-h-72 lg:flex-col lg:gap-3 lg:p-3 ${
                    isToday ? "bg-blue-50" : ""
                  }`}
                >
                  <span className="w-12 shrink-0 text-center lg:flex lg:w-full lg:items-center lg:justify-between lg:text-left">
                    <span className={`block text-sm ${isToday ? "font-semibold text-blue-700" : "text-gray-600"}`}>
                      {format(parseISO(day), "EEE")}
                    </span>
                    <span
                      className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-base font-semibold tabular-nums lg:mx-0 ${
                        isToday ? "bg-blue-600 text-white" : "text-gray-900"
                      }`}
                    >
                      {format(parseISO(day), "d")}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 space-y-1.5 self-center text-sm lg:w-full lg:self-auto">
                    {list.length === 0 ? (
                      <span className="text-gray-500">No visits</span>
                    ) : (
                      list.map((visit) => (
                        <span
                          key={visit.id}
                          className={`block truncate lg:whitespace-normal lg:break-words ${
                            visit.status === "cancelled"
                              ? "text-gray-500 line-through"
                              : visit.status === "completed"
                                ? "text-green-800"
                                : "text-gray-900"
                          }`}
                        >
                          <span className="font-semibold tabular-nums">{formatClock(visit.scheduled_time)}</span>{" "}
                          {visit.client?.full_name ?? visit.title}
                          {visit.status === "completed" && " · done"}
                        </span>
                      ))
                    )}
                  </span>
                  {open.length > 0 && (
                    <span className="shrink-0 self-center text-xs text-gray-600 lg:self-auto">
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
