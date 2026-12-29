// what colors alone cannot solve: dark logos, icons with their own background and text on top of light photos
import { read, withOriginalColors } from "./detect";

const SIZE = 32;
const LOGO = { width: 600, height: 160 };

const samples = new Map<string, Promise<ImageData | null>>();
const checkedIcons = new WeakSet<SVGSVGElement>();

async function draw(url: string): Promise<ImageData> {
  const image = new Image();
  image.src = url;
  await image.decode();
  // always a new one: a single image of another origin locks a canvas forever
  const canvas = new OffscreenCanvas(SIZE, SIZE).getContext("2d", { willReadFrequently: true })!;
  canvas.drawImage(image, 0, 0, SIZE, SIZE);
  return canvas.getImageData(0, 0, SIZE, SIZE);
}

// the image reduced to 32x32, or null if it cannot be read
function sample(url: string): Promise<ImageData | null> {
  let found = samples.get(url);
  if (!found) {
    // the pixels of another origin are hidden: the service worker downloads the image again
    found = draw(url)
      .catch(async () => {
        const copy: unknown = await chrome.runtime.sendMessage({ type: "image", url });
        return typeof copy === "string" ? draw(copy) : null;
      })
      .catch(() => null);
    samples.set(url, found);
  }
  return found;
}

export interface Tone {
  luminance: number;
  // from 0 to 1: how much of the area is painted, and how much of the paint is dark or white
  cover: number;
  dark: number;
  light: number;
}

export function toneOf({ data, width }: ImageData, x0 = 0, y0 = 0, x1 = 1, y1 = 1): Tone {
  let sum = 0;
  let painted = 0;
  let total = 0;
  let dark = 0;
  let light = 0;
  for (let y = Math.floor(y0 * width); y < Math.ceil(y1 * width); y++)
    for (let x = Math.floor(x0 * width); x < Math.ceil(x1 * width); x++) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3]! / 255;
      const luminance = (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!) / 255;
      sum += alpha * luminance;
      painted += alpha;
      total++;
      if (luminance < 0.25) dark += alpha;
      const isGray =
        Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < 60;
      if (luminance > 0.75 && isGray) light += alpha;
    }
  const share = (value: number) => (painted ? value / painted : 0);
  return { luminance: share(sum), cover: total ? painted / total : 0, dark: share(dark), light: share(light) };
}

// dark shapes on a transparent background, with no light parts to stand out from
export const isDarkLogo = ({ cover, dark, light }: Tone) => cover > 0.01 && cover < 0.8 && dark > 0.25 && light < 0.1;

export async function checkLogo(image: HTMLImageElement): Promise<void> {
  const url = image.currentSrc;
  if (/\.jpe?g\b/i.test(url)) return;
  const { width, height } = image.getBoundingClientRect();
  if (width < 8 || height < 8 || width > LOGO.width || height > LOGO.height) return;
  const pixels = await sample(url);
  if (!pixels || image.currentSrc !== url) return;
  image.toggleAttribute("data-dark-mode-logo", isDarkLogo(toneOf(pixels)));
}

// an icon with light and dark parts brings its own contrast: it keeps its colors
function checkIcons(): void {
  const icons = [...document.querySelectorAll("svg")].filter(
    (icon) => !checkedIcons.has(icon) && icon.checkVisibility(),
  );
  for (const icon of icons) {
    checkedIcons.add(icon);
    icon.setAttribute("data-dark-mode-original", "");
  }
  const single = icons.filter((icon) => {
    let light = false;
    let dark = false;
    for (const shape of icon.querySelectorAll("path, circle, rect, ellipse, polygon")) {
      const { fill } = getComputedStyle(shape);
      if (fill === "none" || fill.startsWith("url")) continue;
      const { luminance, alpha } = read(fill);
      if (alpha < 0.5) continue;
      if (luminance > 0.7) light = true;
      else if (luminance < 0.35) dark = true;
    }
    return !(light && dark);
  });
  for (const icon of single) icon.removeAttribute("data-dark-mode-original");
  checkBadges(single);
}

const luminanceOf = (shape: Element) => read(getComputedStyle(shape).fill).luminance;

// a white icon with its drawing in the color of the text: the text is light now, the drawing must stay dark
function checkBadges(icons: SVGSVGElement[]): void {
  const badges = icons.filter((icon) => {
    const shapes = [...icon.querySelectorAll('[fill]:not([fill="none"], [fill="currentColor" i], [fill^="url"])')];
    return icon.querySelector('[fill="currentColor" i]') && shapes.some((shape) => luminanceOf(shape) > 0.9);
  });
  if (!badges.length) return;
  const dark = withOriginalColors(() =>
    badges.filter((icon) => luminanceOf(icon.querySelector('[fill="currentColor" i]')!) < 0.35),
  );
  for (const icon of dark) icon.setAttribute("data-dark-mode-on-photo", "");
}

