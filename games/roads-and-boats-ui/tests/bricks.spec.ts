import { expect, test, type Page } from '@playwright/test'
import { CHEAP_BRICKS, Good, LAST_BRICK, Phase, type Goods } from '@tabletop/roads-and-boats'
import {
    DESK,
    PHONE,
    expectNoErrors,
    openScenario,
    placeTransporter,
    settle,
    watchErrors
} from './harness.js'
import { finish, move, planned, press, sitAs, undo } from './seats.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const RED_HOME = '-1,5/0'
const LAY = 'Lay a brick'
const NO_BRICKS = 'Done, without laying bricks'

const bricks = (page: Page) =>
    page.evaluate(() => window.roadsSession.recordedGameState.wonder.length)
const cardOf = (page: Page, name: string) =>
    page.locator('.players article').filter({ hasText: name })
const turn = (page: Page) => page.evaluate(() => window.roadsSession.recordedGameState.turn)

// Red is done with building before the others, and plans to lay some bricks.
async function planBricks(page: Page, count: number) {
    await sitAs(page, 'ann')
    await finish(page)
    for (let laid = 0; laid < count; laid += 1) await press(page, LAY)
}

async function blueLaysOne(page: Page) {
    await sitAs(page, 'cleo')
    await press(page, NO_BRICKS)
    await sitAs(page, 'ben')
    await finish(page)
    await press(page, LAY)
}

for (const [screen, use] of Object.entries({ desktop: DESK, phone: PHONE })) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('planned bricks are laid in turn when nobody else lays one', async ({ page }) => {
            await openScenario(page, 'Online plan bricks')
            await sitAs(page, 'ann')
            await finish(page)
            await expect(page.getByText('or decide later')).toBeVisible()
            await press(page, LAY)
            await press(page, LAY)
            expect(await planned(page)).toEqual(['buyBrick', 'buyBrick'])
            expect(await bricks(page)).toBe(46)
            await expect(page.getByRole('img', { name: '48 bricks' })).toHaveAccessibleName(
                /2 still to come$/
            )
            await finish(page)
            const list = page.getByRole('region', { name: 'Still to come' })
            await expect(list).toContainText('Waits for your turn')
            await expect(list).toContainText('for 2 bricks')
            await expect(list).toContainText('You are asked first if somebody lays before you.')

            await sitAs(page, 'cleo')
            await expect(cardOf(page, 'Thunderstruck_Merchant')).toContainText('done')
            await press(page, NO_BRICKS)
            await sitAs(page, 'ben')
            await press(page, NO_BRICKS)
            await expect.poll(() => turn(page)).toBe(20)
            expect(await bricks(page)).toBe(49)
        })

        test('whoever wants to be asked decides when somebody lays first', async ({ page }) => {
            await openScenario(page, 'Online plan bricks')
            await planBricks(page, 2)
            await finish(page)
            await blueLaysOne(page)

            await sitAs(page, 'ann')
            await expect(page.getByText('laid a brick before you.')).toBeVisible()
            await expect(page.getByText('Choose whether to lay your bricks.')).toBeVisible()
            await expect(page.getByRole('button', { name: 'No bricks' })).toBeVisible()
            await undo(page)
            await expect(page.getByText('Choose whether to lay your brick.')).toBeVisible()
            await press(page, LAY)
            await press(page, /^Lay 2/)
            await expect.poll(() => turn(page)).toBe(20)
            expect(await bricks(page)).toBe(50)
        })
    })
}

