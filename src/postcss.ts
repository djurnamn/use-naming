import type { PluginCreator } from "postcss";

import type { NamingConvention } from "./convention";
import { resolveNamingTokens } from "./naming-tokens";

/** What the plugin is given. */
export interface NamingTokensOptions {
  /** The naming convention the tokens are written with. */
  convention: NamingConvention;
}

/**
 * The PostCSS plugin that writes the naming tokens `:--part()`,
 * `:--modifier()` and `:--state()` in a stylesheet's selectors as the
 * classes a convention gives them. Run it on compiled CSS, where the class a
 * token is written from stands before it: `.tabs:--modifier(solid)`. The
 * selectors of an `@scope` prelude are written too.
 *
 * @throws A PostCSS error at the rule, when a token names nothing or has no
 *   class before it.
 *
 * @example
 * postcss([namingTokens({ convention: bemConvention({ namespace: 'djui' }) })]);
 */
const namingTokens: PluginCreator<NamingTokensOptions> = (options) => {
  const convention = options?.convention;
  if (
    typeof convention !== "object" ||
    convention === null ||
    typeof convention.part !== "function" ||
    typeof convention.modifier !== "function" ||
    typeof convention.state !== "function" ||
    typeof convention.separators !== "object" ||
    convention.separators === null
  ) {
    throw new Error(
      "namingTokens() needs a 'convention', such as bemConvention() from use-bem",
    );
  }
  return {
    postcssPlugin: "use-naming",
    Rule(rule) {
      if (!rule.selector.includes(":--")) {
        return;
      }
      try {
        rule.selector = resolveNamingTokens(rule.selector, convention);
      } catch (error) {
        throw rule.error((error as Error).message, { plugin: "use-naming" });
      }
    },
    AtRule: {
      // The selectors of an @scope prelude name nodes as a rule's do.
      scope(atRule) {
        if (!atRule.params.includes(":--")) {
          return;
        }
        try {
          atRule.params = resolveNamingTokens(atRule.params, convention);
        } catch (error) {
          throw atRule.error((error as Error).message, {
            plugin: "use-naming",
          });
        }
      },
    },
  };
};
namingTokens.postcss = true;

export { namingTokens };
