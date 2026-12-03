/**
 * How much of a convention a name is written with:
 *
 * - `'exact'`: exactly as given, with no casing and no namespace, for a name
 *   that is already written in the convention;
 * - `'cased'`: in the convention's casing with no namespace added, for a
 *   name that may carry a namespace already;
 * - `'namespaced'` (the default): in the convention's casing, a component
 *   with the convention's namespace in front.
 *
 * The namespace belongs to the component, so `'cased'` and `'namespaced'`
 * write a part, a modifier and a state alike.
 */
export type NameForm = "exact" | "cased" | "namespaced";

/**
 * How one naming convention writes the parts of a name as classes. Each
 * writer builds from the class before it: a part from its component's class,
 * a modifier and a state from the class of the node they sit on.
 *
 * @example
 * const convention = bemConvention({ namespace: 'djui' });
 * const block = convention.component('Tabs'); // 'djui-tabs'
 * const element = convention.part(block, 'tabList'); // 'djui-tabs__tab-list'
 * convention.modifier(element, 'solid'); // 'djui-tabs__tab-list--solid'
 */
export interface NamingConvention {
  /** The class of a component, given its name. */
  component(name: string, form?: NameForm): string;
  /** The class of a part of a component, given the component's class. */
  part(componentClass: string, part: string, form?: NameForm): string;
  /**
   * The class of a modifier of a node, given the node's base class: its
   * component's class, or its part's.
   */
  modifier(baseClass: string, modifier: string, form?: NameForm): string;
  /**
   * The class of a state of a node, given the node's base class. A
   * convention that writes a state as a class of its own (`is-open`) leaves
   * the base class out.
   */
  state(baseClass: string, state: string, form?: NameForm): string;
  /** A part's name as it is written inside a class. */
  partName(part: string, form?: NameForm): string;
  /** A modifier's name as it is written inside a class. */
  modifierName(modifier: string, form?: NameForm): string;
  /** A state's name as it is written inside a class. */
  stateName(state: string, form?: NameForm): string;
  /**
   * Whether a state's class holds the node's base class, as a modifier's
   * does (`button--disabled`). Such a class names its node by itself.
   * Without it a state's class is shared by every node in that state
   * (`is-disabled`), and names a node only together with the node's own
   * class.
   */
  readonly stateIncludesBase: boolean;
  /**
   * What joins a part to its component's class, and a modifier to its base
   * class. A part's class is always the component's class, the part
   * separator and the part's name, and a modifier's class the base class,
   * the modifier separator and the modifier's name, so a class written by
   * hand can be told by its prefix.
   */
  readonly separators: { readonly part: string; readonly modifier: string };
  /**
   * Tells what a class written by hand is, for a convention that can tell
   * more than its separators do: a state's class of its own (`is-open`), or
   * a part joined with a single character. Without it a class is read with
   * {@link readWrittenClass}.
   */
  read?(className: string): WrittenClass;
}

/**
 * What a class written by hand is in a convention: a component's class, a
 * part's, a modifier's (with the base class it is a modifier of; a state
 * written as a modifier is one too), or a state's class of its own, which
 * names no node.
 */
export type WrittenClass =
  | { readonly kind: "component" }
  | { readonly kind: "part" }
  | { readonly kind: "modifier"; readonly base: string }
  | { readonly kind: "state" };

/**
 * Reads a class by a convention's separators: a class that holds the
 * modifier separator is a modifier's, of the class before the separator, and
 * one that holds the part separator is a part's. Only a separator of two
 * characters or more is read, since a single hyphen or underscore is also
 * what a cased name holds; every other class is taken for a component's.
 *
 * @param className - The class, unescaped.
 * @param separators - The convention's separators.
 * @returns What the class is.
 *
 * @example
 * readWrittenClass('tabs__tab--solid', { part: '__', modifier: '--' });
 * // { kind: 'modifier', base: 'tabs__tab' }
 */
export function readWrittenClass(
  className: string,
  separators: NamingConvention["separators"],
): WrittenClass {
  const { part, modifier } = separators;
  const at = modifier.length > 1 ? className.indexOf(modifier) : -1;
  if (at > 0) {
    return { kind: "modifier", base: className.slice(0, at) };
  }
  return part.length > 1 && className.includes(part)
    ? { kind: "part" }
    : { kind: "component" };
}

/**
 * Checks a convention's `namespace` option: a word of letters, digits,
 * hyphens and underscores with at least one letter or digit, or nothing.
 *
 * @param namespace - The option as written.
 * @throws When it is given and is not such a word.
 */
export function checkNamespace(
  namespace: unknown,
): asserts namespace is string | undefined {
  if (
    namespace !== undefined &&
    (typeof namespace !== "string" ||
      !/^[A-Za-z0-9_-]*[A-Za-z0-9][A-Za-z0-9_-]*$/.test(namespace))
  ) {
    throw new Error(
      `'namespace' must be a word of letters, digits, hyphens and underscores, such as 'djui'; got ${JSON.stringify(namespace)}`,
    );
  }
}

/**
 * Reads a convention's options object: nothing, or an object whose keys are
 * all options the convention takes. A key set to `undefined` counts as
 * absent.
 *
 * @param options - The options as written.
 * @param keys - The options the convention takes.
 * @returns The options, an empty object when none were given.
 * @throws When the options are not an object, or hold a key that is no
 *   option.
 *
 * @example
 * checkOptions({ namspace: 'djui' }, ['casing', 'namespace']); // throws
 */
export function checkOptions<Options extends object>(
  options: Options | null | undefined,
  keys: readonly (keyof Options & string)[],
): Options {
  if (options === undefined || options === null) {
    return {} as Options;
  }
  if (typeof options !== "object" || Array.isArray(options)) {
    throw new Error(
      `the options must be an object; got ${JSON.stringify(options)}`,
    );
  }
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && !(keys as readonly string[]).includes(key)) {
      throw new Error(
        `'${key}' is not an option; the options are ${keys.map((name) => `'${name}'`).join(", ")}`,
      );
    }
  }
  return options;
}

/**
 * Checks an option that is written into a class as it is, such as a
 * separator: a word of letters, digits, hyphens and underscores.
 *
 * @param value - The option as written.
 * @param label - The option's name, for the error.
 * @param allowEmpty - Whether the empty string is taken too.
 * @throws When the value is given and is not such a word.
 */
export function checkWrittenOption(
  value: unknown,
  label: string,
  allowEmpty = false,
): asserts value is string | undefined {
  if (
    value !== undefined &&
    (typeof value !== "string" ||
      !(allowEmpty ? /^[A-Za-z0-9_-]*$/ : /^[A-Za-z0-9_-]+$/).test(value))
  ) {
    throw new Error(
      `'${label}' must be ${allowEmpty ? "empty or " : ""}a word of letters, digits, hyphens and underscores; got ${JSON.stringify(value)}`,
    );
  }
}
