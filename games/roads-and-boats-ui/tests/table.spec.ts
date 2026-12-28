import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    SIDEWAYS,
    actionCount,
    expectNoErrors,
    map,
    mapAtRest,
    openScenario,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const PROMPTS = {
    'Fill the lots': /lot/i,
    'Choose a home': /home/i,
    'Keep place at temple': /temple/i,
    Production: /you can make boards here/i,
    Movement: /a transporter to move/i,
    Building: /where to build a road or bridge/i,
    Trade: /whom to trade with/i,
    'Answer a trade': /accept the offer/i,
    'Lay bricks': /goods to pay/i,
    'End of game': /won the game/i,
    'Send out a caravan': /unload the donkey/i,
    'Answer an exchange': /choose/i,
    'Share a manager': /whether your manager works/i,
    'Order of the wonder': /whether to keep the order of play/i,
    'Leave the pastures': /a transporter to save\./i,
    'Save goods': /a transporter to save goods with/i,
    'Give up boats': /boats to give up/i,
    'Every module': /nothing left to produce/i
}

// Works off the Production position, and tells in how many presses.
async function makeEverything(page: Page): Promise<number> {
    const presses = ['2 boards', '2 boards', '2 boards', '1 coin']
    for (const goods of presses) {
        await page
            .getByRole('button', { name: `Make ${goods}` })
            .first()
            .click()
        await settle(page)
    }
    return presses.length
}

for (const { screen, use } of [
    { screen: 'a desktop', use: DESK },
    { screen: 'a phone', use: PHONE }
]) {
    test.describe(`on ${screen}`, () => {
        test.use(use)

        for (const [name, prompt] of Object.entries(PROMPTS)) {
            test(`${name} asks for one thing, and nothing sticks out`, async ({ page }) => {
                await openScenario(page, name)
                await expect(page.locator('.rb-table').getByText(prompt).first()).toBeVisible()
                const { width } = use.viewport
                const wide = await page.evaluate(() => document.documentElement.scrollWidth)
                expect(wide).toBeLessThanOrEqual(width)
                await expect(page.locator('.rb-table').getByText('Your turn')).toHaveCount(
                    name === 'End of game' ? 0 : 1
                )
            })
        }

        test('a raft where a river forks is unloaded on any of three banks', async ({ page }) => {
            await openScenario(page, 'Movement')
            await page.getByRole('button', { name: 'Choose the raft' }).click()
            if (screen === 'a phone') {
                await page.getByRole('button', { name: 'The whole map' }).click()
            }
            await pressTile(page, '1,2')
            await settle(page)
            const bank = (name: string) =>
                page.getByRole('button', { name: `Unload on the ${name} bank` })
            const boxOf = async (name: string) => {
                await expect(bank(name)).toBeInViewport({ ratio: 1 })
                const box = await bank(name).boundingBox()
                if (!box) throw Error(`No button for the ${name} bank`)
                return box
            }
            // The banks take their places while the tile comes up.
            await expect(async () => {
                const [west, north, south] = [
                    await boxOf('northwest'),
                    await boxOf('northeast'),
                    await boxOf('southeast')
                ]
                expect(west.x + west.width).toBeLessThan(north.x)
                expect(north.x).toBeCloseTo(south.x, 0)
                expect(north.y + north.height).toBeLessThan(south.y)
            }).toPass()

            const lying = () =>
                page.evaluate(() => {
                    const { gameState, land } = window.roadsSession
                    return land.banks('1,2').filter((place) => gameState.goodsAt(place).length > 0)
                })
            for (const name of ['northwest', 'southeast']) {
                const before = await lying()
                await bank(name).click()
                await page.getByRole('button', { name: 'Unload clay' }).first().click()
                await settle(page)
                expect(await lying()).toHaveLength(before.length + 1)
            }
        })

        test('drives along a road, and Undo puts the truck back in hand', async ({ page }) => {
            await openScenario(page, 'Movement')
            const placeOf = () =>
                page.evaluate(() => window.roadsSession.gameState.transporter('ann:11').place)
            const from = await placeOf()
            await page.getByRole('button', { name: /^Choose the truck/ }).click()
            await expect(page.getByText('Choose where the truck goes.')).toBeVisible()
            await pressTile(page, '1,3')
            await settle(page)
            expect(await placeOf()).not.toBe(from)
            expect(await page.evaluate(() => window.roadsSession.focus)).toBe('1,3')

            await page.getByRole('button', { name: 'Undo', exact: true }).click()
            await settle(page)
            expect(await placeOf()).toBe(from)
            await expect(page.getByText('Choose where the truck goes.')).toBeVisible()
        })

        test('goes on to the next factory once one is done', async ({ page }) => {
            await openScenario(page, 'Production')
            await makeEverything(page)
            await expect(page.getByText('You have nothing left to produce.')).toBeVisible()
        })
    })
}

