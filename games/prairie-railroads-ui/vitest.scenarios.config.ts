import { defineProject } from 'vitest/config'
import unit from './vitest.config.js'

// Writes the dev harness's scenarios into src/scenarios: the unit tests' setup, running only the
// scenario builder.
export default defineProject({
    ...unit,
    test: { ...unit.test, include: ['src/lib/testing/scenarios.build.ts'] }
})
