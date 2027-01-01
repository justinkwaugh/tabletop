import type { Locator } from '@playwright/test'
import { tapTwice } from './bareMap.js'
import { expect, test } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { mapPlace } from './mapPlace.js'
import { meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

const Screens = [
    { width: 375, height: 812, phone: true, touch: true },
    { width: 390, height: 844, phone: true, touch: true },
    { width: 812, height: 375, phone: true, touch: true },
    { width: 667, height: 375, phone: true, touch: true },
    { width: 768, height: 1024, phone: false, touch: true },
    { width: 1024, height: 768, phone: false, touch: true },
    { width: 1440, height: 900, phone: false, touch: false }
] as const

type Open = (table: ScenarioTable) => Promise<void>

const growTheMerchant: Open = async (table) => {
    await table.playCard('Guild')
    await table.press(table.pick('guild:merchant').locator('[role="button"]').first())
    await table.boardAtRest(table.grownGuild().first())
}

const States: readonly { readonly name: string; readonly fixture: string; readonly open?: Open }[] =
    [
        { name: 'eleven cards to choose from', fixture: 'hands-first-saltpeter' },
        { name: 'the hand at rest', fixture: 'cards-explore' },
        {
            name: 'a card played, its spaces lit',
            fixture: 'cards-migrate',
            open: (table) => table.playCard('Migrate')
        },
        {
            name: 'six drawn writs',
            fixture: 'cards-explore-six',
            open: (table) => table.playCard('Explore')
        },
        {
            name: 'a drawn writ kept',
            fixture: 'cards-explore-six',
            open: async (table) => {
                await table.playCard('Explore')
                await table.press(table.page.locator('[data-writ-fan] [data-writ-offer]').first())
            }
        },
        { name: 'a guild board grown', fixture: 'guild-pick', open: growTheMerchant },
        { name: 'the game over', fixture: 'end-won' },
        {
            name: 'a step of the History shown',
            fixture: 'log-turn',
            open: async (table) => {
                await table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
                await expect
                    .poll(() => table.page.evaluate(() => window.feudumSession.isViewingHistory))
                    .toBe(true)
            }
        }
    ]

const Drafted = ['tax', 'conquer', 'move', 'explore', 'harvest']

/** The hand sent, so the band names the four seats still choosing. */
const waitOnFour: Open = async (table) => {
    await table.pickHand(...Drafted)
    await table.press(table.king())
    await expect(table.page.locator('[data-waiting-seat]')).toHaveCount(4)
}

const layer = (table: ScenarioTable) => table.page.locator('dialog:modal')
const exit = (table: ScenarioTable) => table.page.getByRole('button', { name: 'Exit full screen' })
const band = (table: ScenarioTable) => layer(table).locator('[data-turn-controls]')
const zoomButton = (table: ScenarioTable, name: string) =>
    table.page.locator(ZoomRow).locator(`button[aria-label="${name}"]`)

async function openInFullScreen(table: ScenarioTable, fixture: string, open?: Open) {
    await openFixture(table.page, fixture)
    await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
    await expect(layer(table)).toHaveCount(1)
    await table.boardAtRest()
    await open?.(table)
    await table.settled()
    await table.boardAtRest()
}

const BandParts = [
    ['the plate', '[data-own-plate]'],
    ['the turn line', '.title .said:not(:empty)'],
    ['the words', '[data-waiting-words]'],
    ['a waiting seat', '[data-waiting-seat]']
] as const

async function expectExitInTheBand(table: ScenarioTable) {
    await expect(exit(table)).toHaveCount(1)
    await expect(band(table).getByRole('button', { name: 'Exit full screen' })).toHaveCount(1)
    const box = await boxOf(exit(table))
    const { width = 0 } = table.page.viewportSize() ?? {}
    expect(box).toMatchObject({ width: Target, height: Target })
    expect(await reach(exit(table))).toEqual({ across: Target, down: Target })
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(width - box.x - box.width).toBeGreaterThanOrEqual(4)
    expect(width - box.x - box.width).toBeLessThanOrEqual(8)
    const undo = table.undo()
    if ((await undo.count()) > 0) {
        const { x, y, width: across, height } = await boxOf(undo)
        expect(x + across).toBeLessThanOrEqual(box.x - 4)
        expect(Math.abs(y + height / 2 - box.y - box.height / 2)).toBeLessThanOrEqual(1)
    }
    const met: string[] = []
    for (const [name, selector] of BandParts) {
        for (const part of await band(table).locator(selector).all()) {
            if (await part.isVisible()) {
                if (meets(await boxOf(part), box)) {
                    met.push(name)
                }
            }
        }
    }
    expect(met).toEqual([])
}

const takesItsPress = (button: Locator) =>
    button.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const hit = document.elementFromPoint(x + width / 2, y + height / 2)
        return hit !== null && element.contains(hit)
    })

