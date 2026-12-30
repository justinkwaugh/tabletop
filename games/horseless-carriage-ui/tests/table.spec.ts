import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    actionCount,
    dragPart,
    dragSquare,
    expectNoErrors,
    hoverSquare,
    openScenario,
    planned,
    press,
    pressSquare,
    settle,
    watchErrors
} from './harness.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const PROMPTS = {
    'First departments': /choose a department/i,
    'First year': /pieces to add/i,
    'Building year 3': /pieces to add/i,
    'Building year 5': /pieces to add/i,
    'Plan returned': /took the last piece/i,
    'Research first': /choose .* marker/i,
    'Focus year 3': /choose a garage/i,
    'Selling year 4': /choose a niche/i,
    'Playing cards': /choose a card/i,
    'End of game': /richest industrialist/i
}

function button(page: Page, name: string | RegExp) {
    return page.getByRole('button', { name, exact: typeof name === 'string' })
}

// Puts a car mainline and the dealership that sells for it on the floor of the first year.
async function planFirstCar(page: Page) {
    await press(page, button(page, 'Car mainline'))
    await pressSquare(page, 7, 6)
    await press(page, button(page, 'Small dealership'))
    await pressSquare(page, 7, 8)
}

for (const { screen, use } of [
    { screen: 'a desktop', use: DESK },
    { screen: 'a phone', use: PHONE }
]) {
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

        test('builds a mainline with its dealership and the new floor', async ({ page }) => {
            await openScenario(page, 'First year')
            const finish = button(page, /finish/i)
            await expect(finish).toBeDisabled()
            await planFirstCar(page)
            expect((await planned(page)).stations.map(({ type }) => type)).toEqual([
                'familyLine',
                'smallDealer'
            ])
            await press(page, button(page, 'Place new floor'))
            await pressSquare(page, 5, -3)
            expect((await planned(page)).floor).toBe(true)
            const floor = () => page.evaluate(() => window.horselessSession.works.plan.expansion)
            const laid = await floor()
            const keep = button(page, 'Confirm')
            await press(page, keep)
            await expect(keep).toHaveCount(0)
            await pressSquare(page, 5, -3)
            await expect(keep).toHaveCount(1)
            // A press away from the floor keeps it too, and does not lay it there.
            await pressSquare(page, 3, 15)
            await expect(keep).toHaveCount(0)
            expect(await floor()).toEqual(laid)
            await expect(finish).toBeEnabled()
            const before = await actionCount(page)
            await press(page, finish)
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
        })

        test('keeps the keys of the new floor in reach', async ({ page }) => {
            await openScenario(page, 'Building year 3')
            const covered = () =>
                page.locator('.key').evaluateAll((keys) =>
                    keys
                        .filter((key) => {
                            const { x, y, width, height } = key.getBoundingClientRect()
                            const corners = [0.1, 0.9].flatMap((across) =>
                                [0.1, 0.9].map((down) =>
                                    document.elementFromPoint(x + across * width, y + down * height)
                                )
                            )
                            return !corners.every((element) => element && key.contains(element))
                        })
                        .map((key) => key.getAttribute('aria-label'))
                )
            // Beside the zoom buttons, where the check mark once lay under them.
            await press(page, button(page, 'Place new floor'))
            await pressSquare(page, 20, -6)
            await expect(page.locator('.key')).toHaveCount(4)
            await expect.poll(covered).toEqual([])
            for (let step = 0; step < 2; step++) {
                await press(page, button(page, 'Zoom in'))
                await expect.poll(covered).toEqual([])
            }
        })

        test('keeps the view while pieces are placed, moved and confirmed', async ({ page }) => {
            await openScenario(page, 'First year')
            const zoomed = () =>
                page.evaluate(() => {
                    const floor = document.querySelector('svg.factory')
                    if (!(floor instanceof SVGSVGElement)) throw Error('No factory is on screen')
                    const at = floor.getScreenCTM()
                    return at ? [at.a, at.e, at.f].map(Math.round) : []
                })
            await press(page, button(page, 'Zoom in'))
            await press(page, button(page, 'Zoom in'))
            await page.waitForTimeout(500)
            const before = await zoomed()
            await dragPart(page, button(page, 'Car mainline'), [7.6, 5])
            expect((await planned(page)).stations).toHaveLength(1)
            expect(await zoomed()).toEqual(before)
            await press(page, button(page, 'Confirm'))
            await pressSquare(page, 7, 5)
            await expect(button(page, 'Confirm')).toBeVisible()
            expect(await zoomed()).toEqual(before)

            // A new floor can go anywhere round the factory, so all of it is shown.
            const scale = () =>
                page.locator('svg.factory').evaluate((floor) => floor.getBoundingClientRect().width)
            await press(page, button(page, 'Place new floor'))
            await expect(button(page, 'Zoom out')).toHaveClass(/off/)
            await expect.poll(scale).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0)

            // Its edge moves once the places for the floor are gone, and the view does not.
            await pressSquare(page, 5, -3)
            for (let step = 0; step < 3; step++) {
                await press(page, button(page, 'Zoom in'))
                await page.waitForTimeout(260)
            }
            await page.waitForTimeout(400)
            const laid = await zoomed()
            const edge = () => page.locator('svg.factory').getAttribute('viewBox')
            const wide = await edge()
            await page.evaluate(() => window.horselessSession.works.accept())
            await expect.poll(edge).not.toBe(wide)
            await page.waitForTimeout(300)
            for (const [index, value] of (await zoomed()).entries()) {
                expect(Math.abs(value - laid[index])).toBeLessThanOrEqual(2)
            }
        })

        test('takes parts from the belt to the floor by dragging', async ({ page }) => {
            await openScenario(page, 'First year')
            const placed = async () => (await planned(page)).stations.map(({ type }) => type)
            // Off the middle of a square, where a part four squares wide could go either way.
            await dragPart(page, button(page, 'Car mainline'), [7.6, 5])
            expect(await placed()).toEqual(['familyLine'])
            const tags = page.locator('[data-tag]')
            await expect(tags).toHaveText('Needs a dealership')

            await dragPart(page, button(page, 'Battery'), { x: 20, y: 320 })
            expect(await placed()).toEqual(['familyLine'])
            await expect(page.locator('[data-carried]')).toHaveCount(0)

            await dragPart(page, button(page, 'Small dealership'), [8, 8])
            expect(await placed()).toEqual(['familyLine', 'smallDealer'])
            await expect(tags).toHaveCount(0)

            // A press still takes a part in hand after a drag.
            await press(page, button(page, 'Truck mainline'))
            await expect(button(page, 'Truck mainline')).toHaveAttribute('aria-pressed', 'true')
        })

        test('names the company whose factory is looked at', async ({ page }) => {
            await openScenario(page, 'Building year 3')
            await press(page, button(page, 'Factory of Wilhelmina_vdBerg').last())
            const headline = page.getByRole('heading', { name: /fiat\s*factory/i })
            await expect(headline).toBeVisible()
            await expect(page.getByText(/^This factory belongs to Wilhelmina_vdBerg/)).toBeVisible()
            await expect(button(page, /finish building/i)).toHaveCount(0)
            await press(page, button(page, 'Return to my factory'))
            await expect(headline).toHaveCount(0)
            await expect(button(page, /finish building/i)).toBeVisible()
        })

        for (const name of ['Building year 5', 'Focus five players', 'Selling many cars']) {
            test(`leaves the board its room at ${name}`, async ({ page }) => {
                await openScenario(page, name)
                const heightOf = async (selector: string) =>
                    (await page.locator(selector).first().boundingBox())?.height ?? 0
                const height = page.viewportSize()?.height ?? 0
                expect(await heightOf('.work > .stage')).toBeGreaterThan(height * 0.4)
                expect(await heightOf('.belt')).toBeLessThan(height * 0.17)
                const isCut = await page
                    .locator('.belt .hc-button, .bar button')
                    .evaluateAll((buttons) =>
                        buttons.some(
                            ({ scrollWidth, clientWidth, scrollHeight, clientHeight }) =>
                                scrollWidth > clientWidth || scrollHeight > clientHeight
                        )
                    )
                expect(isCut).toBe(false)
            })
        }

        test('goes back from a visit to where the player was', async ({ page }) => {
            await openScenario(page, 'Playing cards')
            const place = () => page.evaluate(() => window.horselessSession.place)
            const me = await page.evaluate(() => {
                const { me } = window.horselessSession
                return me ? window.horselessSession.getPlayerName(me.playerId) : ''
            })
            const cardOf = (name: string) => button(page, `Factory of ${name}`).last()
            const others = ['TheMarbledMerchant', 'Wilhelmina_vdBerg', 'cartographer_joe'].filter(
                (name) => name !== me
            )
            expect(await place()).toBe('market')
            for (const name of others) {
                await press(page, cardOf(name))
                expect(await place()).toBe('factory')
            }
            await press(page, cardOf(me))
            expect(await place()).toBe('market')
            // Without a visit it opens the player's own factory.
            await press(page, cardOf(me))
            expect(await place()).toBe('factory')
        })

        test('takes a placed station back with Undo', async ({ page }) => {
            await openScenario(page, 'First year')
            const before = await actionCount(page)
            await press(page, button(page, 'Car mainline'))
            await pressSquare(page, 7, 6)
            expect((await planned(page)).stations).toHaveLength(1)
            await press(page, button(page, 'Undo'))
            expect((await planned(page)).stations).toHaveLength(0)
            expect(await actionCount(page)).toBe(before)
        })

        test('passes over moves and turns with Undo', async ({ page }) => {
            await openScenario(page, 'First year')
            await planFirstCar(page)
            const places = async () => (await planned(page)).stations
            const [line, dealer] = await places()
            await press(page, button(page, 'Turn'))
            await press(page, button(page, 'Turn'))
            await pressSquare(page, line.x, line.y)
            await press(page, button(page, 'Turn'))
            await press(page, button(page, 'Mirror left to right'))
            const poses = () =>
                page.evaluate(() =>
                    window.horselessSession.works.plan.stations.map(({ rotation, mirrored }) => ({
                        rotation,
                        mirrored
                    }))
                )
            const [turned] = await poses()
            const [moved] = await places()
            expect(turned).toEqual({ rotation: 3, mirrored: true })
            expect(dealer.type).toBe('smallDealer')

            await press(page, button(page, 'Undo'))
            expect(await places()).toEqual([moved])
            expect(await poses()).toEqual([turned])
            await press(page, button(page, 'Undo'))
            expect(await places()).toEqual([])
        })

        test('starts over with no steps left to undo', async ({ page }) => {
            await openScenario(page, 'First year')
            await planFirstCar(page)
            const hasSteps = () =>
                page.evaluate(() =>
                    Object.values(window.horselessSession.selection).some(
                        ({ source }) => source === 'manual'
                    )
                )
            await press(page, button(page, 'Place new floor'))
            await pressSquare(page, 5, -3)
            await press(page, button(page, 'Confirm'))
            expect(await hasSteps()).toBe(true)
            await press(page, button(page, 'Start over'))
            expect(await planned(page)).toEqual({ stations: [], arrows: 0, floor: false })
            expect(await hasSteps()).toBe(false)
        })

        test('moves a marker up with one press', async ({ page }) => {
            await openScenario(page, 'Research first')
            const before = await actionCount(page)
            await press(page, button(page, /^Speed of .+ from \d to \d$/).first())
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
            await settle(page)
        })

        test('zooms the research tracks', async ({ page }) => {
            await openScenario(page, 'Research five players')
            const track = page.getByRole('group', { name: 'Speed research' })
            const width = async () => (await track.boundingBox())?.width ?? 0
            const before = await width()
            await press(page, button(page, 'Zoom in'))
            await press(page, button(page, 'Zoom in'))
            await expect.poll(width).toBeGreaterThan(before * 1.1)
            await press(page, button(page, 'Enter full screen'))
            await expect(track).toBeInViewport()
            await press(page, button(page, 'Exit full screen'))
        })

        test('gives the Gantt charts for a garage, or keeps them', async ({ page }) => {
            await openScenario(page, 'Focus year 3')
            const slots = () =>
                page.evaluate(() => window.horselessSession.gameState.focus?.slots ?? [])
            await press(page, button(page, /^Take garage 2/))
            await expect.poll(async () => (await slots())[1]).toBeTruthy()
            await settle(page)
            await press(page, button(page, /^Keep my \d+ charts?$/))
            await expect
                .poll(() =>
                    page.evaluate(() => window.horselessSession.gameState.focus?.passed.length)
                )
                .toBe(1)
        })

        test('opens a garage over the car, shuts it with Undo, and opens the last ones', async ({
            page
        }) => {
            await openScenario(page, 'Focus year 3')
            const shutter = page.locator('[data-shutter="1"]')
            const cars = page.locator('[data-car]')
            const shut = 'translate(0 0)'
            await press(page, button(page, /^Take garage 2/))
            await settle(page)
            await expect(cars).toHaveCount(1)
            await expect(shutter).not.toHaveAttribute('transform', shut)
            await press(page, button(page, 'Undo'))
            await settle(page)
            await expect(cars).toHaveCount(0)
            await expect(shutter).toHaveAttribute('transform', shut)

            for (const left of [3, 2, 1, 0]) {
                await press(page, button(page, /^(Keep my|Pass)/))
                if (left === 0) await expect(cars).toHaveCount(4)
                await settle(page)
            }
            await expect(page.locator('svg.factory')).toBeVisible()
        })

        test('sells in the niche chosen, through a new window', async ({ page }) => {
            await openScenario(page, 'Selling year 4')
            const windows = () =>
                page.evaluate(() => window.horselessSession.gameState.windows.length)
            const before = await windows()
            const sell = page.locator('.hc-button.go')
            await expect(sell).toBeDisabled()
            await press(page, button(page, /^Sell here for/).first())
            await expect(sell).toHaveText(/^Sell \d+ .*\$\d+$/)
            await press(page, sell)
            await expect.poll(windows).toBeGreaterThan(before)
            await settle(page)
            // What stood back while the sale was shown stands as its class says again.
            await expect(page.locator('[data-niche][style*="opacity"]')).toHaveCount(0)
        })

        test('shows what each window leaves for later', async ({ page }) => {
            await openScenario(page, 'Last year')
            const frames = page.locator('.offer .frame:not(.quiet)')
            const later = page.locator('[data-later]')
            const other = button(page, /^Other window/)
            await expect(frames).toHaveCount(4)
            await press(page, button(page, 'Sell here for $2'))
            await expect(frames).toHaveCount(0)
            await expect(later).toHaveText(['+$2'])
            await expect(
                page.getByText(/^For the rest of the year, Dunstable can only sell/)
            ).toBeVisible()
            const first = await later.getAttribute('data-later')
            await expect(other).toHaveText(/1 of 2/)
            await press(page, other)
            await expect(other).toHaveText(/2 of 2/)
            await expect(later).toHaveText(['+$2'])
            expect(await later.getAttribute('data-later')).not.toBe(first)

            await press(page, button(page, 'Undo'))
            await expect(frames).toHaveCount(4)
            // Both cars go at once here, which leaves nothing for the window to decide.
            await press(page, button(page, 'Sell here for $4').first())
            await expect(page.getByText(/^This sells everything \w+ has left/)).toBeVisible()
            await expect(later).toHaveCount(0)
            await expect(other).toHaveCount(0)
        })

        test('weighs four windows for one sale', async ({ page }) => {
            await openScenario(page, 'Selling many cars')
            const other = button(page, /^Other window/)
            const worths = new Set<number>()
            const belt = page.locator('.belt')
            const height = async () => (await belt.boundingBox())?.height
            const before = await height()
            await press(page, button(page, 'Sell here for $10'))
            expect(await height()).toBe(before)
            for (let which = 1; which <= 4; which++) {
                await expect(other).toHaveText(new RegExp(`${which} of 4`))
                worths.add(await page.evaluate(() => window.horselessSession.sales.laterWorth))
                await press(page, other)
            }
            expect(worths.size).toBeGreaterThan(2)
            const spills = await page
                .locator('.hc-button')
                .evaluateAll((buttons) =>
                    buttons.some(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)
                )
            expect(spills).toBe(false)
        })

        test('shows the steps that follow by themselves once all is sold', async ({ page }) => {
            await openScenario(page, 'Selling first')
            const goOn = button(page, 'Continue')
            const offers = button(page, /^Sell here for/)
            for (let sale = 0; sale < 20 && !(await goOn.isVisible()); sale++) {
                await press(page, offers.first())
                await press(page, page.locator('.hc-button.go'))
                await settle(page)
                await expect(goOn.or(offers.first())).toBeVisible()
            }
            const headline = page.getByRole('heading', { level: 2 })
            await expect(headline).toHaveText(/race\s*goes on/i)
            await press(page, goOn)
            await expect(headline).toHaveText(/buyers\s*want\s*more/i)
            await press(page, goOn)
            await expect(goOn).toBeHidden()
            await expect(page.getByText(/choose a card/i).first()).toBeVisible()
        })

        test('plays a card at a quadrant', async ({ page }) => {
            await openScenario(page, 'Playing cards')
            const play = button(page, 'Play card')
            await press(page, page.locator('.belt button[aria-pressed]').first())
            await expect(play).toBeDisabled()
            await press(page, button(page, 'Quadrant II'))
            const before = await actionCount(page)
            await press(page, play)
            await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
            await settle(page)
        })

        test('drives the last race once and then names the winner', async ({ page }) => {
            await openScenario(page, 'End of game')
            const winner = page.getByText(/richest industrialist/i)
            const cars = page.locator('[data-car]')
            const lefts = () =>
                cars.evaluateAll((all) => all.map((car) => car.getBoundingClientRect().left))
            const atStart = await lefts()
            expect(Math.max(...atStart) - Math.min(...atStart)).toBeLessThan(1)
            await expect(winner).toHaveCount(0)
            await expect(winner).toBeVisible()
            const atEnd = await lefts()
            expect(atEnd).toEqual(atEnd.toSorted((a, b) => b - a))
            expect(atEnd[0]).toBeGreaterThan(atStart[0] + 100)

            await press(page, button(page, 'Market'))
            await expect(cars).toHaveCount(0)
            await press(page, button(page, 'Race'))
            await expect(winner).toBeVisible()
            expect(await lefts()).toEqual(atEnd)
        })

        test('opens the player aid and closes it', async ({ page }) => {
            await openScenario(page, 'First year')
            await press(page, button(page, 'Player aid'))
            const aid = page.getByRole('dialog', { name: 'Player aid' })
            await expect(aid).toBeVisible()
            await press(page, aid.getByRole('button', { name: 'Close' }))
            await expect(aid).toBeHidden()
        })
    })
}

