import { format } from "date-fns";
import { z } from "zod";
import type { Pet, PetInput, PetSize } from "@/lib/pets";

const petSchema = z.object({
  id: z.string().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Enter the pet's name, or remove this pet")
    .max(60, "Keep the name under 60 characters"),
  breed: z.string().trim().max(80, "Keep the breed under 80 characters"),
  size: z.enum(["unknown", "small", "medium", "large", "extra_large"]),
  may_bite: z.boolean(),
  care_notes: z.string().trim().max(1000, "Keep the notes under 1000 characters"),
  rabies_expires_on: z
    .string()
    .refine((value) => !value || /^20\d{2}-\d{2}-\d{2}$/.test(value), "Check the year of this date"),
});

export const clientSchema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters"),
  phone: z.string().min(7, "Enter a valid phone number"),
  email: z
    .union([z.string().email("Enter a valid email"), z.literal("")])
    .optional(),
  address: z.string().min(5, "Enter a valid address"),
  service_type: z.enum(
    ["pet_grooming", "pool_cleaning", "auto_detailing", "other"],
    { message: "Please select a service type" },
  ),
  preferred_contact: z.enum(["sms", "call", "none"], {
    message: "Please select a contact preference",
  }),
  notes: z.string().optional(),
  last_visit_on: z
    .string()
    .refine((value) => !value || /^20\d{2}-\d{2}-\d{2}$/.test(value), "Check the year of this date")
    .refine((value) => value <= format(new Date(), "yyyy-MM-dd"), "The last visit can't be in the future"),
  /** 0: not set. */
  repeat_weeks: z.number().int().min(0).max(52),
  pets: z.array(petSchema),
});

export type ClientFormData = z.infer<typeof clientSchema>;
export type PetFormData = ClientFormData["pets"][number];

export const EMPTY_PET: PetFormData = {
  name: "",
  breed: "",
  size: "unknown",
  may_bite: false,
  care_notes: "",
  rabies_expires_on: "",
};

export const EMPTY_CLIENT: ClientFormData = {
  full_name: "",
  phone: "",
  email: "",
  address: "",
  service_type: "" as ClientFormData["service_type"],
  preferred_contact: "none",
  notes: "",
  last_visit_on: "",
  repeat_weeks: 0,
  pets: [],
};

export function petToForm(pet: Pet): PetFormData {
  return {
    id: pet.id,
    name: pet.name,
    breed: pet.breed ?? "",
    size: pet.size ?? "unknown",
    may_bite: pet.may_bite,
    care_notes: pet.care_notes ?? "",
    rabies_expires_on: pet.rabies_expires_on ?? "",
  };
}

export function petFromForm(pet: PetFormData): PetInput {
  return {
    ...(pet.id ? { id: pet.id } : {}),
    name: pet.name,
    breed: pet.breed || null,
    size: pet.size === "unknown" ? null : (pet.size as PetSize),
    may_bite: pet.may_bite,
    care_notes: pet.care_notes || null,
    rabies_expires_on: pet.rabies_expires_on || null,
  };
}
