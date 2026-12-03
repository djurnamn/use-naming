import { escapeIdentifier } from "./class-namer";
import {
  readWrittenClass,
  type NamingConvention,
  type WrittenClass,
} from "./convention";
import { scanSelector, type SelectorPiece } from "./selector";

/** The pseudo-classes that stand for a class a naming convention writes. */
export const NAMING_TOKENS = ["--part", "--modifier", "--state"] as const;

/** The functional pseudo-classes whose arguments are read for tokens. */
const SELECTOR_FUNCTIONS = ["not", "is", "where", "has"];

/**
 * What a token with no class before it is written from, for a caller that
 * knows where the selector stands.
 */
export interface NamingTokenContext {
  /** The class of the component, which a part is written from. */
  readonly component: string;
  /**
   * The class of the node, which a modifier and a state are written from.
   * Defaults to the component's class.
   */
  readonly base?: string;
}

/** What a token is written from. */
interface Scope {
  /** The class of the component, which a part is written from. */
  readonly component: string;
  /** The class of the node, which a modifier and a state are written from. */
  readonly base: string;
  /**
   * Whether the component is known to be one: it was given, or a part token
   * was already written from it. A class read from the selector is only
   * taken for one.
   */
  readonly known: boolean;
}

const classSelector = (className: string): string =>
  `.${escapeIdentifier(className)}`;

/** The classes written for one node of a compound, in one place. */
interface Node {
  /** Where the node's classes sit in the written selector. */
  readonly index: number;
  /** The node's own class as a selector, when it stands in the compound. */
  own: string | undefined;
  /**
   * The class an `&` stands for, while the node's own selector is that `&`:
   * it is the class a shared state is joined to.
   */
  standsFor: string | undefined;
  /** The classes that hold the base: modifiers, and states written like them. */
  readonly holding: string[];
  /** The states written as classes of their own. */
  readonly shared: string[];
  /** Whether a part token has been written on the node. */
  hasPart: boolean;
}

const hasToken = (text: string): boolean =>
  /:--(?:part|modifier|state)(?![A-Za-z0-9_-])/.test(text);

