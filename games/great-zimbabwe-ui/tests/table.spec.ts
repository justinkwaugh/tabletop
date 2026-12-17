import { expect, test, type Page } from '@playwright/test'
import {
    actionCount,
    activePlayer,
    cattleOf,
    expectNoErrors,
    openScenario,
    placeCraftsman,
    pressSquare,
    pressTargets,
    reachableSquares,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

test('a first monument takes one press on a marked start; Undo takes it back, Redo plays it again', async ({
    page
}) => {
    await openScenario(page, 'First monuments')
    const starts = await pressTargets(page).count()
    expect(starts).toBeGreaterThan(3)
    await pressTargets(page).first().dispatchEvent('keydown', { key: 'Enter' })
    await settle(page)
    expect(await actionCount(page)).toBe(1)
    expect(await page.evaluate(() => window.gzSession.gameState.monuments.length)).toBe(1)

    const redo = page.getByRole('button', { name: 'Redo', exact: true })
    await expect(redo).toBeDisabled()
    await undoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(0)
    await expect(pressTargets(page)).toHaveCount(starts)

    await expect(undoButton(page)).toBeDisabled()
    await redo.click()
    await settle(page)
    expect(await actionCount(page)).toBe(1)
    expect(await page.evaluate(() => window.gzSession.gameState.monuments.length)).toBe(1)
    await expect(redo).toBeDisabled()
})

test('Obatala’s player has the second monument in hand without a press, and the turn ends by itself once nothing is left', async ({
    page
}) => {
    await openScenario(page, 'First turn')
    const monuments = () => page.evaluate(() => window.gzSession.gameState.monuments.length)
    const built = await monuments()
    const obatalas = await activePlayer(page)
    await page.getByRole('button', { name: 'Take a card' }).click()
    await page
        .getByTestId('gz-cards')
        .locator('li')
        .filter({ hasText: 'Obatala' })
        .getByRole('button', { name: /^Adore/ })
        .click()
    await settle(page)
    const tile = page.locator('.tile.monument')
    await tile.click()
    await pressTargets(page).nth(3).dispatchEvent('keydown', { key: 'Enter' })
    await settle(page)
    expect(await monuments()).toBe(built + 1)

    await expect(tile).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => window.gzSession.hasLocalSelection)).toBe(false)
    await expect(page.getByText('Build a second monument, or end your turn.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
    expect(await pressTargets(page).count()).toBeGreaterThan(3)

    await undoButton(page).click()
    await settle(page)
    expect(await monuments()).toBe(built)
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await settle(page)
    await pressTargets(page).nth(5).dispatchEvent('keydown', { key: 'Enter' })
    await settle(page)
    expect(await monuments()).toBe(built + 2)
    expect(await activePlayer(page)).not.toBe(obatalas)

    await undoButton(page).click()
    await settle(page)
    expect(await monuments()).toBe(built + 1)
    expect(await activePlayer(page)).toBe(obatalas)
    await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
})

test('a gift goes along the queue of plaques, and a passer moves to their place', async ({
    page
}) => {
    await openScenario(page, 'First gifts')
    const giver = await activePlayer(page)
    const before = await cattleOf(page, giver)
    const give = page.getByTestId('gz-give')
    await page.getByRole('button', { name: 'Bid more' }).click()
    await expect(give).toHaveAccessibleName(/^Bid 2 cattle/)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(give).toHaveAccessibleName(/^Bid 1 cattle/)
    await page.getByRole('button', { name: 'Bid more' }).click()
    const endWith = Number((await give.locator('.after').innerText()).replace('end with', ''))
    await expect(give).toHaveAccessibleName(`Bid 2 cattle, to end with ${endWith}`)
    await give.click()
    await settle(page)
    expect(await cattleOf(page, giver)).toBe(before - 2)
    const onPlaque = await page.evaluate(
        (playerId) =>
            window.gzSession.gameState.generosity?.plaques.find(
                (plaque) => plaque.playerId === playerId
            )?.cattle,
        giver
    )
    expect(before - 2 + (onPlaque ?? 0)).toBe(endWith)
    expect(await page.evaluate(() => window.gzSession.gameState.generosity?.highestGift)).toBe(2)

    const passer = await activePlayer(page)
    await page.getByRole('button', { name: 'Pass', exact: true }).click()
    await settle(page)
    expect(await page.evaluate(() => window.gzSession.gameState.generosity?.passed.length)).toBe(1)
    await expect(page.getByText('plays fourth', { exact: true })).toBeVisible()
    // The next bidder sees the pass as the news above their controls.
    await expect(page.locator('.generosity .last')).toContainText('passed · plays fourth')
    await expect(page.locator('[data-testid^="gz-player-"]').last()).toHaveAttribute(
        'data-testid',
        `gz-player-${passer}`
    )
})

test('a craftsman is chosen, sited and priced; Undo walks back a step at a time', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const before = await actionCount(page)
    const player = await activePlayer(page)
    const cattle = await cattleOf(page, player)

    await page.getByRole('button', { name: /^Potter,/ }).click()
    expect(await pressTargets(page).count()).toBeGreaterThan(10)
    await pressTargets(page).nth(12).dispatchEvent('keydown', { key: 'Enter' })
    const picker = page.getByTestId('gz-placement-picker')
    await expect(picker).toBeVisible()

    await undoButton(page).click()
    await expect(picker).toHaveCount(0)
    expect(await page.evaluate(() => window.gzSession.craftsmanType)).toBe('potter')
    await undoButton(page).click()
    expect(await page.evaluate(() => window.gzSession.tool)).toBeUndefined()
    expect(await actionCount(page)).toBe(before)

    await page.getByRole('button', { name: /^Potter,/ }).click()
    await pressTargets(page).nth(12).dispatchEvent('keydown', { key: 'Enter' })
    await picker.getByRole('button', { name: '2' }).click()
    await settle(page)
    expect(await cattleOf(page, player)).toBe(cattle - 2)
    const placed = await page.evaluate(
        ([id]) =>
            window.gzSession.gameState.craftsmen.filter(
                (craftsman) => craftsman.playerId === id && craftsman.type === 'potter'
            ).length,
        [player]
    )
    expect(placed).toBe(1)
    expect(
        await page.evaluate(
            ([id]) =>
                window.gzSession.gameState
                    .technologiesOf(id)
                    .find((technology) => technology.cardId.startsWith('potter'))?.price,
            [player]
        )
    ).toBe(2)
    await expect(picker).toHaveCount(0)

    await undoButton(page).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before)
})

