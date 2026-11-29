import { expect, test, type Page } from '@playwright/test'
import {
    actionArea,
    createGame,
    failOnPageErrors,
    header,
    map,
    playOpeningsByHand,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

function trackCount(page: Page) {
    return session(page, (s) =>
        s.gameState.railroads.reduce((sum, railroad) => sum + railroad.track.length, 0)
    )
}

function machineState(page: Page) {
    return session(page, (s) => s.gameState.machineState)
}

// The costliest ring on the map, so a track lands on timber, a mine or a city.
async function costliestRing(page: Page) {
    const labels = await map(page)
        .locator('g.ring')
        .evaluateAll((rings) => rings.map((ring) => ring.getAttribute('aria-label') ?? ''))
    expect(labels.length).toBeGreaterThan(0)
    const cost = (label: string) => Number(/\$(\d+)$/.exec(label)?.[1] ?? 0)
    const best = labels.reduce(
        (top, label, index) => (cost(label) > cost(labels[top]) ? index : top),
        0
    )
    return map(page).locator('g.ring').nth(best)
}

test('plays the opening auctions, an Expansion, an Undo, a Development and a Capitalization', async ({
    page
}) => {
    test.setTimeout(120_000)
    await createGame(page)

    // The opening auctions, each won by the first seat to bid.
    await expect(actionArea(page)).toContainText('Initial auction')
    await playOpeningsByHand(page)
    await expect.poll(() => machineState(page)).toBe('ChoosingDecision')
    await expect(header(page)).toHaveText(/Your turn/i)
    const owners = await session(page, (s) => s.gameState.railroads.map((r) => r.owners.length))
    expect(owners.slice(0, 4)).toEqual([1, 1, 1, 1])

    // An Expansion: the railroad chosen, a track built, then taken back with Undo.
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Expansion' }))
    await press(page, actionArea(page).locator('button.railroad').first())
    await expect(actionArea(page)).toContainText(/Build .+ track \(3 left\)/)
    const before = await trackCount(page)
    await press(page, await costliestRing(page))
    await expect.poll(() => trackCount(page)).toBe(before + 1)
    await expect(actionArea(page)).toContainText(/\(2 left\)/)
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await expect.poll(() => trackCount(page)).toBe(before)
    await expect(actionArea(page)).toContainText(/\(3 left\)/)

    // The Expansion played out: three tracks, and it ends itself.
    for (let track = 1; track <= 3; track++) {
        if ((await machineState(page)) !== 'Expanding') break
        await press(page, await costliestRing(page))
        await expect.poll(() => trackCount(page)).toBe(before + track)
    }
    if ((await machineState(page)) === 'Expanding') {
        await press(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    }
    await expect.poll(() => machineState(page)).toBe('ChoosingDecision')

    // A Development on a ringed hex.
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Development' }))
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    const developed = await session(page, (s) => s.gameState.developed.length)
    await press(page, await costliestRing(page))
    await expect.poll(() => session(page, (s) => s.gameState.developed.length)).toBe(developed + 1)

    // A Capitalization: a share offered, then its auction played out.
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Capitalization' }))
    await press(page, actionArea(page).locator('button.offer').first())
    await expect(actionArea(page)).toContainText('Capitalization')
    for (let step = 0; step < 10 && (await machineState(page)) === 'ShareBidding'; step++) {
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect.poll(() => machineState(page)).toBe('ChoosingDecision')
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expect(table(page).locator('.history .entry')).toHaveCount(4 + 3)
})
