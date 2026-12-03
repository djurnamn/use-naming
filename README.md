# use-naming

Convention-neutral class name spelling: how a name is cased, what a naming convention is, and a class name generator that writes with one.

This is the core that [use-bem](https://github.com/djurnamn/use-bem) and [use-suit](https://github.com/djurnamn/use-suit) are built on. If you want BEM or SUIT CSS classes, install one of those. Reach for `use-naming` itself when you're writing a convention of your own, or a tool that has to spell classes the same way at build time as the page does at runtime.

It has no dependencies and no framework code.

## Installation

```bash
npm install use-naming
# or
pnpm add use-naming
# or
yarn add use-naming
```

## Casing

A name is split into words and joined again in a case:

```ts
import { applyCasing, resolveCasing, splitWords } from 'use-naming';

splitWords('HTMLParser');    // ['HTML', 'Parser']
splitWords('is_large-2xl');  // ['is', 'large', '2xl']

applyCasing('iconLabel', resolveCasing('kebab', 'casing'));   // 'icon-label'
applyCasing('icon-label', resolveCasing('pascal', 'casing')); // 'IconLabel'
```

The cases are `'kebab'`, `'snake'`, `'camel'`, `'pascal'` and `'verbatim'`, which returns the name as given. A casing is a case by name, or an object that names the case and what it varies:

| Option | Applies to | Values |
| --- | --- | --- |
| `acronyms` | `'camel'`, `'pascal'` | `'word'` (default, `HtmlParser`) or `'upper'` (`HTMLParser`) |
| `letters` | `'kebab'`, `'snake'` | `'lower'` (default, `icon-label`) or `'upper'` (`ICON-LABEL`) |

```ts
applyCasing(
  'HTMLParser',
  resolveCasing({ case: 'pascal', acronyms: 'upper' }, 'casing'),
); // 'HTMLParser'
```

A word starts where a lower-case letter or a digit meets a capital, so a name with a single capital inside a word doesn't survive a round trip: `iOS` is the words `i` and `OS`, and `userIDs` is `user`, `I` and `Ds`. Give such a part the `'verbatim'` case.

`resolveCasing(casing, label)` checks a casing and fills its options. It throws on a case that doesn't exist, an unknown option, or an option set on a case it doesn't apply to, and the message names `label`. `resolveCasings(casing, defaults)` does the same for a convention's whole `casing` option, one casing per part.

## Conventions

A `NamingConvention` says how the parts of a name become classes. Each writer builds from the class before it:

```ts
interface NamingConvention {
  component(name: string, form?: NameForm): string;
  part(componentClass: string, part: string, form?: NameForm): string;
  modifier(baseClass: string, modifier: string, form?: NameForm): string;
  state(baseClass: string, state: string, form?: NameForm): string;

  partName(part: string, form?: NameForm): string;
  modifierName(modifier: string, form?: NameForm): string;
  stateName(state: string, form?: NameForm): string;

  readonly stateIncludesBase: boolean;
  readonly separators: { readonly part: string; readonly modifier: string };
  read?(className: string): WrittenClass;
}
```

- `partName`, `modifierName` and `stateName` give a name as it is written inside a class, without the class around it.
- `stateIncludesBase` says whether a state's class holds the node's class (`button--disabled`) or is shared by every node in that state (`is-disabled`).
- `separators` are what join a part to its component and a modifier to its base.
- `read`, which is optional, tells what a class written by hand is, for a convention that can tell more than its separators do.

`form` says how much of the convention a name is written with:

| Form | What it does |
| --- | --- |
| `'namespaced'` (default) | The convention's casing, and its namespace in front of a component |
| `'cased'` | The convention's casing, with no namespace added |
| `'exact'` | The name exactly as given |

`checkNamespace`, `checkOptions` and `checkWrittenOption` are the checks both conventions run on their options, for a convention of your own to run the same ones.

## Class name generators

`createClassNamer(convention, component, options)` returns the generator of one component. It is what `createBem` and `createSuit` return:

```ts
import { createClassNamer } from 'use-naming';

const tabs = createClassNamer(convention, 'tabs', {
  form: 'namespaced',
  labels: { convention: 'BEM', component: 'block', part: 'element' },
});

tabs();                                   // the component's class
tabs('tab');                              // a part's class
tabs('tab', { solid: true });             // with a modifier
tabs('tab', undefined, ['selected']);     // with a state
tabs.selector('tab');                     // the same node as a selector
```

- Modifiers and states are each a name, an array of names, or a record whose keys apply when their value is truthy.
- `selector()` returns the base class as a selector, or the modifier classes when any are asked for, since those name the node by themselves. A state written as a class of its own is joined to them: `.tabs__tab.is-selected`.
- `labels` are the convention's own words, used in error messages.

Names may hold letters, digits, hyphens and underscores. Anything else throws.

`escapeIdentifier(identifier)` writes a class as a CSS identifier, as the browser's `CSS.escape` does, and works outside a browser.

## Naming tokens

A naming token stands in a selector for a class the convention writes, so a stylesheet doesn't have to spell the convention out:

| Token | Stands for |
| --- | --- |
| `:--part(name)` | The class of a part of the component |
| `:--modifier(name)` | The class of a modifier of the node |
| `:--state(name)` | The class of a state of the node |

`resolveNamingTokens(selector, convention)` writes them as classes. A token is written from the class before it:

```ts
import { resolveNamingTokens } from 'use-naming';

// With the BEM convention
resolveNamingTokens('.tabs:--part(tab)', convention);                    // '.tabs__tab'
resolveNamingTokens('.tabs:--part(tab):--modifier(solid)', convention);  // '.tabs__tab--solid'
resolveNamingTokens('.tabs:not(:--modifier(bare))', convention);         // '.tabs:not(.tabs--bare)'
resolveNamingTokens('.tabs :--part(tab)', convention);                   // '.tabs .tabs__tab'

// With the SUIT CSS convention
resolveNamingTokens('.Tabs:--part(tab):--state(open)', convention);      // ':where(.Tabs-tab).is-open'
```

- A part takes its component's class and stands in its place. In a compound with no class it is a descendant, and takes the component of the nearest class to its left.
- A modifier takes its node's class and stands in its place. A second modifier on the same node is joined to the first: `.tabs--solid.tabs--wide`.
- Every class a token writes sits next to its node's class, whatever stands between them in the source: `.tabs:hover:--modifier(solid)` is `.tabs--solid:hover`.
- A state is written as a modifier is where the convention writes it with its base. Where the convention writes a class of its own, the state is joined to the node's class, which is wrapped in `:where()` so the selector weighs one class in every convention.
- Inside `:not()`, `:is()`, `:where()` and `:has()`, a token with no class of its own is written from the class the function follows, as a class by itself. `:has()` is about other elements, so a state written as a class of its own is joined to that class there: `.Badge:has(:--state(open))` is `.Badge:has(:where(.Badge).is-open)`, and the same holds in a function nested inside `:has()`.
- A class written by hand is read for what it is. After a modifier's class, a token is written from that class's base and the class stays: `.tabs--solid:--modifier(dense)` is `.tabs--solid.tabs--dense`. A state's class of its own names no node, so a token after it is written from the class before it: `.Tabs.is-open:--modifier(a)` is `.Tabs--a.is-open`.
- Names are written in the convention's casing.

A token that can't be written is an error, never a selector that matches nothing:

- a token that doesn't hold exactly one name of letters, digits, hyphens and underscores, such as `:--modifier(a, b)` or `:--part`;
- a part with no class anywhere before it, or a modifier or state with no class before it in its own compound;
- a part after a modifier, a state or another part in the same compound, such as `.tabs:--modifier(solid):--part(tab)`. Write the part first, or put a space before it for a part inside that node;
- a part after anything else in its compound than the one class it is written from, such as `.tabs:hover:--part(tab)` or `.theme.tabs:--part(tab)`. Write the part first or right after its component's class: `.tabs:--part(tab):hover`;
- a token inside any other function than those four, such as `:host()` or `::slotted()`;
- a part written from a part's or a modifier's class, such as `.tabs__tab:has(:--part(icon))` or `.Tabs-list :--part(tab)`. That class is not a component's, and the result would be `.tabs__tab__icon`. Write `.tabs:--part(tab):has(:--part(icon))`.

How a class is read is the convention's to say, with `read(className)`. Without it, `readWrittenClass(className, separators)` reads a separator of two characters or more: a class holding the modifier separator is a modifier's, one holding the part separator a part's, and any other a component's. BEM adds its state prefix under `state: 'class'`. SUIT CSS reads `is-` as a state, and a hyphen after the component name as a descendant's: in the default pascal case the component name is the first word with a capital, so `Tabs-list` and `djui-Tabs-list` are descendants and `djui-Tabs` is a component.

A third argument, `{ component, base? }`, says where the selector stands, for a caller that knows. Tokens with no class before them are then written from it, and an `&` in the selector is that node: `&:--modifier(solid)` is `.tabs--solid`, inside a function too.

### The PostCSS plugin

`use-naming/postcss` runs the same resolution over a stylesheet. It is for CSS that is already compiled, where Sass has put the class in front of each token:

```ts
import postcss from 'postcss';
import { namingTokens } from 'use-naming/postcss';

postcss([namingTokens({ convention })]);
```

The selectors of an `@scope` prelude are written too. `postcss` is an optional peer dependency, needed only for this entry. use-bem and use-suit each have a plugin of their own that takes the convention's options directly.

### The selector scanner

`scanSelector(selector)` splits a selector into pieces without reading anything inside parentheses, brackets, strings or comments as syntax. Joining the `text` of every piece gives the selector back:

```ts
scanSelector('.tabs:not(.is-open) > .tab');
// [
//   { kind: 'class', text: '.tabs', name: 'tabs' },
//   { kind: 'pseudo', text: ':not(.is-open)', name: 'not', argument: '.is-open' },
//   { kind: 'combinator', text: ' > ' },
//   { kind: 'class', text: '.tab', name: 'tab' },
// ]
```

The kinds are `'class'` (with its unescaped `name`), `'pseudo'` (with its `name` and, for a function, its raw `argument`), `'combinator'`, `'comma'` and `'other'`. `unescapeIdentifier` reads an escaped identifier back as the name it stands for.