test('a tile or a square in hand leaves every marked square in reach', async ({ page }) => {
    await openScenario(page, 'Mid game')
    await page.getByRole('button', { name: /^Potter,/ }).click()
    const open = await reachableSquares(page)
    expect(open.length).toBeGreaterThan(10)
    const frame = await page.locator('.board-frame').boundingBox()

    await pressTargets(page).nth(12).dispatchEvent('keydown', { key: 'Enter' })
    await expect(page.getByTestId('gz-placement-picker')).toBeVisible()
    await expect(page.getByRole('button', { name: 'End turn' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Take a card' })).toBeHidden()
    expect(await reachableSquares(page)).toEqual(open)
    expect(await page.locator('.board-frame').boundingBox()).toEqual(frame)

    const reached = await page.evaluate(() => window.gzSession.placement?.reached.length ?? 0)
    expect(reached).toBeGreaterThan(0)
    await expect(page.locator('.reached')).toHaveCount(reached)
    const lying = () =>
        page.evaluate(() => {
            const placement = window.gzSession.placement
            return placement ? `${placement.cell}|${placement.turned}` : ''
        })
    const first = await lying()
    await pressTargets(page).nth(12).dispatchEvent('keydown', { key: 'Enter' })
    expect(await lying()).not.toBe(first)
    await undoButton(page).click()
    await pressTargets(page).nth(12).dispatchEvent('keydown', { key: 'Enter' })
    expect(await lying()).toBe(first)

    const held = await page.evaluate(() => window.gzSession.placement?.cell)
    const other = open.find((id) => id !== `gz-press-${held}`)
    if (!other) throw new Error('No other marked square')
    await page.getByTestId(other).click()
    expect(await page.evaluate(() => window.gzSession.placement?.cell)).not.toBe(held)

    await undoButton(page).click()
    await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()
})

test('pressing a marked monument offers a ritual, which raises it', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const player = await activePlayer(page)
    const cattle = await cattleOf(page, player)
    const cell = await page.evaluate(() => [...window.gzSession.raisable][0])
    const level = await page.evaluate(
        ([at]) => window.gzSession.gameState.monumentAt(at)?.level,
        [cell]
    )
    await pressSquare(page, cell)
    const ritual = page.getByTestId('gz-ritual')
    await expect(ritual).toBeVisible()
    const cost = await page.evaluate(() => window.gzSession.ritual?.cost ?? 0)
    expect(cost).toBeGreaterThan(0)

    await ritual.getByRole('button', { name: `Raise for ${cost} cattle` }).click()
    await settle(page)
    expect(
        await page.evaluate(([at]) => window.gzSession.gameState.monumentAt(at)?.level, [cell])
    ).toBe((level ?? 0) + 1)
    expect(await cattleOf(page, player)).toBe(cattle - cost)
    await expect(ritual).toHaveCount(0)
})

test('pressing a craftsman of the ritual leaves it out, and Undo brings it back', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const cell = await page.evaluate(() => [...window.gzSession.raisable][0])
    await pressSquare(page, cell)
    const makers = () =>
        page.evaluate(() => window.gzSession.ritual?.goods.map((offer) => offer.good.craftsmanId))
    const first = await makers()
    const left = await page.evaluate(() => {
        const session = window.gzSession
        const spare = [...(session.ritual?.spare ?? [])]
        const id = spare.find((part) => part.startsWith('craftsman:'))?.slice('craftsman:'.length)
        return id ? { id, cell: session.gameState.craftsman(id).cell } : undefined
    })
    expect(left).toBeDefined()
    await pressSquare(page, left?.cell ?? '')
    expect(await makers()).not.toContain(left?.id)
    expect(await page.evaluate(() => [...(window.gzSession.ritual?.avoided ?? [])])).toEqual([
        `craftsman:${left?.id}`
    ])

    await undoButton(page).click()
    expect(await makers()).toEqual(first)
    await undoButton(page).click()
    expect(await page.evaluate(() => window.gzSession.ritual)).toBeUndefined()
})

test('every press a ritual offers leaves a ritual that can be held', async ({ page }) => {
    await openScenario(page, 'Late game')
    await pressSquare(page, '6,6')
    const ritual = page.getByTestId('gz-ritual')
    await expect(ritual).toBeVisible()
    for (let step = 0; step < 12; step++) {
        const offered = await page.evaluate(() => {
            const session = window.gzSession
            const parts = [...(session.ritual?.choices ?? []), ...(session.ritual?.spare ?? [])]
            return parts.map((part) => {
                const [kind, id] = part.split(/:(.*)/)
                return {
                    part,
                    used: session.ritual?.used.has(part) ?? false,
                    cell: kind === 'craftsman' ? session.gameState.craftsman(id).cell : id
                }
            })
        })
        expect(offered.length).toBeGreaterThan(0)
        const pressed = offered[(step * 5 + 3) % offered.length]
        await pressSquare(page, pressed.cell)
        const after = await page.evaluate(() => [...(window.gzSession.ritual?.used ?? [])])
        expect(after.includes(pressed.part)).toBe(!pressed.used)
        await expect(ritual.getByRole('button', { name: /^Raise for \d+ cattle$/ })).toBeEnabled()
    }
})

test('a god is taken from the cards, and the requirement moves', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const player = await activePlayer(page)
    await page.getByRole('button', { name: 'Take a card' }).click()
    const cards = page.getByTestId('gz-cards')
    await expect(cards).toBeFocused()
    const gods = cards.locator('ul').first().locator('li')
    const takeable = await gods
        .filter({ has: page.getByRole('button', { name: /^Adore/ }) })
        .count()
    expect(takeable).toBeGreaterThan(0)
    await expect(cards.locator('ul').first().locator('li:not(.dim)')).toHaveCount(takeable)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await cards
        .getByRole('button', { name: /^Adore/ })
        .first()
        .click()
    await settle(page)
    await expect(cards.getByRole('button', { name: /^Adore/ })).toHaveCount(0)
    await expect(cards.locator('ul').first().locator('li:not(.dim)')).toHaveCount(1)
    await expect(cards.locator('ul').nth(1).locator('li:not(.dim)')).toHaveCount(0)
    expect(
        await page.evaluate(([id]) => window.gzSession.gameState.godOf(id), [player])
    ).toBeTruthy()
    await expect(page.getByRole('button', { name: 'Take a card' })).toHaveCount(0)
})

