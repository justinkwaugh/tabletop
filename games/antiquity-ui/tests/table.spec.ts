import { expect, test, type Page } from '@playwright/test'
import {
    PHONE,
    actionCount,
    expectNoErrors,
    hex,
    map,
    openScenario,
    settle,
    targets,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const DESK = { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false }
const SCREENS = [
    { screen: 'a desktop', use: DESK },
    { screen: 'a phone', use: PHONE }
]

const PROMPTS = {
    'First city': /first city/i,
    'City building': /build|send/i,
    'Four cities': /build|send/i,
    'Market offers': /build|send/i,
    Countryside: /what to build|a good to build/i,
    'Storing goods': /goods to keep/i,
    Exploring: /where to explore/i,
    'Famine graves': /square to dig/i,
    Pollution: /to pollute/i
}

function press(page: Page, target: ReturnType<Page['locator']>) {
    return page.viewportSize()?.width === PHONE.viewport.width ? target.tap() : target.click()
}

// Whether a good in the air could be seen: a window that fills the screen hides all outside it.
async function watchFlights(page: Page) {
    await page.evaluate(() => {
        const seen: boolean[] = []
        Reflect.set(window, 'flightsSeen', seen)
        const look = () => {
            for (const flier of document.querySelectorAll('.flier')) {
                if (Number(getComputedStyle(flier).opacity) < 0.5) continue
                const filling = document.querySelector('dialog:modal')
                seen.push(filling === null || filling.contains(flier))
            }
            requestAnimationFrame(look)
        }
        look()
    })
}

for (const { screen, use } of SCREENS) {
    test.describe(`on ${screen}`, () => {
        test.use(use)

        for (const [name, prompt] of Object.entries(PROMPTS)) {
            test(`opens at ${name} and says what to choose`, async ({ page }) => {
                await openScenario(page, name)
                await expect(page.getByText(prompt).first()).toBeVisible()
                const overflow = await page.evaluate(
                    () => document.documentElement.scrollWidth - window.innerWidth
                )
                expect(overflow).toBeLessThanOrEqual(0)
            })
        }

        for (const full of [false, true]) {
            test(`shows the good that was found, full screen ${full}`, async ({ page }) => {
                await openScenario(page, 'Exploring')
                if (full) {
                    const phone = use === PHONE
                    const name = phone ? 'Enlarge' : 'Enter full screen'
                    await press(page, page.getByRole('button', { name, exact: true }))
                    await expect(page.locator('dialog:modal')).toBeVisible()
                }
                const [counter] = await targets(page)
                const before = await actionCount(page)
                await press(page, hex(page, counter))
                await watchFlights(page)
                await press(page, map(page).locator('.key.accept'))
                await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
                await settle(page)
                const seen = await page.evaluate(() => Reflect.get(window, 'flightsSeen'))
                expect(seen.length).toBeGreaterThan(0)
                expect(new Set(seen)).toEqual(new Set([true]))
                await expect(page.locator('.flier')).toHaveCount(0)
            })
        }

        test('pollutes the hexes chosen', async ({ page }) => {
            await openScenario(page, 'Pollution')
            const due = () => page.evaluate(() => window.antiquitySession.land.pollutionDue)
            const before = await actionCount(page)
            const amount = await due()
            const chosen = (await targets(page)).slice(0, amount)
            for (const id of chosen) await press(page, hex(page, id))
            expect(await actionCount(page)).toBe(before)
            await press(page, map(page).locator('.key.accept'))
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
            const polluted = () =>
                page.evaluate(() => window.antiquitySession.gameState.countryside.polluted)
            expect(await polluted()).toEqual(expect.arrayContaining(chosen))
        })

        test('counts the goods kept out of those held', async ({ page }) => {
            await openScenario(page, 'Storing goods')
            const wood = page.locator('.kept').first()
            await expect(wood).toHaveText('0/3')
            await press(page, page.getByRole('button', { name: 'Keep one Wood more' }))
            await expect(wood).toHaveText('1/3')
            await press(page, page.getByRole('button', { name: 'Keep one Wood fewer' }))
            await expect(wood).toHaveText('0/3')
        })

        test('accepts an offer', async ({ page }) => {
            await openScenario(page, 'Market offers')
            if (use === PHONE) {
                await page.locator('.shelves button', { hasText: 'Trade' }).tap()
            }
            const offers = () => page.evaluate(() => window.antiquitySession.gameState.offers)
            expect(await offers()).toHaveLength(2)
            await press(page, page.getByRole('button', { name: 'Accept' }).first())
            await expect.poll(async () => (await offers()).length).toBe(1)
        })
    })
}

test.describe('the tabs of the cities on a phone', () => {
    test.use(PHONE)

    test('open what they name, and lead home from another player’s cities', async ({ page }) => {
        await openScenario(page, 'Market offers')
        const tab = (name: string) => page.locator('.shelves button', { hasText: name })
        const host = () => page.evaluate(() => window.antiquitySession.host.playerId)
        const own = await host()
        await expect(tab('Send men')).toHaveAttribute('aria-pressed', 'true')

        await tab('Build').tap()
        await expect(tab('Build')).toHaveAttribute('aria-pressed', 'true')
        await expect(page.locator('.shelf')).toContainText('Houses')

        const visited = await page.evaluate(() => {
            const session = window.antiquitySession
            const other = session.gameState.players.find(
                ({ playerId }) => playerId !== session.me?.playerId
            )
            if (other) session.visit(other.playerId)
            return other?.playerId
        })
        await tab('Send men').tap()
        expect(visited).not.toBe(own)
        await expect(tab('Send men')).toHaveAttribute('aria-pressed', 'true')
        expect(await host()).toBe(own)
    })
})

test.describe('the way on, on a phone', () => {
    test.use(PHONE)

    const CORNER = {
        'Four cities': 'Finish',
        Countryside: 'End turn',
        'Storing goods': 'Store',
        Exploring: 'Don’t explore',
        'Famine graves': 'Dig',
        Pollution: 'Pollute'
    }
    for (const [name, label] of Object.entries(CORNER)) {
        test(`is in the top right corner: ${name}`, async ({ page }) => {
            await openScenario(page, name)
            const panel = await page.locator('section.panel').boundingBox()
            const title = await page.locator('section.panel h2').boundingBox()
            const way = await page
                .locator('section.panel')
                .getByRole('button', { name: new RegExp(`^${label}`) })
                .boundingBox()
            if (!panel || !title || !way) throw new Error('No panel with a title and a way on')
            expect(way.y - panel.y).toBeLessThan(12)
            expect(panel.x + panel.width - way.x - way.width).toBeLessThan(16)
            expect(title.x + title.width).toBeLessThanOrEqual(way.x)
        })
    }

    test('leaves the city where it was when a building is looked at', async ({ page }) => {
        await openScenario(page, 'Four cities')
        const height = async () => (await page.locator('section.panel').boundingBox())?.height
        const before = await height()
        const building = page.locator('svg.cities').getByRole('button', { name: 'Dump' }).first()
        await building.dispatchEvent('click')
        await expect(page.locator('section.panel h2')).toHaveText('Dump')
        expect(await height()).toBe(before)
    })
})

test.describe('the keys beside the cities on a phone', () => {
    test.use(PHONE)

    const key = (page: Page, name: string) => page.locator('.rail').getByRole('button', { name })
    const host = (page: Page) =>
        page.evaluate(() => {
            const { host, getPlayerName } = window.antiquitySession
            return getPlayerName.call(window.antiquitySession, host.playerId)
        })

    test('lead to the cities of the player chosen, and back', async ({ page }) => {
        await openScenario(page, 'Four cities')
        const own = await host(page)
        await key(page, 'Others').tap()
        const choice = page.locator('.popup')
        await expect(choice.getByRole('button')).toHaveCount(3)
        await expect(choice).not.toContainText(own)

        await choice.getByRole('button', { name: 'Wilhelmina_vdBerg' }).tap()
        await expect(choice).toHaveCount(0)
        await expect(page.locator('.whose')).toHaveText('Wilhelmina_vdBerg’s cities')
        expect(await host(page)).toBe('Wilhelmina_vdBerg')

        await key(page, 'Yours').tap()
        expect(await host(page)).toBe(own)
    })

    test('a press beside the choice of player only closes it', async ({ page }) => {
        await openScenario(page, 'Four cities')
        const before = await actionCount(page)
        const mark = await page.locator('.slot-mark').first().boundingBox()
        if (!mark) throw new Error('No mark to send a man to')
        const pressMark = () =>
            page.touchscreen.tap(mark.x + mark.width / 2, mark.y + mark.height / 2)
        await key(page, 'Others').tap()
        await pressMark()
        await expect(page.locator('.popup')).toHaveCount(0)
        await settle(page)
        expect(await actionCount(page)).toBe(before)

        await pressMark()
        await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
    })

    test('lead straight to the only opponent', async ({ page }) => {
        await openScenario(page, 'City building two players')
        const own = await host(page)
        await key(page, 'Theirs').tap()
        expect(await host(page)).not.toBe(own)
        await expect(key(page, 'Theirs')).toHaveCount(0)
        await key(page, 'Yours').tap()
        expect(await host(page)).toBe(own)
    })
})

test('lays a building down where it is pressed, builds it on the tick and takes it back in hand', async ({
    page
}) => {
    await openScenario(page, 'Market offers')
    const standing = () =>
        page.evaluate(() => window.antiquitySession.me?.cities.buildings.length ?? 0)
    const inHand = () => page.evaluate(() => window.antiquitySession.city.inHand)
    const before = await standing()
    await page.locator('.panel button', { hasText: 'Cart shop' }).first().click()
    expect(await inHand()).toBe('cartShop')

    // The second city stands empty but for a row of graves along its foot.
    const second = await page.locator('svg.cities .ground').nth(1).boundingBox()
    await page.mouse.click((second?.x ?? 0) + 80, (second?.y ?? 0) + 80)
    expect(await standing()).toBe(before)
    await page.locator('svg.cities .key.accept').click()
    await expect.poll(standing).toBe(before + 1)

    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect.poll(standing).toBe(before)
    await settle(page)
    expect(await inHand()).toBe('cartShop')
})

test.describe('the map on a phone', () => {
    test.use(PHONE)

    const drawn = (page: Page) =>
        map(page).evaluate((node) => node.getBoundingClientRect().width / window.innerWidth)

    test('opens on the land of the player whose turn it is', async ({ page }) => {
        await openScenario(page, 'Pollution')
        expect(await drawn(page)).toBeGreaterThan(1.5)
        for (const id of (await targets(page)).slice(0, 3)) {
            await expect(hex(page, id)).toBeInViewport()
        }
    })

    test('brings what can be chosen into view, wherever the player had moved it', async ({
        page
    }) => {
        await openScenario(page, 'Countryside')
        await page.getByRole('button', { name: 'Enlarge' }).tap()
        const enlarged = await drawn(page)
        for (let step = 0; step < 3; step++) {
            await page.getByRole('button', { name: 'Zoom out' }).tap()
            // A press while the map still moves only starts the same step again.
            await page.waitForTimeout(300)
        }
        expect(await drawn(page)).toBeLessThan(enlarged / 1.5)
        await page.getByRole('button', { name: 'Exit full screen' }).tap()
        await expect(page.locator('dialog:modal')).toHaveCount(0)
        await page.evaluate(() => {
            const { land } = window.antiquitySession
            const venture = land.ventures.find(({ affordable, anywhere }) => affordable && anywhere)
            if (venture) land.pickUp(venture.tool)
        })
        const choices = await targets(page)
        expect(choices.length).toBeGreaterThan(0)
        for (const id of choices) await expect(hex(page, id)).toBeInViewport()
    })

    test('gives way to the cities, leaving full screen, when the next step is there', async ({
        page
    }) => {
        await openScenario(page, 'Countryside')
        await page.getByRole('button', { name: 'Enlarge' }).tap()
        await expect(page.locator('dialog:modal')).toBeVisible()
        await page.evaluate(() => window.antiquitySession.goTo('cities'))
        await expect(page.locator('dialog:modal')).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Map' })).toBeVisible()
        expect(await page.evaluate(() => window.antiquitySession.mapFills)).toBe(false)
    })

    test('stays enlarged when Escape puts the player aid away', async ({ page }) => {
        await openScenario(page, 'Countryside')
        await page.getByRole('button', { name: 'Enlarge' }).tap()
        await page.getByRole('button', { name: 'Player aid' }).tap()
        const aid = page.getByRole('dialog', { name: 'Player aid' })
        await expect(aid).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(aid).toHaveCount(0)
        expect(await page.evaluate(() => window.antiquitySession.mapFills)).toBe(true)
    })
})

test('steps back through the harvest and the cities shown, and says what happened', async ({
    page
}) => {
    await openScenario(page, 'Famine graves')
    const told: string[] = []
    for (let step = 0; step < 3; step++) {
        const before = await actionCount(page)
        await page.evaluate(() => window.antiquitySession.history.goToPreviousAction())
        await expect.poll(() => actionCount(page)).toBeLessThan(before)
        const panel = page.locator('section.panel', { hasText: 'What had just happened' })
        told.push(await panel.innerText())
    }
    expect(told[0]).toContain('Harvest')
    expect(told[1]).toContain('Cities')
    expect(told[2]).toContain('finished building')
})

for (const { screen, use } of SCREENS) {
    test.describe(`the player aid on ${screen}`, () => {
        test.use(use)

        test('shows in the countryside what is not yet built, and dims what is', async ({
            page
        }) => {
            await openScenario(page, 'Countryside')
            await press(page, page.getByRole('button', { name: 'Player aid' }))
            const aid = page.getByRole('dialog', { name: 'Player aid' })
            const row = (name: string) => aid.locator('.row', { hasText: name })
            await expect(row('Market')).not.toHaveClass(/off/)
            await expect(row('Market').getByRole('img', { name: 'Wood' })).toBeVisible()
            await expect(row('Granary')).toHaveClass(/off/)
            await expect(row('Granary')).toContainText('Built')
            await expect(row('Cart shop')).not.toHaveClass(/off/)
            await expect(row('Cart shop')).toContainText('3 built')
            await expect(aid.locator('.house', { hasText: '2 foods' }).first()).toContainText(
                'all different'
            )
            const outside = (name: string) =>
                aid.locator('.row', { has: page.getByText(name, { exact: true }) })
            for (const name of ['Woodcutter', 'Mine', 'Fishery']) {
                await expect(
                    outside(name).locator('.price').getByRole('img', { name: 'Wood' })
                ).toBeVisible()
            }
            await expect(outside('Farm')).toContainText('1 of the good it gives')
            await expect(outside('Inn')).toContainText('1 food')
            await expect(outside('City').getByRole('img', { name: 'Stone' })).toBeVisible()
            await expect(outside('City')).toContainText('2 different luxuries')
            await press(page, aid.getByRole('button', { name: 'Close' }))
            await expect(aid).toHaveCount(0)
        })
    })
}

test('the player aid keeps the keys from the table behind it', async ({ page }) => {
    await openScenario(page, 'Countryside')
    const before = await actionCount(page)
    await page.getByRole('button', { name: 'Player aid' }).click()
    const aid = page.getByRole('dialog', { name: 'Player aid' })
    await page.keyboard.press('f')
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('dialog:modal')).toHaveCount(1)
    expect(
        await page.evaluate(() => [
            window.antiquitySession.mapFills,
            window.antiquitySession.isViewingHistory
        ])
    ).toEqual([false, false])
    await page.keyboard.press('Escape')
    await expect(aid).toHaveCount(0)
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => actionCount(page)).toBeLessThan(before)
})

