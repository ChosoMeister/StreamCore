import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: fileURLToPath(new URL(".", import.meta.url)),
});

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "coverage/**", "dist/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
