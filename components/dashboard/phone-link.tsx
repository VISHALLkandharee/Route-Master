import { Phone } from "lucide-react";
import { telHref } from "@/lib/format";

/** A phone number that starts a call when tapped. */
export function PhoneLink({ phone }: { phone: string }) {
  const href = telHref(phone);
  const content = (
    <>
      <Phone className="h-3 w-3" aria-hidden="true" />
      {phone}
    </>
  );
  if (!href) return <span className="flex items-center gap-1">{content}</span>;
  return (
    <a href={href} aria-label={`Call ${phone}`} className="flex items-center gap-1 text-blue-700 hover:underline">
      {content}
    </a>
  );
}
