"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useForm, Controller, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import {
  Loader2,
  User,
  Briefcase,
  Bell,
  ShieldAlert,
  LogOut,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useProfile,
  useUpdateProfile,
  useUpdateNotificationPreferences,
} from "@/lib/queries/profile";
import { PageTransition } from "@/components/dashboard/page-transition";
import { PaymentSettingsForm } from "@/components/dashboard/settings/payment-settings-form";
import { BillingActions } from "@/components/dashboard/settings/billing-actions";
import { billingAction } from "@/lib/billing";

// ─── Schema ───────────────────────────────────────────────────

const profileSchema = z
  .object({
    full_name: z.string().min(2, "Full name must be at least 2 characters"),
    phone: z.string().min(7, "Enter a valid phone number"),
    business_name: z
      .string()
      .min(2, "Business name must be at least 2 characters"),
    business_type: z.enum([
      "pet_grooming",
      "pool_cleaning",
      "auto_detailing",
      "other",
    ]),
    timezone: z.string().min(1, "Please select a timezone"),
    workday_start: z.string().min(1, "Choose when your workday starts"),
    workday_end: z.string().min(1, "Choose when your workday ends"),
    review_url: z
      .string()
      .trim()
      .max(500, "Link must be 500 characters or fewer")
      .refine((value) => value === "" || /^https:\/\/\S+$/i.test(value), {
        message: "Paste the full link, starting with https://",
      }),
  })
  .refine((data) => data.workday_end > data.workday_start, {
    message: "Workday end must be after workday start",
    path: ["workday_end"],
  });

type ProfileFormData = z.infer<typeof profileSchema>;

// ─── Constants ────────────────────────────────────────────────

const BUSINESS_TYPE_LABELS: Record<string, string> = {
  pet_grooming: "Pet Grooming",
  pool_cleaning: "Pool Cleaning",
  auto_detailing: "Auto Detailing",
  other: "Other",
};

type NotificationKey = "client_reminder_emails" | "job_reminders" | "email_summary" | "sms_alerts";

type NotificationItem = {
  key: NotificationKey;
  label: string;
  description: string;
  // false = the feature is built and the toggle works.
  // true  = the feature is not built yet; toggle stays disabled.
  comingSoon: boolean;
};

const NOTIFICATION_ITEMS: NotificationItem[] = [
  {
    key: "job_reminders",
    label: "Job Reminders",
    description: "Get reminded about upcoming jobs scheduled for today",
    comingSoon: true,
  },
  {
    key: "email_summary",
    label: "Morning Job Agenda",
    description: "Get your day's scheduled jobs by email every morning",
    comingSoon: false,
  },
  {
    key: "client_reminder_emails",
    label: "Email reminders to clients",
    description:
      "The afternoon before a visit, clients with an email address get a reminder in your business name. Their replies go to your account email.",
    comingSoon: false,
  },
  {
    key: "sms_alerts",
    label: "SMS Alerts",
    description: "Receive SMS notifications about job cancellations or changes",
    comingSoon: true,
  },
];

const DEFAULT_NOTIFICATION_PREFS = {
  email_summary: true,
  sms_alerts: false,
  job_reminders: true,
  // Off until the groomer turns it on, because it writes to their clients.
  client_reminder_emails: false,
};

function getTimezoneList(currentTimezone: string): string[] {
  const FALLBACK = [
    "UTC",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "Europe/London",
    "Europe/Paris",
    "Europe/Berlin",
    "Asia/Dubai",
    "Asia/Karachi",
    "Asia/Kolkata",
    "Asia/Dhaka",
    "Asia/Singapore",
    "Asia/Shanghai",
    "Asia/Tokyo",
    "Australia/Sydney",
  ];
  if (currentTimezone && !FALLBACK.includes(currentTimezone)) {
    return [currentTimezone, ...FALLBACK];
  }
  return FALLBACK;
}

const sectionVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      delay: i * 0.08,
      ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
    },
  }),
};

