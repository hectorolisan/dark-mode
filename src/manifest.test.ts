import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"));

it("asks only for the permissions it needs", () => {
  expect(manifest.permissions).toEqual(["storage"]);
  expect(manifest.host_permissions).toEqual(["http://*/*", "https://*/*"]);
});

it("points to files that exist", () => {
  const icons = Object.values<string>(manifest.icons);
  for (const file of [...icons, "content.css", "shadow.js"]) expect(existsSync(`public/${file}`)).toBe(true);
});

it("fits the limits of the store", () => {
  expect(manifest.description.length).toBeLessThanOrEqual(132);
});