test.describe('with a mouse', () => {
    test.use(DESK)

    test('has the keys to the places above the board', async ({ page }) => {
        await openScenario(page, 'Building year 3')
        const keys = page.getByRole('navigation', { name: 'Show' })
        const spot = await keys.boundingBox()
        if (!spot) throw Error('The keys are not on screen')
        for (const [place, board] of [
            ['Market', 'svg.market'],
            ['Factory', 'svg.factory']
        ]) {
            await press(page, button(page, place))
            await expect
                .poll(async () => (await page.locator(board).boundingBox())?.y)
                .toBeGreaterThan(spot.y + spot.height)
            expect(await keys.boundingBox()).toEqual(spot)
        }
    })
})

test.describe('with a finger', () => {
    test.use(PHONE)

    test('pushes a rival from the keys of their card', async ({ page }) => {
        await openScenario(page, 'Research five players')
        await button(page, 'Range 1: 5 markers to move').tap()
        const keys = page.getByRole('dialog', { name: 'Range 1 to 2' })
        await expect(keys.getByRole('button', { name: /^Range 1 to 2 for / })).toHaveCount(5)
        await keys.getByRole('button', { name: 'Close' }).tap()
        await expect(keys).toHaveCount(0)

        await button(page, 'Range 1: 5 markers to move').tap()
        const before = await actionCount(page)
        await keys.getByRole('button', { name: 'Range 1 to 2 for Wilhelmina_vdBerg' }).tap()
        await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
        await settle(page)
        await expect(keys).toHaveCount(0)
        await expect(button(page, 'Range 1: 4 markers to move')).toBeVisible()
    })
})

