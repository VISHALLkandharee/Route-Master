"use client";

import { Controller, useFieldArray, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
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
import { MAX_PETS_PER_CLIENT, PET_SIZE_LABELS } from "@/lib/pets";
import { EMPTY_PET, type ClientFormData } from "./client-form-schema";

interface PetFieldsProps {
  control: Control<ClientFormData>;
  register: UseFormRegister<ClientFormData>;
  errors: FieldErrors<ClientFormData>;
}

/** Pets of one client, edited inside the client form. */
export function PetFields({ control, register, errors }: PetFieldsProps) {
  // "key" leaves the pet's own database id alone.
  const { fields, append, remove } = useFieldArray({ control, name: "pets", keyName: "key" });

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Pets</legend>

      {fields.map((field, index) => {
        const id = (name: string) => `pet_${index}_${name}`;
        const petErrors = errors.pets?.[index];
        return (
          <div
            key={field.key}
            role="group"
            aria-label={`Pet ${index + 1}`}
            className="space-y-3 rounded-lg border border-gray-200 p-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={id("name")}>Pet name</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-gray-500 hover:text-red-600"
                  onClick={() => remove(index)}
                  aria-label={`Remove pet ${index + 1}`}
                >
                  <Trash2 className="w-4 h-4 mr-1" />
                  Remove
                </Button>
              </div>
              <Input id={id("name")} placeholder="Bella" {...register(`pets.${index}.name`)} />
              {petErrors?.name && <p className="text-red-500 text-xs">{petErrors.name.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={id("breed")}>Breed</Label>
                <Input id={id("breed")} placeholder="Goldendoodle" {...register(`pets.${index}.breed`)} />
                {petErrors?.breed && <p className="text-red-500 text-xs">{petErrors.breed.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={id("size")}>Size</Label>
                <Controller
                  name={`pets.${index}.size`}
                  control={control}
                  render={({ field: size }) => (
                    <Select value={size.value} onValueChange={size.onChange}>
                      <SelectTrigger id={id("size")} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unknown">Not set</SelectItem>
                        {Object.entries(PET_SIZE_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={id("rabies")}>Rabies vaccine expires (optional)</Label>
              <Input id={id("rabies")} type="date" {...register(`pets.${index}.rabies_expires_on`)} />
              {petErrors?.rabies_expires_on && (
                <p className="text-red-500 text-xs">{petErrors.rabies_expires_on.message}</p>
              )}
            </div>

            <label className="flex items-center gap-2 py-1 text-sm text-gray-900">
              <input type="checkbox" className="h-5 w-5 accent-red-600" {...register(`pets.${index}.may_bite`)} />
              May bite
            </label>

            <div className="space-y-1.5">
              <Label htmlFor={id("care_notes")}>Temper and care notes (optional)</Label>
              <Textarea
                id={id("care_notes")}
                placeholder="Hates the dryer, sore back leg..."
                rows={2}
                {...register(`pets.${index}.care_notes`)}
              />
              {petErrors?.care_notes && (
                <p className="text-red-500 text-xs">{petErrors.care_notes.message}</p>
              )}
            </div>
          </div>
        );
      })}

      {fields.length < MAX_PETS_PER_CLIENT && (
        <Button type="button" variant="outline" className="w-full" onClick={() => append(EMPTY_PET)}>
          <Plus className="w-4 h-4 mr-1.5" />
          {fields.length === 0 ? "Add a pet" : "Add another pet"}
        </Button>
      )}
    </fieldset>
  );
}
