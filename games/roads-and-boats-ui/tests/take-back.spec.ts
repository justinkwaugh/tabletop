import { expect, test, type Page } from '@playwright/test'
import {
    DESK,
    PHONE,
    SIDEWAYS,
    actionCount,
    expectNoErrors,
    openScenario,
    settle,
    watchErrors
} from './harness.js'
import { move, planned, press, sitAs } from './seats.js'

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const DONKEY = 'ann:7'
const RAFT = 'ann:9'
const ASHORE = 'Unload the donkey on the northeast bank'

async function choose(page: Page, transporterId: string) {
    await page.evaluate((id) => {
        const { cargo, gameState } = window.roadsSession
        cargo.take(gameState.transporter(id))
    }, transporterId)
    await settle(page)
}
const placeOf = (page: Page, id: string) =>
    page.evaluate((one) => window.roadsSession.gameState.transporter(one).place, id)
const inHand = (page: Page) => page.evaluate(() => window.roadsSession.cargo.hand?.id)
const button = (page: Page) => page.getByRole('button', { name: /^Undo (its moves|the )/ })

const SCREENS = { desktop: DESK, phone: PHONE, 'phone held sideways': SIDEWAYS }

for (const [screen, use] of Object.entries(SCREENS)) {
    test.describe(`on a ${screen}`, () => {
        test.use(use)

        test('one transporter goes back and the others stay', async ({ page }) => {
            await openScenario(page, 'Movement')
            const home = await placeOf(page, DONKEY)
            await move(page, 'ann:6', '0,4')
            await move(page, DONKEY, '0,5')
            await press(page, 'Unload all')
            await move(page, 'ann:10', '2,4')
            await choose(page, 'ann:11')
            await expect(button(page)).toHaveCount(0)

            await choose(page, DONKEY)
            await expect(button(page)).toHaveText('Undo its moves')
            await press(page, 'Undo its moves')
            expect(await placeOf(page, DONKEY)).toBe(home)
            expect(await inHand(page)).toBe(DONKEY)
            expect(await placeOf(page, 'ann:6')).toBe('0,4/1')
            expect(await placeOf(page, 'ann:10')).toBe('2,4/0')
            await expect(button(page)).toHaveCount(0)

            await press(page, /^Redo$/)
            await press(page, /^Redo$/)
            expect(await placeOf(page, DONKEY)).toBe('0,5/0')
        })

        test('one that needs it goes back too, and is named and marked first', async ({ page }) => {
            await openScenario(page, 'Movement')
            const before = await actionCount(page)
            await move(page, DONKEY, '0,5')
            await press(page, 'Unload all')
            await choose(page, RAFT)
            await press(page, /^Load board/)
            const marked = page.getByRole('button', { name: /^Choose the raft.*goes back too$/ })
            await expect(marked).toHaveCount(0)

            await choose(page, DONKEY)
            await expect(marked).toHaveCount(1)
            await expect(button(page)).toHaveText(/^Undo the donkey\s+and the raft\s*$/)
            await press(page, /^Undo the donkey/)
            expect(await actionCount(page)).toBe(before)
            await expect(marked).toHaveCount(0)
        })

        test('a raft that sailed on goes back for its passenger', async ({ page }) => {
            const passenger = 'ann:8'
            await openScenario(page, 'Unload a donkey')
            await choose(page, passenger)
            await press(page, ASHORE)
            await move(page, RAFT, '-1,7')

            await choose(page, passenger)
            await press(page, /^Undo the donkey\s+and the raft$/)
            expect(await placeOf(page, RAFT)).toBe('0,5/r0')
            expect(await inHand(page)).toBe(passenger)
            await expect(page.getByRole('button', { name: ASHORE })).toBeVisible()
        })
    })
}

test.describe('on a phone held sideways', () => {
    test.use(SIDEWAYS)

    test('the button is on the map and leaves the ground where it was', async ({ page }) => {
        await openScenario(page, 'Movement')
        const load = page.getByRole('button', { name: 'Load all', exact: true })
        await choose(page, 'ann:8')
        const before = await load.boundingBox()
        // A press would scroll the ground to the good first.
        await page.evaluate(() => {
            const { cargo } = window.roadsSession
            return cargo.putDownOne(cargo.hand!.cargo[0].good)
        })
        await settle(page)
        await expect(page.locator('.over').locator(button(page))).toHaveCount(1)
        expect(await load.boundingBox()).toEqual(before)
    })
})

test.describe('while others play', () => {
    test.use(DESK)

    test('the plan of the others stays', async ({ page }) => {
        await openScenario(page, 'Online wait for others')
        await sitAs(page, 'ann')
        const home = await placeOf(page, 'ann:8')
        await move(page, 'ann:8', '1,3')
        await move(page, DONKEY, '1,4')
        await move(page, 'ann:6', '1,4')
        expect(await planned(page)).toEqual(['move', 'move'])

        await choose(page, 'ann:8')
        await press(page, 'Undo its moves')
        expect(await placeOf(page, 'ann:8')).toBe(home)
        expect(await planned(page)).toEqual(['move', 'move'])

        await choose(page, DONKEY)
        await press(page, 'Undo its moves')
        expect(await planned(page)).toEqual(['move'])
        expect(await placeOf(page, 'ann:6')).toBe('1,4/0')
    })

    test('a notice says who has gone on from it', async ({ page }) => {
        await openScenario(page, 'Online wait for others')
        await sitAs(page, 'ann')
        await move(page, RAFT, '-1,7')
        await expect(button(page)).toHaveCount(1)

        await sitAs(page, 'ben')
        await choose(page, 'ben:10')
        await press(page, 'Unload all')
        expect(await planned(page)).toEqual([])

        await sitAs(page, 'ann')
        await choose(page, RAFT)
        await expect(button(page)).toHaveCount(0)
        await expect(page.getByText('Its moves cannot be undone since')).toHaveText(
            /QuartermasterOdalys waited for them and has played on\.$/
        )
    })
})
