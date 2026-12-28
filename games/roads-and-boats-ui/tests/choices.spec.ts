import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    SIDEWAYS,
    expectNoErrors,
    map,
    mapAtRest,
    openScenario,
    pressTile,
    settle,
    watchErrors
} from './harness.js'

test.use(DESK)
test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const handOf = (page: Page) => page.evaluate(() => window.roadsSession.cargo.hand?.id)
const focusOf = (page: Page) => page.evaluate(() => window.roadsSession.focus)

async function press(page: Page, name: string) {
    await page.getByRole('button', { name, exact: true }).click()
    await settle(page)
}

test('Redo takes the transporter in hand again, and looks where it went', async ({ page }) => {
    await openScenario(page, 'Movement')
    await page.getByRole('button', { name: /^Choose the truck/ }).click()
    await pressTile(page, '1,3')
    await settle(page)
    await press(page, 'Undo')
    await page.evaluate(() => window.roadsSession.lookAt('0,4'))
    await press(page, 'Redo')
    expect(await handOf(page)).toBe('ann:11')
    expect(await focusOf(page)).toBe('1,3')
})

test('a press on a tile looks at it, and never moves what stands on the last one', async ({
    page
}) => {
    await openScenario(page, 'Take the train')
    const placeOf = () =>
        page.evaluate(() => window.roadsSession.gameState.transporter('ann:11').place)
    expect(await placeOf()).toBe('2,4/0')
    for (const tile of ['2,4', '1,4', '2,3', '2,4']) {
        await pressTile(page, tile)
        await settle(page)
        expect(await focusOf(page)).toBe(tile)
        expect(await handOf(page)).toBeUndefined()
        await expect(page.getByText('Choose a transporter to move.')).toBeVisible()
    }
    expect(await placeOf()).toBe('2,4/0')

    await page.getByRole('button', { name: /^Choose your wagon/ }).click()
    expect(await handOf(page)).toBe('ann:11')
    await pressTile(page, '1,4')
    await settle(page)
    expect(await placeOf()).toBe('1,4/0')
})

test('a transporter that has arrived goes on only when asked', async ({ page }) => {
    await openScenario(page, 'Movement')
    const placeOf = () =>
        page.evaluate(() => window.roadsSession.gameState.transporter('ann:11').place)
    await page.getByRole('button', { name: /^Choose the truck/ }).click()
    await pressTile(page, '1,3')
    await settle(page)
    await expect(
        page.getByText('Choose another transporter, or go on with this one.')
    ).toBeVisible()
    await press(page, 'Unload all')
    expect(await handOf(page)).toBe('ann:11')
    await pressTile(page, '1,4')
    await settle(page)
    expect(await placeOf()).toBe('1,3/0')
    expect(await focusOf(page)).toBe('1,4')

    await page.getByRole('button', { name: /^Choose the truck/ }).click()
    await pressTile(page, '1,4')
    await settle(page)
    expect(await placeOf()).toBe('1,4/0')

    await press(page, 'Go on, 2 steps left')
    await expect(page.getByText('Choose where the truck goes next.')).toBeVisible()
    await pressTile(page, '0,4')
    await settle(page)
    expect(await placeOf()).toBe('0,4/0')
})

test('a press where somebody comes first explains itself, and changes no choice', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    const pressHeldUp = () =>
        page.evaluate(() => {
            const session = window.roadsSession
            for (const transporter of session.movement.movers) {
                session.cargo.take(transporter)
                const mark = session.map.marks.find(({ waits, spots }) => waits && spots.length > 0)
                if (!mark) continue
                mark.spots[0].press()
                return transporter.id
            }
        })
    const hand = await pressHeldUp()
    expect(hand).toBeDefined()
    const held = page.getByText(/still producing there\.|could still come there\./)
    await expect(held).toBeVisible()
    await press(page, 'Play elsewhere')
    await expect(held).toBeHidden()
    expect(await handOf(page)).toBe(hand)

    await pressHeldUp()
    await expect(held).toBeVisible()
    await press(page, 'Undo')
    await expect(held).toBeHidden()
    expect(await handOf(page)).toBe(hand)
})