test('the Shaman is taken, then lays a resource where the player presses', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const player = await activePlayer(page)
    const cattle = await cattleOf(page, player)
    await page.getByRole('button', { name: 'Take a card' }).click()
    await page
        .getByTestId('gz-cards')
        .locator('li', { hasText: 'Shaman' })
        .getByRole('button', { name: /Take and use/ })
        .click()
    await pressTargets(page).nth(20).dispatchEvent('keydown', { key: 'Enter' })
    const picker = page.getByTestId('gz-resource-picker')
    await expect(picker).toBeVisible()
    await picker.getByRole('button', { name: /^Wood/ }).click()
    await settle(page)
    expect(await page.evaluate(() => window.gzSession.gameState.resourceTiles.length)).toBe(1)
    expect(await cattleOf(page, player)).toBe(cattle - 2)
    await expect(picker).toHaveCount(0)
})

test('the Nomads may be taken in a turn that builds no monument', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const player = await activePlayer(page)
    await placeCraftsman(page, POTTER, 12, 2)
    await page
        .getByTestId('gz-cards')
        .locator('li', { hasText: 'Nomads' })
        .getByRole('button', { name: /Take and use/ })
        .click()
    await settle(page)
    expect(
        await page.evaluate(
            () =>
                window.gzSession.gameState.specialists.find(
                    (specialist) => specialist.id === 'nomads'
                )?.playerId
        )
    ).toBe(player)
})

