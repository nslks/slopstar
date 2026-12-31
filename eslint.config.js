import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const BROWSER = [
  "AudioContext",
  "document",
  "fetch",
  "localStorage",
  "navigator",
  "performance",
  "process",
  "requestAnimationFrame",
  "sessionStorage",
  "setInterval",
  "setTimeout",
  "window",
];

export default tseslint.config(
  { ignores: ["**/dist/**", "experiments/**", "packages/shared/src/api.ts"] },
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [...tseslint.configs.strictTypeChecked, reactHooks.configs.flat.recommended],
    languageOptions: { parserOptions: { projectService: true } },
  },
  {
    // Rules must work without a browser. Imports are checked by .dependency-cruiser.js.
    files: ["apps/web/src/domains/*/domain/**/*.ts", "packages/game-engine/src/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: { "no-restricted-globals": ["error", ...BROWSER] },
  },
);
