import {
  convertColors,
  isColor,
  LINE,
  splitTokens,
  TEXT,
  toBackground,
  toIcon,
  toLine,
  toShadow,
  toText,
} from "./colors";

type Declaration = [name: string, value: string];

const TEXT_COLORS = new Set(["color", "-webkit-text-fill-color", "caret-color"]);
const LINE_COLOR = /^(?:border-.+|outline|column-rule|text-decoration)-color$/;
const SHADOW = /^(?:inset\s+|var\(--tw-ring-inset\)\s*)?-?[\d.]+(?:px|r?em)?\s+-?[\d.]+(?:px|r?em)?\s+\S/;
const TAILWIND_STOP = /^--tw-gradient-(?:from|via|to)$/;
const RAW = "--dkm-raw-";
const isVariable = (token: string) => /^var\(/i.test(token);
const NOT_LINE_COLOR = /^var\(--[\w-]*(?:width|style|size|offset|weight|thickness)(?![\w-])/i;

// the color of a shorthand: the literal one or, if there is none, the most likely variable
function colorOf(value: string): string | undefined {
  const tokens = splitTokens(value);
  return (
    tokens.find((token) => !isVariable(token) && CSS.supports("color", token)) ??
    tokens.findLast((token) => isVariable(token) && !NOT_LINE_COLOR.test(token))
  );
}

// Chrome forgets a shorthand with a variable once a later longhand overrides a part of it.
// The copy parsed from this text keeps each one in a variable.
export const annotate = (css: string) =>
  css.replace(
    /(?<=[;{\s/])(background|border(?:-(?:top|right|bottom|left|inline|block)(?:-start|-end)?)?(?:-color)?|outline)\s*:\s*([^;{}"']*var\([^;{}"']*)/g,
    (_, name: string, value: string) => `${RAW}${name}:${value};${name}:${value}`,
  );

type Source = CSSStyleDeclaration | undefined;

const shorthandOf = (style: CSSStyleDeclaration, name: string, source: Source) =>
  style.getPropertyValue(name) || (source?.getPropertyValue(RAW + name) ?? "").replace(/!\s*important/i, "").trim();

// a shorthand with a variable has empty longhands: the color must be found in its text
function splitBackground(value: string): Declaration[] {
  const tokens = splitTokens(value);
  const found: Declaration[] = [];
  const color = colorOf(value);
  if (color && isColor(color)) found.push(["background-color", toBackground(color)]);
  const gradients = tokens.filter((token) => token.includes("gradient("));
  if (gradients.length && !value.includes("url("))
    found.push(["background-image", gradients.map((token) => convertColors(token, toBackground)).join(", ")]);
  return found;
}

const parentOf = (name: string) => name.slice(0, Math.max(0, name.lastIndexOf("-")));

// border-inline-start-color: also in border-inline-start, border-inline-color, border-inline, border-color and border
function lineOf(style: CSSStyleDeclaration, name: string, source: Source): string | undefined {
  for (let base = name.replace(/-color$/, ""); base; base = parentOf(base)) {
    const color = colorOf(shorthandOf(style, `${base}-color`, source));
    if (color) return color;
    const shorthand = shorthandOf(style, base, source);
    // a lonely variable is the whole border, not its color
    if (shorthand) return isVariable(shorthand) && splitTokens(shorthand).length === 1 ? undefined : colorOf(shorthand);
  }
  return undefined;
}

// "border: var(--border, 1px solid gray)": only the fallback can be converted
function fallbackOf(style: CSSStyleDeclaration, name: string, source: Source): Declaration[] {
  for (let base = name.replace(/-color$/, ""); base; base = parentOf(base)) {
    const [, variable, fallback] = /^var\(\s*(--[\w-]+)\s*,(.+)\)$/s.exec(shorthandOf(style, base, source)) ?? [];
    if (fallback) return [[base, `var(${variable},${convertColors(fallback, toLine)})`]];
  }
  return [];
}

const isThin = (value: string) => /^(?:[0-4](?:\.\d+)?px|0?\.[0-3]\d*r?em)$/.test(value) && parseFloat(value) > 0;

// the declarations a block needs to become dark
export function darkDeclarations(style: CSSStyleDeclaration, source: Source = style): Declaration[] {
  const found: Declaration[] = [];
  for (let i = 0; i < style.length; i++) {
    const name = style.item(i);
    const value = style.getPropertyValue(name);
    if (name === "background-color") {
      if (isColor(value)) found.push([name, toBackground(value)]);
      else if (!value) found.push(...splitBackground(shorthandOf(style, "background", source)));
    } else if (name === "background-image") {
      if (value.includes("gradient(")) found.push([name, convertColors(value, toBackground)]);
    } else if (TEXT_COLORS.has(name)) {
      if (isColor(value)) found.push([name, toText(value)]);
    } else if (name === "fill" || name === "stroke") {
      if (isColor(value) && !value.startsWith("url(") && !value.startsWith("context-"))
        found.push([name, toIcon(value)]);
    } else if (LINE_COLOR.test(name)) {
      const color = value || lineOf(style, name, source);
      if (color && isColor(color)) found.push([name, toLine(color)]);
      else if (!color) found.push(...fallbackOf(style, name, source));
    } else if (name === "all") {
      // "all: initial" is only visible through its longhands
      if (style.getPropertyValue("color") === "initial") found.push(["color-scheme", "var(--dkm-scheme, normal)"]);
    } else if (name === "color-scheme") {
      if (isColor(value) && !value.startsWith("dark")) found.push([name, `var(--dkm-scheme, ${value})`]);
    } else if (name === "mix-blend-mode") {
      // on a dark page these leave everything black
      if (/^(?:multiply|darken|color-burn)$/.test(value)) found.push([name, `var(--dkm-blend, ${value})`]);
    } else if (name === "box-shadow") {
      found.push([name, convertColors(value, toShadow)]);
    } else if (name.startsWith("--")) {
      if (value.includes("gradient(") || TAILWIND_STOP.test(name))
        found.push([name, convertColors(value, toBackground)]);
      else if (/(?<![\w-])(?:solid|dashed|dotted)(?![\w-])/.test(value))
        found.push([name, convertColors(value, toLine)]);
      else if (SHADOW.test(value)) found.push([name, convertColors(value, toShadow)]);
    } else if (
      name === "mask-image"
        ? value !== "none" && value !== "initial"
        : name.endsWith("background-clip") && value === "text"
    ) {
      // here the background is what paints the icon or the text
      found.push(["--dkm-self", TEXT]);
    } else if ((name === "height" || name === "width") && isThin(value)) {
      found.push(["--dkm-self", LINE]);
    }
  }
  return found.filter(([name, value]) => style.getPropertyValue(name) !== value);
}

export function darkenStyle(style: CSSStyleDeclaration, source?: CSSStyleDeclaration): void {
  for (const [name, value] of darkDeclarations(style, source))
    style.setProperty(name, value, style.getPropertyPriority(name));
}

const styleOf = (rule?: CSSRule) => (rule as CSSStyleRule | undefined)?.style as CSSStyleDeclaration | undefined;
const childrenOf = (rule?: CSSRule) => (rule as CSSGroupingRule | undefined)?.cssRules as CSSRuleList | undefined;

function hasLostValue(style: CSSStyleDeclaration): boolean {
  const names = [...style];
  return ["background-color", "border-top-color", "border-bottom-color"].some(
    (name) =>
      names.includes(name) &&
      !style.getPropertyValue(name) &&
      !style.getPropertyValue(name.startsWith("background") ? "background" : "border"),
  );
}

export interface Result {
  // an @import has not arrived yet
  loading: boolean;
  // some value must be read from the text of the stylesheet
  lost: boolean;
}

// source: the same rules parsed from annotate()
export function darkenRules(rules: CSSRuleList, source?: CSSRuleList): Result {
  const result: Result = { loading: false, lost: false };
  const add = ({ loading, lost }: Result) => {
    result.loading ||= loading;
    result.lost ||= lost;
  };
  // constructed stylesheets have no @import
  const skipped = source ? rules.length - source.length : 0;
  for (const [i, rule] of [...rules].entries()) {
    if (rule instanceof CSSImportRule) {
      try {
        if (rule.styleSheet) add(darkenRules(rule.styleSheet.cssRules));
        else result.loading = true;
      } catch {
        // shortcut: @import of another origin stays as it is, fetch it like the <link> ones if a site needs it
      }
      continue;
    }
    if (rule instanceof CSSFontFaceRule) continue;
    const twin = source?.[i - skipped];
    const style = styleOf(rule);
    if (style) {
      if (hasLostValue(style)) result.lost = true;
      darkenStyle(style, styleOf(twin));
    }
    const children = childrenOf(rule);
    if (children?.length) add(darkenRules(children, childrenOf(twin)));
  }
  return result;
}

const COPIED =
  /^(?:--.+|color|-webkit-text-fill-color|caret-color|fill|stroke|background-(?:color|image)|box-shadow|mix-blend-mode|color-scheme|.+-color)$/;

// the copy lives in the page, so its relative URLs need the address of the original
const absolute = (value: string, base: string) =>
  value.replace(/url\(\s*(["']?)(?!["'#]|data:)(.*?)\1\s*\)/g, (match, _, url: string) =>
    URL.canParse(url, base) ? `url("${new URL(url, base)}")` : match,
  );

// every color, also the ones that stay: "transparent" may be there to undo another rule
function copyStyle(style: CSSStyleDeclaration, base: string): string {
  const values = new Map<string, string>();
  for (const name of style)
    if (COPIED.test(name) && !name.startsWith(RAW)) values.set(name, style.getPropertyValue(name));
  for (const [name, value] of darkDeclarations(style)) values.set(name, value);
  let css = "";
  for (const [name, value] of values)
    if (value) css += `${name}:${absolute(value, base)}${style.getPropertyPriority(name) && " !important"};`;
  return css;
}

// the colors of a stylesheet, as text, to put right after the original when it cannot be edited
export function darkCopy(rules: CSSRuleList, base: string): string {
  let css = "";
  for (const rule of rules) {
    if (rule instanceof CSSFontFaceRule || rule instanceof CSSImportRule) continue;
    if (rule instanceof CSSKeyframesRule) {
      // a second @keyframes replaces the first one: it needs everything
      const frames = [...rule.cssRules] as CSSKeyframeRule[];
      if (frames.some(({ style }) => darkDeclarations(style).length))
        css += `@keyframes ${rule.name}{${frames.map(({ keyText, style }) => `${keyText}{${absolute(style.cssText, base)};${copyStyle(style, base)}}`).join("")}}`;
      continue;
    }
    const style = styleOf(rule);
    const children = childrenOf(rule);
    const body = (style ? copyStyle(style, base) : "") + (children?.length ? darkCopy(children, base) : "");
    if (!body) continue;
    const head = rule instanceof CSSStyleRule ? rule.selectorText : rule.cssText.slice(0, rule.cssText.indexOf("{"));
    // declarations after a nested rule have no selector
    css += style && !(rule instanceof CSSStyleRule) ? body : `${head}{${body}}`;
  }
  return css;
}