test('with a monument in hand, the square under the mouse frames the craftsmen a monument there could use, with their hubs', async ({
    page
}) => {
    await openScenario(page, 'Late game')
    const inReach = page.locator('[data-testid^="gz-in-reach-"]')
    await page.locator('.tile.monument').click()
    await expect(inReach).toHaveCount(0)
    await page.locator('[data-testid="gz-press-0,0"]').hover()
    await expect(page.getByTestId('gz-pointed-site')).toBeVisible()
    await expect(inReach).toHaveCount(3)
    await expect(page.getByTestId('gz-hubs-vesselMaker@9,2')).toHaveText('1 hub')
    await expect(page.getByTestId('gz-hubs-sculptor@9,13')).toHaveText('4 hubs')
    await expect(page.getByTestId('gz-hubs-ivoryCarver@0,16')).toHaveText('7 hubs')
    await expect(page.locator('[data-testid^="gz-in-reach-woodCarver"]')).toHaveCount(0)
    expect(
        await page.evaluate(() =>
            window.gzSession.gameState.craftsmen
                .filter((craftsman) => craftsman.type === 'potter')
                .map((craftsman) => craftsman.id)
        )
    ).not.toEqual([])
    await expect(page.locator('[data-testid^="gz-in-reach-potter"]')).toHaveCount(0)

    await page.locator('[data-testid="gz-press-11,5"]').hover()
    await expect(page.getByTestId('gz-in-reach-vesselMaker@9,2')).toBeVisible()
    await expect(page.getByTestId('gz-hubs-vesselMaker@9,2')).toHaveCount(0)

    await page.locator('.tile.monument').hover()
    await expect(inReach).toHaveCount(0)
    await expect(page.getByTestId('gz-pointed-site')).toHaveCount(0)
})

test('a first monument’s square is filled under the mouse', async ({ page }) => {
    await openScenario(page, 'First monuments')
    await expect(page.getByTestId('gz-pointed-site')).toHaveCount(0)
    await pressTargets(page).first().hover()
    await expect(page.getByTestId('gz-pointed-site')).toBeVisible()
})

test('ending the turn passes play on', async ({ page }) => {
    await openScenario(page, 'Mid game')
    const player = await activePlayer(page)
    await page.getByRole('button', { name: 'End turn' }).click()
    await settle(page)
    expect(await activePlayer(page)).not.toBe(player)
})

test('stepping back through history shows the earlier state with nothing to press', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const end = await actionCount(page)
    await page.getByRole('button', { name: 'step backwards' }).first().click()
    await settle(page)
    expect(await page.evaluate(() => window.gzSession.isViewingHistory)).toBe(true)
    expect(await actionCount(page)).toBeLessThan(end)
    await expect(pressTargets(page)).toHaveCount(0)
    await expect(page.getByTestId('gz-culture')).toHaveCount(0)
})

test('a step shown in history is outlined on the map and filled in the list', async ({ page }) => {
    await openScenario(page, 'Late game')
    await page.getByText('History', { exact: true }).click()
    const latest = (type: string) =>
        page.evaluate(
            (wanted) => window.gzSession.actions.findLast((each) => each.type === wanted)?.index,
            type
        )
    const show = async (index: number | undefined) => {
        expect(index).toBeDefined()
        await page.evaluate((at) => window.gzSession.history.goToActionIndex(at ?? 0), index)
        await settle(page)
    }
    const raise = await latest('RaiseMonument')

    await show(await latest('EndTurn'))
    await expect(page.locator('.line.shown')).toHaveCount(1)

    await show(raise)
    const traced = await page.evaluate(() => window.gzSession.historyTrace.length)
    expect(traced).toBeGreaterThan(2)
    await expect(page.locator('rect.trace')).toHaveCount(traced)
    await expect(page.locator('.line.shown')).toHaveCount(1)
})

test('a history line that changed the map opens the map as it stood, and the table stays put', async ({
    page
}) => {
    await openScenario(page, 'Late game')
    await page.getByText('History', { exact: true }).click()
    const before = await actionCount(page)

    await page.locator('div.line').first().click()
    await expect(page.getByTestId('gz-history-map')).toHaveCount(0)

    await page.locator('button.line.mapped').filter({ hasText: 'Raised to level' }).last().click()
    const map = page.getByTestId('gz-history-map')
    await expect(map).toBeVisible()
    const pieces = await page.evaluate(() => window.gzSession.historyMap?.pieces.length ?? 0)
    expect(pieces).toBeGreaterThan(2)
    await expect(map.locator('rect.picked')).toHaveCount(pieces)
    expect(await page.evaluate(() => window.gzSession.isViewingHistory)).toBe(false)
    expect(await actionCount(page)).toBe(before)

    await map.getByRole('button', { name: 'Close' }).click()
    await expect(map).toHaveCount(0)
})

