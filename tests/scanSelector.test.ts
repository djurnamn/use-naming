import { describe, expect, it } from "vitest";

import { scanSelector, unescapeIdentifier } from "../src/index";

const kinds = (selector: string): string[] =>
  scanSelector(selector).map((piece) => `${piece.kind}:${piece.text}`);

describe("scanSelector", () => {
  it("splits a selector into compounds' pieces and combinators", () => {
    expect(scanSelector(".tabs:not(.is-open) > .tab")).toEqual([
      { kind: "class", text: ".tabs", name: "tabs" },
      {
        kind: "pseudo",
        text: ":not(.is-open)",
        name: "not",
        argument: ".is-open",
      },
      { kind: "combinator", text: " > " },
      { kind: "class", text: ".tab", name: "tab" },
    ]);
  });

  it("reads every kind of piece", () => {
    expect(kinds("a#b.c[d='e f']::before:hover, *~&")).toEqual([
      "other:a",
      "other:#b",
      "class:.c",
      "other:[d='e f']",
      "pseudo:::before",
      "pseudo::hover",
      "comma:, ",
      "other:*",
      "combinator:~",
      "other:&",
    ]);
  });

  it("gives a token its name and argument", () => {
    expect(scanSelector(":--part( tab )")).toEqual([
      {
        kind: "pseudo",
        text: ":--part( tab )",
        name: "--part",
        argument: " tab ",
      },
    ]);
  });

  it("does not read parentheses, brackets, strings or comments as syntax", () => {
    expect(kinds(":is(:not(.a, .b), .c) .d")).toEqual([
      "pseudo::is(:not(.a, .b), .c)",
      "combinator: ",
      "class:.d",
    ]);
    expect(kinds('[data-x=") , ."] .a')).toEqual([
      'other:[data-x=") , ."]',
      "combinator: ",
      "class:.a",
    ]);
    expect(kinds(':has([title="a)b"]) .a')).toEqual([
      'pseudo::has([title="a)b"])',
      "combinator: ",
      "class:.a",
    ]);
    expect(kinds(".a/* , .b */.c")).toEqual([
      "class:.a",
      "other:/* , .b */",
      "class:.c",
    ]);
    expect(kinds(":not(\\).a) .b")).toEqual([
      "pseudo::not(\\).a)",
      "combinator: ",
      "class:.b",
    ]);
  });

  it("reads an escaped class as the name it stands for", () => {
    expect(scanSelector(".sm\\:flex.\\32 xl")).toEqual([
      { kind: "class", text: ".sm\\:flex", name: "sm:flex" },
      { kind: "class", text: ".\\32 xl", name: "2xl" },
    ]);
  });

  it.each([
    ".tabs:not(.is-open) > .tab",
    "  .a ,\n .b  ",
    "a#b.c[d='e f']::before:hover, *~&",
    ":nth-child(2n + 1 of .a):--part(x)",
    ".a:not(.b",
    "50%",
    "",
  ])("loses nothing of %j", (selector) => {
    expect(
      scanSelector(selector)
        .map((piece) => piece.text)
        .join(""),
    ).toBe(selector);
  });
});

describe("unescapeIdentifier", () => {
  it.each([
    ["tabs__tab", "tabs__tab"],
    ["\\32 xl", "2xl"],
    ["sm\\:flex", "sm:flex"],
    ["\\e5 ngra", "ångra"],
    ["a\\110000 b", "a\uFFFDb"],
    ["a\\0 b", "a\uFFFDb"],
    ["a\\d800 b", "a\uFFFDb"],
  ])("reads %s as %s", (identifier, expected) => {
    expect(unescapeIdentifier(identifier)).toBe(expected);
  });
});
