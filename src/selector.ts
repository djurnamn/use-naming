/**
 * One piece of a selector, as {@link scanSelector} reads it. Joining the
 * `text` of every piece gives the selector back unchanged.
 *
 * - `'class'`: a class selector, with its `name` unescaped;
 * - `'pseudo'`: a pseudo-class or pseudo-element, with its `name` (no
 *   colons) and, when it is written as a function, the raw text between its
 *   parentheses as `argument`;
 * - `'combinator'`: what separates two compounds, the whitespace around it
 *   included; whitespace alone is the descendant combinator;
 * - `'comma'`: what separates two selectors of a list, with the whitespace
 *   around it;
 * - `'other'`: anything else: a type, an id, an attribute selector, `&`,
 *   `*`, a comment.
 */
export type SelectorPiece =
  | { readonly kind: "class"; readonly text: string; readonly name: string }
  | {
      readonly kind: "pseudo";
      readonly text: string;
      readonly name: string;
      readonly argument?: string;
    }
  | { readonly kind: "combinator" | "comma" | "other"; readonly text: string };

const isWhitespace = (character: string): boolean =>
  character === " " ||
  character === "\t" ||
  character === "\n" ||
  character === "\r" ||
  character === "\f";

const isIdentifierCharacter = (character: string): boolean =>
  /[A-Za-z0-9_-]/.test(character) || character.charCodeAt(0) >= 0x80;

/** The index after the string that opens at `start` with a quote. */
function endOfString(selector: string, start: number): number {
  const quote = selector.charAt(start);
  let index = start + 1;
  while (index < selector.length) {
    const character = selector.charAt(index);
    if (character === "\\") {
      index += 2;
    } else if (character === quote) {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return selector.length;
}

/**
 * The index after the bracket that closes the one opening at `start`, with
 * nested brackets, strings, escapes and comments read as what they are.
 */
function endOfBlock(selector: string, start: number): number {
  const open = selector.charAt(start);
  const close = open === "(" ? ")" : "]";
  let depth = 0;
  let index = start;
  while (index < selector.length) {
    const character = selector.charAt(index);
    if (character === "\\") {
      index += 2;
    } else if (character === '"' || character === "'") {
      index = endOfString(selector, index);
    } else if (character === "/" && selector.charAt(index + 1) === "*") {
      const end = selector.indexOf("*/", index + 2);
      index = end === -1 ? selector.length : end + 2;
    } else {
      if (character === open) {
        depth += 1;
      } else if (character === close) {
        depth -= 1;
        if (depth === 0) {
          return index + 1;
        }
      }
      index += 1;
    }
  }
  return selector.length;
}

/** The index after the identifier that starts at `start`, escapes included. */
function endOfIdentifier(selector: string, start: number): number {
  let index = start;
  while (index < selector.length) {
    const character = selector.charAt(index);
    if (character === "\\") {
      // A hexadecimal escape runs for up to six digits and takes one
      // whitespace character after it; any other escape is one character.
      const hexadecimal = /^[0-9A-Fa-f]{1,6}[ \t\n\r\f]?/.exec(
        selector.slice(index + 1, index + 8),
      );
      index += hexadecimal ? 1 + hexadecimal[0].length : 2;
    } else if (isIdentifierCharacter(character)) {
      index += 1;
    } else {
      break;
    }
  }
  return Math.min(index, selector.length);
}

/**
 * Reads an identifier as the name it stands for, with its escapes undone:
 * `\32 xl` is `2xl`, and `a\:b` is `a:b`. An escape of zero, of a surrogate
 * or of a number past the last code point reads as U+FFFD, as CSS reads it.
 */
export function unescapeIdentifier(identifier: string): string {
  return identifier.replace(
    /\\(?:([0-9A-Fa-f]{1,6})[ \t\n\r\f]?|([\s\S]))/g,
    (_match, hexadecimal: string | undefined, character: string) => {
      if (hexadecimal === undefined) {
        return character;
      }
      const codePoint = parseInt(hexadecimal, 16);
      const isReadable =
        codePoint !== 0 &&
        codePoint <= 0x10ffff &&
        (codePoint < 0xd800 || codePoint > 0xdfff);
      return isReadable ? String.fromCodePoint(codePoint) : "\uFFFD";
    },
  );
}

/**
 * Splits a selector, or a selector list, into its pieces, without reading
 * anything inside parentheses, brackets, strings or comments as selector
 * syntax. A functional pseudo-class comes back as one piece with its raw
 * argument, to be scanned again where it holds selectors.
 *
 * @example
 * scanSelector('.tabs:not(.is-open) > .tab');
 * // [
 * //   { kind: 'class', text: '.tabs', name: 'tabs' },
 * //   { kind: 'pseudo', text: ':not(.is-open)', name: 'not', argument: '.is-open' },
 * //   { kind: 'combinator', text: ' > ' },
 * //   { kind: 'class', text: '.tab', name: 'tab' },
 * // ]
 */
export function scanSelector(selector: string): SelectorPiece[] {
  const pieces: SelectorPiece[] = [];
  let index = 0;
  while (index < selector.length) {
    const character = selector.charAt(index);
    const start = index;

    if (
      isWhitespace(character) ||
      character === ">" ||
      character === "+" ||
      character === "~" ||
      character === ","
    ) {
      let isComma = false;
      while (index < selector.length) {
        const next = selector.charAt(index);
        if (next === ",") {
          isComma = true;
        } else if (
          !isWhitespace(next) &&
          next !== ">" &&
          next !== "+" &&
          next !== "~"
        ) {
          break;
        }
        index += 1;
      }
      pieces.push({
        kind: isComma ? "comma" : "combinator",
        text: selector.slice(start, index),
      });
    } else if (character === ".") {
      index = endOfIdentifier(selector, index + 1);
      pieces.push({
        kind: "class",
        text: selector.slice(start, index),
        name: unescapeIdentifier(selector.slice(start + 1, index)),
      });
    } else if (character === ":") {
      const nameStart =
        selector.charAt(index + 1) === ":" ? index + 2 : index + 1;
      const nameEnd = endOfIdentifier(selector, nameStart);
      const name = selector.slice(nameStart, nameEnd);
      if (selector.charAt(nameEnd) === "(") {
        index = endOfBlock(selector, nameEnd);
        const closed =
          selector.charAt(index - 1) === ")" && index - 1 > nameEnd;
        pieces.push({
          kind: "pseudo",
          text: selector.slice(start, index),
          name,
          argument: selector.slice(nameEnd + 1, closed ? index - 1 : index),
        });
      } else {
        index = nameEnd;
        pieces.push({
          kind: "pseudo",
          text: selector.slice(start, index),
          name,
        });
      }
    } else {
      if (character === "[") {
        index = endOfBlock(selector, index);
      } else if (character === "/" && selector.charAt(index + 1) === "*") {
        const end = selector.indexOf("*/", index + 2);
        index = end === -1 ? selector.length : end + 2;
      } else if (character === '"' || character === "'") {
        index = endOfString(selector, index);
      } else if (character === "\\" || isIdentifierCharacter(character)) {
        index = endOfIdentifier(selector, index);
      } else if (character === "#") {
        index = endOfIdentifier(selector, index + 1);
      } else {
        index += 1;
      }
      pieces.push({ kind: "other", text: selector.slice(start, index) });
    }
  }
  return pieces;
}