test('a raise opened from the history lists its goods, and a good pressed is traced on the map', async ({
    page
}) => {
    await openScenario(page, 'Late game')
    await page.getByText('History', { exact: true }).click()
    const before = await actionCount(page)
    const map = page.getByTestId('gz-history-map')
    const goods = map.getByRole('list', { name: 'Goods of the ritual' }).getByRole('button')

    await page.locator('button.line.mapped').filter({ hasText: 'Built a monument' }).last().click()
    await expect(map).toBeVisible()
    await expect(goods).toHaveCount(0)
    await map.getByRole('button', { name: 'Close' }).click()

    await page.locator('button.line.mapped').filter({ hasText: 'Raised to level 3' }).last().click()
    const listed = await page.evaluate(() => window.gzSession.historyMap?.goods.length ?? 0)
    expect(listed).toBeGreaterThan(1)
    await expect(goods).toHaveCount(listed)
    const used = await page.evaluate(() => window.gzSession.historyMap?.pieces.length ?? 0)
    await expect(map.locator('rect.picked')).toHaveCount(used)
    await expect(map.locator('.gz-route')).toHaveCount(0)

    const traced = () =>
        page.evaluate(() => {
            const good = window.gzSession.historyMap?.traced
            return {
                pieces: good?.pieces.length ?? 0,
                lines: (good?.lines.carried.length ?? 0) + (good?.lines.drawn.length ?? 0)
            }
        })
    await goods.nth(1).click()
    await expect(goods.nth(1)).toHaveAttribute('aria-pressed', 'true')
    const second = await traced()
    expect(second.lines).toBeGreaterThan(1)
    await expect(map.locator('.gz-route:not(.casing)')).toHaveCount(second.lines)
    await expect(map.locator('rect.picked')).toHaveCount(second.pieces)

    await goods.nth(0).click()
    await expect(goods.nth(0)).toHaveAttribute('aria-pressed', 'true')
    await expect(goods.nth(1)).toHaveAttribute('aria-pressed', 'false')
    const first = await traced()
    await expect(map.locator('.gz-route:not(.casing)')).toHaveCount(first.lines)

    await goods.nth(0).click()
    await expect(map.locator('.gz-route')).toHaveCount(0)
    await expect(map.locator('rect.picked')).toHaveCount(used)
    expect(await actionCount(page)).toBe(before)

    await map.getByRole('button', { name: 'Close' }).click()
    await page.locator('button.line.mapped').filter({ hasText: 'Raised to level 3' }).last().click()
    await expect(goods.first()).toHaveAttribute('aria-pressed', 'false')
    await expect(map.locator('.gz-route')).toHaveCount(0)
})

const POTTER = { name: 'Potter', type: 'potter' }
const VESSEL_MAKER = { name: 'Vessel maker', type: 'vesselMaker' }

function placedThisTurn(page: Page) {
    return page.evaluate(() => {
        const { gameState } = window.gzSession
        const placed = gameState.cultureTurn().craftsmenPlaced
        return placed.map((id) => gameState.craftsman(id).type)
    })
}

async function placeThree(page: Page) {
    await placeCraftsman(page, POTTER, 12, 2)
    await placeCraftsman(page, POTTER, 3)
    await placeCraftsman(page, VESSEL_MAKER, 20, 3)
}

async function restartTurn(page: Page) {
    await page.getByRole('button', { name: 'Restart turn' }).click()
    const confirm = page.getByRole('dialog', { name: 'Restart turn' })
    await confirm.getByRole('button', { name: 'Restart turn' }).click()
    await settle(page)
}

test('Restart turn takes the whole turn back once confirmed, and a different move leaves the rest to replay', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const before = await actionCount(page)
    const restart = page.getByRole('button', { name: 'Restart turn' })
    const confirm = page.getByRole('dialog', { name: 'Restart turn' })

    await placeCraftsman(page, POTTER, 12, 2)
    await expect(restart).toHaveCount(0)
    await placeCraftsman(page, POTTER, 3)
    await placeCraftsman(page, VESSEL_MAKER, 20, 3)
    expect(await placedThisTurn(page)).toEqual(['potter', 'potter', 'vesselMaker'])

    await restart.click()
    await expect(confirm).toContainText('your last 3 actions')
    await confirm.getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm).toBeHidden()
    expect(await actionCount(page)).toBe(before + 3)

    await restartTurn(page)
    expect(await actionCount(page)).toBe(before)
    await expect(page.getByRole('button', { name: 'Redo', exact: true })).toBeEnabled()

    await placeCraftsman(page, POTTER, 30, 3)
    const replay = page.getByRole('button', { name: 'Replay', exact: true })
    await replay.click()
    const list = page.getByRole('dialog', { name: /^(Redo|Replay) up to$/ })
    await expect(list).toContainText('Replay up to')
    const steps = list.locator('button.step')
    await expect(steps).toHaveCount(2)
    await expect(steps.nth(0)).toContainText('Placed a potter')
    await expect(steps.nth(1)).toContainText('Placed a vessel maker')

    await steps.nth(1).click()
    await settle(page)
    await expect(list).toHaveCount(0)
    expect(await actionCount(page)).toBe(before + 3)
    expect(await placedThisTurn(page)).toEqual(['potter', 'potter', 'vesselMaker'])
    await expect(replay).toHaveCount(0)
})