test.describe('on a phone', () => {
    test.use(PHONE)

    test('the map has most of the screen, whatever there is to do', async ({ page }) => {
        const { height } = PHONE.viewport
        for (const name of ['Movement', 'Production', 'Building', 'Trade']) {
            await openScenario(page, name)
            const frame = await page.locator('div.frame').boundingBox()
            expect(frame?.height, name).toBeGreaterThan(height * 0.62)
        }
    })

    test('a tile chosen under the map comes to its middle, one pressed on the map stays put', async ({
        page
    }) => {
        // How far the chosen tile lies from the middle of the screen, once the map rests.
        const offset = async () => {
            const frame = page.locator('svg.map .frame-core')
            let last = NaN
            await expect
                .poll(
                    async () => {
                        const box = await frame.boundingBox()
                        const before = last
                        last = box ? box.x + box.width / 2 - PHONE.viewport.width / 2 : NaN
                        return last - before
                    },
                    { intervals: [250] }
                )
                .toBe(0)
            return Math.abs(last)
        }
        for (const [name, cells] of [
            ['Movement', 6],
            ['Production', 2]
        ] as const) {
            await openScenario(page, name)
            const row = page.locator('.foot .row').getByRole('button')
            await expect(row).toHaveCount(cells)
            for (let index = cells - 1; index >= 0; index--) {
                await row.nth(index).tap()
                expect(await offset(), `${name} ${index}`).toBeLessThan(3)
            }
        }
        const place = () => map(page).boundingBox()
        await openScenario(page, 'Movement')
        const before = await place()
        await pressTile(page, '1,4')
        await expect(page.locator('.sheet')).toHaveCount(1)
        await settle(page)
        expect((await place())?.x).toBe(before?.x)
    })

    test('loads and unloads by the goods on the ground and aboard', async ({ page }) => {
        await openScenario(page, 'Movement')
        await page.getByRole('button', { name: /^Choose the truck/ }).tap()
        const load = () =>
            page.evaluate(() =>
                window.roadsSession.cargo.hand?.cargo.reduce((sum, { count }) => sum + count, 0)
            )
        expect(await load()).toBe(4)
        await page.getByRole('button', { name: 'Unload gold' }).first().tap()
        await settle(page)
        expect(await load()).toBe(3)
        await page.getByRole('button', { name: /^Load iron/ }).tap()
        await settle(page)
        expect(await load()).toBe(4)
        await page.getByRole('button', { name: 'Unload all' }).tap()
        await settle(page)
        expect(await load()).toBe(0)
        expect(await page.evaluate(() => window.roadsSession.cargo.hand?.id)).toBe('ann:11')
    })

    test('a raft on a river is unloaded on either bank', async ({ page }) => {
        await openScenario(page, 'Movement')
        await page.getByRole('button', { name: 'Choose the raft' }).tap()
        const banks = page.getByRole('button', { name: /^Unload on the/ })
        await expect(banks).toHaveCount(2)
        for (const bank of await banks.all()) await expect(bank).toBeInViewport({ ratio: 1 })

        const lying = () =>
            page.evaluate(() => {
                const { gameState, land } = window.roadsSession
                return land
                    .banks('0,5')
                    .map((bank) =>
                        gameState.goodsAt(bank).reduce((sum, { count }) => sum + count, 0)
                    )
                    .toSorted()
            })
        expect(await lying()).toEqual([0, 2])
        for (const bank of ['southwest', 'northeast']) {
            await page.getByRole('button', { name: `Unload on the ${bank} bank` }).tap()
            await page.getByRole('button', { name: 'Unload clay' }).first().tap()
            await settle(page)
        }
        expect(await lying()).toEqual([1, 3])
    })

    test('the ground flies up from below the map, stays for the next tile, and goes back down', async ({
        page
    }) => {
        await openScenario(page, 'Movement')
        const flights = () =>
            page.evaluate(() =>
                document
                    .querySelector('.sheet')
                    ?.getAnimations()
                    .map(({ playState }) => playState)
            )
        const look = (tile?: string) =>
            page.evaluate(async (tile) => {
                window.roadsSession.lookAt(tile)
                await new Promise(requestAnimationFrame)
            }, tile)
        const ground = page.locator('.sheet')
        await expect(ground).toHaveCount(0)

        await look('1,3')
        expect(await flights()).toEqual(['running'])
        await expect(ground.getByText('Coal burner')).toBeInViewport({ ratio: 1 })
        await expect.poll(flights).toEqual([])
        const edge = await page.locator('.sheet .earth').boundingBox()
        const foot = await page.locator('.bottom').boundingBox()
        expect((edge?.y ?? 0) + (edge?.height ?? 0)).toBeCloseTo(foot?.y ?? 0, 0)

        await look('2,3')
        expect(await flights()).toEqual([])
        await look()
        expect(await flights()).toEqual(['running'])
        await expect(ground).toHaveCount(0)
    })

    test('the whole map can be moved up until none of it lies behind the ground', async ({
        page
    }) => {
        await openScenario(page, 'Movement')
        await page.getByRole('button', { name: 'The whole map' }).tap()
        await mapAtRest(page)
        const place = async () => {
            const box = await map(page).boundingBox()
            return { top: box?.y ?? 0, bottom: (box?.y ?? 0) + (box?.height ?? 0) }
        }
        const drag = async (distance: number) => {
            const { top } = await place()
            await page.mouse.move(195, top + 230)
            await page.mouse.down()
            await page.mouse.move(195, top + 230 + distance, { steps: 5 })
            await page.mouse.up()
            await mapAtRest(page)
        }
        const whole = await place()
        await drag(-150)
        expect(await place()).toEqual(whole)

        await page.getByRole('button', { name: /^Choose the truck/ }).tap()
        await page.getByRole('button', { name: 'The whole map' }).tap()
        await mapAtRest(page)
        const covered = await page.evaluate(() => window.roadsSession.stripCover)
        const foot = await page.locator('.bottom').boundingBox()
        const edge = (foot?.y ?? 0) - covered
        expect(whole.bottom).toBeGreaterThan(edge)
        await drag(-150)
        await drag(-150)
        expect((await place()).bottom).toBeCloseTo(edge, 0)

        await page.evaluate(() => window.roadsSession.lookAt(undefined))
        await expect.poll(place).toEqual(whole)
    })

    test('the ground is there at once for a player who wants little motion', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await openScenario(page, 'Movement')
        await page.evaluate(() => window.roadsSession.lookAt('1,3'))
        await expect(page.locator('.sheet')).toHaveCount(1)
        const isFlying = await page.evaluate(
            () => (document.querySelector('.sheet')?.getAnimations().length ?? 0) > 0
        )
        expect(isFlying).toBe(false)
    })

    test('the history buttons are always there, and looking back leaves the map in place', async ({
        page
    }) => {
        await openScenario(page, 'Turn five')
        const back = page.getByRole('button', { name: 'step backwards' }).filter({ visible: true })
        const head = page.locator('header.head')
        const height = async () => (await head.boundingBox())?.height
        await expect(back).toHaveCount(1)
        await expect(head).toContainText('Turn 5')
        await expect(head).toContainText('Production')
        const before = await height()
        for (const step of ['finished building', 'built a woodcutter']) {
            await back.tap()
            for (const words of ['History', 'Turn 4', 'Building', step]) {
                await expect(head).toContainText(words)
            }
            expect(await height()).toBe(before)
        }
        await page.getByRole('button', { name: 'Fill the screen' }).tap()
        await expect(page.getByRole('dialog').getByLabel('step backwards')).toBeInViewport({
            ratio: 1
        })
    })
})

