import { expect, test, type Locator, type Page } from '@playwright/test'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    Good,
    IRRIGATION_BRICK,
    TransporterKind,
    type MoveGoods,
    type RoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import { playedTogether } from '../src/testing/playedTogether.js'
import {
    DESK,
    PHONE,
    actionCount,
    expectNoErrors,
    openScenario,
    placeTransporter,
    pressAt,
    pressTile,
    settle,
    watchErrors
} from './harness.js'
import { cargoOf, sitAs } from './seats.js'

const NARROW = { ...PHONE, viewport: { width: 360, height: 720 } }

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

test('the badge of the player whose turn it is holds the whole possessive', async ({ page }) => {
    await openScenario(page, 'Dried up sea')
    await sitAs(page, 'ann')
    await expect(page.locator('.whose b')).toHaveText('ProfessorPlumbob’s')
    await expect(page.locator('.whose')).toHaveText('ProfessorPlumbob’s turn')
})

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
        playedTogether(state)
        state.turnManager.turnOrder.reverse()
        for (const { playerId } of state.players) doubtTheOrder(state, playerId)
    })
    await page.getByRole('button', { name: 'Use the manager' }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(1)
    await expect(page.getByText(/^Others could still come here first\./)).toBeVisible()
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
        playedTogether(state)
        placeTransporter(state, 'ann:9', { place: '3,6/0', dock: 1, cargo: [] })
        placeTransporter(state, 'ben:10', { place: '3,7/0' })
        state.ground['3,6/0'] = [{ good: Good.Boards, count: 4 }, ...stone(4)]
        doubtTheOrder(state, 'ben')
    })
    await page.evaluate(() => window.roadsSession.lookAt('3,6'))
    await page.getByRole('button', { name: /^Sawmill, for/ }).click()
    await expect(page.getByText('can still ask for a new order of play.')).toBeVisible()
    expect(await actionCount(page)).toBe(0)
    await page.getByRole('button', { name: 'Wait', exact: true }).click()
    await settle(page)
    expect(await actionCount(page)).toBe(1)
})

test('an Undo by another player leaves what this player has in hand', async ({ page }) => {
    await openScenario(page, 'Building', playedTogether)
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

        test('the ground shows all that is on the mint, and the work under it', async ({
            page
        }) => {
            await openScenario(page, 'Call for order')
            await page.evaluate(() => window.roadsSession.lookAt('1,4'))
            const ground = page.getByRole('region', { name: 'Mint' })
            const bottomOf = async (part: Locator) => {
                await expect(part).toBeInViewport({ ratio: 1 })
                const box = await part.boundingBox()
                if (!box) throw Error('A part of the ground is out of sight')
                return box.y + box.height
            }
            const on = ['fuel', 'gold', 'coin'].map((good) =>
                ground.getByTitle(good, { exact: true })
            )
            const lowest = Math.max(
                ...(await Promise.all([
                    ...on.map(bottomOf),
                    bottomOf(page.getByRole('button', { name: /^Exchange with/ }))
                ]))
            )
            const make = ground.getByRole('button', { name: /^Make/ })
            await expect(make).toHaveCount(2)
            for (const button of await make.all()) {
                expect(await bottomOf(button)).toBeGreaterThan(lowest)
            }
            await bottomOf(ground.getByText('Put the coins on'))
        })
    })
}

test('a place in the order that is taken is no longer on offer', async ({ page }) => {
    await openScenario(page, 'Choose place in order')
    const places = page.getByRole('button', { name: /^Play (first|second|third)$/ })
    await expect(places).toHaveText(['1', '2', '3'])
    await page.getByRole('button', { name: 'Play second' }).click()
    await settle(page)
    await expect(places).toHaveText(['1', '3'])
    await expect(page.getByRole('img', { name: 'ProfessorPlumbob plays second' })).toBeVisible()
})

test('a river that forks between empty banks leaves the buttons under it free', async ({
    page
}) => {
    await openScenario(page, 'Show art')
    await page.getByRole('button', { name: 'Choose the exhibition caravan' }).click()
    await page.getByRole('button', { name: 'Unload all' }).click()
    await settle(page)
    await expect(page.getByRole('button', { name: 'Load all', exact: true })).toBeEnabled()
})