test('holding Undo lists what it reaches, and a press takes back up to that action', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const before = await actionCount(page)
    await placeThree(page)
    const undo = undoButton(page)
    const list = page.getByRole('dialog', { name: 'Undo up to' })

    await undo.hover()
    await page.mouse.down()
    await page.waitForTimeout(450)
    await expect(list).toBeVisible()
    await page.mouse.up()
    await expect(list).toBeVisible()
    expect(await actionCount(page)).toBe(before + 3)

    const steps = list.locator('button.step')
    await expect(steps.nth(0)).toContainText('placed a vessel maker')
    await expect(steps.nth(1)).toContainText('placed a potter')
    await steps.nth(1).hover()
    await expect(list).toContainText('Takes back 2 actions.')
    await steps.nth(1).click()
    await settle(page)
    await expect(list).toHaveCount(0)
    expect(await actionCount(page)).toBe(before + 1)
    expect(await placedThisTurn(page)).toEqual(['potter'])

    await undo.click()
    await settle(page)
    expect(await actionCount(page)).toBe(before)
})

test('a step is left out of the Redo list, and the rest is replayed without it', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const before = await actionCount(page)
    await placeThree(page)
    await restartTurn(page)

    await page.getByRole('button', { name: 'Redo', exact: true }).press('ArrowDown')
    const list = page.getByRole('dialog', { name: /^(Redo|Replay) up to$/ })
    await expect(list).toContainText('Redo up to')
    await expect(list.locator('button.step')).toHaveCount(3)
    await list.getByRole('button', { name: 'Leave this one out: step 2' }).click()

    await expect(page.getByRole('button', { name: 'Replay', exact: true })).toBeEnabled()
    await expect(list).toContainText('Replay up to')
    const steps = list.locator('button.step')
    await expect(steps).toHaveCount(2)
    await steps.nth(1).click()
    await settle(page)
    expect(await actionCount(page)).toBe(before + 2)
    expect(await placedThisTurn(page)).toEqual(['potter', 'vesselMaker'])
})

test('the ? button opens the player aid over the table and Close puts it away', async ({
    page
}) => {
    await openScenario(page, 'Three players')
    const before = await actionCount(page)
    await page.getByRole('button', { name: 'Player aid' }).click()
    const aid = page.getByTestId('gz-aid')
    await expect(aid).toBeVisible()
    await expect(aid.locator('[aria-current="step"]')).toContainText('Religion and Culture')
    await expect(aid.getByText('Raise monuments')).toBeVisible()
    await expect(aid.getByRole('img', { name: /21 at level 5/ })).toBeVisible()
    await aid.getByRole('button', { name: 'Close' }).click()
    await expect(aid).toHaveCount(0)
    expect(await actionCount(page)).toBe(before)
})

test('the end of the game names the winner and how far past the requirement each came', async ({
    page
}) => {
    await openScenario(page, 'Game end')
    await expect(page.locator('.winner')).toHaveText(/\S+\s+wins/)
    await expect(page.locator('.winner img')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Extra' })).toBeVisible()
    await expect(pressTargets(page)).toHaveCount(0)
})

test('the Rain Ceremony lays water over two squares, one press each', async ({ page }) => {
    await openScenario(page, 'Two players')
    await page.getByRole('button', { name: 'Take a card' }).click()
    await page
        .getByTestId('gz-cards')
        .locator('li', { hasText: 'Rain Ceremony' })
        .getByRole('button', { name: /Take and use/ })
        .click()
    const before = await actionCount(page)
    await pressTargets(page).nth(20).dispatchEvent('keydown', { key: 'Enter' })
    const ends = await page.evaluate(() => [...window.gzSession.rainEnds])
    expect(ends.length).toBeGreaterThan(0)
    await expect(pressTargets(page)).toHaveCount(ends.length)
    expect(await actionCount(page)).toBe(before)
    await pressSquare(page, ends[0])
    expect(await actionCount(page)).toBe(before + 1)
    expect(await page.evaluate(() => window.gzSession.gameState.waterTiles.length)).toBe(1)
})

test('a price is raised from the panel and cannot be chosen lower', async ({ page }) => {
    await openScenario(page, 'Mid game')
    await page.getByRole('button', { name: 'Set prices', exact: true }).click()
    const prices = page.getByTestId('gz-prices')
    const set = prices.getByRole('button', { name: 'Confirm prices' })
    await expect(set).toBeDisabled()
    await prices.getByRole('radio', { name: '3 cattle' }).check()
    await set.click()
    await settle(page)
    await expect(prices).toHaveCount(0)
    expect(
        await page.evaluate(() => window.gzSession.gameState.technologies.map((card) => card.price))
    ).toContain(3)
})

test('a player who is not to play sees whose turn it is, and may press only their own monuments', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByText('Non-active view', { exact: true }).click()
    await expect(page.getByText(/is taking a turn$/)).toBeVisible()
    const mine = await page.evaluate(() => {
        const { gameState, myPlayerId } = window.gzSession
        return gameState.monuments
            .filter((monument) => monument.playerId === myPlayerId)
            .map((monument) => `gz-press-${monument.cell}`)
            .sort()
    })
    expect(mine.length).toBeGreaterThan(0)
    const pressed = await pressTargets(page).evaluateAll((targets) =>
        targets.map((target) => target.getAttribute('data-testid') ?? '').sort()
    )
    expect(pressed).toEqual(mine)
    await expect(page.getByRole('button', { name: 'End turn' })).toHaveCount(0)
})

