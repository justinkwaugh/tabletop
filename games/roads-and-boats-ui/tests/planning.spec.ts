import { expect, test, type Page } from '@playwright/test'
import { DESK, PHONE, actionCount, expectNoErrors, openScenario, watchErrors } from './harness.js'
import { choose, finish, move, placeOf, planned, press, sitAs, undo } from './seats.js'

test.use(DESK)
test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const MINT = '1,4'

const recorded = (page: Page) =>
    page.evaluate(() => window.roadsSession.recordedGameState.actionCount)

// What lies at the mint, and what it would still make there.
async function takeCoins(page: Page) {
    await page.getByRole('button', { name: /^Choose your wagon/ }).click()
    await press(page, /^Load coin/)
    await page.getByRole('button', { name: 'Make in the mint' }).click()
    await press(page, /^Make 1 coin/)
}

test('a move that others hold up is planned, and what is free is played at once', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:7', MINT)
    expect(await planned(page)).toEqual(['move'])
    await expect(page.locator('.slip')).toHaveCount(0)
    await expect(page.getByText('Your plan waits for')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Choose the donkey.*waits for/ })).toHaveCount(1)

    const before = await recorded(page)
    await move(page, 'ann:8', '0,4')
    expect(await planned(page)).toEqual(['move'])
    expect(await recorded(page)).toBe(before + 1)

    await sitAs(page, 'cleo')
    expect(await placeOf(page, 'ann:7')).toBe('0,4/0')
    expect(await placeOf(page, 'ann:8')).toBe('0,4/0')
    await finish(page)
    await expect.poll(() => placeOf(page, 'ann:7')).toBe('1,4/0')
})

test('Undo takes back what is planned before anything that was played', async ({ page }) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:8', '0,4')
    await move(page, 'ann:7', MINT)
    await move(page, 'ann:6', MINT)
    await undo(page)
    expect(await planned(page)).toEqual(['move'])
    await press(page, /^Redo$/)
    expect(await planned(page)).toEqual(['move', 'move'])
    for (const left of [['move'], []]) {
        await undo(page)
        expect(await planned(page)).toEqual(left)
    }
    expect(await placeOf(page, 'ann:8')).toBe('0,4/0')
    await undo(page)
    expect(await placeOf(page, 'ann:8')).toBe('0,3/0')
    expect(await actionCount(page)).toBe(0)
})

test('Undo reaches what was played before somebody else was done, past a plan', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:8', '0,4')
    await move(page, 'ann:7', MINT)
    await sitAs(page, 'ben')
    await finish(page)

    await sitAs(page, 'ann')
    expect(await planned(page)).toEqual(['move'])
    const listed = () => page.evaluate(() => window.roadsSession.undoableTargets.length)
    expect(await listed()).toBe(2)
    await undo(page)
    expect(await planned(page)).toEqual([])
    const home = await placeOf(page, 'ann:8')
    await undo(page)
    expect(await placeOf(page, 'ann:8')).not.toBe(home)
})

