export type PetSize = 'small' | 'medium' | 'large' | 'extra_large'

export const PET_SIZE_LABELS: Record<PetSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  extra_large: 'Extra large',
}

export const MAX_PETS_PER_CLIENT = 20

export interface Pet {
  id: string
  name: string
  breed: string | null
  size: PetSize | null
  may_bite: boolean
  care_notes: string | null
  rabies_expires_on: string | null
  deleted_at: string | null
  created_at: string
}

/** What the client form edits. `id` is missing until the pet is saved. */
export interface PetInput {
  id?: string
  name: string
  breed: string | null
  size: PetSize | null
  may_bite: boolean
  care_notes: string | null
  rabies_expires_on: string | null
}

export const PET_COLUMNS =
  'id, name, breed, size, may_bite, care_notes, rabies_expires_on, deleted_at, created_at'

export function activePets<T extends Pick<Pet, 'deleted_at' | 'created_at' | 'name'>>(
  pets: T[] | null | undefined,
): T[] {
  return (pets ?? [])
    .filter((pet) => !pet.deleted_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name))
}

/** The pets a visit is for. No saved choice means every pet of the client. */
export function petsForVisit(pets: Pet[] | null | undefined, petIds: string[] | null | undefined): Pet[] {
  const active = activePets(pets)
  return petIds ? active.filter((pet) => petIds.includes(pet.id)) : active
}

/**
 * What to save for a visit. Choosing every pet is saved as "all" (null), so
 * a pet added to the client later is included too.
 */
export function petIdsToSave(chosen: string[] | null, pets: Pick<Pet, 'id'>[]): string[] | null {
  // With no pets loaded there is nothing to check against: keep the choice.
  if (!chosen || pets.length === 0) return chosen
  const valid = pets.map((pet) => pet.id).filter((id) => chosen.includes(id))
  return valid.length === 0 || valid.length === pets.length ? null : valid
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "Poodle, large" */
export function petDescription(pet: Pick<Pet, 'breed' | 'size'>): string {
  const size = pet.size ? PET_SIZE_LABELS[pet.size] : ''
  if (!pet.breed) return size
  return size ? `${pet.breed}, ${size.toLowerCase()}` : pet.breed
}

/** Things to know before touching this pet. Dates are yyyy-MM-dd. */
export function petWarnings(
  pet: Pick<Pet, 'may_bite' | 'rabies_expires_on'>,
  visitDate: string,
): string[] {
  const warnings: string[] = []
  if (pet.may_bite) warnings.push('May bite')
  // The vaccine is still good on the day it expires.
  if (pet.rabies_expires_on && pet.rabies_expires_on < visitDate) {
    warnings.push('Rabies vaccine expired')
  }
  return warnings
}

/** Split a spreadsheet cell such as "Bella & Max" or "Bella; Max". */
export function splitPetNames(value: string): string[] {
  return value
    .split(/\s*(?:[;,/&\n]|\s+and\s+)\s*/i)
    .map((name) => name.trim())
    .filter(Boolean)
}

/** Pets from one spreadsheet row. Breeds pair up with names when the counts match. */
export function petsFromCells(names: string, breeds: string): PetInput[] {
  const petNames = splitPetNames(names)
  const list = splitPetNames(breeds)
  const paired = petNames.length > 1 && list.length === petNames.length
  return petNames.map((name, index) => ({
    name,
    breed: (paired ? list[index] : breeds.trim()) || null,
    size: null,
    may_bite: false,
    care_notes: null,
    rabies_expires_on: null,
  }))
}