const planSum = (page: Page) => page.getByTestId('gz-plan-sum')
const planned = (page: Page) => page.getByRole('list', { name: 'Monuments of the plan' })

test('monuments pressed while giving are planned together, and Undo takes back the latest press of plan or gift', async ({
    page
}) => {
    await openScenario(page, 'Gifts under way')
    const before = await actionCount(page)
    const plan = page.getByTestId('gz-plan')
    await expect(plan).toContainText('Press a monument of yours')

    await pressSquare(page, '6,6')
    await expect(planned(page).getByRole('listitem')).toHaveCount(1)
    const alone = await page.evaluate(() => window.gzSession.raisePlan?.cost)
    await pressSquare(page, '14,11')
    await expect(planned(page).getByRole('listitem')).toHaveCount(2)
    await expect(planSum(page)).toContainText('Costs 13 cattle.')
    await expect(planSum(page)).toContainText('This bid leaves you 4, 9 short of it.')
    expect(alone).toBeLessThan(13)
    // The two rituals are drawn at once: a line to a craftsman for each good.
    await expect(page.locator('.gz-route.carried')).toHaveCount(
        await page.evaluate(
            () =>
                window.gzSession.raisePlan?.rituals
                    .flatMap((rite) => rite.goods.map((offer) => (offer.good.input ? 2 : 1)))
                    .reduce((sum, lines) => sum + lines, 0) ?? 0
        )
    )

    const give = page.getByTestId('gz-give')
    await page.getByRole('button', { name: 'Bid more' }).click()
    await expect(give).toContainText('Bid 6')
    await pressSquare(page, '9,2')
    await expect(planned(page)).toContainText('not enough goods reach it')
    await expect(planSum(page)).toContainText('Costs 4 cattle.')

    await undoButton(page).click()
    await expect(planSum(page)).toContainText('Costs 13 cattle.')
    await expect(give).toContainText('Bid 6')
    await undoButton(page).click()
    await expect(give).toContainText('Bid 5')
    await expect(planned(page).getByRole('listitem')).toHaveCount(2)
    await undoButton(page).click()
    await expect(planned(page).getByRole('listitem')).toHaveCount(1)
    await undoButton(page).click()
    await expect(plan).toContainText('Press a monument of yours')
    expect(await page.evaluate(() => window.gzSession.hasLocalSelection)).toBe(false)
    expect(await actionCount(page)).toBe(before)
})

test('a plan made while another gives stays as the gifts end and turns begin, and Clear plan puts it away', async ({
    page
}) => {
    await openScenario(page, 'Gifts under way')
    const before = await actionCount(page)
    const viewOffTurn = async () => {
        await page.getByRole('button', { name: 'Options' }).click()
        await page.getByText('Non-active view', { exact: true }).click()
        await settle(page)
    }
    await viewOffTurn()
    const [first, second] = await page.evaluate(() => [...window.gzSession.planOpen])
    await pressSquare(page, first)
    await pressSquare(page, second)
    await expect(planned(page).getByRole('listitem')).toHaveCount(2)
    await expect(planSum(page)).toContainText('The bids so far leave you')
    const cost = await page.evaluate(() => window.gzSession.raisePlan?.cost)

    await viewOffTurn()
    await expect(planned(page)).toHaveCount(0)
    await page.getByTestId('gz-give').click()
    await settle(page)
    expect(await actionCount(page)).toBeGreaterThan(before)
    await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible()

    await viewOffTurn()
    await expect(planned(page).getByRole('listitem')).toHaveCount(2)
    await expect(planSum(page)).toContainText('You hold')
    expect(await page.evaluate(() => window.gzSession.raisePlan?.cost)).toBe(cost)
    await page.getByRole('button', { name: 'Clear plan' }).click()
    await expect(page.getByTestId('gz-plan')).toContainText('Press a monument of yours')
})

