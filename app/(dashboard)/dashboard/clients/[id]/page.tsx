"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ArrowLeft, CalendarPlus, MapPin, MessageSquare, Pencil, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCanChange, useFormLink } from "@/components/dashboard/plan-gate";
import { ClientFormSheet } from "@/components/dashboard/clients/client-form-sheet";
import { ClientStanding } from "@/components/dashboard/clients/client-standing";
import { useClientVisitStats } from "@/lib/queries/rebooking";
import { useTextClient } from "@/components/dashboard/use-text-client";
import { PageTransition } from "@/components/dashboard/page-transition";
import { PaymentBadge } from "@/components/dashboard/payments/payment-badge";
import { PetsAtStop } from "@/components/dashboard/pet-list";
import { formatClock, telHref } from "@/lib/format";
import { savedPositionUrl } from "@/lib/maps/google-maps-directions";
import { formatMoney } from "@/lib/payments";
import { activePets, petsForVisit } from "@/lib/pets";
import { useClients } from "@/lib/queries/clients";
import { CLIENT_VISIT_LIMIT, useClientVisits, usePastVisits } from "@/lib/queries/jobs";
import { useProfile } from "@/lib/queries/profile";
import { lastVisitFor, standingFor } from "@/lib/rebooking";
import { smsHref } from "@/lib/sms/link";

const STATUS_LABELS: Record<string, string> = {
  pending: "Booked",
  in_progress: "In progress",
  completed: "Done",
  cancelled: "Cancelled",
};

/** Everything about one client: how to reach them, their pets and past visits. */
export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const { data: clients, isLoading, isError } = useClients();
  const { data: visits, isLoading: visitsLoading, isError: visitsError } = useClientVisits(id);
  const { data: profile } = useProfile();
  const { data: stats } = useClientVisitStats();
  const { data: pastVisits } = usePastVisits();
  const canChange = useCanChange();
  const formLink = useFormLink();
  const [editOpen, setEditOpen] = useState(false);
  const textClient = useTextClient();
  const client = clients?.find((item) => item.id === id);
  const today = format(new Date(), "yyyy-MM-dd");

  if (!client) {
    return (
      <PageTransition>
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8 space-y-4">
          <BackLink />
          {isLoading ? (
            <Skeleton className="h-40 w-full rounded-xl" />
          ) : (
            <p className="text-sm text-gray-600">
              {isError ? "Could not load this client. Please try again." : "This client is no longer in your list."}
            </p>
          )}
        </div>
      </PageTransition>
    );
  }

  const done = (visits ?? []).filter((visit) => visit.status === "completed");
  const upcoming = (visits ?? [])
    .filter((visit) => visit.scheduled_date >= today && ["pending", "in_progress"].includes(visit.status))
    .reverse();
  const past = (visits ?? []).filter((visit) => !upcoming.includes(visit));
  const lastVisit = lastVisitFor(client, { last_visit: done[0]?.scheduled_date ?? null });
  // Unknown while a past visit still waits for "did it happen?".
  const standing =
    !stats || pastVisits?.some((visit) => visit.client_id === id) ? null : standingFor(client, stats.get(id), today);
  const total = done.reduce((sum, visit) => sum + (visit.price ?? 0), 0);
  const isComplete = !!visits && visits.length < CLIENT_VISIT_LIMIT;
  const call = telHref(client.phone);
  const canText = !!smsHref(client.phone, "");
  const pets = activePets(client.pets);
  const mapUrl = savedPositionUrl(client);

  return (
    <PageTransition>
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <BackLink />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
          <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight text-gray-900">{client.full_name}</h1>
            <ClientStanding standing={standing} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => canChange() && setEditOpen(true)}>
              <Pencil className="mr-1.5 h-4 w-4" />
              Edit
            </Button>
            <Button asChild>
              <Link href={`/dashboard/jobs?client=${client.id}`} onClick={formLink}>
                <CalendarPlus className="mr-1.5 h-4 w-4" />
                Book
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap gap-2">
          {call && (
            <Button variant="outline" asChild>
              <a href={call}>
                <Phone className="mr-1.5 h-4 w-4" />
                Call {client.phone}
              </a>
            </Button>
          )}
          {canText && (
            <Button
              variant="outline"
              onClick={() => textClient({ clientName: client.full_name, phone: client.phone, message: "" })}
            >
              <MessageSquare className="mr-1.5 h-4 w-4" />
              Text
            </Button>
          )}
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-sm text-gray-600">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {client.address}
            {mapUrl ? (
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block font-medium text-blue-700 underline-offset-2 hover:underline"
              >
                Check the pin on the map
              </a>
            ) : (
              <span className="mt-1 block text-amber-800">Not found on the map yet. Check the address.</span>
            )}
          </span>
        </p>
        {client.notes && (
          <p className="mt-3 whitespace-pre-wrap break-words rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-sm text-amber-950">
            {client.notes}
          </p>
        )}
        <PetsAtStop pets={pets} date={today} />

        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-gray-100 pt-4">
          <Fact label="Last visit" value={lastVisit ? format(parseISO(lastVisit), "MMM d, yyyy") : "None yet"} />
          <Fact label="Visits done" value={visits ? `${done.length}${isComplete ? "" : "+"}` : "…"} />
          <Fact label="Total" value={visits ? `${formatMoney(total)}${isComplete ? "" : "+"}` : "…"} />
        </dl>
        </div>

        <div className="space-y-6">

        {visitsError && (
          <p role="alert" className="text-sm text-red-600">
            Could not load the visits. Please try again.
          </p>
        )}
        {visitsLoading && <Skeleton className="h-32 w-full rounded-xl" />}
        {visits?.length === 0 && <p className="text-sm text-gray-600">No visits in Routemaster yet.</p>}
        {[
          { title: "Coming up", list: upcoming },
          { title: "History", list: past },
        ].map(
          ({ title, list }) =>
            list.length > 0 && (
              <section key={title}>
                <h2 className="mb-2 font-semibold text-gray-900">{title}</h2>
                <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
                  {list.map((visit) => {
                    const names = petsForVisit(client.pets, visit.pet_ids).map((pet) => pet.name);
                    return (
                      <li key={visit.id} className="p-4 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-gray-900">
                            {format(parseISO(visit.scheduled_date), "EEE, MMM d, yyyy")},{" "}
                            {formatClock(visit.scheduled_time)}
                          </span>
                          <Badge variant="outline">{STATUS_LABELS[visit.status]}</Badge>
                          <PaymentBadge job={visit} trackedSince={profile?.payments_tracked_since} />
                        </div>
                        <p className="mt-1 text-sm text-gray-600">
                          {visit.title}
                          {names.length > 0 && pets.length > 1 && ` · ${names.join(", ")}`}
                          {visit.price !== null && ` · ${formatMoney(visit.price)}`}
                        </p>
                        {visit.notes && (
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-gray-600">{visit.notes}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
        )}
        {!!visits && !isComplete && (
          <p className="text-xs text-gray-500">Showing the {CLIENT_VISIT_LIMIT} newest visits.</p>
        )}
        </div>
        </div>

        <ClientFormSheet open={editOpen} onOpenChange={setEditOpen} client={client} />
      </div>
    </PageTransition>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/clients" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      All clients
    </Link>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-0.5 break-words font-semibold text-gray-900">{value}</dd>
    </div>
  );
}
