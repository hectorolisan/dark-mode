export interface Settings {
  enabled: boolean;
  disabledSites: string[];
}

export const defaults: Settings = { enabled: true, disabledSites: [] };

export const loadSettings = () => chrome.storage.sync.get<Settings>({ ...defaults });

export const isActive = ({ enabled, disabledSites }: Settings, site: string) =>
  enabled && !disabledSites.includes(site);