test('each way to make something is one line, and goods lie in the middle of their slots', async ({
    page
}) => {
    await openScenario(page, 'Call for order')
    await pressTile(page, '1,4', 130, -80)
    const ways = page.locator('.way')
    await expect(ways).toHaveCount(2)
    for (const way of await ways.all()) {
        await expect(way).toBeInViewport({ ratio: 1 })
        const tops = await way
            .locator('img')
            .evaluateAll((goods) => goods.map((good) => good.getBoundingClientRect().top))
        expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(20)
    }
    const offCenter = await page.locator('.bed .slot:has(img)').evaluateAll((slots) =>
        slots.map((slot) => {
            const good = slot.querySelector('img')
            if (!good) throw Error('A slot with goods has a picture')
            const [outer, inner] = [slot.getBoundingClientRect(), good.getBoundingClientRect()]
            return Math.abs(outer.top + outer.height / 2 - inner.top - inner.height / 2)
        })
    )
    expect(offCenter.length).toBeGreaterThan(3)
    expect(Math.max(...offCenter)).toBeLessThan(1)
})

const putOn = (page: Page, name: RegExp) =>
    page.getByRole('group', { name: /^Put the/ }).getByRole('button', { name })
const makeFrom = (page: Page, holder: string) =>
    page.getByRole('button', { name: new RegExp(`^Make .* from the ${holder}`) })
const lyingAt = (page: Page, place: string, good: Good) =>
    page.evaluate(
        ([at, wanted]) =>
            window.roadsSession.gameState.goodsAt(at).find(({ good }) => good === wanted)?.count,
        [place, good]
    )

test('what a wagon pays for goes where the choice under the work says', async ({ page }) => {
    for (const to of [/ground/, /wagon/]) {
        await openScenario(page, 'Call for order')
        await page.evaluate(() => window.roadsSession.lookAt('1,4'))
        await putOn(page, to).click()
        await makeFrom(page, 'wagon').click()
        await settle(page)
        const isLoaded = to.test('the wagon')
        expect(await lyingAt(page, '1,4/0', Good.Coins)).toBe(isLoaded ? 1 : 2)
        expect(await cargoOf(page, 'ann:10')).toEqual(
            isLoaded ? [{ good: Good.Coins, count: 1 }] : []
        )
    }
})

test('goods are loaded unless the player says otherwise, and the ground takes the rest', async ({
    page
}) => {
    const spill = page.getByText('What does not fit goes on the ground.')
    const coins = { good: Good.Coins, count: 1 }
    for (const payer of ['ground', 'wagon']) {
        await openScenario(page, 'Call for order')
        await page.evaluate(() => window.roadsSession.lookAt('1,4'))
        await expect(putOn(page, /wagon/)).toHaveAttribute('aria-pressed', 'true')
        await expect(spill).toBeVisible()
        await makeFrom(page, payer).click()
        await settle(page)
        const isLoaded = payer === 'wagon'
        expect(await lyingAt(page, '1,4/0', Good.Coins)).toBe(isLoaded ? 1 : 2)
        const cargo = await cargoOf(page, 'ann:10')
        expect(cargo).toEqual(isLoaded ? [coins] : expect.not.arrayContaining([coins]))
    }

    await openScenario(page, 'Call for order', (state) => {
        const cargo = [{ good: Good.Boards, count: 1 }]
        placeTransporter(state, 'ann:7', { cargo })
        placeTransporter(state, 'ann:8', { place: '0,4/0', cargo })
        state.ground['0,4/0'] = [{ good: Good.Trunks, count: 4 }]
    })
    await page.evaluate(() => window.roadsSession.lookAt('0,4'))
    await expect(putOn(page, /wagon/)).toHaveAttribute('aria-pressed', 'true')
    await expect(spill).toHaveCount(0)
    await makeFrom(page, 'ground').click({ clickCount: 3, delay: 20 })
    await expect.poll(() => lyingAt(page, '0,4/0', Good.Trunks)).toBe(1)
    await settle(page)
    expect((await cargoOf(page, 'ann:8')).map(({ count }) => count ?? 1)).toEqual([3])
    expect((await cargoOf(page, 'ann:7')).map(({ count }) => count ?? 1)).toEqual([2])
    expect(await lyingAt(page, '0,4/0', Good.Boards)).toBe(3)
    await expect(page.getByText(/^The boards go on the ground/)).toHaveCount(0)
})

