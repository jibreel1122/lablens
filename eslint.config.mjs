import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

export default [
  // Next.js core-web-vitals + TypeScript recommended (official Next 15 config).
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      ".next/**",
      "build/**",
      "out/**",
      "node_modules/**",
      "data/**",
      "public/**",
      "next-env.d.ts",
      "*.config.*",
      "Dockerfile",
    ],
  },
  {
    // Standard TS convention: an underscore prefix marks an intentionally
    // unused binding (e.g. props kept for a stable component API). The rule
    // stays on — only the documented naming convention is acknowledged.
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { varsIgnorePattern: "^_", argsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // Legacy CommonJS operational scripts (admin bootstrap, OCR smoke) run via
    // `node scripts/xxx.cjs` in the container. Migrating them to ESM or to
    // dynamic imports would change deployment behavior for zero lint value.
    files: ["scripts/**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
];