function resolveList(
  list: string,
  convention: NamingConvention,
  enclosing: Scope | undefined,
  selector: string,
  // The node the selector stands on, as a caller gave it: what an `&` is.
  context: Scope | undefined,
  // Whether `enclosing` is that node, and not the class a function follows.
  isContext = false,
  // Whether the list is the argument of `:has()` or of a function nested in
  // one: it is about other elements than the one `:has()` follows.
  insideHas = false,
): string {
  const written: string[] = [];
  // The compound being read, and the one before it in the same selector.
  let scope = enclosing;
  let left: Scope | undefined;
  let node: Node | undefined;
  // The pieces of the compound being read that stand before the current one.
  let before: SelectorPiece[] = [];

  const read = (className: string): WrittenClass =>
    convention.read?.(className) ??
    readWrittenClass(className, convention.separators);

  const componentOf = (from: Scope, token: string): string => {
    if (!from.known && read(from.component).kind !== "component") {
      throw new Error(
        `'${token}' would be written from '.${from.component}' in '${selector}', which is a part's or a modifier's class; a part is written from its component's class, such as '.tabs${token}'`,
      );
    }
    return from.component;
  };

  /** The node's classes as they stand: every class a token wrote sits here. */
  const write = (target: Node, base: string): void => {
    const shared = target.shared.join("");
    if (target.holding.length > 0) {
      // A class that holds the base names the node by itself.
      written[target.index] = `${target.holding.join("")}${shared}`;
    } else if (target.own !== undefined) {
      // A shared class weighs one class beside the node's own, as a class
      // that holds the base weighs by itself.
      written[target.index] =
        shared === ""
          ? target.own
          : `:where(${target.standsFor ?? target.own})${shared}`;
    } else {
      // The node is not in the selector. On the node a caller gave, and
      // inside `:has()`, a state alone would match any element in that
      // state.
      written[target.index] =
        isContext || insideHas
          ? `:where(${classSelector(base)})${shared}`
          : shared;
    }
  };

  const nodeHere = (): Node => {
    if (node === undefined) {
      node = {
        index: written.length,
        own: undefined,
        standsFor: undefined,
        holding: [],
        shared: [],
        hasPart: false,
      };
      written.push("");
    }
    return node;
  };

  for (const piece of scanSelector(list)) {
    if (piece.kind === "combinator" || piece.kind === "comma") {
      left = piece.kind === "comma" ? undefined : (scope ?? left);
      scope = enclosing;
      node = undefined;
      before = [];
      written.push(piece.text);
      continue;
    }
    // A parenthesis of an `@scope` prelude is around a selector, not in one.
    const preceding = before;
    before = /^[()]+$/.test(piece.text) ? [] : [...preceding, piece];
    if (piece.kind === "class") {
      const reading = read(piece.name);
      if (reading.kind === "state") {
        // A state's class of its own names no node: tokens after it are
        // written from the class the compound already has, or from none.
        written.push(piece.text);
        continue;
      }
      // A modifier's class stays, and a token is written from its base.
      const isModifier = reading.kind === "modifier";
      scope = {
        component: piece.name,
        base: isModifier ? reading.base : piece.name,
        known: false,
      };
      node = {
        index: written.length,
        own: piece.text,
        standsFor: undefined,
        holding: isModifier ? [piece.text] : [],
        shared: [],
        hasPart: false,
      };
      written.push(piece.text);
      continue;
    }
    if (piece.kind !== "pseudo") {
      if (piece.text === "&" && context !== undefined) {
        // The node the selector stands on: tokens are written from it as
        // from its class, and it stays an `&` where none is.
        scope = context;
        node = {
          index: written.length,
          own: piece.text,
          standsFor: classSelector(context.base),
          holding: [],
          shared: [],
          hasPart: false,
        };
      }
      written.push(piece.text);
      continue;
    }

    const isToken = (NAMING_TOKENS as readonly string[]).includes(piece.name);
    if (piece.argument === undefined) {
      if (isToken) {
        throw new Error(
          `'${piece.text}' names nothing in '${selector}'; write the name in parentheses, such as '${piece.text}(tab)'`,
        );
      }
      written.push(piece.text);
      continue;
    }
    if (SELECTOR_FUNCTIONS.includes(piece.name.toLowerCase())) {
      written.push(
        hasToken(piece.argument)
          ? `:${piece.name}(${resolveList(piece.argument, convention, scope ?? left, selector, context, false, insideHas || piece.name.toLowerCase() === "has")})`
          : piece.text,
      );
      continue;
    }
    if (!isToken) {
      if (hasToken(piece.argument)) {
        throw new Error(
          `'${piece.text}' holds a naming token in '${selector}', and tokens are only written inside ':not()', ':is()', ':where()' and ':has()'`,
        );
      }
      written.push(piece.text);
      continue;
    }

    const name = piece.argument.trim();
    if (name === "") {
      throw new Error(`'${piece.text}' names nothing in '${selector}'`);
    }
    if (!/^[A-Za-z0-9_-]+$/.test(name)) {
      throw new Error(
        `'${piece.text}' in '${selector}' does not hold a name; a name is one word of letters, digits, hyphens and underscores, and each token takes one`,
      );
    }

    if (piece.name === "--part") {
      // A part in a compound with no class is a descendant of the nearest
      // class to its left, and takes that class's component.
      const from = scope ?? left;
      if (from === undefined) {
        throw new Error(
          `'${piece.text}' has no class before it in '${selector}'; a part is written from its component's class, such as '.tabs${piece.text}'`,
        );
      }
      if (node?.hasPart) {
        throw new Error(
          `'${piece.text}' follows another part in its compound in '${selector}'; a node is one part`,
        );
      }
      if (node !== undefined && node.holding.length + node.shared.length > 0) {
        throw new Error(
          `'${piece.text}' follows a modifier or a state in its compound in '${selector}'; write the part first, such as '.tabs${piece.text}:--modifier(solid)', or put a space before it for a part inside that node`,
        );
      }
      const isAfterItsClass =
        preceding.length === 1 &&
        (preceding[0].kind === "class" || preceding[0].text === "&");
      if (preceding.length > 0 && !isAfterItsClass) {
        throw new Error(
          `'${piece.text}' follows '${preceding.map((earlier) => earlier.text).join("")}' in its compound in '${selector}'; write the part first or right after its component's class, such as '.tabs${piece.text}:hover'`,
        );
      }
      const component = componentOf(from, piece.text);
      const partClass = convention.part(component, name);
      const target = nodeHere();
      target.own = classSelector(partClass);
      target.standsFor = undefined;
      target.hasPart = true;
      scope = { component, base: partClass, known: true };
      write(target, partClass);
      continue;
    }

    if (scope === undefined) {
      throw new Error(
        `'${piece.text}' has no class before it in its compound in '${selector}'; a ${piece.name.slice(2)} is written from the class it follows, such as '.tabs${piece.text}'`,
      );
    }
    const target = nodeHere();
    if (piece.name === "--state" && !convention.stateIncludesBase) {
      target.shared.push(classSelector(convention.state(scope.base, name)));
    } else {
      target.holding.push(
        classSelector(
          piece.name === "--modifier"
            ? convention.modifier(scope.base, name)
            : convention.state(scope.base, name),
        ),
      );
    }
    write(target, scope.base);
  }
  return written.join("");
}

