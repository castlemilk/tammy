import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";

import type { SystemDiagnostics } from "../../shared/conveyor-contract";
import { App as ActualApp } from "../app";
import { createConveyorFixture, renderWithConveyor as render } from "../test/conveyor-fixtures";
import { AppShell } from "./app-shell";

const diagnostics: SystemDiagnostics = {
  apiVersion: "tammy.v1",
  coreVersion: "0.1.0",
  networkRequired: false,
  runtimeMode: "offline",
};

let fixture: ReturnType<typeof createConveyorFixture> | undefined;

function App() {
  if (!fixture) throw new Error("installConveyorFixture() must run before rendering App");
  return <ActualApp conveyor={fixture.conveyor} />;
}

function installConveyorFixture() {
  window.sessionStorage.setItem(
    "tammy.session.active",
    JSON.stringify({
      workspaceId: "01900f3c-7b2e-7cc4-98c4-dc0c0c073991",
      userId: "01900f3c-7b2e-7cc4-98c4-dc0c0c073992",
      sessionId: "01900f3c-7b2e-7cc4-98c4-dc0c0c073993",
      organisationId: "01900f3c-7b2e-7cc4-98c4-dc0c0c073994",
      organisationDisplayName: "Tammy Business",
      organisationCanonicalAbn: "51824753556",
      roles: [1],
    }),
  );
  fixture = createConveyorFixture();
  fixture.procedures.system.getSystemDiagnostics.mockResolvedValue(diagnostics);
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
  window.sessionStorage.clear();
  window.localStorage.clear();
});

it("keeps the Journals breadcrumb aligned with query-based journal navigation", () => {
  installConveyorFixture();
  render(
    <AppShell
      activePath="/accounting/journals?journal=018f0000-0000-7000-8000-000000000210"
      onNavigate={() => {}}
      organisationDisplayName="Synthetic Studio"
    >
      <p>Retained journal</p>
    </AppShell>,
  );
  expect(within(screen.getByRole("banner")).getByText("Journals", { exact: true })).toBeTruthy();
  expect(
    within(screen.getByRole("navigation", { name: "Primary" }))
      .getByRole("link", { name: "Journals" })
      .getAttribute("aria-current"),
  ).toBe("page");
});

it("renders the walkthrough app shell", async () => {
  installConveyorFixture();
  const user = userEvent.setup();

  render(<App />);

  expect(await screen.findByText("Local data")).toBeTruthy();
  expect(screen.getByText("tammy")).toBeTruthy();

  const navigation = screen.getByRole("navigation", { name: "Primary" });
  expect(
    within(navigation)
      .getAllByRole("link")
      .map((link) => link.textContent?.trim()),
  ).toEqual([
    "Overview",
    "Documents",
    "Invoices",
    "Banking",
    "Chart of accounts",
    "Journals",
    "Trial balance",
    "GST & BAS",
    "Audit trail",
    "Settings",
  ]);
  expect(within(navigation).queryByRole("link", { name: "General ledger" })).toBeNull();

  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1, name: "Overview" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "Needs review" })).toBeTruthy();
  const attention = within(screen.getByRole("region", { name: "Local attention" }));
  expect(attention.getByText("Documents", { exact: true })).toBeTruthy();
  expect(attention.getByText("Banking", { exact: true })).toBeTruthy();
  expect(attention.getByRole("heading", { level: 3, name: "GST & BAS" })).toBeTruthy();
  expect(screen.queryByText("Workspace setup comes next")).toBeNull();

  await user.click(within(navigation).getByRole("link", { name: "Settings" }));
  expect(within(navigation).getByRole("link", { name: "Organisation" })).toBeTruthy();
  expect(within(navigation).getByRole("link", { name: "SBR readiness" })).toBeTruthy();
  await user.click(within(navigation).getByRole("link", { name: "SBR readiness" }));
  expect(await screen.findByText("Workspace details unavailable")).toBeTruthy();
  expect(
    within(navigation).getByRole("link", { name: "SBR readiness" }).getAttribute("aria-current"),
  ).toBe("page");
  expect(
    within(navigation)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page"),
  ).toHaveLength(1);
  expect(within(navigation).getByRole("link", { name: "Settings" }).className).toContain(
    "tm-nav-active",
  );

  await user.click(within(navigation).getByRole("link", { name: "Journals" }));
  expect(screen.getByRole("heading", { level: 1, name: "Journals" })).toBeTruthy();
  expect(await screen.findByText("Journals unavailable")).toBeTruthy();
});

it("retries the local engine from Settings instead of leaving a dead action", async () => {
  installConveyorFixture();
  if (!fixture) throw new Error("fixture missing");
  fixture.procedures.system.getSystemDiagnostics.mockRejectedValueOnce(new Error("unavailable"));
  window.history.replaceState(null, "", "/settings");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("Local engine unavailable");
  const card = screen
    .getByRole("heading", { name: "Local workspace foundation" })
    .closest("section");
  if (!card) throw new Error("diagnostics section missing");
  await user.click(within(card).getByRole("button", { name: "Retry local engine" }));
  await waitFor(() =>
    expect(fixture?.procedures.system.getSystemDiagnostics).toHaveBeenCalledTimes(2),
  );
  expect(await within(card).findByText("Local engine ready")).toBeTruthy();
});

it("returns to Settings after reading the full privacy policy", async () => {
  installConveyorFixture();
  window.history.replaceState(null, "", "/settings");
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { name: "Settings", level: 1 });
  await user.click(screen.getByRole("button", { name: "Read full privacy policy" }));
  expect(
    await screen.findByRole("heading", { name: "Privacy and support", level: 1 }),
  ).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Back to Tammy" }));
  expect(await screen.findByRole("heading", { name: "Settings", level: 1 })).toBeTruthy();
});