test('nobody is waited for once they are done', async ({ page }) => {
    await openScenario(page, 'Movement')
    await page.getByRole('button', { name: /^Choose the truck/ }).click()
    await page.evaluate(() =>
        window.roadsSession.choose('held', { uncontested: [], quiet: ['1,3'] })
    )
    await expect(page.getByText('Choose where the truck goes.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Play elsewhere' })).toHaveCount(0)
    expect(await page.evaluate(() => window.roadsSession.chosen('held'))).toBeUndefined()
})

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`a flight on a ${screen}`, () => {
        test.use(use)

        const plane = (page: Page) =>
            page.evaluate(() => {
                const [{ place, cargo, flock }] = window.roadsSession.gameState.transporters.filter(
                    ({ kind }) => kind === 'plane'
                )
                return {
                    place,
                    goods: cargo.map(({ good, count }) => `${count} ${good}`),
                    geese: flock?.reduce((sum, { count }) => sum + count, 0)
                }
            })
        const lying = (page: Page, place: string) =>
            page.evaluate(
                (at) =>
                    window.roadsSession.gameState
                        .goodsAt(at)
                        .map(({ good, count }) => `${count} ${good}`),
                place
            )
        const choosePlane = (page: Page) =>
            page
                .getByRole('button', { name: /^Choose the plane/ })
                .filter({ visible: true })
                .click()

        async function drop(page: Page, name: string) {
            await page.getByRole('button', { name, exact: true }).first().click()
            await settle(page)
        }

        async function takeOff(page: Page) {
            await openScenario(page, 'Fly a plane')
            await choosePlane(page)
            await press(page, 'Geese that fly along: more')
            await mapAtRest(page)
            await pressTile(page, '3,5')
            await settle(page)
        }

        test('drops goods as it goes, and a stray press loses none of it', async ({ page }) => {
            await takeOff(page)
            await expect(
                page.getByText('Choose what to drop here, land, or fly to another tile.')
            ).toBeVisible()
            await expect(page.getByRole('button', { name: /^Done/ })).toBeDisabled()
            await expect(page.getByRole('button', { name: /^Choose the plane/ })).toBeInViewport({
                ratio: 1
            })
            await page.getByRole('button', { name: /^Drop and land on the north/ }).click()
            await drop(page, 'Drop gold')
            expect(await lying(page, '3,5/0')).toEqual(['1 gold'])
            await page.getByRole('button', { name: /^Drop and land on the southwest/ }).click()
            await drop(page, 'Drop stone')
            expect(await lying(page, '3,5/1')).toEqual(['1 stone'])

            await page.getByRole('button', { name: 'Deselect the plane' }).click()
            await expect(page.getByText('Your plane is still in the air.')).toBeVisible()
            await choosePlane(page)
            expect(await plane(page)).toEqual({ place: '3,5/0', goods: ['1 gold'], geese: 1 })

            await mapAtRest(page)
            await pressTile(page, '3,4')
            await settle(page)
            expect(await plane(page)).toEqual({ place: '3,4/0', goods: ['1 gold'], geese: 1 })
            await press(page, 'Land here')
            expect(await plane(page)).toEqual({ place: '3,4/0', goods: ['1 gold'] })
            expect(await lying(page, '3,4/0')).toEqual(['1 goose'])
            await expect(page.getByRole('button', { name: /^Done/ })).toBeEnabled()
        })

        test('Undo takes back one step of it at a time', async ({ page }) => {
            await takeOff(page)
            await drop(page, 'Drop gold')
            await drop(page, 'Drop stone')
            for (const goods of [
                ['1 gold', '1 stone'],
                ['2 gold', '1 stone']
            ]) {
                await press(page, 'Undo')
                const { goods: left, geese } = await plane(page)
                expect(left.toSorted()).toEqual(goods.toSorted())
                expect(geese).toBe(1)
            }
            await press(page, 'Undo')
            expect((await plane(page)).place).toBe('2,4/0')
            expect(await handOf(page)).toBeDefined()
        })

        test('a transporter below can load at once what was dropped', async ({ page }) => {
            await takeOff(page)
            await page.getByRole('button', { name: /^Drop and land on the north/ }).click()
            await drop(page, 'Drop gold')
            await page.getByRole('button', { name: 'Choose your donkey' }).click()
            await press(page, 'Load gold')
            expect(await lying(page, '3,5/0')).toEqual([])
            await expect(page.getByRole('button', { name: 'Unload gold' })).toBeVisible()
        })
    })
}

test('gives up the boats that a dried up sea leaves on land', async ({ page }) => {
    await openScenario(page, 'Give up boats')
    const boats = () =>
        page.evaluate(() =>
            window.roadsSession.gameState.transportersOf('ann').map(({ kind }) => kind)
        )
    await expect(page.getByRole('button', { name: 'Keep them all' })).toBeVisible()
    await page
        .getByRole('button', { name: /^Give up the rowboat/ })
        .first()
        .click()
    await page
        .getByRole('button', { name: /^Give up the raft/ })
        .first()
        .click()
    await expect(page.getByRole('button', { name: 'Give up 2 of 2' })).toBeVisible()
    await press(page, 'Undo')
    await press(page, 'Give up 1 of 2')
    expect(await boats()).toContain('raft')
    expect(await boats()).not.toContain('rowboat')
})

test('goods that can be saved from the flood count as work left', async ({ page }) => {
    await openScenario(page, 'Save goods')
    const done = page.getByRole('button', { name: /^Done/ })
    await expect(done).toContainText('1 left')
    await expect(done).not.toHaveClass(/ink/)
    await page.getByRole('button', { name: /^Choose the raft/ }).click()
    await press(page, 'Load gold')
    await page.getByRole('button', { name: /^Load board/ }).click()
    await settle(page)
    await expect(done).toHaveClass(/ink/)
    await expect(page.getByText('You can still choose other goods to save.')).toBeVisible()
    await press(page, 'Undo')
    await expect(done).toContainText('1 left')
})

for (const [screen, use] of Object.entries({ desktop: DESK, 'phone held sideways': SIDEWAYS })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('a look at a tile ends with a second press, or with Close', async ({ page }) => {
            for (const name of [
                'Bid for lots',
                'Trade',
                'Lay bricks',
                'Fire power plant',
                'Choose place in order',
                'End of game'
            ]) {
                await openScenario(page, name)
                const whole = page.getByRole('button', { name: 'The whole map' })
                if (await whole.isVisible()) await whole.tap()
                await expect
                    .poll(async () => (await map(page).boundingBox())?.height)
                    .toBeLessThan(use.viewport.height)
                await mapAtRest(page)
                const scene = () => page.evaluate(() => window.roadsSession.scene?.kind)
                const before = await scene()
                const ends = {
                    'a second press': () => pressTile(page, '1,2'),
                    Close: () => page.getByRole('button', { name: /^Close / }).click()
                }
                for (const [way, end] of Object.entries(ends)) {
                    await pressTile(page, '1,2')
                    expect(await scene(), `${name}, ${way}`).toBe('tile')
                    await end()
                    expect(await scene(), `${name}, ${way}`).toBe(before)
                }
            }
        })
    })
}
