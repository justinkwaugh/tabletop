import { expect, test, type Page } from '@playwright/test'
import { BuildingType, Good } from '@tabletop/roads-and-boats'
import { DESK, PHONE, expectNoErrors, openScenario, watchErrors } from './harness.js'
import { cargoOf, choose, finish, move, placeOf, planned, press, sitAs, undo } from './seats.js'

test.use(DESK)
test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const DONKEY = 'ann:7'
const MAKE = /^Make 2 boards/

const boards = (count: number) => [expect.objectContaining({ good: Good.Boards, count })]

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('what somebody ahead holds up is made ahead, and the rest at once', async ({
            page
        }) => {
            await openScenario(page, 'Online plan production')
            await sitAs(page, 'ann')
            await press(page, MAKE)
            expect(await planned(page)).toEqual(['produce'])
            expect(await cargoOf(page, DONKEY)).toEqual(boards(2))
            await expect(page.locator('.slip')).toHaveCount(0)
            const sawmill = page.getByRole('button', { name: /^Make in the sawmill/ })
            await expect(sawmill).toHaveAccessibleName('Make in the sawmill, waits for others')

            await page.getByRole('button', { name: 'Make in the coal burner' }).click()
            await press(page, /^Make 1 fuel/)
            expect(await planned(page)).toEqual(['produce'])

            await sitAs(page, 'cleo')
            expect(await cargoOf(page, DONKEY)).toEqual([])
            expect(await cargoOf(page, 'ann:9')).toEqual([
                expect.objectContaining({ good: Good.Fuel, count: 1 })
            ])
        })
    })
}

test('a turn is planned from the production to its end, and played when others are done', async ({
    page
}) => {
    await openScenario(page, 'Online plan production')
    await sitAs(page, 'ann')
    await press(page, MAKE)
    await finish(page)
    await move(page, DONKEY, '0,5')
    await finish(page)
    await press(page, 'Done, without laying bricks')
    expect(await planned(page)).toEqual(['produce', 'endPhase', 'move', 'endPhase', 'endPhase'])
    const ahead = page.getByLabel('Still to come')
    await expect(ahead.getByText('Production')).toBeVisible()
    await expect(ahead.getByText('Movement')).toBeVisible()

    await sitAs(page, 'cleo')
    for (const phase of ['movement', 'building', 'wonder']) {
        await finish(page)
        expect(await page.evaluate(() => window.roadsSession.me?.phase)).toBe(phase)
    }
    await sitAs(page, 'ben')
    for (let phase = 0; phase < 3; phase++) await finish(page)
    await expect.poll(() => cargoOf(page, DONKEY)).toEqual(boards(2))
    expect(await placeOf(page, DONKEY)).toBe('0,5/0')
})

test('what was planned to be made is left out once the goods are gone', async ({ page }) => {
    await openScenario(page, 'Online plan production')
    await sitAs(page, 'ann')
    await press(page, MAKE)
    await finish(page)
    await move(page, 'ann:6', '0,4')

    await sitAs(page, 'cleo')
    for (let batch = 0; batch < 3; batch++) await press(page, MAKE)

    await sitAs(page, 'ann')
    const slip = page.locator('.slip')
    await expect(slip).toContainText('ProfessorPlumbob')
    await expect(slip).toContainText('You can no longer make boards there.')
    await press(page, 'Leave it out')
    await expect(slip).toHaveCount(0)
    expect(await planned(page)).toEqual(['move'])
    expect(await cargoOf(page, DONKEY)).toEqual([])
})

async function makeWagon(page: Page) {
    await page.getByRole('button', { name: 'Make in the wagon factory' }).click()
    await press(page, /^Make a wagon/)
}

test('a wagon that is never made takes along what was planned with it', async ({ page }) => {
    await openScenario(page, 'Online plan production', (state) => {
        const sawmill = state.buildings.find(({ id }) => id === '0,4#0')
        Object.assign(sawmill ?? {}, { type: BuildingType.WagonFactory })
        state.ground['0,4/0'] = [
            { good: Good.Trunks, count: 1 },
            { good: Good.Boards, count: 2 }
        ]
    })
    await sitAs(page, 'ann')
    await makeWagon(page)
    await finish(page)
    const wagon = await page.evaluate(() => {
        const { gameState, recordedGameState } = window.roadsSession
        const before = new Set(recordedGameState.transporters.map(({ id }) => id))
        return gameState.transporters.find(({ id }) => !before.has(id))?.id ?? ''
    })
    await move(page, wagon, '1,4')
    await move(page, 'ann:6', '0,4')
    expect(await planned(page)).toEqual(['makeTransporter', 'endPhase', 'move', 'move'])

    await sitAs(page, 'cleo')
    await makeWagon(page)

    await sitAs(page, 'ann')
    await expect(page.locator('.slip')).toContainText('You can no longer make a transporter there.')
    await press(page, 'Leave it out')
    await expect(page.locator('.slip')).toHaveCount(0)
    expect(await planned(page)).toEqual(['move'])
    expect(await placeOf(page, DONKEY)).toBe('0,4/0')

    // The table opens again without the wagon.
    await sitAs(page, 'ben')
    await sitAs(page, 'ann')
    expect(await planned(page)).toEqual(['move'])
    await undo(page)
    expect(await planned(page)).toEqual([])
})

test('goods that somebody ahead will leave behind can be planned with', async ({ page }) => {
    await openScenario(page, 'Online plan production')
    await sitAs(page, 'ann')
    await finish(page)
    expect(await planned(page)).toEqual([])
    await choose(page, DONKEY)
    const sawmill = () =>
        page.evaluate(() => window.roadsSession.planning.unplayed?.buildingIds.has('0,4#0'))
    expect(await sawmill()).toBe(true)
    await press(page, /^Load board/)
    expect(await planned(page)).toEqual(['moveGoods'])
    expect(await cargoOf(page, DONKEY)).toEqual(boards(1))

    for (const other of ['cleo', 'ben']) {
        await sitAs(page, other)
        for (let phase = 0; phase < 3; phase++) await finish(page)
    }
    await expect.poll(() => cargoOf(page, DONKEY)).toEqual(boards(1))
})

test('one transporter goes back without what was planned to be made', async ({ page }) => {
    await openScenario(page, 'Online plan production')
    await sitAs(page, 'ann')
    await press(page, MAKE)
    await finish(page)
    await move(page, DONKEY, '0,5')
    await move(page, 'ann:6', '0,4')
    await choose(page, DONKEY)
    await press(page, 'Undo its moves')
    expect(await planned(page)).toEqual(['produce', 'endPhase', 'move'])
    expect(await cargoOf(page, DONKEY)).toEqual(boards(2))
    for (const left of [['produce', 'endPhase'], ['produce'], []]) {
        await undo(page)
        expect(await planned(page)).toEqual(left)
    }
})

test('the player says first whether their manager works', async ({ page }) => {
    await openScenario(page, 'Online plan production', (state) => {
        const donkey = state.transporters.find(({ id }) => id === DONKEY)
        donkey?.cargo.push({ good: Good.Manager, count: 1 })
    })
    await sitAs(page, 'ann')
    await page.getByRole('button', { name: 'Make in the mint' }).click()
    const slip = page.locator('.slip')
    await expect(slip).toContainText('ProfessorPlumbob')
    await page.getByRole('button', { name: 'Show your manager' }).click()
    await press(page, 'Not this turn')
    await expect(slip).toHaveCount(0)
    await press(page, MAKE)
    expect(await planned(page)).toEqual(['produce'])
})