test('a monument the plan leaves nothing for is named with the reason, and costs nothing', async ({
    page
}) => {
    await openScenario(page, 'Late game')
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByText('Non-active view', { exact: true }).click()
    await settle(page)
    const open = await page.evaluate(() => [...window.gzSession.planOpen])
    for (const cell of open) await pressSquare(page, cell)
    await expect(planned(page).getByRole('listitem')).toHaveCount(open.length)
    const plan = await page.evaluate(() => {
        const view = window.gzSession.raisePlan
        return view?.rituals.map((rite) => ({ block: rite.block, cost: rite.cost })) ?? []
    })
    const blocked = plan.filter((rite) => rite.block !== undefined)
    expect(blocked.length).toBeGreaterThan(0)
    expect(blocked.every((rite) => rite.cost === 0)).toBe(true)
    await expect(planned(page)).toContainText(
        /not enough goods reach it|the others take what it needs/
    )
    await expect(page.locator('.choice.line.avoided')).toHaveCount(blocked.length)
})

test('the cards list each craftsman with who sells its good, and a seller’s card opens in full', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    const crafts = page.getByTestId('gz-cards').locator('li.craft')
    await expect(crafts).toHaveCount(7)
    const potter = crafts.filter({ hasText: 'Potter' }).first()
    await expect(potter).not.toBeInViewport()
    await page.getByTestId('gz-cards').getByRole('button', { name: 'Technologies' }).click()
    await expect(potter).toBeInViewport()
    await expect(potter.getByText('Pottery')).toBeVisible()
    const sellers = await page.evaluate(
        () =>
            window.gzSession.gameState.technologies.filter((card) =>
                card.cardId.startsWith('potter')
            ).length
    )
    expect(sellers).toBeGreaterThan(0)
    await expect(potter.locator('.seller')).toHaveCount(sellers)
    await expect(potter.locator('.vr')).toHaveText(/^VR \+\d$/)
    const placed = await page.evaluate(
        () =>
            window.gzSession.gameState.craftsmen.filter((craftsman) => craftsman.type === 'potter')
                .length
    )
    expect(placed).toBeGreaterThan(0)
    const supply = potter.getByRole('img', { name: `${3 - placed} of 3 tiles left` })
    await expect(supply.locator('img')).toHaveCount(3)
    await expect(supply.locator('img.placed')).toHaveCount(placed)
    await potter.locator('.seller').first().click()
    const card = page.getByTestId('gz-card')
    await expect(card.getByRole('heading', { name: 'Potter technology' })).toBeVisible()
    await expect(card.locator('.piece')).toHaveCount(3)
    await expect(card.locator('.piece.placed')).toHaveCount(placed)
})

test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('a monument is lowered onto its square and comes to rest; Undo fades it out', async ({
        page
    }) => {
        await openScenario(page, 'First monuments')
        await page.evaluate(() => {
            const writes: string[] = []
            window.gzPoses = writes
            new MutationObserver((records) => {
                for (const record of records) {
                    if (!(record.target instanceof Element) || !record.attributeName) continue
                    const value = record.target.getAttribute(record.attributeName)
                    writes.push(`${record.attributeName}=${value}`)
                }
            }).observe(document.querySelector('[data-testid=gz-board]') ?? document.body, {
                attributes: true,
                subtree: true,
                attributeFilter: ['transform', 'style']
            })
        })
        const writes = () => page.evaluate(() => window.gzPoses ?? [])
        const moving = page.locator('[data-testid=gz-board] g[transform*="scale"]')
        const faded = page.locator('[data-testid=gz-board] g[style*="opacity"]')

        await pressTargets(page).first().dispatchEvent('keydown', { key: 'Enter' })
        await settle(page)
        expect(await writes()).toContain('transform=translate(0 -38) scale(1.16)')
        await expect(page.locator('[data-testid^="gz-monument-"]')).toHaveCount(1)
        await expect(moving).toHaveCount(0)
        await expect(faded).toHaveCount(0)

        await undoButton(page).click()
        await settle(page)
        expect(await writes()).toContain('style=opacity: 0;')
        await expect(page.locator('[data-testid^="gz-monument-"]')).toHaveCount(0)
        await expect(moving).toHaveCount(0)
    })
})

test('a card in an empire’s panel opens in full, with who holds it and what it does', async ({
    page
}) => {
    await openScenario(page, 'Mid game')
    await page.getByRole('button', { name: /^Potter technology of / }).click()
    const card = page.getByTestId('gz-card')
    await expect(card).toBeVisible()
    await expect(card.getByRole('heading', { name: 'Potter technology' })).toBeVisible()
    await expect(card.getByRole('term')).toHaveText([
        'Held by',
        'Price',
        'VR',
        'Needs',
        'Tile',
        'Scores'
    ])
    await expect(card.getByText('Clay within 3 steps')).toBeVisible()
    await card.getByRole('button', { name: 'Close' }).click()
    await expect(card).toBeHidden()
    expect(await page.evaluate(() => window.gzSession.shownCard)).toBeUndefined()
})
