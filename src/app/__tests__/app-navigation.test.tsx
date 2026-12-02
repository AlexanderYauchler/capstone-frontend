import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { AppProviders } from "../providers/AppProviders";
import { appRoutes } from "../router/routes";

function renderWithRouter(initialEntries: string[] = ["/login"]) {
  const router = createMemoryRouter(appRoutes, { initialEntries });
  return render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
}

describe("CoSign Sequence 2 — Role Selection, Layout & Route Navigation", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("renders the login preview with one sign-in action and segmented demo access", () => {
    renderWithRouter(["/login"]);

    expect(
      screen.getByRole("heading", {
        name: /Less paperwork\.\s*More patient care\./i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: /CoSign sign in/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Sign in$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Open clinician demo/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Open patient demo/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Open administrator demo/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Open analyst demo/i }),
    ).toBeInTheDocument();
  });

  it("validates sign-in fields, exposes password visibility, and does not imply connected authentication", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/login"]);

    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));
    expect(screen.getByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    await user.type(
      screen.getByLabelText("Email address"),
      "clinician@example.org",
    );
    await user.type(screen.getByLabelText("Password"), "demo-password");
    await user.click(screen.getByRole("button", { name: /Show password/i }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Production sign-in is unavailable/i,
    );
  });

  it("shows clinician navigation with one active item and switches analytics views in-page", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/login"]);

    await user.click(
      screen.getByRole("button", { name: /Open clinician demo/i }),
    );

    expect(
      await screen.findByRole("heading", { name: /Good morning, Dr\. Lee/i }),
    ).toBeInTheDocument();

    const desktopNav = screen.getAllByRole("navigation", {
      name: /clinician navigation/i,
    })[0]!;
    for (const label of [
      /^Dashboard$/i,
      /^Clinical sessions$/i,
      /^Reports & review$/i,
      /^Analytics$/i,
    ]) {
      expect(
        within(desktopNav).getByRole("link", { name: label }),
      ).toBeInTheDocument();
    }
    expect(
      within(desktopNav).getByRole("link", { name: /^Dashboard$/i }),
    ).toHaveAttribute("aria-current", "page");
    // The primary "New recording" action is always visible
    expect(
      screen.getAllByRole("link", { name: /New recording/i }).length,
    ).toBeGreaterThan(0);

    const analyticsLink = within(desktopNav).getByRole("link", {
      name: /^Analytics$/i,
    });
    await user.click(analyticsLink);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /^Healthcare analytics$/i,
      }),
    ).toBeInTheDocument();
    expect(analyticsLink).toHaveAttribute("aria-current", "page");

    await user.click(screen.getByRole("link", { name: /Monthly operations/i }));
    expect(
      await screen.findByRole("heading", {
        name: /Monthly documentation analytics/i,
      }),
    ).toBeInTheDocument();
    expect(analyticsLink).toHaveAttribute("aria-current", "page");
  });

  it("marks New recording (not Clinical sessions) active on the recording page", async () => {
    renderWithRouter(["/clinician/sessions/new"]);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /Record a clinical visit/i,
      }),
    ).toBeInTheDocument();
    const desktopNav = screen.getAllByRole("navigation", {
      name: /clinician navigation/i,
    })[0]!;
    expect(
      within(desktopNav).getByRole("link", { name: /^Clinical sessions$/i }),
    ).not.toHaveAttribute("aria-current");
    const cta = screen.getAllByRole("link", { name: /New recording/i })[0]!;
    expect(cta).toHaveAttribute("aria-current", "page");
  });

  it("enforces RoleGuard when a Clinician attempts to open an Admin-only route", async () => {
    renderWithRouter(["/admin"]);

    expect(
      await screen.findByRole("heading", { name: /Access restricted/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Return to role selection/i }),
    ).toBeInTheDocument();
  });

  it("opens the responsive mobile navigation drawer when the menu button is clicked", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/clinician/dashboard"]);

    const menuButton = await screen.findByRole("button", {
      name: /Open navigation menu/i,
    });
    await user.click(menuButton);

    const dialog = await screen.findByRole("dialog", {
      name: /CoSign Navigation/i,
    });
    expect(dialog).toBeInTheDocument();

    const sessionsLink = within(dialog).getByRole("link", {
      name: /Clinical sessions/i,
    });
    await user.click(sessionsLink);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Clinical sessions/i }),
      ).toBeInTheDocument();
    });
  });

  it("triggers the DemoSimulationBar reset button and displays reset confirmation status", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/clinician/dashboard"]);

    const resetBtn = await screen.findByRole("button", {
      name: /Reset demo state/i,
    });
    await user.click(resetBtn);

    expect(
      await screen.findByText(/Demo state restored to canonical seed/i),
    ).toBeInTheDocument();
  });

  it("navigates from Login to the Parkview-styled Patient Portal and displays released reports", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/login"]);

    await user.click(
      screen.getByRole("button", { name: /Open patient demo/i }),
    );

    expect(
      await screen.findByRole("heading", { name: /Welcome, Alex/i }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("heading", { name: /Quick links/i }),
    ).toBeInTheDocument();
  });

  it("preserves the active demo role across simulated page refreshes for each persona", async () => {
    const user = userEvent.setup();

    // 1. Switch to Patient on /login
    const firstRender = renderWithRouter(["/login"]);
    await user.click(
      screen.getByRole("button", { name: /Open patient demo/i }),
    );
    expect(
      await screen.findByRole("heading", { name: /Welcome, Alex/i }),
    ).toBeInTheDocument();

    // Simulate browser page refresh at /patient (unmount React tree, keep sessionStorage)
    firstRender.unmount();

    const refreshedPatientRender = renderWithRouter(["/patient"]);
    expect(
      await screen.findByRole("heading", { name: /Welcome, Alex/i }),
    ).toBeInTheDocument();
    refreshedPatientRender.unmount();

    // 2. Switch to Analyst and refresh at /analyst/analytics
    const loginForAnalyst = renderWithRouter(["/login"]);
    await user.click(
      screen.getByRole("button", { name: /Open analyst demo/i }),
    );
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /Healthcare analytics/i,
      }),
    ).toBeInTheDocument();
    loginForAnalyst.unmount();

    const refreshedAnalystRender = renderWithRouter([
      "/analyst/analytics?view=cohort",
    ]);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /Healthcare analytics/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Access restricted/i }),
    ).not.toBeInTheDocument();
    refreshedAnalystRender.unmount();

    // 3. Switch to Administrator and refresh at /admin
    const loginForAdmin = renderWithRouter(["/login"]);
    await user.click(
      screen.getByRole("button", { name: /Open administrator demo/i }),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: /^Administration$/i }),
    ).toBeInTheDocument();
    loginForAdmin.unmount();

    const refreshedAdminRender = renderWithRouter(["/admin?tab=overview"]);
    expect(
      await screen.findByRole("heading", { level: 1, name: /^Administration$/i }),
    ).toBeInTheDocument();
    refreshedAdminRender.unmount();

    // 4. Switch to Clinician and refresh at /clinician/dashboard
    const loginForClinician = renderWithRouter(["/login"]);
    await user.click(
      screen.getByRole("button", { name: /Open clinician demo/i }),
    );
    expect(
      await screen.findByRole("heading", { name: /Good morning, Dr\. Lee/i }),
    ).toBeInTheDocument();
    loginForClinician.unmount();

    const refreshedClinicianRender = renderWithRouter([
      "/clinician/dashboard",
    ]);
    expect(
      await screen.findByRole("heading", { name: /Good morning, Dr\. Lee/i }),
    ).toBeInTheDocument();
    refreshedClinicianRender.unmount();
  });

  it("shows account information and signs out persistently", async () => {
    const user = userEvent.setup();
    const firstRender = renderWithRouter(["/clinician/dashboard"]);

    expect(
      await screen.findByRole("heading", { name: /Good morning, Dr\. Lee/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: /Open account menu for Dr\. Jordan Lee/i,
      }),
    );
    const profileDialog = screen.getByRole("dialog", {
      name: /User profile and account information/i,
    });
    expect(
      within(profileDialog).getByText("jordan.lee@northfield-demo.org"),
    ).toBeInTheDocument();
    expect(
      within(profileDialog).getByText("Clinician", { selector: "dd" }),
    ).toBeInTheDocument();
    expect(
      within(profileDialog).getByText("Northfield Primary Care", {
        selector: "dd",
      }),
    ).toBeInTheDocument();

    await user.click(
      within(profileDialog).getByRole("button", { name: /Sign out/i }),
    );
    expect(
      await screen.findByRole("form", { name: /CoSign sign in/i }),
    ).toBeInTheDocument();
    firstRender.unmount();

    renderWithRouter(["/clinician/dashboard"]);
    expect(
      await screen.findByRole("form", { name: /CoSign sign in/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Good morning, Dr\. Lee/i }),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      role: "clinician",
      demoButton: /Open clinician demo/i,
      displayName: "Dr. Jordan Lee",
      email: "jordan.lee@northfield-demo.org",
      roleLabel: "Clinician",
    },
    {
      role: "patient",
      demoButton: /Open patient demo/i,
      displayName: "Alex Morgan",
      email: "alex.morgan@northfield-demo.org",
      roleLabel: "Patient",
    },
    {
      role: "administrator",
      demoButton: /Open administrator demo/i,
      displayName: "Taylor Brooks",
      email: "taylor.brooks@northfield-demo.org",
      roleLabel: "Administrator",
    },
    {
      role: "analyst",
      demoButton: /Open analyst demo/i,
      displayName: "Sam Rivera",
      email: "sam.rivera@northfield-demo.org",
      roleLabel: "Analyst",
    },
  ])("shows the $role demo identity in the account menu", async ({
    demoButton,
    displayName,
    email,
    roleLabel,
  }) => {
    const user = userEvent.setup();
    renderWithRouter(["/login"]);

    await user.click(screen.getByRole("button", { name: demoButton }));
    await user.click(
      await screen.findByRole("button", {
        name: `Open account menu for ${displayName}`,
      }),
    );

    const profileDialog = screen.getByRole("dialog", {
      name: /User profile and account information/i,
    });
    expect(within(profileDialog).getByText(email)).toBeInTheDocument();
    expect(
      within(profileDialog).getByText(roleLabel, { selector: "dd" }),
    ).toBeInTheDocument();
  });

  it("supports keyboard navigation in the account menu", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/clinician/dashboard"]);

    const trigger = await screen.findByRole("button", {
      name: /Open account menu for Dr\. Jordan Lee/i,
    });
    trigger.focus();
    await user.keyboard("{ArrowDown}");

    const workspaceLink = await screen.findByRole("link", {
      name: /Go to my workspace/i,
    });
    expect(workspaceLink).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("button", { name: /Sign out/i }),
    ).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("synchronizes identity, DemoStore, and route when resetting demo state from another role", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/login"]);

    // Switch to Admin role (/admin?tab=overview)
    await user.click(
      screen.getByRole("button", { name: /Open administrator demo/i }),
    );
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /^Administration$/i,
      }),
    ).toBeInTheDocument();

    // Click "Reset demo state" while in the Admin workspace
    const resetBtn = screen.getByRole("button", { name: /Reset demo state/i });
    await user.click(resetBtn);

    // Must restore canonical Clinician identity (Dr. Jordan Lee), navigate to /clinician/dashboard, and show status notice
    expect(
      await screen.findByRole("heading", { name: /Good morning, Dr\. Lee/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Demo state restored to canonical seed/i),
    ).toBeInTheDocument();
  });

  it("validates demoRole URL query parameters and ignores invalid role strings", async () => {
    // Valid demoRole=admin allows direct entry into /admin
    const validRender = renderWithRouter(["/admin?demoRole=admin"]);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /^Administration$/i,
      }),
    ).toBeInTheDocument();
    validRender.unmount();

    window.sessionStorage.clear();

    // Invalid demoRole=super_hacker is ignored and falls back to default clinician role (which RoleGuard blocks on /admin)
    renderWithRouter(["/admin?demoRole=super_hacker"]);
    expect(
      await screen.findByRole("heading", { name: /Access restricted/i }),
    ).toBeInTheDocument();
  });

  it("renders a graceful 404 NotFoundPage for unknown routes", async () => {
    renderWithRouter(["/non-existent-clinical-route"]);

    expect(
      await screen.findByRole("heading", {
        name: /We couldn’t find that clinical workspace route/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Go to Clinician Dashboard/i }),
    ).toBeInTheDocument();
  });
});