test('a chosen house is told in ink, whether or not it can be paid for', async ({ page }) => {
    await openScenario(page, 'City building')
    const house = page.locator('.houses > button', { has: page.locator('.off') }).first()
    const number = await house.locator('b').innerText()
    const dim = await house.locator('b').evaluate((told) => getComputedStyle(told).color)
    await house.click()
    const chosen = page.locator('.houses > button[aria-pressed="true"] b')
    await expect(chosen).toHaveText(number)
    await expect(chosen).not.toHaveCSS('color', dim)
})

test.describe('the header of a phone', () => {
    test.use({ ...PHONE, viewport: { width: 360, height: 720 } })

    test('has room for all its keys', async ({ page }) => {
        await openScenario(page, 'Four cities countryside')
        for (let turn = 0; turn < 2; turn++) {
            const before = await actionCount(page)
            await page.evaluate(() => {
                const { land } = window.antiquitySession
                const venture = land.ventures.find(
                    ({ tool, affordable, anywhere }) =>
                        tool.kind === 'producer' && affordable && anywhere
                )
                if (venture) land.pickUp(venture.tool)
            })
            const [choice] = await targets(page)
            await hex(page, choice).tap()
            await map(page).locator('.key.accept').tap()
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
            await settle(page)
        }
        await expect(page.getByRole('button', { name: 'Restart turn' })).toBeVisible()
        const said = await page.locator('.band .famine').boundingBox()
        const keys = await page.locator('.band .keys').boundingBox()
        expect((said?.x ?? 0) + (said?.width ?? 0)).toBeLessThanOrEqual(keys?.x ?? 0)
        expect((keys?.x ?? 0) + (keys?.width ?? 0)).toBeLessThanOrEqual(360)
    })
})

