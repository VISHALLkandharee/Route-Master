"use client";

import { useEffect } from "react";
import { useForm, useWatch, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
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
import {
  useCreateClient,
  useUpdateClient,
  type Client,
} from "@/lib/queries/clients";
import { profileQueryKey, useProfile, type UserProfile } from "@/lib/queries/profile";
import { activePets } from "@/lib/pets";
import { REPEAT_OPTIONS } from "@/lib/recurrence";
import { PetFields } from "./pet-fields";
import {
  clientSchema,
  EMPTY_CLIENT,
  petFromForm,
  petToForm,
  type ClientFormData,
} from "./client-form-schema";

interface ClientFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | null;
}

const SERVICE_TYPE_LABELS: Record<string, string> = {
  pet_grooming: "Pet Grooming",
  pool_cleaning: "Pool Cleaning",
  auto_detailing: "Auto Detailing",
  other: "Other",
};

/** An import can bring a rhythm that is not on the list, such as 5 weeks. */
function comesBackOptions(current: number) {
  const weeks = REPEAT_OPTIONS.filter((option) => option.value > 0).map((option) => ({
    value: option.value as number,
    label: option.label as string,
  }));
  if (current > 0 && !weeks.some((option) => option.value === current)) {
    weeks.push({ value: current, label: `Every ${current} weeks` });
    weeks.sort((a, b) => a.value - b.value);
  }
  return [{ value: 0, label: "Work it out for me" }, ...weeks];
}

export function ClientFormSheet({
  open,
  onOpenChange,
  client,
}: ClientFormSheetProps) {
  const isEdit = !!client;
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<ClientFormData>({
    resolver: zodResolver(clientSchema),
    defaultValues: EMPTY_CLIENT,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      client
        ? {
            full_name: client.full_name,
            phone: client.phone,
            email: client.email ?? "",
            address: client.address,
            service_type: client.service_type,
            preferred_contact: client.preferred_contact,
            notes: client.notes ?? "",
            last_visit_on: client.last_visit_on ?? "",
            repeat_weeks: client.repeat_weeks ?? 0,
            pets: activePets(client.pets).map(petToForm),
          }
        : {
            ...EMPTY_CLIENT,
            // Read once when the form opens. Depending on the profile here
            // would clear what the user typed when it reloads.
            service_type:
              queryClient.getQueryData<UserProfile>(profileQueryKey)?.business_type ??
              EMPTY_CLIENT.service_type,
          },
    );
  }, [open, client, reset, queryClient]);

  const [pets, serviceType] = useWatch({ control, name: ["pets", "service_type"] });
  const showPets =
    pets.length > 0 ||
    serviceType === "pet_grooming" ||
    profile?.business_type === "pet_grooming";

  const isPending = createClient.isPending || updateClient.isPending;

  const onSubmit = (data: ClientFormData) => {
    const keptIds = new Set(data.pets.map((pet) => pet.id));
    const payload = {
      ...data,
      email: data.email || undefined,
      last_visit_on: data.last_visit_on || null,
      repeat_weeks: data.repeat_weeks || null,
      pets: data.pets.map(petFromForm),
      removed_pet_ids: activePets(client?.pets)
        .map((pet) => pet.id)
        .filter((id) => !keptIds.has(id)),
    };

    if (isEdit && client) {
      updateClient.mutate(
        { id: client.id, ...payload },
        { onSuccess: () => onOpenChange(false) },
      );
    } else {
      createClient.mutate(payload, { onSuccess: () => onOpenChange(false) });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{isEdit ? "Edit Client" : "Add New Client"}</SheetTitle>
        </SheetHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-4 px-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="full_name">Full Name</Label>
            <Input
              id="full_name"
              placeholder="Sarah Johnson"
              {...register("full_name")}
            />
            {errors.full_name && (
              <p className="text-red-500 text-xs">{errors.full_name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone Number</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+1 (555) 123-4567"
              {...register("phone")}
            />
            {errors.phone && (
              <p className="text-red-500 text-xs">{errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email (optional)</Label>
            <Input
              id="email"
              type="email"
              placeholder="sarah@email.com"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-red-500 text-xs">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="address">Address</Label>
            <Input
              id="address"
              placeholder="123 Main St, Austin, TX"
              {...register("address")}
            />
            {errors.address && (
              <p className="text-red-500 text-xs">{errors.address.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="service_type">Service Type</Label>
            <Controller
              name="service_type"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="service_type" className="w-full">
                    <SelectValue placeholder="Select service type" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SERVICE_TYPE_LABELS).map(
                      ([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.service_type && (
              <p className="text-red-500 text-xs">
                {errors.service_type.message}
              </p>
            )}
          </div>

          {showPets && <PetFields control={control} register={register} errors={errors} />}

          <div className="space-y-1.5">
            <Label htmlFor="preferred_contact">Preferred Contact Method</Label>
            <p className="text-xs text-gray-500">
              SMS is sent only when selected here. Confirm the client has agreed to receive texts.
            </p>
            <Controller
              name="preferred_contact"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="preferred_contact" className="w-full">
                    <SelectValue placeholder="Select contact method" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sms">Text Message (SMS)</SelectItem>
                    <SelectItem value="call">Phone Call</SelectItem>
                    <SelectItem value="none">No Contact</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="last_visit_on">Last visit (optional)</Label>
              <Input id="last_visit_on" type="date" {...register("last_visit_on")} />
              {errors.last_visit_on && (
                <p className="text-red-500 text-xs">{errors.last_visit_on.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="client_repeat_weeks">Comes back</Label>
              <Controller
                name="repeat_weeks"
                control={control}
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(value) => field.onChange(Number(value))}
                  >
                    <SelectTrigger id="client_repeat_weeks" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {comesBackOptions(field.value).map((option) => (
                        <SelectItem key={option.value} value={String(option.value)}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <p className="col-span-2 text-xs text-gray-500">
              Tells you when this client is due. Later visits in Routemaster count by themselves.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea
              id="notes"
              placeholder="Gate code, parking instructions..."
              rows={3}
              {...register("notes")}
            />
          </div>

          <SheetFooter>
            <Button type="submit" disabled={isPending} className="w-full">
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : isEdit ? (
                "Save Changes"
              ) : (
                "Add Client"
              )}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
