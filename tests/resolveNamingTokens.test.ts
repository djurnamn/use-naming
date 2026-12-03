import { describe, expect, it } from "vitest";

import {
  readWrittenClass,
  resolveNamingTokens,
  type NamingConvention,
} from "../src/index";

const kebab = (name: string): string =>
  name.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

/** BEM's shape, with a state as a modifier or as a class of its own. */
const conventionWith = (stateIncludesBase: boolean): NamingConvention => ({
  component: kebab,
  part: (componentClass, part) => `${componentClass}__${kebab(part)}`,
  modifier: (baseClass, modifier) => `${baseClass}--${kebab(modifier)}`,
  state: (baseClass, state) =>
    stateIncludesBase ? `${baseClass}--${kebab(state)}` : `is-${kebab(state)}`,
  partName: kebab,
  modifierName: kebab,
  stateName: kebab,
  stateIncludesBase,
  separators: { part: "__", modifier: "--" },
});

const included = conventionWith(true);
const shared = conventionWith(false);

describe("resolveNamingTokens", () => {
  it("returns a selector without tokens unchanged", () => {
    expect(resolveNamingTokens(".B:hover > .C, :--heading", included)).toBe(
      ".B:hover > .C, :--heading",
    );
  });

  it("writes a part in its component's place", () => {
    expect(resolveNamingTokens(".B:--part(tab)", included)).toBe(".B__tab");
    expect(resolveNamingTokens(".B:--part(tabList)", included)).toBe(
      ".B__tab-list",
    );
    expect(resolveNamingTokens(".B:--part( tab ):hover", included)).toBe(
      ".B__tab:hover",
    );
  });

  it("writes a modifier in its base's place, and later ones after it", () => {
    expect(resolveNamingTokens(".B:--modifier(a)", included)).toBe(".B--a");
    expect(resolveNamingTokens(".B__tab:--modifier(a)", included)).toBe(
      ".B__tab--a",
    );
    expect(
      resolveNamingTokens(".B:--modifier(a):--modifier(b)", included),
    ).toBe(".B--a.B--b");
    expect(resolveNamingTokens(".B:--part(tab):--modifier(a)", included)).toBe(
      ".B__tab--a",
    );
  });

  it("takes the nearest class before the token in its compound", () => {
    expect(resolveNamingTokens(".B:hover:--modifier(a)", included)).toBe(
      ".B--a:hover",
    );
    expect(resolveNamingTokens(".A.B:--modifier(x)", included)).toBe(".A.B--x");
  });

  it("writes a state that holds its base as a modifier is written", () => {
    expect(resolveNamingTokens(".B:--state(open)", included)).toBe(".B--open");
    expect(
      resolveNamingTokens(".B:--modifier(a):--state(open)", included),
    ).toBe(".B--a.B--open");
  });

  it("joins a state that is a class of its own, weighing one class", () => {
    expect(resolveNamingTokens(".B:--state(open)", shared)).toBe(
      ":where(.B).is-open",
    );
    expect(resolveNamingTokens(".B:--state(open):--state(busy)", shared)).toBe(
      ":where(.B).is-open.is-busy",
    );
    expect(resolveNamingTokens(".B:--part(tab):--state(open)", shared)).toBe(
      ":where(.B__tab).is-open",
    );
    expect(resolveNamingTokens(".B:--modifier(a):--state(open)", shared)).toBe(
      ".B--a.is-open",
    );
    expect(resolveNamingTokens(".B:--state(open):--modifier(a)", shared)).toBe(
      ".B--a.is-open",
    );
  });

  it("writes a token inside a function from the class the function follows", () => {
    expect(resolveNamingTokens(".B:not(:--modifier(bare))", included)).toBe(
      ".B:not(.B--bare)",
    );
    expect(
      resolveNamingTokens(".B:--part(tab):not(:--modifier(x))", included),
    ).toBe(".B__tab:not(.B__tab--x)");
    expect(resolveNamingTokens(".B:not(:--state(open))", shared)).toBe(
      ".B:not(.is-open)",
    );
    expect(
      resolveNamingTokens(
        ".B:not(:--modifier(bare)):has(:--part(input):focus-visible)",
        included,
      ),
    ).toBe(".B:not(.B--bare):has(.B__input:focus-visible)");
    expect(
      resolveNamingTokens(
        ".B:not(:--modifier(folder)):not(:--modifier(solid)) :--part(tab):--modifier(selected)",
        included,
      ),
    ).toBe(".B:not(.B--folder):not(.B--solid) .B__tab--selected");
    expect(
      resolveNamingTokens(".B:is(:--modifier(a), :--modifier(b))", included),
    ).toBe(".B:is(.B--a, .B--b)");
  });

  it("writes a part inside a function from the component, not the part", () => {
    expect(
      resolveNamingTokens(".B:--part(tab):has(:--part(icon))", included),
    ).toBe(".B__tab:has(.B__icon)");
    expect(resolveNamingTokens(".B:has(.x :--part(y))", included)).toBe(
      ".B:has(.x .B__y)",
    );
    expect(resolveNamingTokens(".B:has(> :--part(y))", included)).toBe(
      ".B:has(> .B__y)",
    );
  });

  it("writes a part with no class in its compound as a descendant of the class to its left", () => {
    expect(resolveNamingTokens(".B :--part(tab)", included)).toBe(".B .B__tab");
    expect(resolveNamingTokens(".B > :--part(tab):hover", included)).toBe(
      ".B > .B__tab:hover",
    );
    expect(
      resolveNamingTokens(
        ".B:--part(tab):--modifier(solid) :--part(icon)",
        included,
      ),
    ).toBe(".B__tab--solid .B__icon");
    expect(resolveNamingTokens(".B :--part(tab) :--part(icon)", included)).toBe(
      ".B .B__tab .B__icon",
    );
  });

  it("resolves each selector of a list by itself", () => {
    expect(
      resolveNamingTokens(".B:--modifier(a),\n.C:--part(x)", included),
    ).toBe(".B--a,\n.C__x");
    expect(() =>
      resolveNamingTokens(".B:--modifier(a), :--part(x)", included),
    ).toThrow("':--part(x)' has no class before it");
  });

  it("keeps an escaped class as it is written", () => {
    expect(resolveNamingTokens(".\\32 xl:--modifier(a)", included)).toBe(
      ".\\32 xl--a",
    );
    expect(resolveNamingTokens(".\\32 xl:--state(open)", shared)).toBe(
      ":where(.\\32 xl).is-open",
    );
  });

  it("leaves other pseudo-classes and their arguments alone", () => {
    expect(
      resolveNamingTokens(
        ".B:nth-child(2n + 1):--modifier(a)::before",
        included,
      ),
    ).toBe(".B--a:nth-child(2n + 1)::before");
  });

  it("refuses a token with nothing to be written from", () => {
    expect(() => resolveNamingTokens(":--part(tab)", included)).toThrow(
      "':--part(tab)' has no class before it in ':--part(tab)'",
    );
    expect(() => resolveNamingTokens(".B :--modifier(a)", included)).toThrow(
      "':--modifier(a)' has no class before it in its compound in '.B :--modifier(a)'",
    );
    expect(() => resolveNamingTokens("a:--state(open)", shared)).toThrow(
      "':--state(open)' has no class before it in its compound",
    );
    expect(() => resolveNamingTokens(".B:--part()", included)).toThrow(
      "':--part()' names nothing in '.B:--part()'",
    );
  });

  it("refuses a part written from a part's or a modifier's class", () => {
    expect(() =>
      resolveNamingTokens(".B__tab:has(:--part(icon))", included),
    ).toThrow(
      "':--part(icon)' would be written from '.B__tab' in '.B__tab:has(:--part(icon))', which is a part's or a modifier's class",
    );
    expect(() => resolveNamingTokens(".B--a :--part(icon)", included)).toThrow(
      "which is a part's or a modifier's class",
    );
    expect(() => resolveNamingTokens(".B__tab:--part(icon)", included)).toThrow(
      "which is a part's or a modifier's class",
    );
  });

  it("writes a token with no class before it from a given context", () => {
    expect(
      resolveNamingTokens(":--modifier(large) .x", included, {
        component: "B",
      }),
    ).toBe(".B--large .x");
    expect(
      resolveNamingTokens(":--modifier(a) :--part(tab)", included, {
        component: "B",
        base: "B__list",
      }),
    ).toBe(".B__list--a .B__tab");
    expect(
      resolveNamingTokens(":--state(open)", shared, { component: "B" }),
    ).toBe(":where(.B).is-open");
    expect(
      resolveNamingTokens(":--state(open):--state(busy) .x", shared, {
        component: "B",
        base: "B__tab",
      }),
    ).toBe(":where(.B__tab).is-open.is-busy .x");
    expect(
      resolveNamingTokens(":--modifier(a):--state(open)", shared, {
        component: "B",
      }),
    ).toBe(".B--a.is-open");
    expect(
      resolveNamingTokens(":--state(open):--modifier(a)", shared, {
        component: "B",
      }),
    ).toBe(".B--a.is-open");
    expect(
      resolveNamingTokens(":not(:--state(open))", shared, { component: "B" }),
    ).toBe(":not(.is-open)");
    expect(
      resolveNamingTokens(":--state(open)", included, { component: "B" }),
    ).toBe(".B--open");
    expect(
      resolveNamingTokens(".C:--modifier(a)", included, { component: "B" }),
    ).toBe(".C--a");
  });

  it("writes every class of a node next to its own, whatever stands between", () => {
    expect(resolveNamingTokens(".B:hover:--state(open)", shared)).toBe(
      ":where(.B).is-open:hover",
    );
    expect(
      resolveNamingTokens(".B:--modifier(a):hover:--modifier(b)", included),
    ).toBe(".B--a.B--b:hover");
    expect(resolveNamingTokens(".B::before:--state(open)", shared)).toBe(
      ":where(.B).is-open::before",
    );
    expect(
      resolveNamingTokens(".B:--modifier(a)::before:--state(open)", shared),
    ).toBe(".B--a.is-open::before");
    expect(
      resolveNamingTokens(
        ".B:not(:--modifier(a):hover:--modifier(b))",
        included,
      ),
    ).toBe(".B:not(.B--a.B--b:hover)");
  });

  it("refuses a part after a modifier, a state or another part in its compound", () => {
    expect(() =>
      resolveNamingTokens(".tabs:--modifier(b):--part(a)", included),
    ).toThrow(
      "':--part(a)' follows a modifier or a state in its compound in '.tabs:--modifier(b):--part(a)'",
    );
    expect(() =>
      resolveNamingTokens(".tabs:--state(open):--part(a)", shared),
    ).toThrow("follows a modifier or a state in its compound");
    expect(() =>
      resolveNamingTokens(".tabs:--part(a):--part(b)", included),
    ).toThrow("':--part(b)' follows another part in its compound");
    expect(
      resolveNamingTokens(".tabs:--modifier(b) :--part(a)", included),
    ).toBe(".tabs--b .tabs__a");
  });

  it("refuses a token inside a function it does not read", () => {
    for (const selector of [
      ":host(.a:--modifier(x))",
      ".a::slotted(:--part(x))",
      ".a:nth-child(1 of :--state(x))",
      ".a:matches(:--modifier(x))",
    ]) {
      expect(() => resolveNamingTokens(selector, included)).toThrow(
        "holds a naming token",
      );
    }
    expect(
      resolveNamingTokens(".a:nth-child(2n):--modifier(x)", included),
    ).toBe(".a--x:nth-child(2n)");
  });

  it("refuses a token that does not hold one name", () => {
    for (const selector of [
      ".tabs:--modifier(a, b)",
      ".tabs:--part(a.b)",
      '.tabs:--part("tab")',
      ".tabs:--part(/* c */tab)",
      ".tabs:--part(\\32 xl)",
      ".tabs:--part(tab list)",
      ".tabs:--modifier(é)",
    ]) {
      expect(() => resolveNamingTokens(selector, included)).toThrow(
        "does not hold a name",
      );
    }
    expect(() => resolveNamingTokens(".tabs:--part", included)).toThrow(
      "':--part' names nothing in '.tabs:--part'; write the name in parentheses",
    );
  });

  it("leaves a custom selector with another name alone", () => {
    expect(resolveNamingTokens(".a:--partial(x):--Part(y)", included)).toBe(
      ".a:--partial(x):--Part(y)",
    );
  });

  describe("with a context, an & is the node the selector stands on", () => {
    const context = { component: "B" };
    const onPart = { component: "B", base: "B__tab" };

    it("writes a modifier, or a state that holds the base, in its place", () => {
      expect(resolveNamingTokens("&:--modifier(a)", included, context)).toBe(
        ".B--a",
      );
      expect(
        resolveNamingTokens(
          "&:hover:--modifier(a):--modifier(b)",
          included,
          context,
        ),
      ).toBe(".B--a.B--b:hover");
      expect(resolveNamingTokens("&:--state(open)", included, onPart)).toBe(
        ".B__tab--open",
      );
    });

    it("wraps its class for a state that leaves the base out", () => {
      expect(resolveNamingTokens("&:--state(open)", shared, context)).toBe(
        ":where(.B).is-open",
      );
      expect(
        resolveNamingTokens(
          "&:hover:--state(open):--state(busy)",
          shared,
          onPart,
        ),
      ).toBe(":where(.B__tab).is-open.is-busy:hover");
      expect(
        resolveNamingTokens("&:--modifier(a):--state(open)", shared, context),
      ).toBe(".B--a.is-open");
    });

    it("writes a part in its place, from the component", () => {
      expect(resolveNamingTokens("&:--part(icon)", included, onPart)).toBe(
        ".B__icon",
      );
      expect(
        resolveNamingTokens("&:--part(icon):--state(open)", shared, onPart),
      ).toBe(":where(.B__icon).is-open");
      expect(resolveNamingTokens("& :--part(icon)", included, onPart)).toBe(
        "& .B__icon",
      );
    });

    it("is the same node inside a function", () => {
      expect(
        resolveNamingTokens(
          "&:where(:not(&:--modifier(dense)))",
          included,
          context,
        ),
      ).toBe("&:where(:not(.B--dense))");
      expect(
        resolveNamingTokens(".x:not(&:--modifier(dense))", included, context),
      ).toBe(".x:not(.B--dense)");
      expect(
        resolveNamingTokens("&:not(&:--state(open))", shared, context),
      ).toBe("&:not(:where(.B).is-open)");
      expect(
        resolveNamingTokens("&:not(:--state(open))", shared, context),
      ).toBe("&:not(.is-open)");
      expect(
        resolveNamingTokens("&:has(> &:--part(icon))", included, onPart),
      ).toBe("&:has(> .B__icon)");
    });

    it("stays an & where no token is written from it", () => {
      expect(
        resolveNamingTokens(
          "&:hover > .x:--modifier(a), & + &",
          included,
          context,
        ),
      ).toBe("&:hover > .x--a, & + &");
      expect(
        resolveNamingTokens("&:not(:--modifier(a))", included, context),
      ).toBe("&:not(.B--a)");
    });

    it("is a plain piece without a context", () => {
      expect(() => resolveNamingTokens("&:--modifier(a)", included)).toThrow(
        "':--modifier(a)' has no class before it in its compound",
      );
    });
  });

  it("refuses a part after anything but the one class it is written from", () => {
    expect(() =>
      resolveNamingTokens(".tabs:hover:--part(tab)", included),
    ).toThrow("':--part(tab)' follows '.tabs:hover' in its compound");
    expect(() =>
      resolveNamingTokens(".theme.tabs:--part(tab)", included),
    ).toThrow("':--part(tab)' follows '.theme.tabs' in its compound");
    expect(() =>
      resolveNamingTokens(".tabs div:--part(tab)", included),
    ).toThrow("':--part(tab)' follows 'div' in its compound");
    expect(() =>
      resolveNamingTokens("&:hover:--part(icon)", included, {
        component: "b",
      }),
    ).toThrow("':--part(icon)' follows '&:hover' in its compound");
    expect(
      resolveNamingTokens("&:--part(icon):hover", included, {
        component: "b",
      }),
    ).toBe(".b__icon:hover");
    expect(resolveNamingTokens(".tabs > :--part(tab):hover", included)).toBe(
      ".tabs > .tabs__tab:hover",
    );
  });

  describe("a class written by hand", () => {
    it("writes a token after a modifier's class from that class's base", () => {
      expect(
        resolveNamingTokens(".tabs--solid:--modifier(dense)", included),
      ).toBe(".tabs--solid.tabs--dense");
      expect(resolveNamingTokens(".tabs--solid:--state(open)", included)).toBe(
        ".tabs--solid.tabs--open",
      );
      expect(resolveNamingTokens(".tabs--solid:--state(open)", shared)).toBe(
        ".tabs--solid.is-open",
      );
      expect(
        resolveNamingTokens(".tabs__tab--solid:hover:--modifier(a)", included),
      ).toBe(".tabs__tab--solid.tabs__tab--a:hover");
      expect(
        resolveNamingTokens(".tabs--solid:not(:--modifier(a))", included),
      ).toBe(".tabs--solid:not(.tabs--a)");
    });

    it("refuses a part after a modifier's class", () => {
      expect(() =>
        resolveNamingTokens(".tabs--solid:--part(tab)", included),
      ).toThrow("follows a modifier or a state in its compound");
      expect(() =>
        resolveNamingTokens(".tabs--solid :--part(tab)", included),
      ).toThrow("which is a part's or a modifier's class");
    });

    it("writes a token after a state's own class from the class before it", () => {
      const reading: NamingConvention = {
        ...shared,
        read: (className) =>
          className.startsWith("is-")
            ? { kind: "state" }
            : readWrittenClass(className, shared.separators),
      };
      expect(resolveNamingTokens(".tabs.is-open:--modifier(a)", reading)).toBe(
        ".tabs--a.is-open",
      );
      expect(resolveNamingTokens(".tabs.is-open:--state(busy)", reading)).toBe(
        ":where(.tabs).is-busy.is-open",
      );
      expect(() =>
        resolveNamingTokens(".is-open:--modifier(a)", reading),
      ).toThrow("has no class before it in its compound");
    });

    it("reads a class by separators of two characters or more", () => {
      const separators = { part: "-", modifier: "--" };
      expect(readWrittenClass("Tabs-list", separators)).toEqual({
        kind: "component",
      });
      expect(readWrittenClass("Tabs-list--solid", separators)).toEqual({
        kind: "modifier",
        base: "Tabs-list",
      });
      expect(readWrittenClass("tabs__tab", included.separators)).toEqual({
        kind: "part",
      });
    });
  });

  describe("inside :has()", () => {
    it("joins a state's own class to the class it is written from", () => {
      expect(resolveNamingTokens(".badge:has(:--state(open))", shared)).toBe(
        ".badge:has(:where(.badge).is-open)",
      );
      expect(resolveNamingTokens(".badge:has(> :--state(open))", shared)).toBe(
        ".badge:has(> :where(.badge).is-open)",
      );
      expect(
        resolveNamingTokens("&:has(:--state(open))", shared, {
          component: "badge",
        }),
      ).toBe("&:has(:where(.badge).is-open)");
      expect(
        resolveNamingTokens(".badge:has(:--part(icon):--state(open))", shared),
      ).toBe(".badge:has(:where(.badge__icon).is-open)");
    });

    it("carries through the functions nested inside it", () => {
      expect(
        resolveNamingTokens(".badge:has(:is(:--state(open)))", shared),
      ).toBe(".badge:has(:is(:where(.badge).is-open))");
      expect(
        resolveNamingTokens(".badge:has(> :where(:--state(open)))", shared),
      ).toBe(".badge:has(> :where(:where(.badge).is-open))");
      expect(
        resolveNamingTokens(".badge:has(:is(:--state(open)))", included),
      ).toBe(".badge:has(:is(.badge--open))");
      expect(
        resolveNamingTokens(".badge:is(:has(:--state(open)))", shared),
      ).toBe(".badge:is(:has(:where(.badge).is-open))");
    });

    it("leaves a state that holds its base, and the other functions, as they were", () => {
      expect(resolveNamingTokens(".badge:has(:--state(open))", included)).toBe(
        ".badge:has(.badge--open)",
      );
      expect(resolveNamingTokens(".badge:not(:--state(open))", shared)).toBe(
        ".badge:not(.is-open)",
      );
    });
  });
});
