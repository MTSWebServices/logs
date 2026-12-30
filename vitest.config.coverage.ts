import { defineConfig, mergeConfig } from "vitest/config";
import unit from "./vitest.config.js";
import e2e from "./vitest.config.e2e.js";

export default defineConfig(
    mergeConfig(mergeConfig(unit, e2e), {
        test: {
            coverage: {
                include: ["src/**/*.ts"],
                exclude: ["**/*.spec.ts"],
            },
        },
    }),
);
