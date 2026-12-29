import { expect, it } from "vitest";
import { defaults, isActive } from "./settings";

it("is on by default and can be off everywhere or on one site", () => {
  expect(isActive(defaults, "a.com")).toBe(true);
  expect(isActive({ enabled: false, disabledSites: [] }, "a.com")).toBe(false);
  expect(isActive({ enabled: true, disabledSites: ["a.com"] }, "a.com")).toBe(false);
  expect(isActive({ enabled: true, disabledSites: ["a.com"] }, "b.com")).toBe(true);
});
