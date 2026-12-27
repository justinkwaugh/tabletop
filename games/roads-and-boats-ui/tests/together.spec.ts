import { expect, test, type Page } from '@playwright/test'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    Good,
    TransporterKind,
    type MoveGoods,
    type RoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import {
    DESK,
    PHONE,
    actionCount,
    expectNoErrors,
    openScenario,
    placeTransporter,
    settle,
    watchErrors
} from './harness.js'

test.use(DESK)
test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const stone = (count: number) => [{ good: Good.Stone, count }]

function add(state: RoadsAndBoatsGameState, kind: TransporterKind, place: string, id = 'ann:12') {
    const transporter = { id, playerId: 'ann', kind, place, cargo: [] }
    state.transporters.push(transporter)
    return transporter
}

function doubtTheOrder(state: RoadsAndBoatsGameState, playerId: string) {
    for (const player of state.players) {
        if (player.playerId === playerId) player.acceptsOrder = false
    }
}

const cargoOf = (page: Page, id: string) =>
    page.evaluate((one) => window.roadsSession.gameState.transporter(one).cargo, id)

test('a transporter that carries another still lays bricks', async ({ page }) => {
    await openScenario(page, 'Lay bricks', (state) => {
        const [donkey] = state.transporters
        add(state, TransporterKind.Wagon, donkey.place)
        Object.assign(donkey, { aboard: 'ann:12', cargo: [] })
    })
    const bricks = () => page.evaluate(() => window.roadsSession.gameState.wonder.length)
    const before = await bricks()
    await page.getByRole('button', { name: 'Lay a brick' }).click()
    await settle(page)
    expect(await bricks()).toBe(before + 1)
})

test('a transporter that carries another still builds', async ({ page }) => {
    await openScenario(page, 'Building', (state) => {
        placeTransporter(state, 'ann:8', { place: '1,8/0', cargo: [] })
        state.ground['1,8/0'] = [{ good: Good.Boards, count: 3 }, ...stone(3)]
        Object.assign(add(state, TransporterKind.Donkey, '1,8/0'), { aboard: 'ann:8' })
    })
    await page.evaluate(() => window.roadsSession.lookAt('1,8'))
    await page.getByRole('button', { name: /^Sawmill, for/ }).click()
    await settle(page)
    const built = () =>
        page.evaluate(() =>
            window.roadsSession.gameState.buildingsOn('1,8').map(({ type }) => type)
        )
    expect(await built()).toEqual(['sawmill'])
})

test('the manager starts work without waiting for anybody', async ({ page }) => {
    await openScenario(page, 'Share a manager', (state) => {
        state.turnManager.turnOrder.reverse()
        for (const { playerId } of state.players) doubtTheOrder(state, playerId)
    })
    await page.getByRole('button', { name: 'Use the manager' }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(1)
    await expect(page.getByText(/^Players ahead of you could still come here\./)).toBeVisible()
})

test('a chosen payer pays for a bridge, whichever bank it stands on', async ({ page }) => {
    await openScenario(page, 'Building', (state) => {
        placeTransporter(state, 'ann:8', { place: '0,5/0', cargo: stone(3) })
        placeTransporter(state, 'ann:10', { place: '0,5/1', cargo: stone(2) })
    })
    await page.evaluate(() => window.roadsSession.lookAt('0,5'))
    await page.getByRole('button', { name: 'the wagon with 2 stone', exact: true }).click()
    await page.evaluate(() => {
        const { construction } = window.roadsSession
        const bridge = construction.lines.find(({ kind }) => kind === 'bridge')
        if (bridge) void construction.layLine(bridge)
    })
    await settle(page)
    expect(await actionCount(page)).toBe(1)
    expect(await cargoOf(page, 'ann:8')).toEqual(stone(3))
    expect(await cargoOf(page, 'ann:10')).toEqual(stone(1))
})

test('a docked boat waits for who may still come to the sea beside it', async ({ page }) => {
    await openScenario(page, 'Building', (state) => {
        placeTransporter(state, 'ann:9', { place: '3,6/0', dock: 1, cargo: [] })
        placeTransporter(state, 'ben:10', { place: '3,7/0' })
        state.ground['3,6/0'] = [{ good: Good.Boards, count: 4 }, ...stone(4)]
        doubtTheOrder(state, 'ben')
    })
    await page.evaluate(() => window.roadsSession.lookAt('3,6'))
    await page.getByRole('button', { name: /^Sawmill, for/ }).click()
    await expect(page.getByText('is ahead of you and could still come there.')).toBeVisible()
    expect(await actionCount(page)).toBe(0)
    await page.getByRole('button', { name: 'Wait', exact: true }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(1)
})

test('an Undo by another player leaves what this player has in hand', async ({ page }) => {
    await openScenario(page, 'Building')
    const checksum = () => page.evaluate(() => window.roadsSession.gameState.actionChecksum)
    const before = await checksum()
    const unload: MoveGoods = {
        id: 'unload',
        type: ActionType.MoveGoods,
        source: ActionSource.User,
        gameId: await page.evaluate(() => window.roadsSession.gameState.gameId),
        playerId: 'ben',
        transporterId: 'ben:6',
        from: 'ben:6',
        to: '1,0/0',
        goods: stone(1)
    }
    await page.evaluate((action) => window.roadsSession.applyAction(action), unload)
    await expect.poll(checksum).not.toBe(before)
    await settle(page)
    await page.evaluate(() => {
        const { cargo, gameState } = window.roadsSession
        cargo.take(gameState.transporter('ann:10'))
    })
    // The way the server tells of it, which has no public door.
    await page.evaluate(
        `window.roadsSession.reconciliation.replace({ startIndex: 0, actions: [] }, ${before})`
    )
    await expect.poll(checksum).toBe(before)
    await settle(page)
    expect(await page.evaluate(() => window.roadsSession.cargo.hand?.id)).toBe('ann:10')
})

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('goods go from one raft to another of the same player at sea', async ({ page }) => {
            await openScenario(page, 'Movement', (state) => {
                placeTransporter(state, 'ann:9', { place: '3,3/0' })
                add(state, TransporterKind.Raft, '3,3/0')
            })
            await page.getByRole('button', { name: 'Choose the raft at sea' }).click()
            await page.getByRole('button', { name: 'Load clay, 2 here' }).click()
            await settle(page)
            expect(await cargoOf(page, 'ann:9')).toEqual([{ good: Good.Clay, count: 1 }])
            expect(await cargoOf(page, 'ann:12')).toEqual([{ good: Good.Clay, count: 1 }])
        })
    })
}
