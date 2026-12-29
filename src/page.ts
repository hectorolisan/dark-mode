import { toIcon } from "./colors";
import { annotate, darkCopy, darkenRules, darkenStyle } from "./rules";
import { checkLogo, queueVisuals } from "./visuals";

type Root = Document | ShadowRoot;

const roots = new Set<Root>();
const ruleCounts = new WeakMap<CSSStyleSheet, number>();
const copied = new WeakSet<CSSStyleSheet>();
let pending = 0;
let queued = false;
let onReady = () => {};

export const isLoadingCopies = () => pending > 0;

async function waitFor(work: Promise<void>): Promise<void> {
  pending++;
  try {
    await work;
  } catch {
    // extension updated or page closed meanwhile: the stylesheet stays as it is
  }
  if (--pending === 0) onReady();
}

const parse = (css: string) => {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(annotate(css));
  return sheet.cssRules;
};

async function fetchCss(url: string): Promise<string | undefined> {
  try {
    // most CDNs allow it, and the browser still has the file
    const response = await fetch(url, {
      credentials: "omit",
      cache: "force-cache",
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return await response.text();
  } catch {
    // another origin: only the service worker can read it
  }
  const css: unknown = await chrome.runtime.sendMessage({ type: "css", url });
  return typeof css === "string" ? css : undefined;
}

const IMPORT = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g;

// undefined: the stylesheet could not be read
async function copyOf(url: string, depth = 0): Promise<string | undefined> {
  const css = await fetchCss(url);
  if (css === undefined) return undefined;
  const imports =
    depth < 3
      ? [...css.matchAll(IMPORT)].map(async ([, href, media]) => {
          const copy = (await copyOf(new URL(href!, url).href, depth + 1)) ?? "";
          return media?.trim() ? `@media ${media}{${copy}}` : copy;
        })
      : [];
  return [...(await Promise.all(imports)), darkCopy(parse(css), url)].join("");
}

async function copySheet(sheet: CSSStyleSheet, owner: Element, url: string): Promise<void> {
  let css = await copyOf(url);
  // a missing copy leaves light text on a light block: worth another try
  for (let retry = 0; css === undefined && retry < 2; retry++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    css = await copyOf(url);
  }
  if (!css || !owner.isConnected) return;
  const copy = document.createElement("style");
  copy.dataset.darkModeCopy = "";
  copy.media = sheet.media.mediaText;
  copy.textContent = css;
  if (owner.nextElementSibling?.matches("[data-dark-mode-copy]")) owner.nextElementSibling.remove();
  owner.after(copy);
}

async function recoverLost(sheet: CSSStyleSheet): Promise<void> {
  const css =
    sheet.ownerNode instanceof HTMLStyleElement ? sheet.ownerNode.textContent : await fetchCss(sheet.href ?? "");
  if (css) darkenRules(sheet.cssRules, parse(css));
}

function darkenSheet(sheet: CSSStyleSheet): void {
  let rules: CSSRuleList;
  try {
    rules = sheet.cssRules;
  } catch {
    if (copied.has(sheet) || !sheet.href || !(sheet.ownerNode instanceof Element)) return;
    copied.add(sheet);
    void waitFor(copySheet(sheet, sheet.ownerNode, sheet.href));
    return;
  }
  // shortcut: a rule replaced by another one at once is missed, compare the rules if a site needs it
  if (ruleCounts.get(sheet) === rules.length) return;
  const { loading, lost } = darkenRules(rules);
  if (loading) return;
  ruleCounts.set(sheet, rules.length);
  if (lost) void waitFor(recoverLost(sheet));
}

export function darkenSheets(): void {
  for (const root of roots) {
    if (root instanceof ShadowRoot && !root.host.isConnected) {
      roots.delete(root);
      continue;
    }
    for (const sheet of root.styleSheets) darkenSheet(sheet);
    for (const sheet of root.adoptedStyleSheets) darkenSheet(sheet);
  }
}

function queueSheets(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    darkenSheets();
  });
}

function shadowOf(element: Element): ShadowRoot | null {
  if (element.shadowRoot) return element.shadowRoot;
  return element instanceof HTMLElement && element.localName.includes("-")
    ? chrome.dom.openOrClosedShadowRoot(element)
    : null;
}

// content.css converts these attributes, except the ones with a variable
function darkenAttributes(element: SVGElement): void {
  for (const name of ["fill", "stroke"]) {
    const value = element.getAttribute(name);
    if (value?.startsWith("var(") && !element.style.getPropertyValue(name))
      element.style.setProperty(name, toIcon(value));
  }
}

function darkenElement(element: Element): void {
  if (element.hasAttribute("style")) darkenStyle((element as HTMLElement).style);
  if (element instanceof SVGElement) darkenAttributes(element);
  if (element instanceof HTMLImageElement && element.complete) void checkLogo(element);
  const shadow = shadowOf(element);
  if (shadow) watch(shadow);
}

function darkenTree(node: Element | Root): void {
  if (node instanceof Element) darkenElement(node);
  for (const element of node.querySelectorAll("*")) darkenElement(element);
}

const observer = new MutationObserver((records) => {
  const added = new Set<Node>();
  for (const { type, target, addedNodes } of records) {
    if (type === "attributes") darkenStyle((target as HTMLElement).style);
    else for (const node of addedNodes) added.add(node);
  }
  for (const node of added) if (node instanceof Element && !added.has(node.parentNode!)) darkenTree(node);
  queueSheets();
  if (added.size) queueVisuals();
});

function onLoad({ target }: Event): void {
  if (target instanceof HTMLImageElement) {
    void checkLogo(target);
    queueVisuals();
  } else queueSheets();
}

function watch(root: Root): void {
  if (roots.has(root)) return;
  roots.add(root);
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: ["style"] });
  root.addEventListener("load", onLoad, true);
  darkenTree(root);
  queueSheets();
}

export function darkenPage(ready: () => void): void {
  onReady = ready;
  // sent by shadow.js
  document.addEventListener(
    "dark-mode-shadow",
    ({ target }) => target instanceof Element && darkenElement(target),
    true,
  );
  watch(document);
  document.addEventListener("scrollend", queueVisuals, true);
  // stylesheets load without any mutation: check them before every paint
  const check = () => {
    darkenSheets();
    if (document.readyState !== "complete") requestAnimationFrame(check);
  };
  check();
  // declarative shadow roots appear after their host
  document.addEventListener("DOMContentLoaded", () => darkenTree(document));
}
