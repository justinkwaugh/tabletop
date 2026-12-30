import { expect, test } from '@playwright/test'
import { DESK, expectNoErrors, openScenario, PHONE, SIDEWAYS, watchErrors } from './harness.js'

const SCENARIOS = [
    'First turn',
    'Lay a party',
    'Move rods',
    'Real estate agent',
    'Golf club',
    'Release movies',
    'Too much for the week',
    'Pirate ship',
    'Send the pirate ship',
    'Store a tile',
    'Last tile',
    'Game over'
]

const SCREENS = { desk: DESK, phone: PHONE, sideways: SIDEWAYS }

for (const [screen, device] of Object.entries(SCREENS)) {
    test.describe(`the table on a ${screen}`, () => {
        test.use(device)

        for (const name of SCENARIOS) {
            test(`${name} fits`, async ({ page }) => {
                watchErrors(page)
                await openScenario(page, name)
                const found = await page.evaluate(() => {
                    const box = (selector: string) =>
                        document.querySelector(selector)?.getBoundingClientRect()
                    const game = box('.game')
                    const stage = box('.stage')
                    const desk = box('section.desk')
                    const own = box('section.desk .own')
                    const said = document.querySelector('.say')
                    const isInside = (element: Element) => {
                        const inner = element.getBoundingClientRect()
                        const outer = element.closest('section.desk')?.getBoundingClientRect()
                        return outer && inner.left >= outer.left && inner.right <= outer.right + 0.5
                    }
                    return {
                        game,
                        stage,
                        desk,
                        own,
                        isSaid: said && said.scrollHeight <= said.clientHeight + 1,
                        outside: [
                            ...document.querySelectorAll(
                                'section.desk button, section.desk .money *'
                            )
                        ].filter((element) => !isInside(element)).length
                    }
                })
                const { game, stage, desk, own, isSaid, outside } = found
                if (!game || !stage || !desk || !own) throw Error('The table is not all there')
                expect(stage.height).toBeGreaterThanOrEqual(game.height * 0.33)
                expect(desk.bottom).toBeLessThanOrEqual(game.bottom + 0.5)
                expect(own.bottom).toBeLessThanOrEqual(desk.bottom)
                expect(outside).toBe(0)
                expect(isSaid).toBe(true)
                expectNoErrors(page)
            })
        }
    })
}

test.describe('the corners of the map', () => {
    test.use(PHONE)

    test('leave every place for a tile free to press', async ({ page }) => {
        await openScenario(page, 'Last tile')
        await page.getByRole('group', { name: 'Your tiles' }).getByRole('button').first().tap()
        const covered = await page.locator('.open').evaluateAll(
            (places) =>
                places.filter((place) => {
                    const { left, top, width, height } = place.getBoundingClientRect()
                    const on = document.elementFromPoint(left + width / 2, top + height / 2)
                    return on !== place
                }).length
        )
        expect(covered).toBe(0)
    })
})
