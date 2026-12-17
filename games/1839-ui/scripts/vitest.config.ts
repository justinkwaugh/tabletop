import { defineProject } from 'vitest/config'

// Runs the scenario generator alone: pnpm exec vitest run --config scripts/vitest.config.ts
export default defineProject({
    root: new URL('..', import.meta.url).pathname,
    test: { include: ['scripts/*.spec.ts'], testTimeout: 600_000 }
})
