import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CashFlowForecast } from "../components/cash-flow-forecast";

afterEach(cleanup);
const sample = () => screen.getByRole("button", { name: "Use sample figures" });
const confirmation = () => screen.queryByRole("group", { name: "Replace your forecast with sample figures?" });
const opening = () => screen.getByLabelText("Available opening cash (AUD)") as HTMLInputElement;
function enterMovement() {
  fireEvent.click(screen.getByRole("button", { name: "Add first movement" }));
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Customer balance" } });
  fireEvent.change(screen.getByLabelText("Amount (AUD)"), { target: { value: "250.19" } });
}

describe("Movement fields on a narrow screen", () => {
  it("stacks them below 640px so the whole date and direction fit, then pairs them", () => {
    render(<CashFlowForecast />);
    enterMovement();
    const field = (name: string) => screen.getByLabelText(name).closest("label");
    expect(field("Direction")?.parentElement?.className).toMatch(/(^| )grid-cols-1 .*sm:grid-cols-2( |$)/);
    for (const name of ["Description", "Amount (AUD)"]) expect(field(name)?.className).toMatch(/(^| )sm:col-span-2( |$)/);
    for (const name of ["Description", "Expected date", "Direction", "Amount (AUD)"])
      expect(field(name)?.className).not.toMatch(/(^| )col-span-2( |$)/);
  });
});

describe("Keeping a forecast when exploring sample figures", () => {
  it("protects an edited opening balance even with no movements and lets Escape keep it", () => {
    render(<CashFlowForecast />);
    expect(screen.getByText(/No receipts or payments yet/i)).toBeTruthy();
    fireEvent.change(opening(), { target: { value: "9750.37" } });
    fireEvent.click(sample());
    expect(confirmation()).toBeTruthy();
    expect(opening().value).toBe("9750.37");
    const keep = screen.getByRole("button", { name: "Keep my forecast" });
    expect(document.activeElement).toBe(keep);
    fireEvent.keyDown(keep, { key: "Escape" });
    expect(confirmation()).toBeNull();
    expect(opening().value).toBe("9750.37");
    expect(document.activeElement).toBe(sample());
    expect(screen.queryByLabelText("Description")).toBeNull();
  });

  it("keeps entered movements unchanged when replacement is declined", () => {
    render(<CashFlowForecast />);
    enterMovement();
    fireEvent.click(sample());
    expect(screen.getByText(/1 entered movement/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep my forecast" }));
    expect(confirmation()).toBeNull();
    expect(screen.getByDisplayValue("Customer balance")).toBeTruthy();
    expect(screen.getByDisplayValue("250.19")).toBeTruthy();
    expect(document.activeElement).toBe(sample());
  });

  it("replaces figures only after confirmation and preserves the chosen start date", () => {
    const { container } = render(<CashFlowForecast />);
    fireEvent.change(screen.getByLabelText("First week begins"), { target: { value: "2026-11-07" } });
    fireEvent.change(opening(), { target: { value: "9750.37" } });
    enterMovement();
    fireEvent.click(sample());
    expect(screen.getByDisplayValue("Customer balance")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Replace with sample" }));
    expect(confirmation()).toBeNull();
    expect(opening().value).toBe("12000.00");
    expect((screen.getByLabelText("First week begins") as HTMLInputElement).value).toBe("2026-11-07");
    expect(screen.getAllByLabelText("Description")).toHaveLength(4);
    expect(screen.queryByDisplayValue("Customer balance")).toBeNull();
    expect(screen.getByDisplayValue("Customer payment")).toBeTruthy();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(screen.getByText(/Illustrative scenario loaded/)).toBeTruthy();
    expect(document.activeElement).toBe(sample());
  });

  it("dismisses a pending replacement when a movement is edited", () => {
    render(<CashFlowForecast />);
    enterMovement();
    fireEvent.click(sample());
    fireEvent.change(screen.getByLabelText("Amount (AUD)"), { target: { value: "500.39" } });
    expect(confirmation()).toBeNull();
    expect(screen.getByDisplayValue("500.39")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Replace with sample" })).toBeNull();
    fireEvent.click(sample());
    expect(confirmation()).toBeTruthy();
    expect(screen.getByDisplayValue("500.39")).toBeTruthy();
  });

  it("cannot load a sample without a valid forecast date", () => {
    render(<CashFlowForecast />);
    fireEvent.change(screen.getByLabelText("First week begins"), { target: { value: "" } });
    expect((sample() as HTMLButtonElement).disabled).toBe(true);
    expect(confirmation()).toBeNull();
  });
});

describe("Reading large forecast amounts", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps the whole amount and only offers a line break after a comma", () => {
    render(<CashFlowForecast />);
    enterMovement();
    fireEvent.change(screen.getByLabelText("Amount (AUD)"), { target: { value: "9999999.99" } });
    const amount = screen.getByText("Week 12 cash").nextElementSibling;
    expect(amount?.textContent).toBe("$10,011,999.99");
    expect(amount?.innerHTML).toBe("$10,<wbr>011,<wbr>999.99");
  });

  it("says the weekly table scrolls only when columns are out of view", () => {
    const width = vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(640);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(300);
    render(<CashFlowForecast />);
    enterMovement();
    const region = screen.getByRole("region", { name: "Weekly forecast" });
    const cue = screen.getByText("Scroll sideways to see every cash column.");
    expect(region.getAttribute("aria-describedby")).toBe(cue.id);
    expect(cue.hidden).toBe(false);
    expect(region.tabIndex).toBe(0);
    width.mockReturnValue(300);
    fireEvent(window, new Event("resize"));
    expect(cue.hidden).toBe(true);
    expect(region.hasAttribute("aria-describedby")).toBe(false);
  });
});