test.describe('with a mouse and keys', () => {
    test.use(DESK)

    test('drags a station, turns it with R and takes it away with Delete', async ({ page }) => {
        await openScenario(page, 'First year')
        await press(page, button(page, 'Car mainline'))
        await pressSquare(page, 7, 6)
        const [before] = (await planned(page)).stations
        await dragSquare(page, [7, 6], [8, 9])
        const [moved] = (await planned(page)).stations
        expect([moved.x, moved.y]).not.toEqual([before.x, before.y])
        const pose = () =>
            page.evaluate(() => window.horselessSession.works.plan.stations[0].rotation)
        const turned = await pose()
        await page.keyboard.press('r')
        expect(await pose()).not.toBe(turned)
        await page.keyboard.press('Enter')
        await expect(button(page, 'Confirm')).toHaveCount(0)
        await pressSquare(page, 8, 9)
        await page.keyboard.press('Delete')
        expect((await planned(page)).stations).toHaveLength(0)
    })

    test('shows the new floor under the mouse, and mirrors it only where it lies', async ({
        page
    }) => {
        await openScenario(page, 'First year')
        await press(page, button(page, 'Place new floor'))
        const ghost = page.locator('[data-floor-ghost]')
        await hoverSquare(page, 16, 4)
        await expect(ghost).toHaveCount(1)
        await pressSquare(page, 16, 4)
        await expect(ghost).toHaveCount(0)
        const floor = () => page.evaluate(() => window.horselessSession.works.plan.expansion)
        const laid = await floor()

        // Beside the factory its bay can only open away from it.
        await button(page, 'Mirror left to right').click({ force: true })
        expect(await floor()).toEqual(laid)
        await expect(page.getByText(/your factory would block its loading bay/)).toBeVisible()

        await dragSquare(page, [16, 4], [5, -3])
        const above = await floor()
        await press(page, button(page, 'Mirror left to right'))
        expect(await floor()).toEqual({ ...above, mirrored: !above?.mirrored })
    })

    test('mirrors with F while a piece is in hand, and fills the screen otherwise', async ({
        page
    }) => {
        await openScenario(page, 'First year')
        const fills = () => page.evaluate(() => window.horselessSession.boardFills)
        await press(page, button(page, 'Place new floor'))
        await pressSquare(page, 5, -3)
        const floor = () => page.evaluate(() => window.horselessSession.works.plan.expansion)
        const laid = await floor()
        await page.keyboard.press('f')
        expect(await floor()).toEqual({ ...laid, mirrored: !laid?.mirrored })
        expect(await fills()).toBe(false)
        await page.keyboard.press('Enter')
        await page.keyboard.press('f')
        await expect.poll(fills).toBe(true)
    })

    test('takes back an arrow added to a station of an earlier year', async ({ page }) => {
        await openScenario(page, 'Building year 5')
        await page.evaluate(() => {
            const { works, me } = window.horselessSession
            const arrow = me?.factory.indicators[0]
            const station = me?.factory.stations.find(({ id }) => id === arrow?.stationId)
            if (!arrow || !station) return
            const { x, y } = station
            window.horselessSession.push('plan', {
                ...works.plan,
                indicators: [{ ...arrow, x: x - 1, y }]
            })
            works.press({ x: x + 0.5, y: y + 0.5 })
        })
        expect(await planned(page)).toMatchObject({ arrows: 1 })
        await button(page, 'Remove new arrows').click({ force: true })
        expect(await planned(page)).toMatchObject({ arrows: 0 })
    })

    test('drags the sales window by any part of it, and still takes a press', async ({ page }) => {
        await openScenario(page, 'Last year')
        await press(page, button(page, 'Sell here for $2'))
        const later = page.locator('[data-later]')
        const chosen = page.locator('.offer.chosen')
        const middle = async (key: string) => {
            const box = await page.locator(`[data-niche="${key}"]`).boundingBox()
            if (!box) throw Error('The niche is not on screen')
            return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        }
        const drag = async (from: string, to: string) => {
            const [start, end] = [await middle(from), await middle(to)]
            await page.mouse.move(start.x, start.y)
            await page.mouse.down()
            await page.mouse.move(end.x, end.y, { steps: 8 })
            await page.mouse.up()
        }
        const [first, second] = ['1,0', '0,1']
        const start = await later.getAttribute('data-later')
        const other = start === first ? second : first
        const niche = await chosen.getAttribute('transform')
        await drag(start ?? '', other)
        await expect(later).toHaveAttribute('data-later', other)
        expect(await chosen.getAttribute('transform')).toBe(niche)
        await drag('0,0', start ?? '')
        expect(await chosen.getAttribute('transform')).toBe(niche)

        const at = await middle((await later.getAttribute('data-later')) ?? '')
        await page.mouse.click(at.x, at.y)
        expect(await chosen.getAttribute('transform')).not.toBe(niche)
    })

    test('has no check mark for what was built before', async ({ page }) => {
        await openScenario(page, 'Building year 5')
        await page.evaluate(() => {
            const { works, me } = window.horselessSession
            const marketing = me?.factory.stations.find(({ type }) => type === 'marketing')
            if (marketing) works.press({ x: marketing.x + 0.5, y: marketing.y + 0.5 })
        })
        await expect
            .poll(() => page.evaluate(() => window.horselessSession.works.chosen?.type))
            .toBe('marketing')
        await expect(button(page, 'Confirm')).toHaveCount(0)
    })

    test('starts a scenario clean when it is opened again', async ({ page }) => {
        await openScenario(page, 'First year')
        await press(page, button(page, 'Car mainline'))
        await pressSquare(page, 7, 6)
        expect((await planned(page)).stations).toHaveLength(1)
        await openScenario(page, 'First year')
        expect((await planned(page)).stations).toHaveLength(0)
    })

    test('moves the marker under the mouse, up to the edge of its room', async ({ page }) => {
        await openScenario(page, 'Research five players')
        const { tried, wrong } = await page.evaluate(() => {
            const EDGE = 0.5
            const wrong: string[] = []
            const rooms = [...document.querySelectorAll('[data-marker] .room')]
            for (const room of rooms) {
                const marker = room.closest('[data-marker]')
                const { left, right, top, bottom } = room.getBoundingClientRect()
                for (const x of [left + EDGE, (left + right) / 2, right - EDGE]) {
                    for (const y of [top + EDGE, (top + bottom) / 2, bottom - EDGE]) {
                        const hit = document.elementFromPoint(x, y)?.closest('[data-marker]')
                        if (hit !== marker)
                            wrong.push(`${marker?.getAttribute('data-marker')} at ${x},${y}`)
                    }
                }
            }
            return { tried: rooms.length, wrong }
        })
        expect(tried).toBeGreaterThan(20)
        expect(wrong).toEqual([])
    })

    test('shows on the track where a step on the belt leads', async ({ page }) => {
        await openScenario(page, 'Research five players')
        await button(page, /^Speed of .+ from \d to \d$/).hover()
        const me = await page.evaluate(() => window.horselessSession.me?.playerId ?? '')
        await expect(page.locator('[data-raised]')).toHaveAttribute('data-raised', me)
        await page.mouse.move(5, 5)
        await expect(page.locator('[data-raised]')).toHaveCount(0)
    })

    test('keeps a marker raised until the mouse leaves its room', async ({ page }) => {
        await openScenario(page, 'Research five players')
        const rooms = await page.locator('[data-marker$=":range"] .movable').all()
        expect(rooms).toHaveLength(5)
        for (const room of rooms) {
            const owner = await room.evaluate(
                (node) => node.closest('[data-marker]')?.getAttribute('data-marker') ?? ''
            )
            const box = await room.boundingBox()
            if (!box) throw new Error('A marker has no room')
            for (const [x, y] of [
                [0.5, 0.95],
                [0.5, 0.5],
                [0.5, 0.05],
                [0.05, 0.5],
                [0.95, 0.5]
            ]) {
                await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 3 })
                await expect(page.locator('[data-raised]')).toHaveCount(1)
                expect(
                    `${await page.locator('[data-raised]').getAttribute('data-raised')}:range`
                ).toBe(owner)
            }
        }
        await page.mouse.move(5, 5)
        await expect(page.locator('[data-raised]')).toHaveCount(0)
    })

    test('prints every name in full on its poster', async ({ page }) => {
        for (const [width, height] of [
            [1440, 900],
            [1180, 760]
        ]) {
            await page.setViewportSize({ width, height })
            await openScenario(page, 'Selling five players')
            const names = await page.evaluate(() =>
                [...document.querySelectorAll('.side-page .name')].map((name) => ({
                    text: name.textContent,
                    isCut: name.scrollWidth > name.clientWidth
                }))
            )
            expect(names).toHaveLength(5)
            expect(names.filter(({ isCut }) => isCut)).toEqual([])
        }
    })

    test('says why the factory cannot open yet, and gives one department of each', async ({
        page
    }) => {
        await openScenario(page, 'First departments')
        const open = button(page, 'Open factory')
        await press(page, button(page, 'Planning department'))
        await pressSquare(page, 6, 6)
        await expect(button(page, 'Planning department')).toBeDisabled()
        await expect(page.getByText(/now place the research department/i)).toBeVisible()
        // Far from the loading bay.
        await press(page, button(page, 'Research department'))
        await pressSquare(page, 10, 1)
        const before = await actionCount(page)
        await open.click({ force: true })
        await expect(page.locator('.warning')).toHaveText(
            /^The research department must connect to a loading bay/
        )
        expect(await actionCount(page)).toBe(before)
    })

    test('lays the plan out again when handing it in is undone', async ({ page }) => {
        await openScenario(page, 'First departments')
        const before = await actionCount(page)
        const [research, planning] = ['Research department', 'Planning department']
        await press(page, button(page, research))
        await pressSquare(page, 7, 9)
        await press(page, button(page, planning))
        await pressSquare(page, 6, 6)
        const plan = await planned(page)
        expect(plan.stations).toHaveLength(2)
        await press(page, button(page, 'Open factory'))
        await expect.poll(() => actionCount(page)).toBeGreaterThan(before)
        await settle(page)
        await press(page, button(page, 'Undo'))
        await expect.poll(() => actionCount(page)).toBe(before)
        await settle(page)
        expect(await planned(page)).toEqual(plan)
        await expect(button(page, 'Open factory')).toBeEnabled()
    })

    test('takes back a plan that was handed in', async ({ page }) => {
        await openScenario(page, 'Building waiting')
        await press(page, button(page, 'Options'))
        await page.getByText('Protected mode').click()
        await page.getByLabel('Protected view').selectOption({ label: 'Wilhelmina_vdBerg' })
        await press(page, button(page, 'Change my plan'))
        await expect(button(page, 'Finish building')).toBeEnabled()
        expect((await planned(page)).stations.length).toBeGreaterThan(0)
    })

    test('steps back through the sales and forth again', async ({ page }) => {
        await openScenario(page, 'Selling with windows')
        const count = () => page.locator('[data-window]').count()
        const before = await count()
        await press(page, button(page, 'step backwards').last())
        await expect.poll(count).toBeLessThan(before)
        await press(page, button(page, 'step forwards').last())
        await expect.poll(count).toBe(before)
    })
})
