import { describe, expect, it } from "vitest";

import {
  createClassNamer,
  escapeIdentifier,
  type ClassNamerLabels,
  type NamingConvention,
} from "../src/index";

const labels: ClassNamerLabels = {
  convention: "Test",
  component: "component",
  part: "part",
};

const upper = (name: string, form?: string): string =>
  form === "exact" ? name : name.toUpperCase();

const conventionWith = (stateIncludesBase: boolean): NamingConvention => ({
  component: (name, form = "namespaced") =>
    `${form === "namespaced" ? "ns-" : ""}${upper(name, form)}`,
  part: (componentClass, part, form) =>
    `${componentClass}__${upper(part, form)}`,
  modifier: (baseClass, modifier, form) =>
    `${baseClass}--${upper(modifier, form)}`,
  state: (baseClass, state, form) =>
    stateIncludesBase
      ? `${baseClass}--${upper(state, form)}`
      : `is-${upper(state, form)}`,
  partName: upper,
  modifierName: upper,
  stateName: upper,
  stateIncludesBase,
  separators: { part: "__", modifier: "--" },
});

describe("createClassNamer", () => {
  it("writes each name in the form it is given", () => {
    const convention = conventionWith(true);

    expect(
      createClassNamer(convention, "tabs", { form: "exact", labels })(
        "tab",
        "solid",
      ),
    ).toBe("tabs__tab tabs__tab--solid");
    expect(
      createClassNamer(convention, "tabs", { form: "cased", labels })(
        "tab",
        "solid",
      ),
    ).toBe("TABS__TAB TABS__TAB--SOLID");
    expect(
      createClassNamer(convention, "tabs", { form: "namespaced", labels })(),
    ).toBe("ns-TABS");
  });

  it("writes states after modifiers", () => {
    const included = createClassNamer(conventionWith(true), "tabs", {
      form: "exact",
      labels,
    });
    const shared = createClassNamer(conventionWith(false), "tabs", {
      form: "exact",
      labels,
    });

    expect(included("tab", "solid", "open")).toBe(
      "tabs__tab tabs__tab--solid tabs__tab--open",
    );
    expect(shared("tab", "solid", "open")).toBe(
      "tabs__tab tabs__tab--solid is-open",
    );
    expect(shared(undefined, undefined, { open: true, busy: false })).toBe(
      "tabs is-open",
    );
    expect(shared("tab", undefined, ["open", "busy"])).toBe(
      "tabs__tab is-open is-busy",
    );
    expect(shared("tab", undefined, {})).toBe("tabs__tab");
  });

  it("validates a state as it validates a modifier", () => {
    const classNamer = createClassNamer(conventionWith(true), "tabs", {
      form: "exact",
      labels,
    });

    expect(() => classNamer("tab", undefined, "open busy")).toThrow(
      'Test state name "open busy" should not contain spaces. To add multiple states, pass an array of strings instead.',
    );
    expect(() => classNamer("tab", undefined, "open!")).toThrow(
      'Test state name "open!" contains invalid characters.',
    );
    expect(() => classNamer("ta b")).toThrow(
      'Test part name "ta b" should not contain spaces.',
    );
    expect(() =>
      createClassNamer(conventionWith(true), "ta.bs", {
        form: "exact",
        labels,
      }),
    ).toThrow('Test component name "ta.bs" contains invalid characters.');
  });

  describe("selector", () => {
    const included = createClassNamer(conventionWith(true), "tabs", {
      form: "exact",
      labels,
    });
    const shared = createClassNamer(conventionWith(false), "tabs", {
      form: "exact",
      labels,
    });

    it("is the base class when nothing else is asked for", () => {
      expect(included.selector()).toBe(".tabs");
      expect(included.selector("tab")).toBe(".tabs__tab");
      expect(included.selector("tab", { solid: false })).toBe(".tabs__tab");
    });

    it("is the modifier classes, which name the node by themselves", () => {
      expect(included.selector("tab", "solid")).toBe(".tabs__tab--solid");
      expect(included.selector("tab", ["solid", "wide"])).toBe(
        ".tabs__tab--solid.tabs__tab--wide",
      );
      expect(included.selector("tab", "solid", "open")).toBe(
        ".tabs__tab--solid.tabs__tab--open",
      );
      expect(included.selector("tab", undefined, "open")).toBe(
        ".tabs__tab--open",
      );
    });

    it("joins a state written as a class of its own to the node's class", () => {
      expect(shared.selector("tab", undefined, "open")).toBe(
        ".tabs__tab.is-open",
      );
      expect(shared.selector("tab", "solid", "open")).toBe(
        ".tabs__tab--solid.is-open",
      );
    });

    it("escapes a class a selector would not read as written", () => {
      const classNamer = createClassNamer(conventionWith(true), "2xl", {
        form: "exact",
        labels,
      });

      expect(classNamer.selector()).toBe(".\\32 xl");
    });
  });
});

describe("escapeIdentifier", () => {
  it.each([
    ["tabs__tab--solid", "tabs__tab--solid"],
    ["2xl", "\\32 xl"],
    ["-2xl", "-\\32 xl"],
    ["-", "\\-"],
    ["a:b", "a\\:b"],
    ["a.b", "a\\.b"],
    ["knapp-å", "knapp-å"],
  ])("writes %s as %s", (identifier, expected) => {
    expect(escapeIdentifier(identifier)).toBe(expected);
  });
});
