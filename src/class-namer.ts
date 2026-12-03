import type { NameForm, NamingConvention } from "./convention";

/**
 * Which modifiers or states to write: a single name, an array of names, or a
 * record whose keys are applied when their value is truthy. The record value
 * type is `unknown` because only truthiness is read - an optional boolean
 * prop (`boolean | undefined`) or any other condition expression applies
 * directly, no `Boolean(...)` wrapping needed.
 */
export type NameSelection = string | string[] | Record<string, unknown>;

/**
 * A component's class name generator: called, it returns the class list of
 * the component or of one of its parts, with the modifiers and states asked
 * for.
 */
export interface ClassNamer {
  /**
   * The class list for a `class` attribute: the base class, then a class per
   * modifier and per state.
   */
  (part?: string, modifier?: NameSelection, state?: NameSelection): string;
  /**
   * The selector of the same node, for `querySelector`, `closest` and
   * `matches`: the base class alone, or the modifier classes that name the
   * node by themselves, with a state's class added when the convention
   * writes it as a class of its own.
   */
  selector(
    part?: string,
    modifier?: NameSelection,
    state?: NameSelection,
  ): string;
}

/** What a convention calls itself and its names, for error messages. */
export interface ClassNamerLabels {
  /** The convention, such as `'BEM'`. */
  readonly convention: string;
  /** A component, such as `'block'`. */
  readonly component: string;
  /** A part, such as `'element'`. */
  readonly part: string;
}

/** How a class name generator writes the names it is given. */
export interface ClassNamerOptions {
  /** How much of the convention each name is written with. */
  readonly form: NameForm;
  /** The convention's own words, for error messages. */
  readonly labels: ClassNamerLabels;
}

const checkName = (
  value: string | undefined,
  kind: "component" | "part" | "modifier" | "state",
  labels: ClassNamerLabels,
): void => {
  if (!value) {
    return;
  }
  const label =
    kind === "component"
      ? labels.component
      : kind === "part"
        ? labels.part
        : kind;

  if (/\s/.test(value)) {
    throw new Error(
      `${labels.convention} ${label} name "${value}" should not contain spaces.${
        kind === "modifier" || kind === "state"
          ? ` To add multiple ${kind}s, pass an array of strings instead.`
          : ""
      }`,
    );
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(value)) {
    throw new Error(
      `${labels.convention} ${label} name "${value}" contains invalid characters. Only letters, digits, hyphens, and underscores are allowed.`,
    );
  }
};

const selectedNames = (
  selection: NameSelection,
  kind: "modifier" | "state",
  labels: ClassNamerLabels,
): string[] => {
  if (typeof selection === "string") {
    checkName(selection, kind, labels);
    return [selection];
  }

  if (Array.isArray(selection)) {
    selection.forEach((name) => checkName(name, kind, labels));
    return selection;
  }

  return Object.entries(selection)
    .filter(([, enabled]) => enabled)
    .map(([name]) => {
      checkName(name, kind, labels);
      return name;
    });
};

/**
 * Writes a string as a CSS identifier, as the platform's `CSS.escape` does,
 * so a class that starts with a digit or holds a character a selector reads
 * as syntax still selects.
 *
 * @example
 * escapeIdentifier('2xl'); // '\\32 xl'
 */
export function escapeIdentifier(identifier: string): string {
  let escaped = "";
  for (let index = 0; index < identifier.length; index += 1) {
    const character = identifier.charAt(index);
    const code = identifier.charCodeAt(index);
    const isDigit = code >= 0x30 && code <= 0x39;
    if (code === 0) {
      escaped += "�";
    } else if (
      (code >= 0x01 && code <= 0x1f) ||
      code === 0x7f ||
      (index === 0 && isDigit) ||
      (index === 1 && isDigit && identifier.charAt(0) === "-")
    ) {
      escaped += `\\${code.toString(16)} `;
    } else if (index === 0 && identifier.length === 1 && character === "-") {
      escaped += `\\${character}`;
    } else if (
      code >= 0x80 ||
      character === "-" ||
      character === "_" ||
      isDigit ||
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a)
    ) {
      escaped += character;
    } else {
      escaped += `\\${character}`;
    }
  }
  return escaped;
}

/**
 * Creates the class name generator of one component under a convention.
 *
 * @param convention - The naming convention.
 * @param component - The component's name.
 * @param options - How the names are written, and the convention's words for
 *   error messages.
 * @throws When the component's name, or later a name passed to the
 *   generator, holds anything but letters, digits, hyphens and underscores.
 *
 * @example
 * const tabs = createClassNamer(convention, 'tabs', { form: 'namespaced', labels });
 * tabs('tab', { selected: true }); // 'tabs__tab tabs__tab--selected'
 * tabs.selector('tab'); // '.tabs__tab'
 */
export function createClassNamer(
  convention: NamingConvention,
  component: string,
  options: ClassNamerOptions,
): ClassNamer {
  const { form, labels } = options;
  checkName(component, "component", labels);
  const componentClass = convention.component(component, form);

  const baseClassOf = (part?: string): string => {
    checkName(part, "part", labels);
    return part ? convention.part(componentClass, part, form) : componentClass;
  };

  const modifierClassesOf = (
    baseClass: string,
    modifier?: NameSelection,
  ): string[] =>
    modifier
      ? selectedNames(modifier, "modifier", labels).map((name) =>
          convention.modifier(baseClass, name, form),
        )
      : [];

  const stateClassesOf = (
    baseClass: string,
    state?: NameSelection,
  ): string[] =>
    state
      ? selectedNames(state, "state", labels).map((name) =>
          convention.state(baseClass, name, form),
        )
      : [];

  const classNamer = (
    part?: string,
    modifier?: NameSelection,
    state?: NameSelection,
  ): string => {
    const baseClass = baseClassOf(part);
    if (!modifier && !state) {
      return baseClass;
    }
    const added = [
      ...modifierClassesOf(baseClass, modifier),
      ...stateClassesOf(baseClass, state),
    ].join(" ");
    return added ? `${baseClass} ${added}` : baseClass;
  };

  classNamer.selector = (
    part?: string,
    modifier?: NameSelection,
    state?: NameSelection,
  ): string => {
    const baseClass = baseClassOf(part);
    const modifierClasses = modifierClassesOf(baseClass, modifier);
    const stateClasses = stateClassesOf(baseClass, state);
    // A class that holds the base class names the node by itself; a state
    // written as a class of its own is shared, and joins the node's class.
    const naming = convention.stateIncludesBase
      ? [...modifierClasses, ...stateClasses]
      : modifierClasses;
    const shared = convention.stateIncludesBase ? [] : stateClasses;
    return [...(naming.length > 0 ? naming : [baseClass]), ...shared]
      .map((className) => `.${escapeIdentifier(className)}`)
      .join("");
  };

  return classNamer;
}
