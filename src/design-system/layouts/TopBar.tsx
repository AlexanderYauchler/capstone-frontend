import { Link, useLocation, useNavigate } from "react-router";
import { Menu, ShieldCheck } from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { defaultClinicClock } from "../../config/clock";
import type { UserRole } from "../../domain/models";
import {
  CoSignBrandLockup,
  ROLE_NAV_ITEMS,
  isNavItemActive,
} from "./Sidebar";
import { UserProfileMenu } from "./UserProfileMenu";

const FALLBACK_CTA_BY_ROLE: Record<
  UserRole,
  { readonly label: string; readonly to: string } | null
> = {
  clinician: null,
  patient: { label: "My reports", to: "/patient/reports" },
  analyst: null,
  admin: null,
};

export function TopBar({
  variant = "workspace",
  onOpenMobileMenu,
}: {
  readonly variant?: "login" | "workspace";
  readonly onOpenMobileMenu?: () => void;
}) {
  const { currentUser, switchDemoRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);

  const allNavItems = ROLE_NAV_ITEMS[currentUser.role];
  const navItems = allNavItems.filter((item) => !item.isPrimaryAction);
  const primaryActionItem = allNavItems.find((item) => item.isPrimaryAction);
  const primaryCta = primaryActionItem
    ? { label: primaryActionItem.label, to: primaryActionItem.to }
    : FALLBACK_CTA_BY_ROLE[currentUser.role];
  const isPrimaryCtaActive = primaryActionItem
    ? isNavItemActive(primaryActionItem, location.pathname, searchParams)
    : false;

  const handleUtilityRoleJump = async (role: UserRole, to: string) => {
    await switchDemoRole(role);
    void navigate(to);
  };

  if (variant === "login") {
    return (
      <header className="w-full shrink-0 border-b border-[#e4ece7] bg-white">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between gap-4 px-4 sm:h-[76px] sm:px-8">
          <CoSignBrandLockup />
          <div className="inline-flex items-center gap-2 rounded-full border border-[#cde0d4] bg-[#edf5f0] px-3 py-1.5 text-[11px] font-bold text-[#0d4026] sm:text-xs">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[#00783c]"
              aria-hidden="true"
            />
            <span>Capstone demo</span>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      {/* Tier 1: Slim Kelly-Green Utility Bar (#02754b) — Scrolls naturally */}
      <div className="w-full shrink-0 bg-[#02754b] text-white text-[11.5px] sm:text-[12.5px] font-semibold">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-8 h-[36px] flex items-center justify-between gap-2 sm:gap-3">
          {/* Left System Context */}
          <div className="hidden lg:flex items-center gap-2 text-white/95 text-xs font-medium">
            <ShieldCheck
              className="w-3.5 h-3.5 text-[#a3e668]"
              aria-hidden="true"
            />
            <span>Northfield Primary Care Network</span>
            <span className="opacity-60">·</span>
            <time
              dateTime={defaultClinicClock.referenceDate}
              title={`Configured clinic reference date (${defaultClinicClock.timezone})`}
              className="tabular-nums"
            >
              {defaultClinicClock.referenceDisplayDate}
            </time>
          </div>

          {/* Clearly labeled demo switching plus compact account access. */}
          <div className="ml-auto flex w-full items-center justify-end gap-3 whitespace-nowrap lg:w-auto">
            <div
              role="group"
              aria-label="Switch demo role"
              className="hidden items-center gap-x-4 md:flex"
            >
              <span className="text-white/80 font-medium">Demo role:</span>
              <button
                type="button"
                onClick={() =>
                  void handleUtilityRoleJump(
                    "clinician",
                    "/clinician/dashboard",
                  )
                }
                className="cursor-pointer text-white/95 underline-offset-4 hover:text-white hover:underline"
              >
                Clinician
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleUtilityRoleJump(
                    "analyst",
                    "/analyst/analytics?view=cohort",
                  )
                }
                className="cursor-pointer text-white/95 underline-offset-4 hover:text-white hover:underline"
              >
                Analyst
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleUtilityRoleJump("admin", "/admin?tab=overview")
                }
                className="cursor-pointer text-white/95 underline-offset-4 hover:text-white hover:underline"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleUtilityRoleJump("patient", "/patient")
                }
                className="cursor-pointer text-white/95 underline-offset-4 hover:text-white hover:underline"
              >
                Patient
              </button>
            </div>
            <UserProfileMenu />
          </div>
        </div>
      </div>

      {/* Tier 2: Parkview Crisp White Primary Navigation Bar (#ffffff) — Sticky */}
      <header className="w-full shrink-0 bg-white border-b border-[#e4ece7] sticky top-0 z-30 shadow-[0_1px_2px_rgba(13,64,38,0.03)]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-[72px] sm:h-[76px] flex items-center justify-between gap-4">
          <CoSignBrandLockup />

          {/* Desktop Horizontal Navigation + Prominent Green CTA */}
          <div className="hidden lg:flex items-center gap-5 xl:gap-6">
            <nav
              aria-label={`${currentUser.role} navigation`}
              className="flex items-center gap-5 xl:gap-6"
            >
              {navItems.map((item) => {
                const active = isNavItemActive(
                  item,
                  location.pathname,
                  searchParams,
                );
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    className={[
                      "relative whitespace-nowrap py-2.5 text-[14.5px] xl:text-[15.5px] font-semibold transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#02754b] rounded-xs",
                      active
                        ? 'text-[#02754b] after:content-[""] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[3px] after:bg-[#02754b] after:rounded-full'
                        : "text-[#242628] hover:text-[#02754b]",
                    ].join(" ")}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Parkview Prominent Right Green CTA Button */}
            {primaryCta && (
              <Link
                to={primaryCta.to}
                aria-current={isPrimaryCtaActive ? "page" : undefined}
                className={[
                  "whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 text-white font-bold text-[14px] xl:text-[15px] px-5 py-2.5 rounded-[12px] shadow-xs transition-colors",
                  isPrimaryCtaActive
                    ? "bg-[#0d4026] ring-2 ring-offset-2 ring-[#02754b]"
                    : "bg-[#02754b] hover:bg-[#056233]",
                ].join(" ")}
              >
                {primaryActionItem?.icon}
                {primaryCta.label}
              </Link>
            )}
          </div>

          {/* Mobile / Tablet Parkview-Styled Menu Button */}
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] border-[1.5px] border-[#02754b] text-[#0d4026] font-bold text-sm hover:bg-[#edf5f0] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4 text-[#02754b]" aria-hidden="true" />
              <span>Menu</span>
            </button>
          )}
        </div>
      </header>
    </>
  );
}