test('a planned step that somebody spoils can be left out, and the rest goes on', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:7', MINT)
    await press(page, /^Load coin/)
    await move(page, 'ann:6', MINT)

    await sitAs(page, 'cleo')
    await takeCoins(page)
    await finish(page)

    await sitAs(page, 'ann')
    const slip = page.locator('.slip')
    await expect(slip).toContainText('ProfessorPlumbob')
    await expect(slip).toContainText('The donkey can no longer load 1 coin.')
    await expect(slip).toContainText('Your plan stopped')
    await expect(page.getByText('Your plan has to change')).toBeVisible()
    expect(await placeOf(page, 'ann:7')).toBe('1,4/0')
    await press(page, 'Leave it out')
    await expect(slip).toHaveCount(0)
    expect(await placeOf(page, 'ann:6')).toBe('1,4/0')
})

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`with a step that failed, on a ${screen}`, () => {
        test.use(use)

        test('Done waits until it is left out, and Undo goes by what came last', async ({
            page
        }) => {
            await openScenario(page, 'Online wait for others')
            await sitAs(page, 'ann')
            await move(page, 'ann:7', MINT)
            await press(page, /^Load coin/)
            await move(page, 'ann:6', MINT)
            await sitAs(page, 'cleo')
            await takeCoins(page)

            await sitAs(page, 'ann')
            const failing = ['move', 'moveGoods', 'move']
            expect(await planned(page)).toEqual(failing)
            const done = page.getByRole('button', { name: /^Done/ })
            await expect(done.last()).toContainText('Fix plan first')
            for (const button of await done.all()) await expect(button).toBeDisabled()
            await page.evaluate(() => window.roadsSession.order.endPhase())
            expect(await planned(page)).toEqual(failing)

            const movers = () =>
                page.evaluate(() =>
                    window.roadsSession.plannedSteps.map(({ action }) =>
                        'transporterId' in action ? action.transporterId : action.type
                    )
                )
            await move(page, 'ann:8', MINT)
            expect(await movers()).toEqual(['ann:7', 'ann:8', 'ann:7', 'ann:6'])
            await undo(page)
            expect(await movers()).toEqual(['ann:7', 'ann:7', 'ann:6'])

            await press(page, 'Leave it out')
            expect(await planned(page)).toEqual(['move', 'move'])
            await finish(page)
            expect(await planned(page)).toEqual(['move', 'move', 'endPhase'])
        })
    })
}

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`with steps behind one that failed, on a ${screen}`, () => {
        test.use(use)

        test('the slip lists them, and says which one an Undo took out', async ({ page }) => {
            await openScenario(page, 'Online wait for others')
            await sitAs(page, 'ann')
            await move(page, 'ann:7', MINT)
            await press(page, /^Load coin/)
            await move(page, 'ann:7', '0,4')
            await move(page, 'ann:6', MINT)
            await sitAs(page, 'cleo')
            await takeCoins(page)

            await sitAs(page, 'ann')
            await expect(page.getByText('Your plan has to change')).toBeVisible()
            const stopped = page.locator('.slip').first()
            await expect(stopped).toContainText('Your plan stopped')
            const steps = stopped.getByRole('listitem')
            await expect(steps.first()).toBeHidden()
            await stopped.getByText('2 planned steps are waiting').click()
            await expect(steps).toHaveText([
                'go to the sawmill on the pasture',
                'go to the mint on the pasture'
            ])

            const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
            await tap('Undo')
            await expect(stopped).toContainText('1 planned step is waiting')
            const gone = page.locator('.slip').nth(1)
            await expect(gone).toContainText('Undo took this out of your plan')
            await expect(gone.getByRole('listitem')).toHaveText('go to the mint on the pasture')
            await tap('Close')
            await expect(gone).toHaveCount(0)

            await tap('Undo')
            await expect(gone).toContainText('go to the sawmill on the pasture')
            await tap('Redo')
            await expect(gone).toHaveCount(0)
            expect(await planned(page)).toEqual(['move', 'moveGoods', 'move'])
        })
    })
}

test('what somebody built on is beyond the player’s own Undo, so a vote can be asked for', async ({
    page
}) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'cleo')
    await finish(page)
    await sitAs(page, 'ann')
    await choose(page, 'ann:10')
    await press(page, /^Unload/)
    await finish(page)
    await sitAs(page, 'cleo')
    await choose(page, 'cleo:6')
    await press(page, /^Load/)

    await sitAs(page, 'ann')
    const unload = await page.evaluate(
        () =>
            window.roadsSession.actions.find(
                ({ type, playerId }) => type === 'moveGoods' && playerId === 'ann'
            )?.id
    )
    const viewed = () => page.evaluate(() => window.roadsSession.viewedHistoryPosition)
    expect(await page.evaluate(() => window.roadsSession.undoableTargets)).toEqual([])
    await expect
        .poll(async () => {
            const position = await viewed()
            if (position?.targetActionId !== unload) {
                await page.evaluate(() => window.roadsSession.history.goToPreviousAction())
            }
            return position
        })
        .toMatchObject({
            targetActionId: unload,
            beyondUndoReach: true,
            startsWithUserAction: true
        })
})

test('a slip names who spoiled a step while the one before it still waits', async ({ page }) => {
    await openScenario(page, 'Online wait for others')
    await sitAs(page, 'ann')
    await move(page, 'ann:7', MINT)
    await press(page, /^Load coin/)
    expect(await planned(page)).toEqual(['move', 'moveGoods'])

    await sitAs(page, 'cleo')
    await takeCoins(page)

    await sitAs(page, 'ann')
    expect(await planned(page)).toEqual(['move', 'moveGoods'])
    const slip = page.locator('.slip')
    await expect(slip).toContainText('ProfessorPlumbob')
    await expect(slip).toContainText('The donkey can no longer load 1 coin.')
})

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('a turn planned to its end says what is still to come', async ({ page }) => {
            await openScenario(page, 'Online wait for others')
            await sitAs(page, 'ann')
            await move(page, 'ann:7', MINT)
            await finish(page)
            await press(page, 'Done, without laying bricks')
            await expect(page.getByText('Your turn is done')).toBeVisible()
            const list = page.getByRole('region', { name: 'Still to come' })
            await expect(list).toContainText('Waits for ProfessorPlumbob')
            await expect(list).toContainText('move a')
            await expect(page.getByText('You can still change it with Undo.')).toBeVisible()
            await press(page, 'Undo')
            expect(await page.evaluate(() => window.roadsSession.working)).toBe('building')
            expect(await planned(page)).toEqual(['move', 'endPhase'])
        })
    })
}