test('the place chosen for boards stays chosen for the next ones', async ({ page }) => {
    await openScenario(page, 'Call for order', (state) => {
        placeTransporter(state, 'ann:7', { cargo: [] })
        state.ground['0,4/0'] = [{ good: Good.Trunks, count: 4 }]
    })
    await page.evaluate(() => window.roadsSession.lookAt('0,4'))
    await expect(putOn(page, /donkey/)).toHaveAttribute('aria-pressed', 'true')
    await putOn(page, /ground/).click()
    for (const boards of [2, 4]) {
        await expect(putOn(page, /ground/)).toHaveAttribute('aria-pressed', 'true')
        await makeFrom(page, 'ground').click()
        await settle(page)
        expect(await lyingAt(page, '0,4/0', Good.Boards)).toBe(boards)
    }
    expect(await cargoOf(page, 'ann:7')).toEqual([])
})

test('quick presses on Make all count, and none reaches the next factory', async ({ page }) => {
    await openScenario(page, 'Call for order', (state) => {
        placeTransporter(state, 'ann:7', { cargo: [] })
        state.ground['0,4/0'] = [{ good: Good.Trunks, count: 5 }]
    })
    await page.evaluate(() => window.roadsSession.lookAt('0,4'))
    const ground = page.getByRole('region', { name: 'Sawmill' })
    await expect(ground.getByText('3 uses left')).toBeVisible()
    await makeFrom(page, 'ground').click()
    await settle(page)
    await expect(ground.getByText('2 uses left')).toBeVisible()

    await makeFrom(page, 'ground').click({ clickCount: 3, delay: 20 })
    // The first two are on the donkey, which is full then.
    await expect.poll(() => lyingAt(page, '0,4/0', Good.Boards)).toBe(4)
    await settle(page)
    expect(await lyingAt(page, '0,4/0', Good.Trunks)).toBe(2)
    expect(await actionCount(page)).toBe(3)
})

test('quick presses on a good all count, and holding it moves all of its kind', async ({
    page
}) => {
    const [truck, place] = ['ann:11', '1,4/0']
    await openScenario(page, 'Movement', (state) => {
        const gold = { good: Good.Gold, count: 3 }
        placeTransporter(state, truck, { place, cargo: [gold, { good: Good.Iron, count: 1 }] })
        state.ground[place] = stone(9)
    })
    await page.getByRole('button', { name: /^Choose the truck/ }).click()
    await settle(page)
    const unload = (good: string) =>
        page.getByRole('button', { name: `Unload ${good}`, exact: true }).first()
    const lying = (good: Good) => expect.poll(() => lyingAt(page, place, good))

    await unload('gold').click({ clickCount: 3, delay: 20 })
    await lying(Good.Gold).toBe(3)
    await settle(page)
    expect(await actionCount(page)).toBe(3)

    await page.getByRole('button', { name: /^Load stone/ }).click({ clickCount: 8, delay: 20 })
    await lying(Good.Stone).toBe(4)
    await settle(page)
    expect(await lyingAt(page, place, Good.Stone)).toBe(4)
    expect(await actionCount(page)).toBe(8)

    await unload('stone').click({ delay: 600 })
    await lying(Good.Stone).toBe(9)
    await settle(page)
    expect(await actionCount(page)).toBe(9)
    await expect(unload('iron')).toBeVisible()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await lying(Good.Stone).toBe(4)
})

test('a factory says how often it can still work, and when it is done for the turn', async ({
    page
}) => {
    await openScenario(page, 'Production')
    await page.evaluate(() => window.roadsSession.lookAt('1,4'))
    const mint = page.getByRole('region', { name: 'Mint' })
    await expect(mint.getByText('once a turn')).toBeVisible()
    await makeFrom(page, 'ground').click()
    await settle(page)
    await expect(page.getByRole('region', { name: 'Sawmill' })).toContainText('3 uses left')
    await page.evaluate(() => window.roadsSession.lookAt('1,4'))
    await expect(mint.getByText('done for this turn')).toBeVisible()
    await expect(mint.getByRole('button', { name: /^Make/ })).toHaveCount(0)
})

