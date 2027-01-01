import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, it } from 'vitest'
import { scenarioFiles } from '../src/lib/testing/scenarios.js'

// Writes the harness's scenarios from the test fixtures: SCENARIOS=write pnpm exec vitest run scripts/scenarios.build.spec.ts
const folder = resolve(import.meta.dirname, '../src/scenarios')

// eslint-disable-next-line turbo/no-undeclared-env-vars -- a manual run's switch
describe.skipIf(process.env.SCENARIOS !== 'write')('the harness scenarios', () => {
    it('writes one file for each', async () => {
        const files = await scenarioFiles()
        mkdirSync(folder, { recursive: true })
        for (const { fileName, contents } of files) {
            writeFileSync(join(folder, fileName), contents)
        }
    }, 600_000)
})
