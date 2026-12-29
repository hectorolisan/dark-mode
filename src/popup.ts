import { loadSettings } from "./settings";

async function currentSite(): Promise<string | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ? new URL(tab.url) : undefined;
  return url && /^https?:$/.test(url.protocol) ? url.hostname : undefined;
}

export async function initPopup(): Promise<void> {
  const enabled = document.querySelector<HTMLInputElement>("[name=enabled]")!;
  const site = document.querySelector<HTMLInputElement>("[name=site]")!;
  const host = await currentSite();
  const settings = await loadSettings();
  const show = () => {
    enabled.checked = settings.enabled;
    site.checked = !!host && settings.enabled && !settings.disabledSites.includes(host);
    site.disabled = !host || !settings.enabled;
  };

  document.querySelector("#host")!.textContent = host ?? "Página no compatible";
  show();

  enabled.addEventListener("change", () => {
    settings.enabled = enabled.checked;
    show();
    void chrome.storage.sync.set({ enabled: settings.enabled });
  });
  site.addEventListener("change", () => {
    const others = settings.disabledSites.filter((name) => name !== host);
    settings.disabledSites = site.checked ? others : [...others, host!];
    void chrome.storage.sync.set({ disabledSites: settings.disabledSites });
  });
}
