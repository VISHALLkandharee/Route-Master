"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Navigation,
  Plus,
  UserPlus,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardStats, type DashboardStats } from "@/lib/queries/dashboard";
import { usePastVisits } from "@/lib/queries/jobs";
import { useUnpaidJobs } from "@/lib/queries/payments";
import { useRebookingSuggestions } from "@/lib/queries/rebooking";
import { formatClock } from "@/lib/format";
import { formatMoney } from "@/lib/payments";
import { PageTransition } from "@/components/dashboard/page-transition";
import { RebookingCard } from "@/components/dashboard/rebooking-card";
import { RemindersCard } from "@/components/dashboard/reminders-card";
import { UnpaidCard } from "@/components/dashboard/payments/unpaid-card";
import { PastVisitsCard } from "@/components/dashboard/past-visits-card";
import { useFormLink } from "@/components/dashboard/plan-gate";
import { trialDaysLeft } from "@/lib/plan-notice";

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const { data, isLoading } = useDashboardStats();
  const formLink = useFormLink();
  // The cards below show once the day's numbers are in. Their data is asked for
  // now, so they come with the numbers and not one after another.
  useRebookingSuggestions();
  usePastVisits();
  useUnpaidJobs();
  const [greeting] = useState(getGreeting);

  const firstName = data?.profile.full_name.split(" ")[0] ?? "";
  const daysLeft = data ? trialDaysLeft(data.profile) : null;
  const isGettingStarted = !!data && (data.activeClients === 0 || !data.hasJobs);

  return (
    <PageTransition>
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-8 w-56" />
              <Skeleton className="h-4 w-36" />
            </div>
          ) : (
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-gray-900">
                {greeting}
                {firstName ? `, ${firstName}` : ""}!
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-600">
                <p>{format(new Date(), "EEEE, MMMM d")}</p>
                {/* The last days are on the bar at the top of every page. */}
                {daysLeft !== null && daysLeft > 3 && (
                  <Link
                    href="/dashboard/settings#billing"
                    className={`text-sm font-medium ${
                      daysLeft <= 7 ? "rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900" : "hover:underline"
                    }`}
                  >
                    {daysLeft} days left in trial
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!isGettingStarted && (
              <>
                <Button variant="outline" asChild>
                  <Link href="/dashboard/clients?new=true" onClick={formLink}>
                    <UserPlus className="h-4 w-4" />
                    Add Client
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/dashboard/jobs?new=true" onClick={formLink}>
                    <Plus className="h-4 w-4" />
                    Add Job
                  </Link>
                </Button>
              </>
            )}
          </div>
        </header>

        {data && isGettingStarted && <GettingStarted data={data} />}

        {/* On a phone the stops come first, on a computer the day's figures. */}
        <div className="grid grid-cols-1 items-start gap-4 md:gap-6 xl:grid-cols-2">
          <DayNumbers data={data} isLoading={isLoading} />
          {/* Two columns that fill up on their own. On a phone they dissolve
              into one list, sorted by "order". Empty cards leave no gap. */}
          <div className="contents xl:flex xl:flex-col xl:gap-6">
            {!isGettingStarted && <TodayCard data={data} isLoading={isLoading} />}
            <div className="order-3 empty:hidden">{!isGettingStarted && <RemindersCard />}</div>
            <div className="order-3 empty:hidden">{!isLoading && <PastVisitsCard />}</div>
          </div>
          <div className="contents xl:flex xl:flex-col xl:gap-6">
            <div className="order-2 empty:hidden">
              {!isLoading && (data?.activeClients ?? 0) > 0 && <RebookingCard />}
            </div>
            <div className="order-4 empty:hidden">{!isLoading && <UnpaidCard />}</div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

/** Shown until there is a client and a job. */
function GettingStarted({ data }: { data: DashboardStats }) {
  const formLink = useFormLink();
  const hasClients = data.activeClients > 0;
  const steps = [
    { label: "Add a client", complete: hasClients },
    { label: "Schedule a job", complete: data.hasJobs },
    { label: "Set start and optimize", complete: false },
  ];

  return (
    <Card className="mb-6">
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold text-gray-900">Plan your first route</h2>
            <p className="mt-1 text-sm text-gray-600">
              Add a client, schedule a job, set your starting point, then optimize. Client messages are
              sent only when you choose to send them.
            </p>
          </div>
          <Button asChild className="shrink-0">
            <Link
              href={hasClients ? "/dashboard/jobs?new=true" : "/dashboard/clients?new=true"}
              onClick={formLink}
            >
              {hasClients ? "Schedule your first job" : "Add your first client"}
              <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
        <ol className="mt-5 grid gap-2 border-t border-gray-100 pt-4 sm:grid-cols-3">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2 text-sm">
              <CheckCircle2
                className={`h-4 w-4 ${step.complete ? "text-green-600" : "text-gray-300"}`}
                aria-hidden="true"
              />
              <span className={step.complete ? "text-gray-500 line-through" : "text-gray-700"}>{step.label}</span>
              {step.complete && <span className="sr-only">done</span>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/** The day's figures in one strip, so they read as one set. */
function DayNumbers({ data, isLoading }: { data?: DashboardStats; isLoading: boolean }) {
  const lowStock = data?.lowStockCount ?? 0;
  const profit = data?.profitToday ?? 0;
  const figures = [
    { label: "Jobs today", value: String(data?.jobsToday ?? 0), note: `${data?.completedToday ?? 0} completed` },
    { label: "Revenue today", value: formatMoney(data?.revenueToday ?? 0), note: "from completed jobs" },
    {
      label: "Profit today",
      value: formatMoney(profit),
      note: `${formatMoney(data?.supplyCostToday ?? 0)} in supplies used`,
      tone: profit < 0 ? "text-red-700" : undefined,
    },
    {
      label: "Active clients",
      value: String(data?.activeClients ?? 0),
      note: "View clients",
      href: "/dashboard/clients",
    },
    lowStock > 0
      ? {
          label: "Low stock",
          value: `${lowStock} item${lowStock === 1 ? "" : "s"}`,
          note: "View supplies",
          href: "/dashboard/supplies",
          tone: "text-amber-800",
          alert: true,
        }
      : { label: "Supplies", value: "Stocked", note: "View supplies", href: "/dashboard/supplies" },
  ];

  return (
    <Card className="order-1 md:order-first xl:col-span-2">
      <dl className="grid grid-cols-2 gap-px bg-gray-200 lg:grid-cols-5">
        {figures.map((figure) => (
          <div
            key={figure.label}
            className={`px-4 py-3.5 last:col-span-2 md:px-5 lg:last:col-span-1 ${
              figure.alert ? "bg-amber-50" : "bg-white"
            }`}
          >
            <dt className="flex items-center gap-1.5 text-sm text-gray-600">
              {figure.alert && <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />}
              {figure.label}
            </dt>
            <dd>
              {isLoading ? (
                <Skeleton className="mt-1.5 h-10 w-20" />
              ) : (
                <>
                  <span className={`block text-2xl font-bold tracking-tight tabular-nums ${figure.tone ?? "text-gray-900"}`}>
                    {figure.value}
                  </span>
                  {figure.href ? (
                    <Link href={figure.href} className="text-xs font-medium text-blue-700 hover:underline">
                      {figure.note}
                    </Link>
                  ) : (
                    <span className="text-xs text-gray-500">{figure.note}</span>
                  )}
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** Today drawn as a route: the stops still to do, joined by a line. */
function TodayCard({ data, isLoading }: { data?: DashboardStats; isLoading: boolean }) {
  const formLink = useFormLink();
  const stops = data?.upcomingJobs ?? [];
  const jobsToday = data?.jobsToday ?? 0;
  const completed = data?.completedToday ?? 0;
  const routeIsPlanned = ["optimized", "in_progress", "completed"].includes(data?.todayRouteStatus ?? "");
  const inProgress = data?.todayRouteStatus === "in_progress";

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900">Today&apos;s stops</h2>
          <Link href="/dashboard/jobs" className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-blue-700 hover:underline">
            View all <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="mt-4 space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : jobsToday === 0 ? (
          <div className="py-8 text-center">
            <Briefcase className="mx-auto mb-3 h-8 w-8 text-gray-300" aria-hidden="true" />
            <p className="mb-4 text-sm text-gray-600">No jobs today</p>
            <Button variant="outline" asChild>
              <Link href="/dashboard/jobs?new=true" onClick={formLink}>
                <Plus className="h-4 w-4" />
                Add a job for today
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-3">
              <div
                role="progressbar"
                aria-label="Jobs done today"
                aria-valuemin={0}
                aria-valuemax={jobsToday}
                aria-valuenow={completed}
                className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"
              >
                <div className="h-full rounded-full bg-green-600" style={{ width: `${(completed / jobsToday) * 100}%` }} />
              </div>
              <p className="text-sm font-medium text-gray-700">
                {completed} of {jobsToday} done
              </p>
            </div>

            {stops.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-600">Nothing left to do today.</p>
            ) : (
              <ol className="mt-5">
                {stops.map((job) => (
                  <li key={job.id} className="group relative flex gap-3 pb-5 last:pb-0">
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-[7px] top-4 w-0.5 bg-blue-200 group-last:hidden"
                    />
                    <span
                      aria-hidden="true"
                      className={`relative mt-0.5 h-4 w-4 shrink-0 rounded-full border-[3px] border-blue-600 ${
                        job.status === "in_progress" ? "bg-blue-600" : "bg-white"
                      }`}
                    />
                    <span className="w-[4.5rem] shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900">
                      {formatClock(job.scheduled_time)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {job.client_name}
                        {job.status === "in_progress" && (
                          <span className="ml-2 font-medium text-blue-700">In progress</span>
                        )}
                      </p>
                      <p className="truncate text-sm text-gray-600">{job.address}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            {stops.length > 0 && (
              <div className="mt-5 border-t border-gray-100 pt-4">
                <Button variant={routeIsPlanned && !inProgress ? "outline" : "default"} asChild className="w-full">
                  <Link href="/dashboard/routes">
                    <Navigation className="h-4 w-4" />
                    {inProgress ? "Continue today’s route" : routeIsPlanned ? "Open today’s route" : "Optimize today’s route"}
                  </Link>
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