test.describe('on a phone held sideways', () => {
    test.use(SIDEWAYS)

    test('the ground stands beside the map, in full screen too', async ({ page }) => {
        await openScenario(page, 'Movement')
        const widths = async () => {
            const [frame, column] = await Promise.all(
                ['.scaling-surface', '.rb-column'].map((part) => page.locator(part).boundingBox())
            )
            return { map: frame?.width ?? 0, column: column?.width ?? 0 }
        }
        for (const button of ['Choose the truck', 'Fill the screen']) {
            await page.getByRole('button', { name: button }).tap()
            const { map, column } = await widths()
            expect(map, button).toBeGreaterThan(380)
            expect(column, button).toBeGreaterThan(340)
        }
        await page.getByRole('button', { name: 'Unload all' }).tap()
        await settle(page)
        expect(await page.evaluate(() => window.roadsSession.cargo.hand?.cargo.length)).toBe(0)
    })

    test('the wonder is read to its end, and the map under it stays still', async ({ page }) => {
        await openScenario(page, 'Movement')
        await page.getByRole('button', { name: /^The wonder,/ }).tap()
        const wonder = page.locator('[popover]:popover-open')
        const box = await wonder.boundingBox()
        if (!box) throw Error('The wonder is not shown')
        const mapBefore = await map(page).boundingBox()
        const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.7]
        const touch = await page.context().newCDPSession(page)
        const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', by: number) =>
            touch.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - by }]
            })
        await send('touchStart', 0)
        for (let by = 10; by <= 120; by += 10) await send('touchMove', by)
        await expect(wonder).toBeVisible()
        await send('touchEnd', 0)
        expect(await wonder.evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(40)
        expect(await map(page).boundingBox()).toEqual(mapBefore)
    })
})

