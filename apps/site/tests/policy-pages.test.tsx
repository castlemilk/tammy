import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PrivacyPage from "../app/privacy/page";
import SupportPage from "../app/support/page";
import { brokenLinks, textOf } from "./support/site";

afterEach(cleanup);

describe("privacy and support", () => {
  it("states the privacy boundaries of the app, the site and its providers", () => {
    const { container } = render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Privacy policy contents" })).toBeTruthy();
    for (const statement of [
      /does not automatically send your workspace records/i,
      /Relationship Authorisation Manager, or RAM/,
      /synthetic, network-disabled simulator/,
      /hosting provider may process technical request information/i,
      /Google processes it as the email service provider/i,
      /Office of the Australian Information Commissioner/,
    ]) expect(textOf(container)).toMatch(statement);
    expect(screen.getByRole("link", { name: "ABN Lookup page" }).getAttribute("href")).toBe("https://abr.business.gov.au/");
    expect(brokenLinks(container)).toEqual([]);
  });

  it("gives a support address, the version and exactly what deletion leaves behind", () => {
    const { container } = render(<SupportPage />);
    expect(screen.getByRole("link", { name: /ben\.ebsworth@gmail\.com/i }).getAttribute("href")).toBe("mailto:ben.ebsworth@gmail.com");
    for (const statement of [
      /com\.tammy\.workspace/,
      /version 0\.1\.0/i,
      /app deletion alone does not remove/i,
      /privacy, access, or correction request/i,
      /synthetic, network-disabled simulator/,
    ]) expect(textOf(container)).toMatch(statement);
    expect(textOf(container)).not.toMatch(/simulator-v2/);
    expect(brokenLinks(container)).toEqual([]);
  });
});
