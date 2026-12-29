import { beforeAll, expect, it, vi } from "vitest";
import { convertColors, isColor, splitTokens } from "./colors";

beforeAll(() =>
  vi.stubGlobal("CSS", { supports: (_: string, value: string) => ["white", "red", "gray"].includes(value) }),
);

const mark = (color: string) => `<${color}>`;

it("knows what can be converted", () => {
  expect(["#fff", "red", "var(--x)", "rgb(0 0 0 / 50%)"].every(isColor)).toBe(true);
  expect(
    ["", "none", "transparent", "currentColor", "inherit", "oklab(from red var(--dkm-text, l a b))"].some(isColor),
  ).toBe(false);
});

it.each([
  [
    "linear-gradient(to right, #fff 10%, rgb(0 0 0 / 50%))",
    "linear-gradient(to right, <#fff> 10%, <rgb(0 0 0 / 50%)>)",
  ],
  [
    "linear-gradient(var(--angle), var(--from, #fff), transparent)",
    "linear-gradient(var(--angle), <var(--from, #fff)>, transparent)",
  ],
  ["1px solid gray", "1px solid <gray>"],
  ["0 1px 2px color-mix(in srgb, red 10%, #000)", "0 1px 2px <color-mix(in srgb, red 10%, #000)>"],
  ["url(red.png#fff), white", "url(red.png#fff), <white>"],
])("converts only the colors of %s", (value, expected) => {
  expect(convertColors(value, mark)).toBe(expected);
});

it("never converts twice", () => {
  const once = convertColors("1px solid #ccc", (color) => `oklab(from ${color} var(--dkm-line, l a b))`);
  expect(convertColors(once, mark)).toBe(once);
});

it("splits a shorthand without breaking its functions", () => {
  expect(splitTokens("1px solid rgb(0 0 0 / 10%)")).toEqual(["1px", "solid", "rgb(0 0 0 / 10%)"]);
});
