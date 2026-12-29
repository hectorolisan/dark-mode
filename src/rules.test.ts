import { beforeAll, expect, it, vi } from "vitest";
import { toBackground, toIcon, toLine, toText } from "./colors";
import { annotate, darkCopy, darkDeclarations } from "./rules";

class Rule {
  style?: CSSStyleDeclaration;
  cssRules?: Rule[];
  selectorText = "";
  cssText = "";
  constructor(values: Partial<Rule>) {
    Object.assign(this, values);
  }
}
class StyleRule extends Rule {}
class OtherRule extends Rule {}

beforeAll(() => {
  vi.stubGlobal("CSS", { supports: (_: string, value: string) => /^(?:#|rgb|gray$|white$)/.test(value) });
  vi.stubGlobal("CSSStyleRule", StyleRule);
  for (const name of ["CSSImportRule", "CSSFontFaceRule", "CSSKeyframesRule"]) vi.stubGlobal(name, OtherRule);
});

// listed: the longhands that a shorthand leaves without a value
const styleOf = (values: Record<string, string>, listed: string[] = []) => {
  const names = [...Object.keys(values), ...listed];
  return Object.assign([...names], {
    item: (i: number) => names[i],
    getPropertyValue: (name: string) => values[name] ?? "",
    getPropertyPriority: () => "",
  }) as unknown as CSSStyleDeclaration;
};

const dark = (values: Record<string, string>, listed?: string[]) =>
  Object.fromEntries(darkDeclarations(styleOf(values, listed)));

it("converts each color for its use", () => {
  expect(
    dark({ color: "#111", "background-color": "#fff", "border-top-color": "gray", fill: "#000", display: "flex" }),
  ).toEqual({
    color: toText("#111"),
    "background-color": toBackground("#fff"),
    "border-top-color": toLine("gray"),
    fill: toIcon("#000"),
  });
});

it("leaves alone what is not a color", () => {
  expect(
    dark({ color: "inherit", "background-color": "transparent", fill: "url(#a)", "background-image": "url(a.png)" }),
  ).toEqual({});
});

it("finds the color of a shorthand with variables", () => {
  const found = dark({ background: "var(--bg)", border: "var(--border-width) solid var(--line)" }, [
    "background-color",
    "border-top-color",
  ]);
  expect(found).toEqual({ "background-color": toBackground("var(--bg)"), "border-top-color": toLine("var(--line)") });
});

it("converts the fallback when the whole border is a variable", () => {
  expect(dark({ border: "var(--b, 1px solid gray)" }, ["border-top-color"])).toEqual({
    border: `var(--b, 1px solid ${toLine("gray")})`,
  });
});

it("treats masks and thin boxes as drawings, not as backgrounds", () => {
  expect(dark({ "mask-image": "url(a.svg)" })).toHaveProperty("--dkm-self");
  expect(dark({ height: "1px" })).toHaveProperty("--dkm-self");
  expect(dark({ height: "20px" })).toEqual({});
});

it("keeps the shorthands that Chrome forgets", () => {
  expect(annotate("a{background:var(--x);color:red}")).toBe(
    "a{--dkm-raw-background:var(--x);background:var(--x);color:red}",
  );
});

it("copies only the colors, with absolute URLs", () => {
  const rules = [
    new StyleRule({
      selectorText: "a",
      style: styleOf({ color: "#111", display: "flex", "background-color": "transparent" }),
    }),
    new StyleRule({ selectorText: "b", style: styleOf({ display: "flex" }) }),
    new Rule({
      cssText: "@media print { … }",
      cssRules: [new StyleRule({ selectorText: "i", style: styleOf({ "background-image": "url(img/a.png)" }) })],
    }),
  ];
  expect(darkCopy(rules as unknown as CSSRuleList, "https://cdn.test/css/a.css")).toBe(
    `a{color:${toText("#111")};background-color:transparent;}@media print {i{background-image:url("https://cdn.test/css/img/a.png");}}`,
  );
});
