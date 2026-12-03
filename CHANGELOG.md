# Changelog

## [Unreleased]

## [2.2.0] - 2026-12-03

First release. The version is shared with use-bem and use-suit, which are built on this package and released together with it.

### Added
- Casing: `splitWords`, `resolveCasing`, `resolveCasings` and `applyCasing`, with the cases `'kebab'`, `'snake'`, `'camel'`, `'pascal'` and `'verbatim'`, and the `acronyms` and `letters` options.
- `NamingConvention`, the shape a naming convention has, and `NameForm`, which says whether a name is written exactly as given, in the convention's casing, or with its namespace too.
- `createClassNamer(convention, component, options)`, the class name generator `createBem` and `createSuit` return, with modifiers, states and `selector()`.
- `escapeIdentifier`, which writes a class as a CSS identifier outside a browser.
- `checkNamespace`, `checkOptions` and `checkWrittenOption`, the checks a convention runs on its options.
- `readWrittenClass` and `WrittenClass`, which tell whether a class written by hand is a component's, a part's, a modifier's or a state's, and the optional `read` of a `NamingConvention` for a convention that can tell more than its separators do.
- `resolveNamingTokens(selector, convention)`, which writes the naming tokens `:--part()`, `:--modifier()` and `:--state()` of a selector as the convention's classes. Given the component and node a selector stands on, it also writes tokens with no class before them, and reads an `&` as that node.
- `namingTokens({ convention })` at `use-naming/postcss`, the PostCSS plugin that does the same over a compiled stylesheet. `postcss` is an optional peer dependency.
- `scanSelector` and `unescapeIdentifier`, the selector scanner the resolution is built on.
