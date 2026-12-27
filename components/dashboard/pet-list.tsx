import { AlertTriangle, PawPrint } from "lucide-react";
import { petDescription, petWarnings, type Pet } from "@/lib/pets";

/** One line for lists: names, with warnings that must not be missed. */
export function PetLine({ pets, date }: { pets: Pet[]; date: string }) {
  if (pets.length === 0) return null;
  const warnings = pets.flatMap((pet) =>
    petWarnings(pet, date).map((warning) => ({ key: `${pet.id}-${warning}`, text: `${pet.name}: ${warning}` })),
  );
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600">
      <span className="flex min-w-0 items-center gap-1">
        <PawPrint className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="break-words">
          {pets.map((pet) => (pet.breed ? `${pet.name} (${pet.breed})` : pet.name)).join(", ")}
        </span>
      </span>
      {warnings.map((warning) => (
        <PetWarning key={warning.key}>{warning.text}</PetWarning>
      ))}
    </div>
  );
}

/** Everything about the pets at one stop. */
export function PetsAtStop({ pets, date }: { pets: Pet[]; date: string }) {
  if (pets.length === 0) return null;
  return (
    <ul className="mt-2 max-w-2xl space-y-2" aria-label="Pets at this stop">
      {pets.map((pet) => {
        const description = petDescription(pet);
        return (
          <li key={pet.id} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <PawPrint className="h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden="true" />
              <span className="text-sm font-semibold text-gray-900">{pet.name}</span>
              {description && <span>{description}</span>}
              {petWarnings(pet, date).map((warning) => (
                <PetWarning key={warning}>{warning}</PetWarning>
              ))}
            </div>
            {pet.care_notes && (
              <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed">{pet.care_notes}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PetWarning({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-semibold text-red-700">
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
