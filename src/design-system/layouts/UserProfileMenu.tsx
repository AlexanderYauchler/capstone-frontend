import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowRight,
  ChevronDown,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import type { UserRole } from "../../domain/models";
import { ROLE_HOME_ROUTES } from "./Sidebar";

const ROLE_LABELS: Record<UserRole, string> = {
  clinician: "Clinician",
  patient: "Patient",
  admin: "Administrator",
  analyst: "Analyst",
};

function getInitials(displayName: string): string {
  const words = displayName
    .replace(/^Dr\.\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return `${words[0]?.[0] ?? "C"}${words.at(-1)?.[0] ?? "S"}`.toUpperCase();
}

export function UserProfileMenu() {
  const { currentUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const workspaceLinkRef = useRef<HTMLAnchorElement>(null);
  const signOutRef = useRef<HTMLButtonElement>(null);
  const roleLabel = ROLE_LABELS[currentUser.role];

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!open) return;

    window.requestAnimationFrame(() => workspaceLinkRef.current?.focus());

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        closeMenu();
      }
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleActionKeyDown = (
    event: KeyboardEvent<HTMLAnchorElement | HTMLButtonElement>,
  ) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const actions = [workspaceLinkRef.current, signOutRef.current].filter(
      (item): item is HTMLAnchorElement | HTMLButtonElement => item !== null,
    );
    const currentIndex = actions.indexOf(event.currentTarget);
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = (currentIndex + direction + actions.length) % actions.length;
    actions[nextIndex]?.focus();
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="cosign-user-profile"
        aria-label={`${open ? "Close" : "Open"} account menu for ${currentUser.displayName}`}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="inline-flex min-h-8 items-center gap-2 rounded-[8px] border border-white/25 bg-[#0d4026]/75 px-2 py-1 text-left text-white transition-colors hover:bg-[#0d4026] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a3e668]"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#a3e668] text-[10px] font-extrabold text-[#0d4026]">
          {getInitials(currentUser.displayName)}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block max-w-[145px] truncate text-[11px] font-bold sm:max-w-[180px] sm:text-xs">
            {currentUser.displayName}
          </span>
          <span className="block text-[9px] font-semibold text-white/75 sm:text-[10px]">
            {roleLabel} · Demo
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id="cosign-user-profile"
          role="dialog"
          aria-label="User profile and account information"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(350px,calc(100vw-24px))] overflow-hidden rounded-[14px] border border-[#cde0d4] bg-white text-[#242628] shadow-[0_18px_48px_-18px_rgba(13,64,38,0.5)]"
        >
          <div className="border-b border-[#dce8e1] bg-[#edf5f0] px-4 py-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#02754b] text-sm font-extrabold text-white">
                {getInitials(currentUser.displayName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#0d4026]">
                  {currentUser.displayName}
                </p>
                <p className="mt-0.5 text-xs text-[#495057]">{currentUser.title}</p>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#b8d5c5] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#0d4026]">
                  <ShieldCheck className="h-3 w-3 text-[#02754b]" aria-hidden="true" />
                  Fictional demo identity
                </span>
              </div>
            </div>
          </div>

          <div className="px-4 py-3.5">
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#5b6560]">
              Account information
            </h2>
            <dl className="mt-2.5 grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs">
              <dt className="font-semibold text-[#5b6560]">Email</dt>
              <dd className="break-all font-semibold text-[#0d4026]">
                {currentUser.email}
              </dd>
              <dt className="font-semibold text-[#5b6560]">Role</dt>
              <dd className="font-semibold text-[#0d4026]">{roleLabel}</dd>
              <dt className="font-semibold text-[#5b6560]">Organization</dt>
              <dd className="font-semibold text-[#0d4026]">
                {currentUser.organizationName}
              </dd>
            </dl>
            <p className="mt-3 rounded-[8px] bg-[#feede0] px-3 py-2 text-[11px] leading-relaxed text-[#713303]">
              This profile and its records are synthetic. It is not a real user
              account.
            </p>
          </div>

          <div className="grid gap-1 border-t border-[#dce8e1] px-2 py-2">
            <Link
              ref={workspaceLinkRef}
              to={ROLE_HOME_ROUTES[currentUser.role]}
              onClick={() => closeMenu()}
              onKeyDown={handleActionKeyDown}
              className="flex min-h-10 items-center justify-between rounded-[8px] px-3 text-sm font-bold text-[#0d4026] hover:bg-[#edf5f0] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#02754b]"
            >
              Go to my workspace
              <ArrowRight className="h-4 w-4 text-[#02754b]" aria-hidden="true" />
            </Link>
            <button
              ref={signOutRef}
              type="button"
              onKeyDown={handleActionKeyDown}
              onClick={async () => {
                closeMenu();
                await signOut();
                void navigate("/login", { replace: true });
              }}
              className="flex min-h-10 items-center gap-2 rounded-[8px] px-3 text-left text-sm font-bold text-[#8a2c20] hover:bg-[#fff3ef] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#b42318]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
