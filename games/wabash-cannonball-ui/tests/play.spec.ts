import { expect, test, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    createGame,
    failOnPageErrors,
    header,
    map,
    playOpeningsByHand,
    press,
    session,
    settle,
    table,
    tracks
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

// The costliest pick on the map, so a track lands on timber, a mine or a city.
async function costliestPick(page: Page) {
    const labels = await map(page)
        .locator('g.pick')
        .evaluateAll((picks) => picks.map((pick) => pick.getAttribute('aria-label') ?? ''))
    expect(labels.length).toBeGreaterThan(0)
    const cost = (label: string) => Number(/\$(\d+)$/.exec(label)?.[1] ?? 0)
    const best = labels.reduce(
        (top, label, index) => (cost(label) > cost(labels[top]) ? index : top),
        0
    )
    return map(page).locator('g.pick').nth(best)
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
    const owners = await session(page, (s) =>
        s.gameState.railroads.map((r) => Object.values(r.shares).reduce((a, b) => a + b, 0))
    )
    expect(owners.slice(0, 4)).toEqual([1, 1, 1, 1])

    // An Expansion: the railroad chosen, a track built, then taken back with Undo.
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    await expect(actionArea(page)).toContainText(/Build track · 3 left/)
    const before = await trackCount(page)
    await press(page, await costliestPick(page))
    await expect.poll(() => trackCount(page)).toBe(before + 1)
    await expect(actionArea(page)).toContainText(/2 left/)
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await expect.poll(() => trackCount(page)).toBe(before)
    await expect(actionArea(page)).toContainText(/3 left/)

    // The Expansion played out: three tracks, and it ends itself.
    for (let track = 1; track <= 3; track++) {
        if ((await machineState(page)) !== 'Expanding') break
        await press(page, await costliestPick(page))
        await expect.poll(() => trackCount(page)).toBe(before + track)
    }
    if ((await machineState(page)) === 'Expanding') {
        await press(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    }
    await expect.poll(() => machineState(page)).toBe('ChoosingDecision')

    // A Development on a picked hex.
    await chooseDecision(page, 'Development')
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
    const developed = await session(page, (s) => s.gameState.developed.length)
    await press(page, await costliestPick(page))
    await expect.poll(() => session(page, (s) => s.gameState.developed.length)).toBe(developed + 1)

    // A Capitalization: a share offered, then its auction played out.
    await chooseDecision(page, 'Capitalization')
    await press(page, actionArea(page).locator('button.offer').first())
    await expect(actionArea(page).locator('.band')).toContainText(/offered by/i)
    await expect(tracks(page).locator('.tile.decision.staged')).toHaveAccessibleName(
        /^Capitalization, /
    )
    for (let step = 0; step < 10 && (await machineState(page)) === 'ShareBidding'; step++) {
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect.poll(() => machineState(page)).toBe('ChoosingDecision')
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expect(table(page).locator('.history .entry')).toHaveCount(4 + 3)
})

// Holds the next save open until released, as a slow connection would: the harness's local store
// keeps that save's transaction busy, so the save does not land.
async function holdNextSave(page: Page) {
    await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put
        let held = true
        window.addEventListener('release-save', () => (held = false), { once: true })
        const keepOpen = (store: IDBObjectStore) => {
            if (held) store.count().onsuccess = () => keepOpen(store)
        }
        IDBObjectStore.prototype.put = function (
            this: IDBObjectStore,
            ...args: Parameters<IDBObjectStore['put']>
        ) {
            IDBObjectStore.prototype.put = put
            const request = put.apply(this, args)
            keepOpen(this)
            return request
        }
    })
}

function releaseSave(page: Page) {
    return page.evaluate(() => window.dispatchEvent(new Event('release-save')))
}

test('offers no pick or End expansion while a track’s save is in flight, keeps Undo without undoing the unsaved track, and offers all once it lands', async ({
    page
}) => {
    test.setTimeout(90_000)
    await createGame(page)
    await playOpeningsByHand(page)
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    const picks = map(page).locator('g.pick')
    const endExpansion = actionArea(page).getByRole('button', { name: 'End expansion' })
    const undo = table(page).getByRole('button', { name: 'Undo', exact: true })
    await expect(endExpansion).toBeEnabled()
    await expect(undo).toBeEnabled()
    const before = await trackCount(page)

    await holdNextSave(page)
    await (await costliestPick(page)).click()
    await expect.poll(() => session(page, (s) => s.busy)).toBe(true)
    await expect(picks).toHaveCount(0)
    await expect(endExpansion).toBeDisabled()
    // Undo stays, as popping a stage is local; with nothing staged, it waits on the save.
    await expect(undo).toBeEnabled()
    await undo.click()

    await releaseSave(page)
    await settle(page)
    await expect.poll(() => trackCount(page)).toBe(before + 1)
    await expect(actionArea(page)).toContainText(/2 left/)
    await expect(picks.first()).toBeVisible()
    await expect(endExpansion).toBeEnabled()
    await expect(undo).toBeEnabled()
})
