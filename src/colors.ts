// Every color is wrapped in a relative color: the browser resolves variables, currentcolor and any syntax by itself.
// Not oklch: Chrome drops the hue of grays and they turn reddish.
// The channels come from the variables of content.css. Without them the result is the original color.
export type Convert = (color: string) => string;

const wrap =
  (channels: string): Convert =>
  (color) =>
    `oklab(from ${color} ${channels})`;

export const TEXT = "var(--dkm-text, l a b)";
export const LINE = "var(--dkm-line, l a b)";
export const toBackground = wrap("var(--dkm-self, var(--dkm-background, l a b))");
export const toText = wrap(TEXT);
export const toLine = wrap(LINE);
export const toShadow = wrap("var(--dkm-shadow, l a b)");
export const toIcon = wrap("var(--dkm-icon, l a b)");

const KEYWORDS = /^(?:|none|auto|transparent|currentcolor|inherit|initial|unset|revert|revert-layer)$/i;

export const isConverted = (value: string) => value.includes("--dkm-");
export const isColor = (value: string) => !KEYWORDS.test(value) && !isConverted(value);

const ARGS = String.raw`\((?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\)`;
const TOKENS = new RegExp(
  String.raw`url${ARGS}|#[\da-f]{3,8}\b|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|var)${ARGS}|(?<![\w-])[a-z]+(?![\w(-])`,
  "gi",
);
// variables inside a gradient or a shadow that hold something else than a color
const NOT_COLOR =
  /^var\(--[\w-]*(?:stops|position|angle|deg|direction|dir|size|width|start|end|offset|inset|blur|spread|shadow|x|y)(?![\w-])/i;

export function convertColors(value: string, convert: Convert): string {
  if (isConverted(value)) return value;
  return value.replace(TOKENS, (token) => {
    if (/^url\(/i.test(token) || NOT_COLOR.test(token) || !isColor(token)) return token;
    if (/^[a-z]+$/i.test(token) && !CSS.supports("color", token)) return token;
    return convert(token);
  });
}

// splits "1px solid rgb(0 0 0)" by its outer spaces, commas and slashes
export const splitTokens = (value: string) => value.match(new RegExp(String.raw`(?:[\w#%.-]|${ARGS})+`, "g")) ?? [];
