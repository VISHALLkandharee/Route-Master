"use client";

import { toast } from "sonner";
import { opensTexts } from "@/lib/device";
import { smsHref } from "@/lib/sms/link";
import { useTextStore, type TextToSend } from "@/lib/store/text-store";

/**
 * Hands a written text to the user. A phone opens its messages app. On a
 * computer an sms: link does nothing, so the text is shown there to copy.
 */
export function useTextClient() {
  const show = useTextStore((state) => state.show);

  return (text: TextToSend) => {
    const href = smsHref(text.phone, text.message);
    if (!href) {
      toast.error("This client's phone number can't receive texts.");
      return;
    }
    if (!opensTexts(navigator)) {
      show(text);
      return;
    }
    toast.success("Opening your messages app");
    text.onHandedOver?.();
    window.location.href = href;
  };
}
