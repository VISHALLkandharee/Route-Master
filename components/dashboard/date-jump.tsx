import { Input } from "@/components/ui/input";

/** The phone's or browser's own date picker, to reach a far day in one step. */
export function DateJump({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return (
    <Input
      type="date"
      aria-label="Go to date"
      className="mx-auto mt-1 h-9 w-40 text-center md:h-8"
      value={value}
      // Clearing the field gives "": stay on the current day.
      onChange={(event) => event.target.value && onChange(event.target.value)}
    />
  );
}