test('a harvest order can be changed by a player who sees only their own side', async ({
    page
}) => {
    await openScenario(page, 'Exploring')
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByLabel('Protected mode', { exact: true }).check({ force: true })
    await page.mouse.click(4, 90)
    await page.getByLabel('Protected view', { exact: true }).selectOption('ann')
    await expect.poll(() => page.evaluate(() => window.antiquitySession.me?.playerId)).toBe('ann')
    await settle(page)

    const order = () =>
        page.evaluate(() => {
            const { gameState } = window.antiquitySession
            return gameState.countryside.producer('producer-1').order
        })
    const choose = async (place: number) => {
        const hex = await page.evaluate((at) => {
            const session = window.antiquitySession
            const { land } = session
            session.choose('tool', { kind: 'harvest', producerId: 'producer-1' })
            session.push('hexes', [land.orderable[at]])
            return land.orderable[at]
        }, place)
        await page.getByRole('button', { name: 'Keep this order' }).click()
        await expect.poll(order).toEqual([hex])
        await settle(page)
    }
    const last = () =>
        page.evaluate(() => {
            const { id, supersedesActionId } = window.antiquitySession.actions.at(-1) ?? {}
            return { id, supersedesActionId }
        })
    await choose(0)
    const first = await last()
    await choose(1)
    // The host refuses a second order that does not say which one it replaces.
    expect((await last()).supersedesActionId).toBe(first.id)
})
