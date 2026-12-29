// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { initPopup } from "./popup";
import { defaults } from "./settings";

const input = (name: string) => document.querySelector<HTMLInputElement>(`[name=${name}]`)!;

async function open(url: string, settings = {}) {
  const set = vi.fn();
  vi.stubGlobal("chrome", {
    tabs: { query: async () => [{ url }] },
    storage: { sync: { get: async () => ({ ...defaults, ...settings }), set } },
  });
  document.body.innerHTML = readFileSync("index.html", "utf8");
  await initPopup();
  return { set, enabled: input("enabled"), site: input("site"), host: document.querySelector("#host")!.textContent };
}

it("turns the current site off and on again", async () => {
  const { set, site, host } = await open("https://a.com/page", { disabledSites: ["b.com"] });
  expect(host).toBe("a.com");
  expect(site.checked).toBe(true);
  site.click();
  expect(set).toHaveBeenLastCalledWith({ disabledSites: ["b.com", "a.com"] });
  site.click();
  expect(set).toHaveBeenLastCalledWith({ disabledSites: ["b.com"] });
});

it("locks the site while everything is off", async () => {
  const { set, enabled, site } = await open("https://a.com/");
  enabled.click();
  expect(set).toHaveBeenCalledWith({ enabled: false });
  expect([site.checked, site.disabled]).toEqual([false, true]);
});

it("explains the pages it cannot change", async () => {
  const { site, host } = await open("chrome://extensions/");
  expect(host).toBe("Página no compatible");
  expect(site.disabled).toBe(true);
});
