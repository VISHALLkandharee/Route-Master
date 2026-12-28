"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { smsHref } from "@/lib/sms/link";
import { useTextStore, type TextToSend } from "@/lib/store/text-store";

/** Shows a written text on a computer, to copy and send from the user's phone. */
export function TextDialog() {
  const { shown, close } = useTextStore();

  return (
    <Dialog open={!!shown} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">{shown && <TextToCopy text={shown} />}</DialogContent>
    </Dialog>
  );
}

function TextToCopy({ text }: { text: TextToSend }) {
  const [message, setMessage] = useState(text.message);
  const [copied, setCopied] = useState<"message" | "number" | null>(null);
  const [handedOver, setHandedOver] = useState(false);
  const href = smsHref(text.phone, message.trim());

  const handOver = () => {
    if (handedOver) return;
    setHandedOver(true);
    text.onHandedOver?.();
  };

  const copy = async (what: "message" | "number") => {
    try {
      await navigator.clipboard.writeText(what === "message" ? message.trim() : text.phone);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself.");
      return;
    }
    setCopied(what);
    if (what === "message") handOver();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{text.title ?? `Text ${text.clientName}`}</DialogTitle>
        <DialogDescription>
          {text.note && <span className="mb-1 block font-medium text-gray-900">{text.note}</span>}
          This computer can&apos;t send texts. Copy the message and send it from your phone.
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2">
        <p className="min-w-0 break-words font-semibold text-gray-900">{text.phone}</p>
        <Button variant="outline" size="sm" onClick={() => copy("number")}>
          {copied === "number" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied === "number" ? "Number copied" : "Copy number"}
        </Button>
      </div>

      <Textarea
        aria-label="Message"
        rows={6}
        value={message}
        placeholder="Write your message"
        onChange={(event) => {
          setMessage(event.target.value);
          setCopied(null);
        }}
      />

      <Button onClick={() => copy("message")} disabled={!message.trim()}>
        {copied === "message" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied === "message" ? "Message copied" : "Copy message"}
      </Button>
      {href && (
        <p className="text-center text-xs text-gray-600">
          Do you get texts on this computer?{" "}
          <a href={href} onClick={handOver} className="font-medium text-blue-700 underline">
            Open the messages app
          </a>
        </p>
      )}
    </>
  );
}
