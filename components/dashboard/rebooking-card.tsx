"use client";

import { useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { CalendarPlus, MapPin, MessageSquare, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useRebookingSuggestions } from "@/lib/queries/rebooking";
import { dueLabel, rebookingMessage } from "@/lib/rebooking";
import { smsHref } from "@/lib/sms/link";
import { formatDistance } from "@/lib/format";
import { useProfile } from "@/lib/queries/profile";
import { LastVisitDialog } from "@/components/dashboard/clients/last-visit-dialog";
import { useTextClient } from "@/components/dashboard/use-text-client";
import { trackGoal } from "@/lib/analytics";
import { useCanChange, useFormLink } from "@/components/dashboard/plan-gate";

/**
 * Clients who are due again and have nothing booked: the cheapest new
 * booking a solo operator can get. Clients near today's route come first.
 */
export function RebookingCard() {
  const { data, isLoading, isError } = useRebookingSuggestions();
  const { data: profile } = useProfile();
  const textClient = useTextClient();
  const canChange = useCanChange();
  const formLink = useFormLink();
  // Kept while the list is open: it shrinks as soon as the dates are saved.
  const [askingAbout, setAskingAbout] = useState<{ id: string; full_name: string }[]>([]);
  const unknown = data?.withoutLastVisit ?? [];

  if (isError) return null;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              Ready to rebook
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Clients due for their next visit with nothing booked
              {data?.hasRouteToday ? ". Those near today’s route are first." : "."}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : !data || data.suggestions.length === 0 ? (
          <p className="text-sm text-gray-400 py-4 text-center">
            Nobody is due right now. As you complete visits, clients who are due
            again will show up here.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.suggestions.map((s) => {
              const canText = !!smsHref(s.client.phone, "");
              return (
                <li
                  key={s.client.id}
                  className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl flex-wrap sm:flex-nowrap"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {s.client.full_name}
                      </p>
                      {s.nearRoute && (
                        <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200 gap-1">
                          <MapPin className="w-3 h-3" />
                          {s.distanceKm !== null ? `${formatDistance(s.distanceKm, profile?.timezone)} from today’s route` : "Near today’s route"}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Last visit {format(parseISO(s.lastVisit), "MMM d")} · {dueLabel(s.daysOverdue)}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {canText && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          canChange() &&
                          textClient({
                            clientName: s.client.full_name,
                            phone: s.client.phone,
                            message: rebookingMessage(s, data.businessName),
                            onHandedOver: () => trackGoal("rebooking_text_opened"),
                          })
                        }
                      >
                        <MessageSquare className="w-3.5 h-3.5 mr-1" />
                        Text
                      </Button>
                    )}
                    <Button size="sm" asChild>
                      <Link href={`/dashboard/jobs?client=${s.client.id}`} onClick={formLink}>
                        <CalendarPlus className="w-3.5 h-3.5 mr-1" />
                        Book
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {unknown.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3">
            <p className="text-xs text-gray-700">
              {unknown.length} client{unknown.length === 1 ? " has" : "s have"} no last visit yet, so we
              can’t tell when {unknown.length === 1 ? "they’re" : "each one is"} due.
            </p>
            <Button size="sm" variant="outline" onClick={() => canChange() && setAskingAbout(unknown)}>
              Add last visits
            </Button>
          </div>
        )}
        <LastVisitDialog
          open={askingAbout.length > 0}
          clients={askingAbout}
          onClose={() => setAskingAbout([])}
        />
      </CardContent>
    </Card>
  );
}
