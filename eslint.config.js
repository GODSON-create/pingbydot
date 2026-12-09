import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

let firebaseRulesConfigs = [];
try {
  const mod = await import("@firebase/eslint-plugin-security-rules");
  const plugin = mod.default ?? mod;
  if (plugin?.configs?.["flat/recommended"]) {
    firebaseRulesConfigs = [plugin.configs["flat/recommended"]];
  }
} catch {
  // Optional Firebase rules ESLint plugin may be absent in offline/locked environments
}

export default tseslint.config(
  {
    ignores: [
      "dist/**/*",
      ".output",
      ".output-mobile",
      ".vinxi",
      "android",
      "ios",
      "scripts",
      ...(firebaseRulesConfigs.length === 0 ? ["**/*.rules"] : []),
    ],
  },
  ...firebaseRulesConfigs,
  eslintPluginPrettier,
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "prettier/prettier": ["warn", { endOfLine: "auto" }],
    },
  },
  {
    files: ["**/*.rules"],
    rules: {
      "prettier/prettier": "off",
    },
  },
);