/**
 * Writes the naming tokens of a selector as the classes a convention gives
 * them. A token is written from the class before it in its compound:
 *
 * - `:--part(name)` takes the component's class and stands in its place:
 *   `.tabs:--part(tab)` is `.tabs__tab`. In a compound with no class it is a
 *   descendant, and takes the component of the nearest class to its left:
 *   `.tabs :--part(tab)` is `.tabs .tabs__tab`;
 * - `:--modifier(name)` takes the node's class and stands in its place:
 *   `.tabs__tab:--modifier(solid)` is `.tabs__tab--solid`. A second one on
 *   the same node is joined to the first, wherever it stands in the
 *   compound: `.tabs:--modifier(a):hover:--modifier(b)` is
 *   `.tabs--a.tabs--b:hover`;
 * - `:--state(name)` does the same where the convention writes a state with
 *   its base. Where it writes a class of its own, the state is joined to the
 *   node's class, which is wrapped so the selector weighs one class:
 *   `.Tabs-tab:--state(open)` is `:where(.Tabs-tab).is-open`.
 *
 * A class written by hand is read for what it is. After a modifier's class a
 * token is written from that class's base and the class stays:
 * `.tabs--solid:--modifier(dense)` is `.tabs--solid.tabs--dense`. A state's
 * class of its own names no node, so a token after it is written from the
 * class before it: `.Tabs.is-open:--modifier(a)` is `.Tabs--a.is-open`.
 *
 * Inside `:not()`, `:is()`, `:where()` and `:has()`, a token with no class
 * of its own before it is written from the class the function follows, as a
 * class by itself: `.tabs:not(:--modifier(bare))` is
 * `.tabs:not(.tabs--bare)`. Inside `:has()`, which is about other elements, a
 * state written as a class of its own is joined to that class:
 * `.Badge:has(:--state(open))` is `.Badge:has(:where(.Badge).is-open)`, in a
 * function nested inside it too. Each
 * name is written in the convention's casing.
 * A selector without tokens comes back unchanged.
 *
 * @param selector - The selector, or selector list.
 * @param convention - The naming convention.
 * @param context - The component and node the selector stands in, for
 *   tokens with no class before them, which are then written as if the
 *   node's class stood before them. An `&` is then that node, inside a
 *   function too: `&:--modifier(a)` is `.B--a`, `&:--state(open)` under a
 *   convention with states of their own is `:where(.B).is-open`, and an `&`
 *   no token is written from stays an `&`. Without it such a part token takes the
 *   class to its left, and such a modifier or state token is an error.
 * @returns The selector with every token written as a class.
 * @throws When a token holds anything but one name, has no class to be
 *   written from, or stands inside another function than those four; when a
 *   part follows a modifier, a state or another part in its compound, or
 *   anything but the one class or `&` it is written from; and
 *   when a part is written from a class the convention reads as a part's
 *   or a modifier's, and not a component's.
 *
 * @example
 * resolveNamingTokens('.tabs:--part(tab):--modifier(solid)', bemConvention());
 * // '.tabs__tab--solid'
 */
export function resolveNamingTokens(
  selector: string,
  convention: NamingConvention,
  context?: NamingTokenContext,
): string {
  if (!hasToken(selector)) {
    return selector;
  }
  const enclosing = context && {
    component: context.component,
    base: context.base ?? context.component,
    known: true,
  };
  return resolveList(
    selector,
    convention,
    enclosing,
    selector,
    enclosing,
    true,
  );
}
