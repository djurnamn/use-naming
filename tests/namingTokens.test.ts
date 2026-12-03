import postcss from "postcss";
import { describe, expect, it } from "vitest";

import type { NamingConvention } from "../src/index";
import { namingTokens } from "../src/postcss";

const convention: NamingConvention = {
  component: (name) => name,
  part: (componentClass, part) => `${componentClass}__${part}`,
  modifier: (baseClass, modifier) => `${baseClass}--${modifier}`,
  state: (_baseClass, state) => `is-${state}`,
  partName: (name) => name,
  modifierName: (name) => name,
  stateName: (name) => name,
  stateIncludesBase: false,
  separators: { part: "__", modifier: "--" },
};

const processed = (css: string): string =>
  postcss([namingTokens({ convention })]).process(css, { from: undefined }).css;

describe("namingTokens", () => {
  it("writes the tokens of every rule, nested in at-rules too", () => {
    expect(
      processed(
        [
          ".Tabs:--modifier(solid) { color: red }",
          "@media (min-width: 40em) {",
          "  .Tabs:--part(tab):--state(open),",
          "  .Tabs:not(:--modifier(bare)) :--part(list) { color: blue }",
          "}",
        ].join("\n"),
      ),
    ).toBe(
      [
        ".Tabs--solid { color: red }",
        "@media (min-width: 40em) {",
        "  :where(.Tabs__tab).is-open,",
        "  .Tabs:not(.Tabs--bare) .Tabs__list { color: blue }",
        "}",
      ].join("\n"),
    );
  });

  it("leaves a stylesheet without tokens byte for byte", () => {
    const css = ".a:hover>.b{color:red}\n@custom-selector :--heading h1, h2;\n";

    expect(processed(css)).toBe(css);
  });

  it("reports a token it cannot write at its rule", () => {
    expect(() => processed(".a {}\n:--part(tab) { color: red }")).toThrow(
      /use-naming: <css input>:2:1: ':--part\(tab\)' has no class before it/,
    );
  });

  it("refuses to be built without a convention", () => {
    expect(() => namingTokens()).toThrow("namingTokens() needs a 'convention'");
    for (const given of [null, {}, "bem"]) {
      expect(() =>
        namingTokens({ convention: given as unknown as NamingConvention }),
      ).toThrow("namingTokens() needs a 'convention'");
    }
  });

  it("writes the tokens of an @scope prelude", () => {
    expect(
      processed(
        "@scope (.Tabs:--part(list)) to (.Tabs:--part(tab)) { a { color: red } }",
      ),
    ).toBe("@scope (.Tabs__list) to (.Tabs__tab) { a { color: red } }");
  });

  it("refuses a token it would leave in the stylesheet", () => {
    expect(() => processed(":host(.a:--modifier(x)) {}")).toThrow(
      "holds a naming token",
    );
  });
});
