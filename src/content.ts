import { isDarkPage, themeSignature, withOriginalColors } from "./detect";
import { darkenPage, isLoadingCopies } from "./page";
import { queueVisuals } from "./visuals";
import { isActive, loadSettings } from "./settings";

// waiting: some stylesheet is slow, so the page keeps its own colors meanwhile
type Mode = "off" | "loading" | "waiting" | "on";

const root = document.documentElement;
// frames follow the site of the tab
const site = new URL(location.ancestorOrigins[location.ancestorOrigins.length - 1] ?? location.href).hostname;

let mode: Mode = "loading";
let started = false;
let active = true;
let signature = "";

function setMode(next: Mode): void {
  mode = next;
  if (root.dataset.darkMode !== next) root.dataset.darkMode = next;
}

const isPending = () => mode === "loading" || mode === "waiting";

function detect(): void {
  if (!active || isPending()) return;
  signature = themeSignature();
  setMode(withOriginalColors(isDarkPage) ? "off" : "on");
  queueVisuals();
}

function show(): void {
  if (!active || !isPending() || isLoadingCopies() || !document.body) return;
  setMode("on");
  if (document.readyState !== "loading") detect();
}

function start(): void {
  started = true;
  darkenPage(show);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      show();
      detect();
    });
  }
  // apps paint their page after loading
  const afterLoad = () => {
    detect();
    setTimeout(detect, 1500);
  };
  if (document.readyState === "complete") afterLoad();
  else addEventListener("load", afterLoad, { once: true });
  setTimeout(() => mode === "loading" && setMode("waiting"), 1000);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const onTheme = () => {
    // some frameworks rewrite the attributes of <html>
    if (root.dataset.darkMode !== mode) setMode(mode);
    if (!document.body || themeSignature() === signature) return;
    clearTimeout(timer);
    timer = setTimeout(detect, 50);
  };
  const observer = new MutationObserver(onTheme);
  observer.observe(root, { attributes: true });
  const watchBody = () => observer.observe(document.body, { attributes: true });
  if (document.body) watchBody();
  else document.addEventListener("DOMContentLoaded", watchBody);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", detect);
}

async function update(): Promise<void> {
  active = isActive(await loadSettings(), site);
  if (!active) return setMode("off");
  if (!started) start();
  show();
  if (mode === "off") {
    setMode("on");
    detect();
  }
}

if (root instanceof HTMLElement) {
  setMode("loading");
  chrome.storage.onChanged.addListener(update);
  void update();
}