test.describe('at the wonder', () => {
    test.use(PHONE)

    test('bricks go down unasked for whoever lays anyway', async ({ page }) => {
        await openScenario(page, 'Online plan bricks')
        await planBricks(page, 1)
        await page.getByRole('button', { name: 'Lay anyway' }).click()
        await finish(page)
        await blueLaysOne(page)
        await expect.poll(() => turn(page)).toBe(20)
        expect(await bricks(page)).toBe(49)
    })

    test('no brick is laid for whoever thinks better of it', async ({ page }) => {
        await openScenario(page, 'Online plan bricks')
        await planBricks(page, 1)
        await finish(page)
        await blueLaysOne(page)
        await sitAs(page, 'ann')
        await undo(page)
        expect(await planned(page)).toEqual([])
        await press(page, 'Redo')
        await expect(page.getByText('laid a brick before you.')).toBeVisible()
        await press(page, 'No bricks')
        await expect.poll(() => turn(page)).toBe(20)
        expect(await bricks(page)).toBe(48)
    })

    test('whoever decides later is asked when their turn comes', async ({ page }) => {
        await openScenario(page, 'Online plan bricks')
        await sitAs(page, 'ann')
        await finish(page)
        await press(page, 'Ask me later')
        await expect(page.getByText('are building.')).toBeVisible()
        await undo(page)
        await press(page, 'Ask me later')
        await blueLaysOne(page)

        await sitAs(page, 'ann')
        await expect(page.getByText('Choose the goods to pay for a brick.')).toBeVisible()
        await press(page, 'No bricks')
        await expect.poll(() => turn(page)).toBe(20)
    })

    test('the last to finish building can still decide later', async ({ page }) => {
        await openScenario(page, 'Online plan bricks')
        for (const playerId of ['cleo', 'ben', 'ann']) {
            await sitAs(page, playerId)
            await finish(page)
            await expect(page.getByText('or decide later')).toBeVisible()
            await press(page, 'Ask me later')
        }
        await expect(page.getByText('ProfessorPlumbob is building the wonder.')).toBeVisible()
    })

    test('whoever plans the last brick of the wonder is told so', async ({ page }) => {
        await openScenario(page, 'Online plan bricks', (state) => {
            const missing = LAST_BRICK[state.players.length] - 1 - state.wonder.length
            state.wonder.push(...Array(missing).fill('cleo'))
        })
        await planBricks(page, 1)
        await expect(page.getByText('Your brick completes the wonder.')).toBeVisible()
        await expect(page.getByRole('button', { name: LAY })).toHaveCount(0)
    })

    test('a planned turn that leaves the bricks for later holds up nobody', async ({ page }) => {
        await openScenario(page, 'Online wait for others')
        await sitAs(page, 'ann')
        await move(page, 'ann:7', '1,4')
        await finish(page)
        await finish(page)
        await page.getByRole('button', { name: 'Ask me later' }).click()
        await expect(page.getByText('Your turn is done for now')).toBeVisible()
        await expect(page.getByRole('region', { name: 'Still to come' })).toContainText('move a')
        await undo(page)
        await press(page, 'Redo')
        await expect(page.getByText('Your turn is done for now')).toBeVisible()
        await sitAs(page, 'cleo')
        await finish(page)
        await expect
            .poll(() => page.evaluate(() => window.roadsSession.gameState.activePlayerIds))
            .toEqual(['ben', 'cleo'])
        await sitAs(page, 'ann')
        await expect(page.getByText('are moving.')).toBeVisible()
    })

    test('whoever has left the bricks for later still answers the others', async ({ page }) => {
        await openScenario(page, 'Online wait for others', (state) => {
            state.exchanges.push({
                id: 'cleo-asks',
                fromId: 'cleo',
                toId: 'ann',
                transporterId: 'cleo:6',
                otherId: 'ann:10',
                handovers: [
                    { from: 'ann:10', to: 'cleo:6', goods: [{ good: Good.Fuel, count: 1 }] }
                ]
            })
        })
        await sitAs(page, 'ann')
        await move(page, 'ann:7', '1,4')
        await finish(page)
        await finish(page)
        await page.getByRole('button', { name: 'Ask me later' }).click()
        await expect(page.getByText('Choose whether to accept the offer.')).toBeVisible()
        await press(page, 'Decline')
        await expect(page.getByText('Your turn is done for now')).toBeVisible()
    })

    // Blue can take what lies at the home of red.
    async function meetThief(page: Page, trunks: number, others: Goods) {
        await openScenario(page, 'Online plan bricks', (state) => {
            const ben = state.players.find(({ playerId }) => playerId === 'ben')
            if (ben) ben.phase = Phase.Movement
            placeTransporter(state, 'ben:6', { place: RED_HOME, cargo: [] })
            state.ground[RED_HOME] = [{ good: Good.Trunks, count: trunks }, ...others]
        })
        await planBricks(page, 1)
        await finish(page)
        await sitAs(page, 'ben')
        await page.evaluate(() => {
            const { cargo, gameState } = window.roadsSession
            cargo.take(gameState.transporter('ben:6'))
        })
        await settle(page)
        for (let left = trunks; left > 0; left -= 1) await press(page, /^Load trunk/)
        await sitAs(page, 'ann')
    }

    test('whoever loses the goods they planned with can pay with others', async ({ page }) => {
        await meetThief(page, 2, [{ good: Good.Stone, count: 2 }])
        await expect(page.getByText('The goods for what you planned are gone.')).toBeVisible()
        await press(page, LAY)
        expect(await planned(page)).toEqual(['buyBrick'])
        await finish(page)
        await expect(page.getByText('Your turn is done')).toBeVisible()
    })

    test('whoever loses the goods and decides later can take that back', async ({ page }) => {
        await meetThief(page, 2, [{ good: Good.Stone, count: 2 }])
        const later = page.getByRole('button', { name: 'Ask me later' })
        await later.click()
        await expect(page.getByText('Your turn is done for now')).toBeVisible()
        expect(await planned(page)).toEqual([])
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await expect(page.getByText('or decide later')).toBeVisible()
        await later.click()
        await expect(page.getByText('Your turn is done for now')).toBeVisible()
    })

    test('whoever has nothing left to pay with is told so', async ({ page }) => {
        await meetThief(page, 2, [])
        const slip = page.locator('.slip')
        await expect(slip).toContainText('QuartermasterOdalys')
        await expect(slip).toContainText('You can no longer pay for the bricks you planned.')
        await expect(slip.getByRole('button', { name: 'Leave it out' })).toHaveCount(0)
    })

    test('whoever planned bricks is told when they cost more', async ({ page }) => {
        await openScenario(page, 'Online plan bricks', (state) => {
            state.wonder = state.wonder.slice(0, CHEAP_BRICKS - 1)
        })
        await planBricks(page, 2)
        await finish(page)
        await blueLaysOne(page)
        await sitAs(page, 'ann')
        await expect(page.getByText('Every brick now costs one good more.')).toBeVisible()
        await press(page, LAY)
        expect(await planned(page)).toEqual(['buyBrick'])
    })
})