async function tabWalk({ page }: ScenarioTable) {
    const names: string[] = []
    const seen = () =>
        page.evaluate(() => {
            const { activeElement } = document
            const again = activeElement?.hasAttribute('data-walked') ?? false
            activeElement?.setAttribute('data-walked', '')
            return { again, name: activeElement?.getAttribute('aria-label') ?? '' }
        })
    for (let step = 0; step < 200; step += 1) {
        await page.keyboard.press('Tab')
        const { again, name } = await seen()
        if (again) {
            return names
        }
        names.push(name)
    }
    throw new Error('Tab never comes round')
}

for (const { width, height, phone, touch } of Screens) {
    test.describe(`Contract, Full screen: Exit at ${width}x${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

        for (const { name, fixture, open } of States) {
            test(`stands alone at the band’s right end and leaves full screen at its press: ${name}`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, touch)
                await openInFullScreen(table, fixture, open)
                await expectExitInTheBand(table)
                await table.press(exit(table))
                await expect(layer(table)).toHaveCount(0)
            })
        }

        for (const [names, fixture] of [
            ['short', 'hands-five-seats'],
            ['long', 'hands-long-names']
        ] as const) {
            test(`meets none of the four seats waited on, their names ${names}`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, touch)
                await openInFullScreen(table, fixture, waitOnFour)
                await expectExitInTheBand(table)
                const cut = await band(table)
                    .locator('[data-waiting-seat] *')
                    .evaluateAll((parts) =>
                        parts.flatMap((part) => {
                            if (getComputedStyle(part).textOverflow !== 'ellipsis') {
                                return []
                            }
                            const words = document.createRange()
                            words.selectNodeContents(part)
                            const over =
                                words.getBoundingClientRect().width -
                                part.getBoundingClientRect().width
                            // A name is shortened as soon as it is wider at all; a layout unit is
                            // 1/64 px.
                            return over > 0.02 ? [part.textContent] : []
                        })
                    )
                const plate = await boxOf(band(table).locator('[data-own-plate]'))
                const line = await boxOf(band(table))
                const off = plate.x + plate.width / 2 - line.x - line.width / 2
                if (width === 667 || width === 768) {
                    expect(off).toBeGreaterThan(20)
                } else {
                    expect(Math.abs(off)).toBeLessThanOrEqual(1)
                }
                if (names === 'short') {
                    expect(cut).toEqual([])
                }
            })
        }

        test('leaves the plate centred on its line', async ({ page }) => {
            const table = new ScenarioTable(page, touch)
            await openInFullScreen(table, 'cards-explore')
            const plate = await boxOf(band(table).locator('[data-own-plate]'))
            const line = await boxOf(band(table))
            expect(
                Math.abs(plate.x + plate.width / 2 - line.x - line.width / 2)
            ).toBeLessThanOrEqual(1)
        })

        test('plus and minus go while the hand’s strip lies over them, from the keyboard too', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            await openInFullScreen(table, 'cards-migrate')
            const row = page.locator(ZoomRow).locator('button')
            await expect(row).toHaveCount(2)
            for (const button of await row.all()) {
                await expect(button).toBeHidden()
            }
            await table.playCard('Migrate')
            await expect(row).toHaveCount(2)
            for (const button of await row.all()) {
                await expect(button).toBeHidden()
            }
            const walked = await tabWalk(table)
            expect(walked).toContain('Exit full screen')
            expect(walked.filter((name) => name.startsWith('Zoom'))).toEqual([])
        })

        test('a die that waits on the payment is drawn as it is out of full screen', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            const waitingInks = async () => {
                await table.playCard('Migrate')
                const spaces = table.lit().and(page.locator('[data-pick^="space:"]'))
                await table.pressPick((await spaces.first().getAttribute('data-pick')) ?? '')
                const dice = table.popup().locator('button[aria-disabled="true"] [data-die] svg')
                await expect(dice).toHaveCount(6)
                return dice.evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).fill))
            }
            await openFixture(page, 'short-many-tiles')
            const inks = await waitingInks()
            await openInFullScreen(table, 'short-many-tiles')
            expect(await waitingInks()).toEqual(inks)
        })

        const Ways: readonly {
            readonly name: string
            readonly byHand: boolean
            readonly leave: Open
        }[] = [
            { name: 'a press on Exit', byHand: true, leave: (table) => table.press(exit(table)) },
            {
                name: 'Escape',
                byHand: false,
                leave: (table) => table.page.keyboard.press('Escape')
            },
            { name: 'F', byHand: false, leave: (table) => table.page.keyboard.press('f') },
            ...(touch ? [{ name: 'two taps', byHand: true, leave: tapTwice }] : [])
        ]
        for (const { name, byHand, leave } of Ways) {
            test(`left by ${name}, it gives the focus back to the button that opened it`, async ({
                page
            }) => {
                const table = new ScenarioTable(page, touch)
                await openInFullScreen(table, 'cards-explore')
                await expect(page.locator('[data-board-surface] :focus')).toHaveCount(0)
                await leave(table)
                await expect(layer(table)).toHaveCount(0)
                await expect(page.getByRole('button', { name: 'Enter full screen' })).toBeFocused()
                await expect(page.locator('button:focus-visible')).toHaveCount(byHand ? 0 : 1)
            })
        }

        test('gives the focus back to the button that opened full screen', async ({ page }) => {
            const table = new ScenarioTable(page, touch)
            await openFixture(page, 'cards-explore')
            const enter = page.getByRole('button', { name: 'Enter full screen' })
            await enter.focus()
            await page.keyboard.press('Enter')
            await expect(layer(table)).toHaveCount(1)
            await table.boardAtRest()
            await exit(table).focus()
            await page.keyboard.press('Enter')
            await expect(layer(table)).toHaveCount(0)
            await expect(enter).toBeFocused()
        })

        test('out of full screen the zoom row has its three buttons and the band no Exit', async ({
            page
        }) => {
            const table = new ScenarioTable(page, touch)
            await openInFullScreen(table, 'cards-explore')
            await table.press(exit(table))
            await expect(layer(table)).toHaveCount(0)
            await table.boardAtRest()
            for (const name of ['Zoom in', 'Zoom out', 'Enter full screen']) {
                await expect(zoomButton(table, name)).toBeVisible()
                expect(await takesItsPress(zoomButton(table, name)), name).toBe(true)
            }
            await expect(exit(table)).toHaveCount(0)
        })

        if (width > height && phone) {
            test('plus and minus zoom beside an answer, whose card stands alone', async ({
                page
            }) => {
                const table = new ScenarioTable(page, touch)
                await openInFullScreen(table, 'conquer-asked-defend')
                const { scale } = await mapPlace(table)
                await expect(zoomButton(table, 'Exit full screen')).toBeHidden()
                expect(await takesItsPress(zoomButton(table, 'Zoom in'))).toBe(true)
                await table.press(zoomButton(table, 'Zoom in'))
                const { scale: closer } = await mapPlace(table)
                expect(closer).toBeGreaterThan(scale)
                expect(await takesItsPress(zoomButton(table, 'Zoom out'))).toBe(true)
                await table.press(zoomButton(table, 'Zoom out'))
                expect((await mapPlace(table)).scale).toBeLessThan(closer)
            })
        }

        if (phone) {
            test('the phone’s Back leaves as before', async ({ page }) => {
                const table = new ScenarioTable(page, touch)
                await openInFullScreen(table, 'cards-explore')
                await layer(table).evaluate((dialog) =>
                    dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
                )
                await expect(layer(table)).toHaveCount(0)
            })
        } else {
            test('Escape and F leave as before, after a press of the zoom row’s own button', async ({
                page
            }) => {
                const table = new ScenarioTable(page, touch)
                for (const key of ['Escape', 'f']) {
                    await openInFullScreen(table, 'cards-explore')
                    await page.keyboard.press(key)
                    await expect(layer(table)).toHaveCount(0)
                }
            })
        }
    })
}
