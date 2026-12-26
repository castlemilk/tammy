import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { Label } from "../components/ui/label";
import { Card } from "../components/ui/card";
import { Checkbox } from "../components/ui/checkbox";
import { SegmentedControl } from "../components/gamma/segmented-control";
import { GstCalculator } from "../components/gst-calculator";

afterEach(cleanup);

describe("Tammy shadcn / Gamma / Tailwind contract", () => {
  it("renders owned shadcn-style controls with native semantics", () => {
    const { container } = render(<Card>
      <Label htmlFor="example-input">Amount in AUD</Label>
      <Input id="example-input" value="120.00" readOnly />
      <Label htmlFor="example-choice">Example period</Label>
      <Select id="example-choice" defaultValue="2026">
        <option value="2026">2026</option>
        <option value="2027">2027</option>
      </Select>
      <Label htmlFor="example-check"><Checkbox id="example-check" />Reviewed</Label>
      <Button onClick={() => {}}>Continue</Button>
    </Card>);
    expect(screen.getByLabelText("Amount in AUD").getAttribute("data-slot")).toBe("input");
    expect(screen.getByLabelText("Example period").getAttribute("data-slot")).toBe("select");
    expect(screen.getByRole("checkbox", { name: "Reviewed" }).getAttribute("data-slot")).toBe("checkbox");
    expect(screen.getByRole("button", { name: "Continue" }).getAttribute("type")).toBe("button");
    expect(container.querySelector('[data-slot="card"]')).toBeTruthy();
  });

  it("retains Gamma's controlled native radio semantics", () => {
    function Example() {
      const [value, setValue] = useState("1");
      return <SegmentedControl label="Quarter" options={[
        { value: "1", label: "Q1" },
        { value: "2", label: "Q2" },
      ]} value={value} onChange={setValue} block />;
    }
    render(<Example />);
    expect(screen.getByRole("radiogroup", { name: "Quarter" })).toBeTruthy();
    const q1 = screen.getByRole("radio", { name: "Q1" }) as HTMLInputElement;
    const q2 = screen.getByRole("radio", { name: "Q2" }) as HTMLInputElement;
    expect(q1.checked).toBe(true);
    fireEvent.click(q2);
    expect(q2.checked).toBe(true);
    expect(q1.checked).toBe(false);
  });

  it("connects GST invalid input to its error and recovers without losing mode", () => {
    const { container } = render(<GstCalculator />);
    fireEvent.click(screen.getByRole("radio", { name: "Extract GST" }));
    const amount = screen.getByLabelText("Amount including GST (AUD)");
    expect(amount.getAttribute("data-slot")).toBe("input");
    fireEvent.change(amount, { target: { value: "110.001" } });
    expect(amount.getAttribute("aria-invalid")).toBe("true");
    expect(amount.getAttribute("aria-describedby")).toContain(screen.getByRole("alert").id);
    expect(container.querySelector(".tools-result-total dd")?.textContent).toBe("–");
    fireEvent.change(amount, { target: { value: "110.00" } });
    expect(amount.getAttribute("aria-invalid")).toBe("false");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("$10.00")).toBeTruthy();
    expect((screen.getByRole("radio", { name: "Extract GST" }) as HTMLInputElement).checked).toBe(true);
  });
});
