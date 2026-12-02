import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Stethoscope,
  UserRoundCog,
} from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { Button } from "../../design-system/components/Button";
import { AppShell } from "../../design-system/layouts/AppShell";
import type { UserRole } from "../../domain/models";

interface DemoAccessOption {
  readonly role: UserRole;
  readonly title: string;
  readonly description: string;
  readonly destination: string;
  readonly icon: ReactNode;
}

const DEMO_ACCESS_OPTIONS: readonly DemoAccessOption[] = [
  {
    role: "clinician",
    title: "Clinician",
    description: "Review visits and clinical documentation.",
    destination: "/clinician/dashboard",
    icon: <Stethoscope className="h-5 w-5" aria-hidden="true" />,
  },
  {
    role: "patient",
    title: "Patient",
    description: "View released reports and care instructions.",
    destination: "/patient",
    icon: <FileText className="h-5 w-5" aria-hidden="true" />,
  },
  {
    role: "admin",
    title: "Administrator",
    description: "Inspect access scopes and activity logs.",
    destination: "/admin?tab=overview",
    icon: <UserRoundCog className="h-5 w-5" aria-hidden="true" />,
  },
  {
    role: "analyst",
    title: "Analyst",
    description: "Explore cohort trends and operational insights.",
    destination: "/analyst/analytics?view=cohort",
    icon: <BarChart3 className="h-5 w-5" aria-hidden="true" />,
  },
] as const;

interface FormErrors {
  email?: string;
  password?: string;
}

function validateEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function RoleSelectionPage() {
  const { switchDemoRole } = useAuth();
  const navigate = useNavigate();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [signInNotice, setSignInNotice] = useState<string | null>(null);

  const handleSelectRole = async (role: UserRole, destination: string) => {
    await switchDemoRole(role);
    void navigate(destination);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      nextErrors.email = "Enter your email address.";
    } else if (!validateEmail(normalizedEmail)) {
      nextErrors.email =
        "Enter a valid email address, such as name@example.com.";
    }

    if (!password) {
      nextErrors.password = "Enter your password.";
    }

    setErrors(nextErrors);
    setSignInNotice(null);

    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.focus();
      return;
    }

    setSignInNotice(
      "Production sign-in is unavailable. No credentials were sent; choose a demo workspace below.",
    );
  };

  return (
    <AppShell variant="login">
      <div className="bg-[#f7f8f8] px-4 py-5 sm:px-8 sm:py-6 lg:py-7">
        <div className="mx-auto grid w-full max-w-[1180px] overflow-hidden rounded-[22px] border border-[#cde0d4] bg-white shadow-[0_24px_70px_-34px_rgba(13,64,38,0.45)] lg:min-h-[620px] lg:grid-cols-[minmax(0,1.05fr)_minmax(440px,0.95fr)]">
          <section
            aria-labelledby="login-brand-heading"
            className="relative overflow-hidden bg-[#00783c] px-6 py-7 text-white sm:px-10 sm:py-9 lg:px-12 lg:py-11"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-48 -right-40 h-60 w-60 rounded-full bg-[#f26b21] lg:-bottom-52 lg:-right-40 lg:h-[340px] lg:w-[340px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-40 -right-28 h-44 w-44 rounded-full border-[24px] border-white/10 lg:-bottom-28 lg:-right-14 lg:h-56 lg:w-56 lg:border-[30px]"
            />

            <div className="relative z-10">
              <div className="max-w-xl">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#c8f59b]">
                  Clinical documentation, centered on care
                </p>
                <h1
                  id="login-brand-heading"
                  className="text-[34px] font-bold leading-[1.05] text-white sm:text-[44px] lg:text-[52px]"
                >
                  <span className="block">Less paperwork.</span>
                  <span className="block">More patient care.</span>
                </h1>
                <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-white/90 sm:text-base">
                  CoSign brings consented capture, evidence-backed clinical
                  review, and clear patient-ready documentation into one focused
                  workflow.
                </p>
              </div>
              <div className="mt-7 hidden max-w-[430px] space-y-2.5 lg:block">
                {[
                  "Transcript-linked evidence for clinician review",
                  "Explicit clarification and approval checkpoints",
                  "Patient reports released only after sign-off",
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 text-sm font-semibold text-white/95"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d4026]/65">
                      <CheckCircle2
                        className="h-4 w-4 text-[#a3e668]"
                        aria-hidden="true"
                      />
                    </span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section
            aria-labelledby="sign-in-heading"
            className="flex min-w-0 items-center bg-white px-5 py-7 sm:px-9 sm:py-7 lg:px-11 lg:py-6"
          >
            <div className="mx-auto w-full max-w-[500px]">
              <div className="mb-4">
                <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-[#cde0d4] bg-[#edf5f0] px-3 py-1 text-xs font-bold text-[#0d4026]">
                  <ShieldCheck
                    className="h-4 w-4 text-[#00783c]"
                    aria-hidden="true"
                  />
                  Authentication preview
                </div>
                <h2
                  id="sign-in-heading"
                  className="text-3xl font-bold text-[#0d4026] sm:text-[34px]"
                >
                  Sign in to CoSign
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#495057]">
                  Production sign-in is unavailable in this capstone;
                  credentials entered here are not transmitted.
                </p>
              </div>

              <form
                aria-label="CoSign sign in"
                noValidate
                onSubmit={handleSubmit}
                className="space-y-3"
              >
                {signInNotice && (
                  <div
                    role="alert"
                    className="rounded-[10px] border border-[#f7be97] bg-[#feede0] px-3.5 py-3 text-sm leading-relaxed text-[#713303]"
                  >
                    {signInNotice}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cosign-email"
                    className="mb-1.5 block text-sm font-bold text-[#0d4026]"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#00783c]"
                      aria-hidden="true"
                    />
                    <input
                      ref={emailRef}
                      id="cosign-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="username"
                      value={email}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={
                        errors.email ? "cosign-email-error" : undefined
                      }
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setErrors((current) => ({
                          ...current,
                          email: undefined,
                        }));
                        setSignInNotice(null);
                      }}
                      className={`h-11 w-full rounded-[10px] border bg-white pl-11 pr-3 text-[15px] text-[#242628] shadow-xs transition-colors placeholder:text-[#6b7470] hover:border-[#00783c] focus:border-[#00783c] focus:outline-none ${
                        errors.email ? "border-[#b42318]" : "border-[#9fb3a8]"
                      }`}
                      placeholder="name@organization.org"
                    />
                  </div>
                  {errors.email ? (
                    <p
                      id="cosign-email-error"
                      role="alert"
                      className="mt-1.5 text-sm font-semibold text-[#b42318]"
                    >
                      {errors.email}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="cosign-password"
                    className="mb-1.5 block text-sm font-bold text-[#0d4026]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#00783c]"
                      aria-hidden="true"
                    />
                    <input
                      ref={passwordRef}
                      id="cosign-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={
                        errors.password ? "cosign-password-error" : undefined
                      }
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setErrors((current) => ({
                          ...current,
                          password: undefined,
                        }));
                        setSignInNotice(null);
                      }}
                      className={`h-11 w-full rounded-[10px] border bg-white pl-11 pr-12 text-[15px] text-[#242628] shadow-xs transition-colors hover:border-[#00783c] focus:border-[#00783c] focus:outline-none ${
                        errors.password
                          ? "border-[#b42318]"
                          : "border-[#9fb3a8]"
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[8px] text-[#0d4026] hover:bg-[#edf5f0] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#02754b]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p
                      id="cosign-password-error"
                      role="alert"
                      className="mt-1.5 text-sm font-semibold text-[#b42318]"
                    >
                      {errors.password}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  iconRight={
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  }
                >
                  Sign in
                </Button>
              </form>

              <div className="my-4 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-[#d5e0db]" />
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5b6560]">
                  Or explore the demo
                </span>
                <span className="h-px flex-1 bg-[#d5e0db]" />
              </div>

              <section aria-labelledby="demo-access-heading">
                <div className="mb-3">
                  <h3
                    id="demo-access-heading"
                    className="text-base font-bold text-[#0d4026]"
                  >
                    Demonstration access
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#495057]">
                    Choose a workspace. All demo identities and records are
                    fictional.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {DEMO_ACCESS_OPTIONS.map((option) => (
                    <button
                      key={option.role}
                      type="button"
                      onClick={() =>
                        void handleSelectRole(option.role, option.destination)
                      }
                      className="group flex min-h-[68px] w-full items-center gap-2.5 rounded-[11px] border border-[#cde0d4] bg-[#f7f8f8] px-3 py-2 text-left transition-colors hover:border-[#00783c] hover:bg-[#edf5f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#02754b]"
                      aria-label={`Open ${option.title.toLowerCase()} demo`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#00783c] text-white">
                        {option.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-[#0d4026]">
                          {option.title}
                        </span>
                        <span className="block text-xs leading-relaxed text-[#495057]">
                          {option.description}
                        </span>
                      </span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#00783c] transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
