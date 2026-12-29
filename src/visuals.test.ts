import { expect, it, vi } from "vitest";
import { isDarkLogo, toneOf } from "./visuals";

// the real one needs a canvas
vi.mock("./detect", () => ({ read: vi.fn(), withOriginalColors: vi.fn() }));

const CLEAR = [0, 0, 0, 0];
const BLACK = [0, 0, 0, 255];
const WHITE = [255, 255, 255, 255];
const YELLOW = [255, 204, 0, 255];

// 2x2 pixels
const image = (...pixels: number[][]) =>
  ({ data: new Uint8ClampedArray(pixels.flat()), width: 2, height: 2 }) as unknown as ImageData;

it("measures the tone of a part of the image", () => {
  const pixels = image(BLACK, WHITE, BLACK, WHITE);
  expect(toneOf(pixels)).toEqual({ luminance: expect.closeTo(0.5), cover: 1, dark: 0.5, light: 0.5 });
  expect(toneOf(pixels, 0.5)).toMatchObject({ luminance: expect.closeTo(1), dark: 0 });
});

it.each([
  ["black on transparent", image(BLACK, CLEAR, CLEAR, BLACK), true],
  ["black and white on transparent", image(BLACK, WHITE, CLEAR, CLEAR), false],
  ["bright color on transparent", image(YELLOW, CLEAR, CLEAR, YELLOW), false],
  ["opaque photo", image(BLACK, BLACK, BLACK, BLACK), false],
  ["empty image", image(CLEAR, CLEAR, CLEAR, CLEAR), false],
])("decides if a logo would vanish: %s", (_, pixels, expected) => {
  expect(isDarkLogo(toneOf(pixels))).toBe(expected);
});
