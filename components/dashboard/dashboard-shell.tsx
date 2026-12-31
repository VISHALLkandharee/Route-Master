"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, LogOut, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BottomNav } from "./bottom-nav";
import { SidebarNav } from "./sidebar-nav";
import { TextDialog } from "./text-dialog";
import { NewVersionBanner } from "./new-version-banner";
import { PlanGate } from "./plan-gate";
import { closedNotice, trialDaysLeft, trialEndsLabel, type Plan } from "@/lib/plan-notice";
import { SUPPORT_EMAIL, paymentsOpen } from "@/lib/payments-open";
import { NoSignalBanner } from "./no-signal-banner";
import { createClient } from "@/lib/supabase/client";
import { useUIStore } from "@/lib/store/ui-store";
import { leaveWhenSignedOut, signOut } from "@/lib/sign-out";

interface DashboardShellProps {
  profile: Plan & {
    full_name: string;
    business_name: string | null;
    avatar_url: string | null;
    timezone: string | null;
  };
  children: React.ReactNode;
}

/** From this many days before the end, every page says when the trial ends. */
const TRIAL_REMINDER_DAYS = 3;

export function DashboardShell({
  profile,
  children,
}: DashboardShellProps) {
  const supabase = createClient();
  const { isSidebarOpen, toggleSidebar } = useUIStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const pathname = usePathname();
  const closed = closedNotice(profile);
  const daysLeft = trialDaysLeft(profile, profile.timezone ?? undefined);

  const initials = profile.full_name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  useEffect(() => leaveWhenSignedOut(supabase), [supabase]);

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 md:flex flex-col border-r border-gray-200 bg-white
                    transition-all duration-200 ${
                      isSidebarOpen ? "w-64" : "w-20"
                    }`}
      >
        <div className="flex items-center gap-2 px-4 h-16 border-b border-gray-100">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <MapPin className="w-4 h-4 text-white" />
          </div>
          {isSidebarOpen && (
            <span className="font-bold text-gray-900">Routemaster</span>
          )}
        </div>

        <div className="flex-1 py-4 overflow-y-auto">
          <SidebarNav collapsed={!isSidebarOpen} />
        </div>

        <div className="px-3 pb-2">
          <a
            href="mailto:vk@vishallkumar.com"
            className="flex items-center gap-2 px-3 py-2 text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            Need help? Contact support
          </a>
        </div>

        <div className="p-3 border-t border-gray-100">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleSidebar}
            aria-label={isSidebarOpen ? "Collapse menu" : "Expand menu"}
            className="w-full justify-center"
          >
            {isSidebarOpen ? (
              <ChevronLeft className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 md:h-16 shrink-0 border-b border-gray-200 bg-white flex items-center justify-between px-4 md:px-6">
          {/* On a phone the bottom bar's "More" opens this */}
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetContent side="left" className="w-64 p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div className="flex items-center gap-2 px-4 h-16 border-b border-gray-100">
                <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                  <MapPin className="w-4 h-4 text-white" />
                </div>
                <span className="font-bold text-gray-900">Routemaster</span>
              </div>
              <div className="py-4">
                <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 items-center gap-2">
            <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center shrink-0 md:hidden">
              <MapPin className="w-3.5 h-3.5 text-white" />
            </div>
            <p className="truncate text-sm font-semibold text-gray-900">
              {profile.business_name || "Routemaster"}
            </p>
          </div>

          {/* User menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 outline-none">
                <Avatar className="w-8 h-8">
                  {profile.avatar_url && (
                    <AvatarImage
                      src={profile.avatar_url}
                      alt={profile.full_name}
                    />
                  )}
                  <AvatarFallback className="bg-blue-100 text-blue-700 text-xs font-semibold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <p className="font-medium">{profile.full_name}</p>
                <p className="text-xs text-gray-500 font-normal">
                  {profile.business_name}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/dashboard/settings">Settings</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => void signOut(supabase)}
                className="text-red-600 focus:text-red-600"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* Page Content */}
        <main className="flex-1 bg-gray-50 pb-20 md:pb-0">
          <NoSignalBanner />
          <NewVersionBanner />
          {profile.subscription_status === "past_due" && (
            <div className="bg-red-600 text-white text-sm text-center py-2.5 px-4 flex items-center justify-center gap-3">
              <span>
                Your payment failed. Please update your payment method to keep
                access.
              </span>
              <Link
                href="/dashboard/settings#billing"
                className="underline font-semibold hover:no-underline"
              >
                Update billing
              </Link>
            </div>
          )}
          {daysLeft !== null && daysLeft <= TRIAL_REMINDER_DAYS && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-300 bg-amber-100 px-4 py-2.5 text-center text-sm text-amber-950">
              {paymentsOpen() ? (
                <>
                  <span>{trialEndsLabel(daysLeft)}. Choose a plan to keep adding and planning visits.</span>
                  <Link href="/dashboard/settings#billing" className="font-semibold underline hover:no-underline">
                    See plans
                  </Link>
                </>
              ) : (
                <>
                  <span>{trialEndsLabel(daysLeft)}. Paid plans aren&apos;t open yet.</span>
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline hover:no-underline">
                    Email us
                  </a>
                </>
              )}
            </div>
          )}
          {/* Settings has the reason and the plans at the top. */}
          {closed && pathname !== "/dashboard/settings" && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-blue-200 bg-blue-50 px-4 py-2.5 text-center text-sm text-blue-950">
              <span>{closed.title}. You can look at everything, but not change it.</span>
              <Link href="/dashboard/settings?upgrade=true" className="font-semibold underline hover:no-underline">
                {profile.subscription_status === "unpaid" ? "Update card" : "See plans"}
              </Link>
            </div>
          )}
          <PlanGate plan={profile}>{children}</PlanGate>
        </main>
        <TextDialog />
        <BottomNav onMore={() => setMobileNavOpen(true)} />
      </div>
    </div>
  );
}