const isOnScreen = ({ width, height, top, bottom }: DOMRect) =>
  width > 1 && height > 1 && bottom >= 0 && top <= innerHeight;

const urlOf = (backgroundImage: string) => /url\("(.+?)"\)/.exec(backgroundImage)?.[1];

// dark icons and logos painted as a CSS background
function checkBackgrounds(): void {
  const selector = 'a, button, i, span, img, [class*="logo" i], [class*="icon" i]';
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const rect = element.getBoundingClientRect();
    if (!isOnScreen(rect) || rect.width > LOGO.width || rect.height > LOGO.height) continue;
    const { backgroundImage, backgroundColor, textIndent } = getComputedStyle(element);
    const url = urlOf(backgroundImage);
    const hasText = !!element.textContent?.trim() && Math.abs(parseFloat(textIndent)) < 100;
    if (!url || hasText || element.childElementCount || read(backgroundColor).alpha > 0.1) {
      element.removeAttribute("data-dark-mode-icon");
      continue;
    }
    void sample(url).then((pixels) =>
      element.toggleAttribute("data-dark-mode-icon", !!pixels && isDarkLogo(toneOf(pixels))),
    );
  }
}

interface Background {
  url: string;
  box: DOMRect;
}

// the image right behind the center of a text, if there is one
function imageBehind(element: Element, { left, top, width, height }: DOMRect): Background | undefined {
  const stack = document.elementsFromPoint(left + width / 2, top + height / 2);
  const start = stack.indexOf(element);
  // the stack leaves out what the mouse ignores
  if (start < 0 && getComputedStyle(element).pointerEvents !== "none") return undefined;
  for (const behind of stack.slice(Math.max(start, 0))) {
    if (behind.hasAttribute("data-dark-mode-negative")) return undefined;
    if (!behind.checkVisibility({ opacityProperty: true })) continue;
    const box = behind.getBoundingClientRect();
    if (behind instanceof HTMLImageElement) return behind.complete ? { url: behind.currentSrc, box } : undefined;
    if (behind.matches("video, canvas, iframe")) return undefined;
    const { backgroundColor, backgroundImage } = getComputedStyle(behind);
    const url = urlOf(backgroundImage);
    if (url && box.width >= width && box.height >= height) return { url, box };
    if (backgroundImage !== "none" || read(backgroundColor).alpha > 0.5) return undefined;
  }
  return undefined;
}

const part = (value: number, start: number, size: number) => Math.min(1, Math.max(0, (value - start) / size));

async function checkText(element: HTMLElement, rect: DOMRect): Promise<void> {
  const behind = imageBehind(element, rect);
  let light = false;
  if (behind) {
    const pixels = await sample(behind.url);
    if (pixels) {
      const { box } = behind;
      const { luminance, cover } = toneOf(
        pixels,
        part(rect.left, box.left, box.width),
        part(rect.top, box.top, box.height),
        part(rect.right, box.left, box.width),
        part(rect.bottom, box.top, box.height),
      );
      light = cover > 0.9 && luminance > 0.6;
    }
  }
  if (light !== element.hasAttribute("data-dark-mode-on-photo"))
    element.toggleAttribute("data-dark-mode-on-photo", light);
}

function checkTexts(): void {
  const seen = new Set<HTMLElement>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const element = walker.currentNode.parentElement;
    if (!element || seen.has(element) || !walker.currentNode.nodeValue?.trim()) continue;
    seen.add(element);
    const rect = element.getBoundingClientRect();
    if (!isOnScreen(rect)) continue;
    void checkText(element, rect);
  }
}

// a nearly white image behind the whole page
async function checkPageBackground(): Promise<void> {
  for (const element of document.elementsFromPoint(5, innerHeight / 2)) {
    const { width, height } = element.getBoundingClientRect();
    if (width < innerWidth * 0.9 || height < innerHeight * 1.2) continue;
    const url = urlOf(getComputedStyle(element).backgroundImage);
    if (!url) continue;
    const pixels = await sample(url);
    const tone = pixels && toneOf(pixels);
    element.toggleAttribute("data-dark-mode-negative", !!tone && tone.cover > 0.9 && tone.luminance > 0.85);
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;

function checkVisuals(): void {
  if (document.documentElement.dataset.darkMode !== "on" || !document.body) return;
  void checkPageBackground();
  checkIcons();
  checkBackgrounds();
  checkTexts();
}

export function queueVisuals(): void {
  clearTimeout(timer);
  timer = setTimeout(() => requestIdleCallback(checkVisuals, { timeout: 1000 }), 200);
}
