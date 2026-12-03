import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/postcss.ts"],
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
  external: ["postcss"],
});
