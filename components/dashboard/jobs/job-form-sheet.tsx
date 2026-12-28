"use client";

import { useEffect, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format, parseISO } from "date-fns";
import { useClients } from "@/lib/queries/clients";
import {
  useBookedVisits,
  useCreateJob,
  useUpdateJob,
  useUpdateSeries,
  type BookedVisit,
  type Job,
} from "@/lib/queries/jobs";
import { visitsOverlap } from "@/lib/visit-overlap";
import { defaultStartTime, visitTimePassed } from "@/lib/visit-time";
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
import { hasProblems, VisitProblemList, VisitWarningBox, type VisitProblems } from "./visit-warnings";
import { titleForNewClient } from "@/lib/visit-client-change";
import { activePets, petDescription, petIdsToSave } from "@/lib/pets";
import { REPEAT_OPTIONS, seriesDates, seriesHorizon } from "@/lib/recurrence";

const SERVICE_TYPE_LABELS: Record<string, string> = {
  pet_grooming: "Pet Grooming",
  pool_cleaning: "Pool Cleaning",
  auto_detailing: "Auto Detailing",
  other: "Service",
};

const jobSchema = z.object({
  client_id: z.string().min(1, "Please select a client"),
  title: z.string().min(2, "Title is required"),
  scheduled_date: z.string().min(1, "Date is required"),
  scheduled_time: z.string().min(1, "Time is required"),
  latest_start_time: z.string(),
  estimated_duration: z
    .number({ error: "Enter the visit length in minutes" })
    .min(15, "Minimum 15 minutes"),
  // An empty price field means "no price". Without this, clearing the field
  // produced NaN, failed validation and silently blocked saving.
  price: z
    .number({ error: "Enter a price like 85 or 85.50" })
    .min(0, "Price can't be negative")
    .max(100000, "Price looks too large")
    .optional(),
  notes: z.string().optional(),
  repeat_weeks: z.number().int().min(0).max(52),
  // Null: every pet of the client.
  pet_ids: z.array(z.string()).min(1, "Choose at least one pet").nullable(),
}).refine(
  (data) => !data.latest_start_time || data.latest_start_time > data.scheduled_time,
  { message: "Latest start must be after earliest start", path: ["latest_start_time"] },
);

type JobFormData = z.infer<typeof jobSchema>;

interface JobFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job?: Job | null;
  defaultDate: string;
  /** Preselect a client for a new job (used by rebooking suggestions). */
  defaultClientId?: string;
}

