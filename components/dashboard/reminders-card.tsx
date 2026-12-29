"use client";

import { addDays, format } from "date-fns";
import { BellRing, CheckCircle2, MessageSquare, Phone, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTextClient } from "@/components/dashboard/use-text-client";
import { trackGoal } from "@/lib/analytics";
import { opensTexts } from "@/lib/device";
import { formatClock, telHref } from "@/lib/format";
import { petsForVisit } from "@/lib/pets";
import { useProfile } from "@/lib/queries/profile";
import { useMarkReminded, useTomorrowVisits, type TomorrowVisit } from "@/lib/queries/reminders";
import { reminderMessage } from "@/lib/reminders";
import { useCanChange } from "@/components/dashboard/plan-gate";

/**
 * Tomorrow's clients, to remind one by one from the groomer's own phone.
 * Hidden when tomorrow is empty.
 */
export function RemindersCard() {
  const { data: visits, isError } = useTomorrowVisits();
  const { data: profile } = useProfile();
  const markReminded = useMarkReminded();

  if (isError || !visits || visits.length === 0) return null;
  const reminded = visits.filter((visit) => visit.reminder_texted_at || visit.reminder_emailed_at).length;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 font-semibold text-gray-900">
            <BellRing className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Tomorrow&apos;s reminders
          </h2>
          <p className="mt-0.5 text-sm text-gray-600">
            {format(addDays(new Date(), 1), "EEEE, MMMM d")}: {reminded} of {visits.length} reminded
          </p>
        </div>
        <ul className="divide-y divide-gray-100">
          {visits.map((visit) => (
            <ReminderRow
              key={visit.id}
              visit={visit}
              businessName={profile?.business_name || profile?.full_name || ""}
              disabled={!profile}
              onReminded={(value) => markReminded.mutate({ id: visit.id, reminded: value })}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function ReminderRow({
  visit,
  businessName,
  disabled,
  onReminded,
}: {
  visit: TomorrowVisit;
  businessName: string;
  disabled: boolean;
  onReminded: (reminded: boolean) => void;
}) {
  const textClient = useTextClient();
  const canChange = useCanChange();
  const client = visit.client;
  const name = client?.full_name ?? visit.title;
  const petNames = petsForVisit(client?.pets, visit.pet_ids).map((pet) => pet.name);
  const callFirst = client?.preferred_contact === "call";
  const callHref = client ? telHref(client.phone) : null;
  const canReach = !!callHref && client?.preferred_contact !== "none";
  // On a computer a call link does nothing, so the groomer dials and says so.
  const onComputer = !opensTexts(navigator);
  const callOrMark = (event: React.MouseEvent) => {
    if (canChange()) onReminded(true);
    else event.preventDefault();
  };
  const isReminded = !!(visit.reminder_texted_at || visit.reminder_emailed_at);

  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-gray-900">{name}</p>
        <p className="truncate text-sm text-gray-600">
          {formatClock(visit.scheduled_time)}
          {petNames.length > 0 && `, ${petNames.join(", ")}`}
          {canReach && callFirst && `, call ${client?.phone}`}
        </p>
        {isReminded && (
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-green-800">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {[visit.reminder_texted_at && "Reminded by you", visit.reminder_emailed_at && "Emailed"]
              .filter(Boolean)
              .join(", ")}
            {visit.reminder_texted_at && (
              <Button
                size="xs"
                variant="outline"
                className="ml-0.5 h-8 text-gray-900 md:h-7"
                aria-label={`Undo reminded for ${name}`}
                onClick={() => canChange() && onReminded(false)}
              >
                <Undo2 aria-hidden="true" />
                Undo
              </Button>
            )}
          </div>
        )}
      </div>
      {client && canReach && !disabled ? (
        callFirst ? (
          <Button size="sm" variant={isReminded ? "outline" : "default"} asChild={!onComputer} onClick={callOrMark}>
            {onComputer ? (
              "Mark as called"
            ) : (
              <a href={callHref} aria-label={`Call ${name}`}>
                <Phone className="h-3.5 w-3.5" />
                Call
              </a>
            )}
          </Button>
        ) : (
          <Button
            size="sm"
            variant={isReminded ? "outline" : "default"}
            aria-label={`Text ${name}`}
            onClick={() =>
              canChange() &&
              textClient({
                clientName: name,
                phone: client.phone,
                message: reminderMessage(visit, client.full_name, petNames, businessName),
                onHandedOver: () => {
                  trackGoal("visit_reminder_opened");
                  onReminded(true);
                },
              })
            }
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Text
          </Button>
        )
      ) : (
        <span className="shrink-0 text-xs text-gray-600">
          {client?.preferred_contact === "none" ? "Asked not to be contacted" : disabled ? "" : "No valid phone"}
        </span>
      )}
    </li>
  );
}
