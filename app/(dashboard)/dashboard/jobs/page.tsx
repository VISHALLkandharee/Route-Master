"use client";

import { useState, useEffect } from "react";
import { format, addDays, subDays, parseISO } from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Briefcase,
  Clock,
  RotateCcw,
  Repeat,
  CalendarX,
  Star,
  DollarSign,
  Wallet,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useClients } from "@/lib/queries/clients";
import {
  useJobsByDate,
  useDeleteJob,
  useStopJobSeries,
  useUpdateJobStatus,
  type Job,
} from "@/lib/queries/jobs";
import { JobFormSheet } from "@/components/dashboard/jobs/job-form-sheet";
import { useProfile } from "@/lib/queries/profile";
import { reviewRequestMessage } from "@/lib/sms/link";
import { trackGoal } from "@/lib/analytics";
import { formatMoney } from "@/lib/payments";
import { useMarkJobUnpaid } from "@/lib/queries/payments";
import { PaymentBadge } from "@/components/dashboard/payments/payment-badge";
import {
  MarkPaidDialog,
  type MarkPaidTarget,
} from "@/components/dashboard/payments/mark-paid-dialog";
import { useRequestPayment } from "@/components/dashboard/payments/use-request-payment";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useUIStore } from "@/lib/store/ui-store";
import Link from "next/link";
import { DateJump } from "@/components/dashboard/date-jump";
import { PhoneLink } from "@/components/dashboard/phone-link";
import { WeekView } from "@/components/dashboard/jobs/week-view";
import { formatClock } from "@/lib/format";
import { PetLine } from "@/components/dashboard/pet-list";
import { petsForVisit } from "@/lib/pets";
import { useTextClient } from "@/components/dashboard/use-text-client";
import { PageTransition } from "@/components/dashboard/page-transition";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-blue-50 text-blue-700 border-blue-200",
  in_progress: "bg-amber-50 text-amber-700 border-amber-200",
  completed: "bg-green-50 text-green-700 border-green-200",
  cancelled: "bg-gray-100 text-gray-500 border-gray-200",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export default function JobsPage() {
  const { selectedDate, setSelectedDate } = useUIStore();
  const { data: jobs, isLoading } = useJobsByDate(selectedDate);
  const { data: clients } = useClients();
  const deleteJob = useDeleteJob();
  const updateStatus = useUpdateJobStatus();

  const [formOpen, setFormOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    return params.get("new") === "true" || params.has("client");
  });
  const [defaultClientId] = useState<string | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    return new URLSearchParams(window.location.search).get("client") ?? undefined;
  });
  const [view, setView] = useState<"day" | "week">("day");
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [deletingJob, setDeletingJob] = useState<Job | null>(null);
  const [stoppingJob, setStoppingJob] = useState<Job | null>(null);
  const stopSeries = useStopJobSeries();
  const { data: profile } = useProfile();
  const router = useRouter();
  const requestPayment = useRequestPayment();
  const textClient = useTextClient();
  const markUnpaid = useMarkJobUnpaid();
  const [payingJob, setPayingJob] = useState<MarkPaidTarget | null>(null);

  useEffect(() => {
    if (!selectedDate) {
      setSelectedDate(format(new Date(), "yyyy-MM-dd"));
    }
  }, [selectedDate, setSelectedDate]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "true" || params.has("client")) {
      window.history.replaceState({}, "", "/dashboard/jobs");
    }
  }, []);

  if (!selectedDate) {
    return null;
  }
  const dateObj = parseISO(selectedDate);
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const isToday = selectedDate === todayStr;

  const goToDay = (offset: number) => {
    const newDate = offset > 0 ? addDays(dateObj, 1) : subDays(dateObj, 1);
    setSelectedDate(format(newDate, "yyyy-MM-dd"));
  };

  const openAddSheet = () => {
    setEditingJob(null);
    setFormOpen(true);
  };

  const openEditSheet = (job: Job) => {
    setEditingJob(job);
    setFormOpen(true);
  };

  const askForReview = (job: Job) => {
    if (!profile?.review_url) {
      toast.info("Add your Google review link in Settings first.", {
        action: { label: "Open Settings", onClick: () => router.push("/dashboard/settings") },
      });
      return;
    }
    textClient({
      clientName: job.client?.full_name ?? "this client",
      phone: job.client?.phone ?? "",
      message: reviewRequestMessage(
        job.client?.full_name ?? "",
        profile.business_name || profile.full_name,
        profile.review_url,
      ),
      onHandedOver: () => trackGoal("review_request_opened"),
    });
  };

  const confirmDelete = () => {
    if (deletingJob) {
      deleteJob.mutate({
        id: deletingJob.id,
        date: deletingJob.scheduled_date,
        isOpen: deletingJob.status === "pending" || deletingJob.status === "in_progress",
      });
      setDeletingJob(null);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">Jobs</h1>
            <div className="flex rounded-lg border border-gray-200 p-0.5" role="group" aria-label="View">
              {(["day", "week"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => setView(option)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                    view === option ? "bg-blue-600 text-white" : "text-gray-600"
                  }`}
                >
                  {option === "day" ? "Day" : "Week"}
                </button>
              ))}
            </div>
          </div>
          <Button onClick={openAddSheet}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add Job
          </Button>
        </div>

        {/* No clients warning */}
        {clients?.length === 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-sm text-amber-800">
            You don&apos;t have any clients yet.{" "}
            <Link href="/dashboard/clients" className="font-semibold underline">
              Add a client first
            </Link>{" "}
            before scheduling jobs.
          </div>
        )}

        {view === "week" ? (
          <WeekView
            date={selectedDate}
            onDateChange={setSelectedDate}
            onOpenDay={(day) => {
              setSelectedDate(day);
              setView("day");
            }}
          />
        ) : (
        <>
        {/* Date Navigator */}
        <div className="mb-5 flex items-center justify-between rounded-xl border border-gray-200 bg-white p-3">
          <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => goToDay(-1)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>

          <div className="text-center">
            <p className="font-semibold text-gray-900">
              {format(dateObj, "EEEE, MMMM d")}
            </p>
            {!isToday && (
              <button
                onClick={() => setSelectedDate(todayStr)}
                className="text-xs text-blue-600 hover:underline"
              >
                Jump to today
              </button>
            )}
            {isToday && <p className="text-xs text-gray-400">Today</p>}
            <DateJump value={selectedDate} onChange={setSelectedDate} />
          </div>

          <Button variant="ghost" size="icon" aria-label="Next day" onClick={() => goToDay(1)}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="space-y-3">
            {[...Array(2)].map((_, i) => (
              <div
                key={i}
                className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-4"
              >
                <Skeleton className="w-12 h-12 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && jobs?.length === 0 && (
          <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
            <div className="w-14 h-14 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Briefcase className="w-7 h-7 text-blue-600" />
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">
              No jobs scheduled for this day
            </h3>
            <p className="text-gray-500 text-sm mb-4">
              Add a job to start building this day&apos;s route
            </p>
            <Button onClick={openAddSheet} disabled={clients?.length === 0}>
              <Plus className="w-4 h-4 mr-1.5" />
              Add Job
            </Button>
          </div>
        )}

        {/* Jobs List */}
        {!isLoading && jobs && jobs.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
            {jobs.map((job) => {
              const isOver = job.status === "completed" || job.status === "cancelled";
              return (
              <li
                key={job.id}
                className="flex items-start gap-3 p-4 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-gray-50 sm:gap-5"
              >
                <div className="w-20 shrink-0 whitespace-nowrap tabular-nums">
                  <p className={`font-semibold ${isOver ? "text-gray-500" : "text-gray-900"}`}>
                    {formatClock(job.scheduled_time)}
                  </p>
                  <p className="text-xs text-gray-500">{job.estimated_duration} min</p>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`font-semibold truncate ${isOver ? "text-gray-600" : "text-gray-900"}`}>
                      {job.title}
                    </p>
                    <Badge
                      variant="outline"
                      className={STATUS_STYLES[job.status]}
                    >
                      {STATUS_LABELS[job.status]}
                    </Badge>
                    {job.series_id && (
                      <Badge variant="outline" className="text-gray-600 border-gray-200 gap-1">
                        <Repeat className="w-3 h-3" />
                        Repeats
                      </Badge>
                    )}
                    <PaymentBadge job={job} trackedSince={profile?.payments_tracked_since} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-600">
                    <Link
                      href={`/dashboard/clients/${job.client_id}`}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      {job.client?.full_name}
                    </Link>
                    {job.client?.phone && <PhoneLink phone={job.client.phone} />}
                    {job.price != null && <span>{formatMoney(job.price)}</span>}
                  </div>
                  <PetLine pets={petsForVisit(job.client?.pets, job.pet_ids)} date={job.scheduled_date} />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-mr-2 flex-shrink-0"
                      aria-label={`Options for ${job.title}`}
                    >
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openEditSheet(job)}>
                      <Pencil className="w-4 h-4 mr-2" />
                      Edit
                    </DropdownMenuItem>
                    {job.status === "pending" ? (
                      <>
                        <DropdownMenuItem
                          onClick={() =>
                            updateStatus.mutate({
                              id: job.id,
                              status: "in_progress",
                              date: job.scheduled_date,
                            })
                          }
                        >
                          <Clock className="w-4 h-4 mr-2 text-blue-600" />
                          Start Visit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            updateStatus.mutate({
                              id: job.id,
                              status: "cancelled",
                              date: job.scheduled_date,
                            })
                          }
                        >
                          <XCircle className="w-4 h-4 mr-2 text-gray-500" />
                          Cancel Job
                        </DropdownMenuItem>
                      </>
                    ) : job.status === "in_progress" ? (
                      <>
                        <DropdownMenuItem
                          onClick={() =>
                            updateStatus.mutate({
                              id: job.id,
                              status: "completed",
                              date: job.scheduled_date,
                            })
                          }
                        >
                          <CheckCircle2 className="w-4 h-4 mr-2 text-green-600" />
                          Mark as Completed
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            updateStatus.mutate({
                              id: job.id,
                              status: "cancelled",
                              date: job.scheduled_date,
                            })
                          }
                        >
                          <XCircle className="w-4 h-4 mr-2 text-gray-500" />
                          Cancel Job
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        {job.status === "completed" && !job.paid_at && (
                          <>
                            <DropdownMenuItem onClick={() => requestPayment(job)}>
                              <DollarSign className="w-4 h-4 mr-2 text-green-600" />
                              {job.payment_requested_at ? "Send payment reminder" : "Request payment"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                setPayingJob({
                                  id: job.id,
                                  scheduled_date: job.scheduled_date,
                                  price: job.price,
                                  clientName: job.client?.full_name ?? job.title,
                                })
                              }
                            >
                              <Wallet className="w-4 h-4 mr-2 text-green-600" />
                              Mark as paid
                            </DropdownMenuItem>
                          </>
                        )}
                        {job.paid_at && (
                          <DropdownMenuItem
                            onClick={() =>
                              markUnpaid.mutate({ id: job.id, date: job.scheduled_date })
                            }
                          >
                            <Undo2 className="w-4 h-4 mr-2 text-gray-500" />
                            Mark as unpaid
                          </DropdownMenuItem>
                        )}
                        {job.status === "completed" && (
                          <DropdownMenuItem onClick={() => askForReview(job)}>
                            <Star className="w-4 h-4 mr-2 text-amber-500" />
                            Ask for a review
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() =>
                            updateStatus.mutate({
                              id: job.id,
                              status: "pending",
                              date: job.scheduled_date,
                            })
                          }
                        >
                          <RotateCcw className="w-4 h-4 mr-2 text-blue-600" />
                          Reopen Job
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    {job.series_id && (
                      <DropdownMenuItem onClick={() => setStoppingJob(job)}>
                        <CalendarX className="w-4 h-4 mr-2 text-gray-500" />
                        Stop repeating from here
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={() => setDeletingJob(job)}
                      className="text-red-600 focus:text-red-600"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
              );
            })}
          </ul>
        )}

        </>
        )}

        <JobFormSheet
          open={formOpen}
          onOpenChange={setFormOpen}
          job={editingJob}
          defaultDate={selectedDate}
          defaultClientId={defaultClientId}
        />

        <MarkPaidDialog job={payingJob} onClose={() => setPayingJob(null)} />

        <AlertDialog
          open={!!stoppingJob}
          onOpenChange={(open) => !open && setStoppingJob(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Stop repeating this job?</AlertDialogTitle>
              <AlertDialogDescription>
                Upcoming visits for {stoppingJob?.client?.full_name} from{" "}
                {stoppingJob ? format(parseISO(stoppingJob.scheduled_date), "MMMM d") : ""}{" "}
                onward that haven&apos;t started will be removed. Past and
                completed visits stay in your history.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep repeating</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (stoppingJob?.series_id) {
                    stopSeries.mutate({
                      seriesId: stoppingJob.series_id,
                      fromDate: stoppingJob.scheduled_date,
                    });
                  }
                  setStoppingJob(null);
                }}
              >
                Stop repeating
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog
          open={!!deletingJob}
          onOpenChange={(open) => !open && setDeletingJob(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this job?</AlertDialogTitle>
              <AlertDialogDescription>
                This job for {deletingJob?.client?.full_name} will be removed
                from your schedule.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                className="bg-red-600 hover:bg-red-700"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PageTransition>
  );
}
