const STEPS = [0.1, 0.3, 0.5, 0.7, 0.9];

const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;

export function read(color: string): { luminance: number; alpha: number } {
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = color;
  canvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data as unknown as [number, number, number, number];
  return { luminance: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, alpha: a / 255 };
}

const parentOf = (element: Element) =>
  element.parentElement ??
  (element.getRootNode() instanceof ShadowRoot ? (element.getRootNode() as ShadowRoot).host : null);

// undefined: an image or a gradient, it says nothing about the theme
function isDarkAt(x: number, y: number): boolean | undefined {
  let element = document.elementFromPoint(x, y);
  if (element?.matches("img, picture, video, canvas, iframe, svg, svg *")) return undefined;
  for (; element; element = parentOf(element)) {
    const { backgroundColor, backgroundImage, opacity } = getComputedStyle(element);
    if (backgroundImage !== "none") return undefined;
    const { luminance, alpha } = read(backgroundColor);
    // not the translucent layer behind a cookie notice
    if (alpha * Number(opacity) > 0.95) return luminance < 0.25;
  }
  const scheme = getComputedStyle(document.documentElement).colorScheme;
  return scheme.includes("dark") && (!scheme.includes("light") || matchMedia("(prefers-color-scheme: dark)").matches);
}

// must run with the original colors
export function isDarkPage(): boolean {
  let dark = 0;
  let light = 0;
  for (const x of STEPS)
    for (const y of STEPS) {
      const found = isDarkAt(innerWidth * x, innerHeight * y);
      if (found) dark++;
      else if (found === false) light++;
    }
  return dark > light;
}

// changes only when the page switches its own theme
export const themeSignature = () =>
  [document.documentElement, document.body]
    .flatMap((element) => [...(element?.attributes ?? [])])
    .filter(({ name }) => !name.startsWith("data-dark-mode"))
    .flatMap(({ name, value }) => value.split(/[\s;]+/).map((token) => `${name}=${token}`))
    .filter((token) => /dark|light|night|theme|mode|scheme/i.test(token))
    .join(" ");

// runs something with the colors of the page, with the transitions off so nobody sees it
export function withOriginalColors<T>(run: () => T): T {
  const root = document.documentElement;
  const mode = root.dataset.darkMode;
  root.dataset.darkModeStill = "";
  root.dataset.darkMode = "off";
  const result = run();
  root.dataset.darkMode = mode;
  // applies the colors before the transitions are back
  void getComputedStyle(document.body ?? root).backgroundColor;
  delete root.dataset.darkModeStill;
  return result;
}