test.use(DESK)

test('a loaded donkey is unloaded before it becomes a caravan', async ({ page }) => {
    await openScenario(page, 'Send out a caravan')
    const make = page.getByRole('button', { name: 'Make an exhibition caravan' })
    await expect(make).toBeDisabled()
    await expect(page.getByText('Unload the donkey first.')).toBeVisible()
    await page.getByRole('button', { name: /^Choose your donkey/ }).click()
    await page.getByRole('button', { name: 'Unload all' }).click()
    await settle(page)
    await page.getByRole('button', { name: 'Back to the atelier' }).click()
    await make.click()
    await settle(page)
    await expect(page.getByText('You have nothing left to produce.')).toBeVisible()
})

test('breaks down the wall of another player', async ({ page }) => {
    await openScenario(page, 'Break a wall')
    const owners = () =>
        page.evaluate(() => window.roadsSession.gameState.walls.map(({ ownerId }) => ownerId))
    expect(await owners()).not.toContain(undefined)
    await pressTile(page, '1,5')
    await page.getByRole('button', { name: /^Break/ }).click()
    await page.evaluate(() => window.roadsSession.map.lines[0].spot.press())
    await settle(page)
    expect(await owners()).toContain(undefined)
})

test('a called game says who called it, in place of the scores', async ({ page }) => {
    await openScenario(page, 'Turn five')
    await page.getByRole('button', { name: 'Scenarios' }).click()
    await page.getByText(/^Copy called, .* wins$/).click()
    const table = page.locator('.rb-table')
    await expect(table.getByText('The game was called.')).toBeVisible()
    await expect(table.getByText('End of game')).toBeVisible()
    await expect(table.getByRole('button', { name: /^Done/ })).toHaveCount(0)
})

test('Restart turn takes everything back, and Redo brings it back', async ({ page }) => {
    await openScenario(page, 'Production')
    const madeSoFar = () =>
        page.evaluate(() => JSON.stringify(window.roadsSession.gameState.ground))
    const before = await madeSoFar()
    const presses = await makeEverything(page)
    const after = await madeSoFar()
    const restart = page.getByRole('button', { name: 'Restart turn', exact: true })
    await restart.click()
    await restart.last().click()
    await expect.poll(madeSoFar).toBe(before)
    await settle(page)
    for (let step = 0; step < presses; step++) {
        await page.getByRole('button', { name: 'Redo', exact: true }).click()
        await settle(page)
    }
    expect(await madeSoFar()).toBe(after)
})

test('a press during a drive changes nothing about where the player looks next', async ({
    page
}) => {
    await openScenario(page, 'Movement')
    await page.getByRole('button', { name: /^Choose the truck/ }).click()
    await pressTile(page, '1,3')
    expect(await page.evaluate(() => window.roadsSession.busy)).toBe(true)
    await page.evaluate(() => {
        const session = window.roadsSession
        session.lookAt('0,4')
        session.cargo.take(session.cargo.fleet[0])
        return session.cargo.putAllDown()
    })
    await settle(page)
    expect(await page.evaluate(() => window.roadsSession.focus)).toBe('1,3')
    expect(await page.evaluate(() => window.roadsSession.cargo.hand?.id)).toBe('ann:11')
})

test('shows every piece where it belongs after stepping back and forth', async ({ page }) => {
    await openScenario(page, 'Turn five')
    const drawn = () => map(page).evaluate((svg) => svg.innerHTML.replaceAll(/<!--.*?-->/g, ''))
    const now = await drawn()
    const last = await actionCount(page)
    for (let step = 0; step < 4; step++) {
        const before = await actionCount(page)
        await page.evaluate(() => window.roadsSession.history.goToPreviousAction())
        await expect.poll(() => actionCount(page)).toBeLessThan(before)
        await settle(page)
    }
    await page.getByRole('button', { name: 'go to current' }).click()
    await expect.poll(() => actionCount(page)).toBe(last)
    await settle(page)
    expect(await drawn()).toBe(now)
})
