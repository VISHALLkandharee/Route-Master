"use client";

import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useUpdatePaymentSettings,
  type UserProfile,
} from "@/lib/queries/profile";
import {
  formatMoney,
  isValidCashtag,
  isValidPaymentUrl,
  isValidPaypalUsername,
  isValidVenmoUsername,
  normalizeCashtag,
  normalizePaypalUsername,
  normalizeVenmoUsername,
  paymentLinks,
} from "@/lib/payments";

// Each field accepts a pasted profile link or name and stores just the name.
const optionalName = (normalize: (v: string) => string, valid: (v: string) => boolean, message: string) =>
  z
    .string()
    .transform(normalize)
    .refine((v) => v === "" || valid(v), { message });

const paymentSchema = z.object({
  venmo_username: optionalName(
    normalizeVenmoUsername,
    isValidVenmoUsername,
    "Use your Venmo username: letters, numbers, - and _",
  ),
  cashapp_cashtag: optionalName(
    normalizeCashtag,
    isValidCashtag,
    "Use your $Cashtag: letters, numbers, - and _",
  ),
  paypal_username: optionalName(
    normalizePaypalUsername,
    isValidPaypalUsername,
    "Use your PayPal.Me name: letters and numbers only",
  ),
  payment_url: z
    .string()
    .trim()
    .refine((v) => v === "" || isValidPaymentUrl(v), {
      message: "Paste the full link, starting with https://",
    }),
});

type PaymentFormInput = z.input<typeof paymentSchema>;
type PaymentFormOutput = z.output<typeof paymentSchema>;

const EXAMPLE_AMOUNT = 85;

export function PaymentSettingsForm({ profile }: { profile: UserProfile }) {
  const update = useUpdatePaymentSettings();
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isDirty },
  } = useForm<PaymentFormInput, unknown, PaymentFormOutput>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      venmo_username: "",
      cashapp_cashtag: "",
      paypal_username: "",
      payment_url: "",
    },
  });

  useEffect(() => {
    reset({
      venmo_username: profile.venmo_username ?? "",
      cashapp_cashtag: profile.cashapp_cashtag ?? "",
      paypal_username: profile.paypal_username ?? "",
      payment_url: profile.payment_url ?? "",
    });
  }, [profile, reset]);

  const onSubmit = (data: PaymentFormOutput) => {
    update.mutate({
      venmo_username: data.venmo_username || null,
      cashapp_cashtag: data.cashapp_cashtag || null,
      paypal_username: data.paypal_username || null,
      payment_url: data.payment_url || null,
    });
  };

  // Live example of what a client receives, built from what is typed now.
  const values = useWatch({ control });
  const preview = paymentLinks(
    {
      venmo_username: normalizeVenmoUsername(values.venmo_username ?? ""),
      cashapp_cashtag: normalizeCashtag(values.cashapp_cashtag ?? ""),
      paypal_username: normalizePaypalUsername(values.paypal_username ?? ""),
      payment_url: (values.payment_url ?? "").trim(),
    },
    EXAMPLE_AMOUNT,
    "Visit",
  );

  const fields = [
    { name: "venmo_username", label: "Venmo username", placeholder: "@your-business" },
    { name: "cashapp_cashtag", label: "Cash App $Cashtag", placeholder: "$YourBusiness" },
    { name: "paypal_username", label: "PayPal.Me name", placeholder: "paypal.me/YourBusiness" },
    { name: "payment_url", label: "Other payment link", placeholder: "https://square.link/u/..." },
  ] as const;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {fields.map((field) => (
        <div key={field.name} className="space-y-1.5">
          <Label htmlFor={field.name}>{field.label} (optional)</Label>
          <Input
            id={field.name}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            inputMode={field.name === "payment_url" ? "url" : "text"}
            placeholder={field.placeholder}
            {...register(field.name)}
            className={errors[field.name] ? "border-red-400" : ""}
          />
          {errors[field.name] && (
            <p className="text-xs text-red-500">{errors[field.name]?.message}</p>
          )}
        </div>
      ))}

      <p className="text-xs text-gray-500">
        &quot;Other payment link&quot; can be a Square, Stripe or other checkout
        link. Clients pay you directly; Routemaster never touches the money.
      </p>

      {preview.length > 0 && (
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-xs text-gray-600">
          <p className="font-semibold text-gray-700 mb-1">
            Links a client gets for a {formatMoney(EXAMPLE_AMOUNT)} visit
          </p>
          <ul className="space-y-1">
            {preview.map((link) => (
              <li key={link.method} className="break-all">
                {link.label}:{" "}
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {link.url}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-2">Open a link to check it goes to your account.</p>
        </div>
      )}

      <Button
        type="submit"
        disabled={!isDirty || update.isPending}
        className="w-full"
      >
        {update.isPending ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Saving...
          </>
        ) : (
          "Save Payment Options"
        )}
      </Button>
    </form>
  );
}
