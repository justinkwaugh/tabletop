import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    expectNoSidewaysScroll,
    failOnPageErrors,
    openChicagoTurn,
    press,
    session,
    table,
    tracks
} from './table.js'

failOnPageErrors()

const RAILROAD_ORDER = ['PA', 'BO', 'NYC', 'CO', 'Wabash']

// The row of railroad cards under the map.
function railroadCards(page: Page) {
    return table(page).getByRole('region', { name: 'Railroads' }).locator('[data-railroad]')
}

async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw Error('The element has no box on screen')
    return { ...box, right: box.x + box.width, bottom: box.y + box.height }
}

async function developmentTurn(page: Page) {
    await openChicagoTurn(page)
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Development' }))
    await expect(actionArea(page)).toContainText('Choose a hex to develop')
}

for (const viewport of [
    { width: 1280, height: 900 },
    { width: 1440, height: 900 }
]) {
    test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
        test.use({ viewport })

        test('the map takes the column’s width, the five railroad cards sit in a row under it, and the tracks sit beside the action area', async ({
            page
        }) => {
            await developmentTurn(page)
            const frame = await boxOf(table(page).locator('.board-frame'))
            if (viewport.width === 1280) expect(frame.width).toBeGreaterThanOrEqual(900)

            const cards = railroadCards(page)
            await expect(cards).toHaveCount(RAILROAD_ORDER.length)
            expect(
                await cards.evaluateAll((all) => all.map((card) => card.dataset.railroad))
            ).toEqual(RAILROAD_ORDER)
            const boxes = await Promise.all(
                RAILROAD_ORDER.map((_, index) => boxOf(cards.nth(index)))
            )
            for (const [index, box] of boxes.entries()) {
                expect(box.y).toBeGreaterThanOrEqual(frame.bottom)
                expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1)
                if (index > 0) expect(box.x).toBeGreaterThan(boxes[index - 1].right)
            }

            const action = await boxOf(actionArea(page))
            const block = await boxOf(tracks(page))
            expect(block.x).toBeGreaterThanOrEqual(action.right)
            expect(block.y).toBeLessThan(action.bottom)
            expect(block.bottom).toBeLessThanOrEqual(frame.y)

            await expect(table(page).getByText('50+')).toHaveCount(0)
            await expectNoSidewaysScroll(page)
        })
    })
}

// Between 640 px, where the sidebar first sits beside the game column, and the width where the
// tracks fit at their natural width, the block narrows to the column rather than sticking out.
for (const viewport of [
    { width: 744, height: 1133 },
    { width: 640, height: 900 }
]) {
    test(`at ${viewport.width} × ${viewport.height} the tracks block fits the game column, nothing scrolling sideways`, async ({
        page
    }) => {
        await page.setViewportSize(viewport)
        await developmentTurn(page)
        const column = await boxOf(table(page).locator('.game-column'))
        const block = await boxOf(tracks(page))
        expect(block.x).toBeGreaterThanOrEqual(column.x)
        expect(block.right).toBeLessThanOrEqual(column.right)
        await expect(tracks(page)).toBeInViewport({ ratio: 1 })
        await expectNoSidewaysScroll(page)
    })
}

// The cards that carry each border, read from the row under the map.
async function cardMarks(page: Page) {
    return railroadCards(page).evaluateAll((all) =>
        all.flatMap((card) => {
            const style = getComputedStyle(card)
            return style.borderTopStyle === 'dashed'
                ? [`${card.dataset.railroad} dashed`]
                : card.classList.contains('building')
                  ? [`${card.dataset.railroad} building`]
                  : []
        })
    )
}

test('choosing a share or a railroad outlines the matching cards under the map, and the building railroad’s card is outlined dark', async ({
    page
}) => {
    await openChicagoTurn(page)

    await press(page, actionArea(page).locator('button.decision', { hasText: 'Capitalization' }))
    const offered = await session(page, (s) => s.shareOffers.map((offer) => offer.railroadId))
    expect(offered.length).toBeGreaterThan(0)
    expect(await cardMarks(page)).toEqual(offered.map((railroadId) => `${railroadId} dashed`))

    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Expansion' }))
    const held = await session(page, (s) => s.expandChoices.map((choice) => choice.railroadId))
    expect(held.length).toBeGreaterThan(0)
    expect(await cardMarks(page)).toEqual(held.map((railroadId) => `${railroadId} dashed`))

    await press(page, actionArea(page).locator('button.railroad').first())
    const building = await session(page, (s) => s.expansion?.railroadId)
    expect(await cardMarks(page)).toEqual([`${building} building`])
    // Dark: the card's border is drawn in the table's ink.
    const outline = await railroadCards(page)
        .filter({ visible: true })
        .evaluateAll((all, id) => {
            const card = all.find((element) => element.dataset.railroad === id)
            if (!card) return 'no card'
            const ink = document.createElement('span')
            ink.style.color = 'var(--wc-ink)'
            card.append(ink)
            const inkColour = getComputedStyle(ink).color
            ink.remove()
            const style = getComputedStyle(card)
            return style.borderTopStyle === 'solid' && style.borderTopColor === inkColour
                ? 'ink'
                : `${style.borderTopStyle} ${style.borderTopColor}`
        }, building)
    expect(outline).toBe('ink')
})
