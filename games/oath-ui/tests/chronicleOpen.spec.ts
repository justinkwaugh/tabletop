import { expect, test, type Page } from '@playwright/test'
import type * as TableFixture from '../src/lib/testing/tableFixture.js'

// R-1.7-H1, R-1.9 — game 3 as Continue opens it: game 2's winner the Chancellor, said in the
// History after its start, above the record it carried in; then each other seat, in turn order,
// chooses a board from the box, on its saved side, before the Chancellor sets up.

async function openTable(page: Page, name: TableFixture.TableName) {
    await page.goto('/')
    await page.evaluate(async (name) => {
        const fixture = await import(
            new URL('/src/lib/testing/tableFixture.ts', location.href).href
        )
        return fixture.open(name)
    }, name)
}

const history = (page: Page) => page.locator('.history')

async function noOverflow(page: Page, width: number) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width
    )
}

for (const viewport of [
    { width: 1280, height: 900 },
    { width: 375, height: 812 }
]) {
    const phone = viewport.width < 640
    const size = phone ? 'phone' : 'desktop'
    const shot = (page: Page, name: string) =>
        page.screenshot({ path: test.info().outputPath(`chronicle-open-${name}-${size}.png`) })

    test.describe(`a continued game opens, at ${viewport.width} × ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone })

        const seat = (page: Page, name: string) =>
            page.locator('article.seat').filter({ has: page.getByText(name, { exact: true }) })

        test('the board picker: tap a board, it rings, the line names it, Confirm takes it', async ({
            page
        }) => {
            await openTable(page, 'chronicleOpen')
            const panel = page.locator('[data-board-choice]')
            const blue = panel.getByRole('button', { name: 'The blue board, Citizen side up' })
            await expect(page.getByText('Choose your board.', { exact: true })).toBeVisible()
            await expect(panel.getByRole('button')).toHaveCount(5)
            await expect(page.getByRole('button', { name: 'Confirm' })).toHaveCount(0)
            await noOverflow(page, viewport.width)
            await shot(page, 'picker')

            await blue.click()
            await expect(blue).toHaveAttribute('aria-pressed', 'true')
            await expect(
                page.getByText('The blue board, Citizen side up.', { exact: true })
            ).toBeVisible()
            await noOverflow(page, viewport.width)
            await shot(page, 'picked')

            await page.getByRole('button', { name: 'Confirm' }).click()
            // Dana takes blue; Bea chooses next, from the boards still in the box.
            await expect(panel.getByRole('button')).toHaveCount(4)
            await expect(
                panel.getByRole('button', { name: 'The blue board, Citizen side up' })
            ).toHaveCount(0)
        })

        test('the Players panel: a seat that has not chosen reads “Choosing a board”', async ({
            page
        }) => {
            await openTable(page, 'chronicleBoardNext')
            await page.getByRole('tab', { name: 'Players' }).click()
            await expect(seat(page, 'dana').locator('img.word')).toHaveAttribute('alt', 'citizen')
            await expect(seat(page, 'bea').locator('[data-no-board]')).toHaveText(
                'Choosing a board'
            )
            await expect(seat(page, 'bea').locator('img.word')).toHaveCount(0)
            await expect(seat(page, 'ann').locator('img.word')).toHaveAttribute('alt', 'chancellor')
            await noOverflow(page, viewport.width)
            await shot(page, 'choosing')
        })

        test('the History: the start, the Chancellor above the record rows, then each choice', async ({
            page
        }) => {
            await openTable(page, 'chronicleBoardsChosen')
            await page.getByRole('tab', { name: 'History' }).click()
            const rows = history(page).locator('[data-opening-row]')
            // The seat on the clock is Ann's, whose chip reads "You".
            await expect(rows).toHaveText([/you\s*are the Chancellor, as the winner of Age II\.$/i])
            // The rows are system rows: no action, nothing to undo.
            await expect(rows.locator('button')).toHaveCount(0)
            const text = await history(page).innerText()
            const at = (words: string) => text.indexOf(words)
            expect(at('the Chancellor, as the winner')).toBeGreaterThan(-1)
            expect(at('the Chancellor, as the winner')).toBeLessThan(at('The game was started'))
            // Newest first: Bea's choice above Dana's, both above the Chancellor.
            expect(at('chose the yellow board, Exile side up.')).toBeGreaterThan(-1)
            expect(at('chose the yellow board, Exile side up.')).toBeLessThan(
                at('chose the blue board, Citizen side up.')
            )
            expect(at('chose the blue board, Citizen side up.')).toBeLessThan(
                at('the Chancellor, as the winner')
            )
            await expect(page.locator('[data-record-row]')).toHaveCount(2)
            await noOverflow(page, viewport.width)
            await shot(page, 'history')
        })

        test('the Players panel once chosen: Dana sits blue as a Citizen, Bea yellow as an Exile', async ({
            page
        }) => {
            await openTable(page, 'chronicleBoardsChosen')
            await page.getByRole('tab', { name: 'Players' }).click()
            await expect(seat(page, 'dana').locator('img.word')).toHaveAttribute('alt', 'citizen')
            await expect(seat(page, 'bea').locator('img.word')).toHaveAttribute('alt', 'exile')
            await expect(seat(page, 'ann').locator('img.word')).toHaveAttribute('alt', 'chancellor')
            await expect(page.locator('[data-no-board]')).toHaveCount(0)
            await noOverflow(page, viewport.width)
            await shot(page, 'players')
        })

        test('the setup panel then waits on the Chancellor, as in a first game', async ({
            page
        }) => {
            await openTable(page, 'chronicleBoardsChosen')
            await expect(page.getByText('Keep one.', { exact: true })).toBeVisible()
            await noOverflow(page, viewport.width)
            await shot(page, 'setup')
        })
    })
}
