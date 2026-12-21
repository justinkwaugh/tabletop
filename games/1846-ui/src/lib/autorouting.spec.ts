import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { expect, it } from 'vitest'
import { assert } from '@tabletop/common'
import { CanonicalValidator, RouteRules1846 } from '@tabletop/1846'
import { Autorouter } from '@tabletop/18xx-autorouter'

it('finds Erie’s late-game routes within a second’s budget, earning at least what was played', async () => {
    const { state, revenue } = JSON.parse(
        await readFile(
            new URL('../../test/fixtures/erie-operating-round-6-2.json', import.meta.url),
            'utf8'
        )
    )
    assert(CanonicalValidator.Check(state), 'The fixture holds an 1846 State')
    const autorouter = await Autorouter.create(
        new Uint8Array(
            await readFile(
                createRequire(import.meta.url).resolve('@tabletop/18xx-autorouter/solver.wasm')
            )
        ).buffer
    )
    // The table's projected and instructed runs allow a second.
    const solution = autorouter.solve(state, RouteRules1846, 'ERIE', { timeLimitMs: 1000 })
    expect(solution.exhaustive).toBe(true)
    expect(solution.result.revenue).toBeGreaterThanOrEqual(revenue)
})