export function JobFormSheet({
  open,
  onOpenChange,
  job,
  defaultDate,
  defaultClientId,
}: JobFormSheetProps) {
  const isEdit = !!job;
  const isLocked =
    isEdit && (job?.status === "completed" || job?.status === "cancelled");
  const { data: clients } = useClients();
  const createJob = useCreateJob();
  const updateJob = useUpdateJob();
  const updateSeries = useUpdateSeries();
  const [scope, setScope] = useState<"one" | "later">("one");
  const canEditLater = job?.status === "pending" && !!job.series_id && !!job.series?.active;
  const editsLater = canEditLater && scope === "later";

  const {
    register,
    handleSubmit,
    control,
    reset,
    getValues,
    setValue,
    watch,
    formState: { errors },
  } = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      client_id: "",
      title: "",
      scheduled_date: defaultDate,
      scheduled_time: "09:00",
      latest_start_time: "",
      estimated_duration: 60,
      price: undefined,
      notes: "",
      repeat_weeks: 0,
      pet_ids: null,
    },
  });

  // The form is filled once each time it opens. The client list also reloads
  // on its own (a new address was found, for example), and filling the form
  // again then would wipe what the user has typed.
  const filledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      filledFor.current = null;
      return;
    }
    // A preselected client can only be filled in once the list has loaded.
    const waiting = !job && !!defaultClientId && !clients;
    const target = `${job?.id ?? "new"}|${defaultDate}|${defaultClientId ?? ""}|${waiting}`;
    if (filledFor.current === target) return;
    filledFor.current = target;
    setScope("one");
    const defaultClient = defaultClientId
      ? clients?.find((c) => c.id === defaultClientId)
      : undefined;
    reset(
      job
        ? {
            client_id: job.client_id,
            title: job.title,
            scheduled_date: job.scheduled_date,
            scheduled_time: job.scheduled_time.slice(0, 5),
            latest_start_time: job.latest_start_time?.slice(0, 5) ?? "",
            estimated_duration: job.estimated_duration,
            price: job.price ?? undefined,
            notes: job.notes ?? "",
            repeat_weeks: job.series?.interval_weeks ?? 0,
            pet_ids: job.pet_ids,
          }
        : {
            client_id: defaultClient?.id ?? "",
            title: defaultClient
              ? `${SERVICE_TYPE_LABELS[defaultClient.service_type] ?? "Service"} — ${defaultClient.full_name}`
              : "",
            scheduled_date: defaultDate,
            scheduled_time: defaultStartTime(defaultDate),
            latest_start_time: "",
            estimated_duration: 60,
            price: undefined,
            notes: "",
            repeat_weeks: 0,
            pet_ids: null,
          },
    );
  }, [open, job, defaultDate, defaultClientId, clients, reset]);

  const repeatWeeks = watch("repeat_weeks");
  const scheduledDate = watch("scheduled_date");
  const repeatPreview =
    (!isEdit || editsLater) && repeatWeeks > 0 && scheduledDate
      ? seriesDates(
          scheduledDate,
          repeatWeeks,
          seriesHorizon(scheduledDate, format(new Date(), "yyyy-MM-dd")),
        )
      : [];

  const isSaving = createJob.isPending || updateJob.isPending || updateSeries.isPending;

  const [startTime, latestStart, duration] = watch([
    "scheduled_time",
    "latest_start_time",
    "estimated_duration",
  ]);
  const visitDates = repeatPreview.length > 0 ? repeatPreview : scheduledDate ? [scheduledDate] : [];
  const { data: booked, refetch: refetchBooked } = useBookedVisits(visitDates, open && !isLocked);
  // What is wrong with the chosen time. Changing only a price or a note of an
  // old visit is fine, so an edit is checked once its day or time changes.
  const problemsWith = (
    time: Pick<JobFormData, "scheduled_date" | "scheduled_time" | "latest_start_time" | "estimated_duration">,
    visits: BookedVisit[],
  ): VisitProblems => {
    const timeChanged =
      !job ||
      time.scheduled_date !== job.scheduled_date ||
      time.scheduled_time !== job.scheduled_time.slice(0, 5) ||
      time.latest_start_time !== (job.latest_start_time?.slice(0, 5) ?? "");
    const longer = !!job && time.estimated_duration > job.estimated_duration;
    if (isLocked || !time.scheduled_time) return { passed: null, overlaps: [] };
    return {
      passed: timeChanged && visitTimePassed(time) ? time : null,
      overlaps:
        (timeChanged || longer || editsLater) && time.estimated_duration > 0
          ? visits.filter(
              (visit) =>
                visit.id !== job?.id &&
                !(editsLater && visit.series_id === job?.series_id) &&
                visitDates.some((date) => visitsOverlap(visit, { ...time, scheduled_date: date })),
            )
          : [],
    };
  };
  const problems = problemsWith(
    {
      scheduled_date: scheduledDate,
      scheduled_time: startTime,
      latest_start_time: latestStart,
      estimated_duration: duration,
    },
    booked ?? [],
  );
  // Set while the "Save anyway?" question is open.
  const [asking, setAsking] = useState<{ values: JobFormData; problems: VisitProblems } | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const chosenClientId = watch("client_id");
  const pets = activePets(clients?.find((c) => c.id === chosenClientId)?.pets);
  const chosenPetIds = watch("pet_ids");

  const onSubmit = async (values: JobFormData) => {
    // Look once more: a quick tap can come before the list above has loaded.
    setIsChecking(true);
    const { data: latest } = await refetchBooked();
    setIsChecking(false);
    const found = problemsWith(values, latest ?? booked ?? []);
    if (hasProblems(found)) setAsking({ values, problems: found });
    else save(values);
  };

  const save = (values: JobFormData) => {
    const data = { ...values, pet_ids: petIdsToSave(values.pet_ids, pets) };
    if (editsLater && job) {
      updateSeries.mutate(
        { job, input: { ...data, latest_start_time: data.latest_start_time || null } },
        { onSuccess: () => onOpenChange(false) },
      );
    } else if (isEdit && job) {
      // Editing changes this visit only; repeat_weeks applies to new jobs.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { repeat_weeks, ...visit } = data;
      updateJob.mutate(
        { id: job.id, ...visit, latest_start_time: data.latest_start_time || null },
        { onSuccess: () => onOpenChange(false) },
      );
    } else {
      createJob.mutate(
        { ...data, latest_start_time: data.latest_start_time || null },
        { onSuccess: () => onOpenChange(false) },
      );
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{isEdit ? "Edit Job" : "Add New Job"}</SheetTitle>
        </SheetHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4 px-4"
        >
          {canEditLater && (
            <fieldset className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
              <legend className="sr-only">What to change</legend>
              <p className="text-xs text-gray-600">This visit repeats. Change:</p>
              {(
                [
                  ["one", "Only this visit"],
                  ["later", "This and all later visits"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 py-1 text-sm text-gray-900">
                  <input
                    type="radio"
                    name="scope"
                    className="h-5 w-5 accent-blue-600"
                    checked={scope === value}
                    onChange={() => setScope(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="client_id">Client</Label>
            <Controller
              name="client_id"
              control={control}
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    const suggestion = (id: string) => {
                      const client = clients?.find((c) => c.id === id);
                      return client
                        ? `${SERVICE_TYPE_LABELS[client.service_type] ?? "Service"} — ${client.full_name}`
                        : null;
                    };
                    const next = suggestion(value);
                    if (next) {
                      setValue(
                        "title",
                        titleForNewClient(getValues("title"), suggestion(field.value), next),
                      );
                    }
                    field.onChange(value);
                    setValue("pet_ids", null);
                  }}
                >
                  <SelectTrigger
                    id="client_id"
                    className="w-full"
                    disabled={isLocked}
                  >
                    <SelectValue
                      placeholder={
                        clients?.length
                          ? "Select a client"
                          : "No clients yet — add one first"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {clients?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.client_id && (
              <p className="text-red-500 text-xs">{errors.client_id.message}</p>
            )}
          </div>

          {pets.length > 1 && (
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Pets for this visit</legend>
              {pets.map((pet) => {
                const chosen = chosenPetIds ?? pets.map((p) => p.id);
                const description = petDescription(pet);
                return (
                  <label key={pet.id} className="flex items-center gap-2 py-1 text-sm text-gray-900">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-blue-600"
                      checked={chosen.includes(pet.id)}
                      onChange={(e) =>
                        setValue(
                          "pet_ids",
                          pets
                            .map((p) => p.id)
                            .filter((id) => (id === pet.id ? e.target.checked : chosen.includes(id))),
                          { shouldValidate: true },
                        )
                      }
                    />
                    <span>
                      {pet.name}
                      {description && <span className="text-gray-500"> · {description}</span>}
                    </span>
                  </label>
                );
              })}
              {errors.pet_ids && (
                <p className="text-red-500 text-xs">{errors.pet_ids.message}</p>
              )}
            </fieldset>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="title">Job Title</Label>
            <Input
              id="title"
              placeholder="Dog grooming — full service"
              {...register("title")}
            />
            {errors.title && (
              <p className="text-red-500 text-xs">{errors.title.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="scheduled_date">Date</Label>
              <Input
                id="scheduled_date"
                type="date"
                disabled={isLocked}
                {...register("scheduled_date")}
              />
              {errors.scheduled_date && (
                <p className="text-red-500 text-xs">
                  {errors.scheduled_date.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="scheduled_time">Earliest start</Label>
              <Input
                id="scheduled_time"
                type="time"
                disabled={isLocked}
                {...register("scheduled_time")}
              />
              {errors.scheduled_time && (
                <p className="text-red-500 text-xs">
                  {errors.scheduled_time.message}
                </p>
              )}
            </div>
          </div>

          <VisitWarningBox {...problems} />

          <div className="space-y-1.5">
            <Label htmlFor="latest_start_time">Latest start (optional)</Label>
            <Input
              id="latest_start_time"
              type="time"
              disabled={isLocked}
              {...register("latest_start_time")}
            />
            <p className="text-xs text-gray-500">
              Leave blank for an exact appointment. When set, the route planner can schedule this job to start any time in this window.
            </p>
            {errors.latest_start_time && (
              <p className="text-red-500 text-xs">{errors.latest_start_time.message}</p>
            )}
          </div>

          {(!isEdit || editsLater) && (
            <div className="space-y-1.5">
              <Label htmlFor="repeat_weeks">Repeat</Label>
              <Controller
                name="repeat_weeks"
                control={control}
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(value) => field.onChange(Number(value))}
                  >
                    <SelectTrigger id="repeat_weeks" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REPEAT_OPTIONS.filter((option) => !isEdit || option.value > 0).map((option) => (
                        <SelectItem key={option.value} value={String(option.value)}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {repeatPreview.length > 0 && (
                <p className="text-xs text-gray-500">
                  {isEdit ? "Gives you" : "Creates"} {repeatPreview.length} visit
                  {repeatPreview.length === 1 ? "" : "s"} through{" "}
                  {format(parseISO(repeatPreview[repeatPreview.length - 1]), "MMM d")}.
                  New visits are added automatically as time goes on.
                </p>
              )}
            </div>
          )}


          {isLocked && (
            <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
              This job is{" "}
              {job?.status === "completed" ? "completed" : "cancelled"}. Client,
              date, and time are locked to keep your history accurate. Title,
              duration, price, and notes can still be updated.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="estimated_duration">Duration (mins)</Label>
              <Input
                id="estimated_duration"
                type="number"
                step={15}
                {...register("estimated_duration", { valueAsNumber: true })}
              />
              {errors.estimated_duration && (
                <p className="text-red-500 text-xs">
                  {errors.estimated_duration.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="price">Price ($)</Label>
              <Input
                id="price"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                {...register("price", {
                  setValueAs: (v) =>
                    v === "" || v === null || v === undefined ? undefined : Number(v),
                })}
              />
              {errors.price && (
                <p className="text-red-500 text-xs">{errors.price.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea
              id="notes"
              placeholder="Gate code, special instructions..."
              rows={3}
              {...register("notes")}
            />
          </div>

          <SheetFooter>
            <Button type="submit" disabled={isSaving || isChecking} className="w-full">
              {isSaving || isChecking ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : isEdit ? (
                "Save Changes"
              ) : (
                "Add Job"
              )}
            </Button>
          </SheetFooter>
        </form>

        <AlertDialog open={!!asking} onOpenChange={(isOpen) => !isOpen && setAsking(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Check the time first</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div>{asking && <VisitProblemList {...asking.problems} />}</div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Change time</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (asking) save(asking.values);
                  setAsking(null);
                }}
              >
                Save anyway
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