async function middleOf(thing: Locator) {
    const box = await thing.boundingBox()
    if (!box) throw Error('Not shown')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('each bank of a river shows its own goods and transporters', async ({ page }) => {
    const desk = page.locator('.ground')
    const river = desk.locator('.river')
    const [west, east] = ['0,6/1', '0,6/0']
    for (const mine of [west, east]) {
        const other = mine === west ? east : west
        await openScenario(page, 'Dried up sea', (state) => {
            placeTransporter(state, 'cleo:3', { place: mine })
            placeTransporter(state, 'ben:2', { place: other })
            state.ground[mine] = stone(1)
            state.ground[other] = [{ good: Good.Clay, count: 1 }]
        })
        const sideOf = async (thing: Locator) =>
            Math.sign((await middleOf(thing)).x - (await middleOf(river)).x)
        await page.evaluate(() => window.roadsSession.lookAt('0,6'))
        const donkey = desk.getByRole('button', { name: /^Choose your donkey/ })
        const theirs = desk.getByTitle(/’s donkey/)
        const side = mine === west ? -1 : 1
        expect(await sideOf(donkey)).toBe(side)
        expect(await sideOf(desk.getByTitle('stone'))).toBe(side)
        expect(await sideOf(theirs)).toBe(-side)
        expect(await sideOf(desk.getByTitle('clay'))).toBe(-side)

        await donkey.click()
        expect(await sideOf(desk.getByRole('button', { name: 'Deselect the donkey' }))).toBe(side)
        expect(await sideOf(desk.getByRole('button', { name: 'Load stone' }))).toBe(side)
        expect(await sideOf(theirs)).toBe(-side)
        expect(await sideOf(desk.getByTitle('clay'))).toBe(-side)
    }
})

test('a river tile shows its river, with nothing on it too', async ({ page }) => {
    const desk = page.locator('.ground')
    const [river, empty] = [desk.locator('.river'), desk.getByText('Nothing here')]
    const [tiles, dry] = [['2,2', '6,1'], '3,1']
    for (const size of [DESK, PHONE]) {
        await page.setViewportSize(size.viewport)
        await openScenario(page, 'Movement')
        for (const tile of [...tiles, dry]) {
            await page.evaluate((id) => window.roadsSession.lookAt(id), tile)
            await expect(empty).toBeVisible()
            await expect(river).toHaveCount(tile === dry ? 0 : 1)
        }
    }
})

test('a transporter is on its own side of a bridge, whichever is chosen', async ({ page }) => {
    const desk = page.locator('.ground')
    const river = desk.locator('.river')
    const [east, west] = ['0,4/0', '0,4/1']
    for (const size of [DESK, PHONE]) {
        await page.setViewportSize(size.viewport)
        await openScenario(page, 'Movement', (state) => {
            placeTransporter(state, 'ann:7', { place: east })
            placeTransporter(state, 'ann:8', { place: west })
            placeTransporter(state, 'ann:9', { place: '0,4/r0' })
        })
        for (const chosen of ['ann:7', 'ann:8', 'ann:9']) {
            await page.evaluate((id) => {
                const { cargo, gameState } = window.roadsSession
                cargo.take(gameState.transporter(id))
            }, chosen)
            const { x } = await middleOf(river)
            const donkey = desk.getByRole('button', { name: /(Choose|Deselect) .*donkey/ })
            const wagon = desk.getByRole('button', { name: /(Choose|Deselect) .*wagon/ })
            expect((await middleOf(donkey)).x).toBeGreaterThan(x)
            expect((await middleOf(wagon)).x).toBeLessThan(x)
            const hand = desk.getByRole('button', { name: /^Deselect/ })
            const height = async () => (await middleOf(hand)).y
            await expect.poll(height).toBeLessThan(size.viewport.height)
        }
    }
})

test('a donkey between two arms of a river is loaded on its own bank', async ({ page }) => {
    for (const size of [DESK, PHONE]) {
        await page.setViewportSize(size.viewport)
        for (const bank of [0, 1]) {
            const place = `1,2/${bank}`
            const beyond = `1,2/${1 - bank}`
            await openScenario(page, 'Movement', (state) => {
                placeTransporter(state, 'ann:7', { place, cargo: [] })
                placeTransporter(state, 'ann:6', { place: beyond })
                state.ground[place] = stone(1)
            })
            await page.evaluate(() => window.roadsSession.lookAt('1,2'))
            const desk = page.locator('.ground')
            await desk.getByRole('button', { name: 'Choose your donkey', exact: true }).click()
            const heightOf = async (thing: Locator) => (await thing.boundingBox())?.y ?? NaN
            const own = await heightOf(desk.getByRole('button', { name: 'Load stone' }))
            const other = await heightOf(desk.getByRole('button', { name: /^Choose your donkey/ }))
            const isNorth = await page.evaluate(
                ([own, other]) => {
                    const banks = window.roadsSession.land.banks('1,2')
                    return banks.indexOf(own) < banks.indexOf(other)
                },
                [place, beyond]
            )
            expect(own < other).toBe(isNorth)

            await desk.getByRole('button', { name: 'Load stone' }).click()
            await settle(page)
            expect(await cargoOf(page, 'ann:7')).toEqual(stone(1))
        }
    }
})

test('the row under the tile is one line until it is full', async ({ page }) => {
    const rows = async () => {
        const cells = await page.locator('.foot .row').boundingBox()
        const done = await page.getByRole('button', { name: /^Done/ }).last().boundingBox()
        if (!cells || !done) throw Error('Not shown')
        return done.y > cells.y + cells.height / 2 ? 2 : 1
    }
    for (const [name, wanted] of [
        ['Production', 1],
        ['Building', 1],
        ['Movement', 2]
    ] as const) {
        await openScenario(page, name)
        expect(await rows(), name).toBe(wanted)
    }
})

test('a tile where nothing can be paid for offers no buildings', async ({ page }) => {
    await openScenario(page, 'Ferry for another')
    await page.getByRole('button', { name: /^Done(?!, without)/ }).click()
    await settle(page)
    await page.evaluate(() => window.roadsSession.lookAt('0,1'))
    await expect(
        page.getByText('You cannot build anything here. Choose another tile.')
    ).toBeVisible()
    const ground = page.locator('.ground')
    await expect(ground.getByTitle(/geese/)).toBeVisible()
    await expect(ground.getByRole('button', { name: /, for / })).toHaveCount(0)
})

for (const [screen, use] of Object.entries({ desktop: DESK, 'narrow phone': NARROW })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('power lines are built from the power plant, which is called by its name', async ({
            page
        }) => {
            await openScenario(page, 'Power lines')
            await pressTile(page, '2,4', 120, -90)
            await expect(page.locator('.ground .sky')).toContainText('Power plant')
            const kinds = page.getByRole('group', { name: 'What to build on the map' })
            const wide = await kinds.evaluate((group) =>
                [group, ...group.querySelectorAll('button')]
                    .filter((part) => part.scrollWidth > part.clientWidth)
                    .map((part) => part.textContent)
            )
            expect(wide).toEqual([])
            await kinds.getByRole('button', { name: 'Power lines' }).click()
            await settle(page)
            const line = page.getByRole('button', { name: /^Build a power line/ }).first()
            const box = await line.locator('circle').first().boundingBox()
            if (!box) throw Error('A power line can be built')
            await pressAt(page, box.x + box.width / 2, box.y + box.height / 2)
            await settle(page)
            const lines = await page.evaluate(() => window.roadsSession.gameState.powerLines)
            expect(lines).toHaveLength(1)
        })
    })
}

test('a dry desert says what can be built on it', async ({ page }) => {
    await openScenario(page, 'Building', (state) => {
        state.wonder = state.wonder.slice(0, IRRIGATION_BRICK - 1)
        placeTransporter(state, 'ann:11', { place: '2,4/0', cargo: stone(1) })
    })
    await pressTile(page, '2,4', 120, -90)
    await expect(page.locator('.ground .sky')).toContainText('Desert')
    await expect(page.locator('.ground')).toContainText(
        `Only roads and walls can be built in a desert until brick ${IRRIGATION_BRICK}`
    )
    await expect(page.getByRole('button', { name: 'Roads' })).toBeVisible()
    await expect(page.locator('.cards')).toHaveCount(0)
})