// ─── Toggle ───────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full
        transition-colors duration-200 focus:outline-none
        ${checked ? "bg-blue-600" : "bg-gray-200"}
        ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm
          transition-transform duration-200
          ${checked ? "translate-x-6" : "translate-x-1"}`}
      />
    </button>
  );
}

// ─── Section heading ──────────────────────────────────────────

function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3 mb-6">
      <div className="w-9 h-9 bg-blue-50 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
        <div className="text-blue-600">{icon}</div>
      </div>
      <div>
        <h2 className="font-semibold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-500 mt-0.5">{description}</p>
      </div>
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────

function SettingsPageContent() {
  const router = useRouter();
  const supabase = createClient();
  const { data: profile, isLoading } = useProfile();
  const updateProfile = useUpdateProfile();
  const updateNotifications = useUpdateNotificationPreferences();

  const searchParams = useSearchParams();
  const showUpgradePrompt = searchParams.get("upgrade") === "true";
  const needsPaymentFix = billingAction(profile?.subscription_status) === "fix_payment";
  const wasCancelled = profile?.subscription_status === "cancelled";
  const showAccessUnavailable = searchParams.get("billing") === "unavailable";

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: "",
      phone: "",
      business_name: "",
      business_type: "other",
      timezone: "UTC",
      workday_start: "08:00",
      workday_end: "17:00",
      review_url: "",
    },
  });

  useEffect(() => {
    if (profile) {
      reset({
        full_name: profile.full_name,
        phone: profile.phone ?? "",
        business_name: profile.business_name ?? "",
        business_type: profile.business_type ?? "other",
        timezone: profile.timezone ?? "UTC",
        workday_start: profile.workday_start?.slice(0, 5) ?? "08:00",
        workday_end: profile.workday_end?.slice(0, 5) ?? "17:00",
        review_url: profile.review_url ?? "",
      });
    }
  }, [profile, reset]);

  const onSaveProfile = (data: ProfileFormData) => {
    updateProfile.mutate({ ...data, review_url: data.review_url.trim() || null });
  };

  // Both forms save the whole profile, so the field at fault can be in the
  // other card, off screen. Always say why nothing was saved.
  const onInvalidProfile = (fieldErrors: FieldErrors<ProfileFormData>) => {
    const message = Object.values(fieldErrors).find((e) => e?.message)?.message;
    toast.error(`Not saved. ${message ?? "Check the highlighted fields."}`);
  };

  // Saved preferences, falling back to the database defaults.
  const notifPrefs = {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...(profile?.notification_preferences ?? {}),
  };

  const handleNotificationToggle = (key: NotificationKey, value: boolean) => {
    updateNotifications.mutate({ ...notifPrefs, [key]: value });
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== profile?.business_name) return;
    setIsDeleting(true);
    try {
      const res = await fetch("/api/account/delete", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete account");
      }
      await supabase.auth.signOut();
      toast.success("Account deleted successfully.");
      router.push("/");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : "Failed to delete account. Please contact support.",
      );
      setIsDeleting(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out successfully");
    router.push("/login");
  };

  return (
    <PageTransition>
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        {showAccessUnavailable && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-amber-200 bg-amber-50 p-4"
            role="status"
          >
            <p className="text-sm font-semibold text-amber-900">
              We couldn’t verify your plan right now
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Your data is safe. Refresh this page in a moment or contact
              support if access does not return.
            </p>
          </motion.div>
        )}
        {showUpgradePrompt && profile && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3"
          >
            <div className="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <ShieldAlert className="w-4 h-4 text-red-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-red-800">
                {needsPaymentFix ? "Your payment failed" : wasCancelled ? "Your subscription has ended" : "Your trial has expired"}
              </p>
              <p className="text-xs text-red-600 mt-0.5">
                {needsPaymentFix
                  ? "Update your card below to continue using Routemaster"
                  : "Upgrade below to continue using Routemaster"}
              </p>
            </div>
          </motion.div>
        )}

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-gray-500 mt-1">
            Manage your profile and account preferences
          </p>
        </motion.div>

        {/* ── Section 1: Profile ── */}
        <motion.div
          custom={0}
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
        >
          <Card>
            <CardContent className="p-6">
              <SectionHeading
                icon={<User className="w-4 h-4" />}
                title="Personal Information"
                description="Your name and contact details"
              />

              {isLoading ? (
                <div className="space-y-4">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="h-4 w-24 bg-gray-100 rounded animate-pulse" />
                      <div className="h-10 bg-gray-100 rounded-xl animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit(onSaveProfile, onInvalidProfile)}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="full_name">Full Name</Label>
                    <Input
                      id="full_name"
                      {...register("full_name")}
                      className={errors.full_name ? "border-red-400" : ""}
                    />
                    {errors.full_name && (
                      <p className="text-red-500 text-xs">
                        {errors.full_name.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      type="tel"
                      {...register("phone")}
                      className={errors.phone ? "border-red-400" : ""}
                    />
                    {errors.phone && (
                      <p className="text-red-500 text-xs">
                        {errors.phone.message}
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    disabled={!isDirty || updateProfile.isPending}
                    className="w-full"
                  >
                    {updateProfile.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Personal Info"
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* ── Section 2: Business ── */}
        <motion.div
          custom={1}
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
        >
          <Card>
            <CardContent className="p-6">
              <SectionHeading
                icon={<Briefcase className="w-4 h-4" />}
                title="Business Information"
                description="Business details, timezone, and daily working hours"
              />

              {isLoading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="h-4 w-24 bg-gray-100 rounded animate-pulse" />
                      <div className="h-10 bg-gray-100 rounded-xl animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit(onSaveProfile, onInvalidProfile)}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="business_name">Business Name</Label>
                    <Input
                      id="business_name"
                      {...register("business_name")}
                      className={errors.business_name ? "border-red-400" : ""}
                    />
                    {errors.business_name && (
                      <p className="text-red-500 text-xs">
                        {errors.business_name.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="business_type">Business Type</Label>
                    <Controller
                      name="business_type"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger id="business_type" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(BUSINESS_TYPE_LABELS).map(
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
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="timezone">Timezone</Label>
                    <Controller
                      name="timezone"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger id="timezone" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="max-h-64">
                            {getTimezoneList(profile?.timezone ?? "UTC").map(
                              (tz) => (
                                <SelectItem key={tz} value={tz}>
                                  {tz}
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="workday_start">Workday starts</Label>
                    <Input
                      id="workday_start"
                      type="time"
                      {...register("workday_start")}
                    />
                    {errors.workday_start && (
                      <p className="text-xs text-red-500">
                        {errors.workday_start.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="workday_end">Workday ends</Label>
                    <Input
                      id="workday_end"
                      type="time"
                      {...register("workday_end")}
                    />
                    {errors.workday_end && (
                      <p className="text-xs text-red-500">
                        {errors.workday_end.message}
                      </p>
                    )}
                  </div>

                  <p className="-mt-2 text-xs text-gray-500">
                    Route plans will fit these hours in your selected timezone.
                  </p>

                  <div className="space-y-1.5">
                    <Label htmlFor="review_url">Review link (optional)</Label>
                    <Input
                      id="review_url"
                      type="url"
                      inputMode="url"
                      placeholder="https://g.page/r/your-business/review"
                      {...register("review_url")}
                      className={errors.review_url ? "border-red-400" : ""}
                    />
                    {errors.review_url ? (
                      <p className="text-xs text-red-500">{errors.review_url.message}</p>
                    ) : (
                      <p className="text-xs text-gray-500">
                        Your Google review link. After a visit you can text it to
                        the client in one tap. More reviews bring in new clients.
                      </p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    disabled={!isDirty || updateProfile.isPending}
                    className="w-full"
                  >
                    {updateProfile.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Business Info"
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* ── Section 2b: Getting paid ── */}
        <motion.div
          id="payments"
          className="scroll-mt-20"
          custom={2}
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
        >
          <Card>
            <CardContent className="p-6">
              <SectionHeading
                icon={<Wallet className="w-4 h-4" />}
                title="Getting Paid"
                description="After a visit, text the client the total with these links. The amount is filled in for Venmo, Cash App and PayPal."
              />
              {isLoading || !profile ? (
                <div className="space-y-4">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-10 bg-gray-100 rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : (
                <PaymentSettingsForm profile={profile} />
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* ── Section 3: Notifications ── */}
        <motion.div
          custom={3}
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
        >
          <Card>
            <CardContent className="p-6">
              <SectionHeading
                icon={<Bell className="w-4 h-4" />}
                title="Notification Preferences"
                description="Choose what you want to be notified about"
              />
              <div className="space-y-5">
                {NOTIFICATION_ITEMS.map((item, i) => (
                  <div key={item.key}>
                    {i > 0 && <Separator className="mb-5" />}
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-gray-900">
                            {item.label}
                          </p>
                          {item.comingSoon && (
                            <span className="text-[10px] font-semibold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                              Coming soon
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {item.description}
                        </p>
                      </div>
                      <Toggle
                        label={item.label}
                        checked={item.comingSoon ? false : notifPrefs[item.key]}
                        onChange={(value) =>
                          handleNotificationToggle(item.key, value)
                        }
                        disabled={
                          item.comingSoon ||
                          isLoading ||
                          updateNotifications.isPending
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* ── Section 4: Account ── */}
        <motion.div
          custom={4}
          variants={sectionVariants}
          initial="hidden"
          animate="visible"
          className="space-y-4"
        >
          {/* Sign out */}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">Sign Out</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Sign out of your account on this device
                  </p>
                </div>
                <Button variant="outline" onClick={handleLogout}>
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Subscription */}
          <Card>
            <CardContent className="p-6">
              <SectionHeading
                icon={<ShieldAlert className="w-4 h-4" />}
                title="Subscription"
                description="Manage your billing and plan"
              />

              {profile ? (
                <BillingActions status={profile.subscription_status} />
              ) : (
                <div className="h-24 bg-gray-100 rounded-xl animate-pulse" />
              )}
            </CardContent>
          </Card>

          {/* Danger zone */}
          <Card className="border-red-100 bg-red-50/30">
            <CardContent className="p-6">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-9 h-9 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                </div>
                <div>
                  <h2 className="font-semibold text-gray-900">Danger Zone</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Irreversible actions for your account
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    Delete Account
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Permanently delete all your data. Cannot be undone.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="border-red-200 text-red-600 hover:bg-red-50 flex-shrink-0"
                >
                  Delete Account
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Delete confirmation */}
        <AlertDialog
          open={deleteDialogOpen}
          onOpenChange={(o) => {
            if (!o) setDeleteConfirmText("");
            setDeleteDialogOpen(o);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-3 text-sm text-gray-600">
                  <p>
                    This will permanently delete your account, all clients,
                    jobs, routes, and supply data. This cannot be undone.
                  </p>
                  <p>
                    Type your business name{" "}
                    <span className="font-semibold text-gray-900">
                      {profile?.business_name}
                    </span>{" "}
                    to confirm:
                  </p>
                  <Input
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder={profile?.business_name ?? ""}
                  />
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>
                Cancel
              </AlertDialogCancel>
              <Button
                onClick={handleDeleteAccount}
                disabled={
                  deleteConfirmText !== profile?.business_name || isDeleting
                }
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Delete Account"
                )}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PageTransition>
  );
}

function SettingsPageFallback() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-4">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-64 w-full rounded-2xl" />
      <Skeleton className="h-48 w-full rounded-2xl" />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsPageFallback />}>
      <SettingsPageContent />
    </Suspense>
  );
}
