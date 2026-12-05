import { expect, test, type Locator, type Page } from '@playwright/test'
import type * as TableFixture from '../src/lib/testing/tableFixture.js'

// The goals sheet's "Goal cards" button opens the four goal cards (R-2.10, R-3.3.1) the way the
// enlarged card view shows a card; a press anywhere or Escape closes it and does nothing else.

type Fixture = typeof TableFixture

async function call<K extends keyof Fixture>(
    page: Page,
    name: K,
    ...args: Parameters<Fixture[K]>
): Promise<Awaited<ReturnType<Fixture[K]>>> {
    return page.evaluate(
        async ({ name, args }) => {
            const fixture = await import(
                new URL('/src/lib/testing/tableFixture.ts', location.href).href
            )
            return fixture[name](...args)
        },
        { name, args }
    )
}

async function openTable(page: Page, name: TableFixture.TableName) {
    await page.goto('/')
    return call(page, 'open', name)
}

const goalsSheet = (page: Page) => page.getByRole('dialog', { name: 'Goals' })
const goalCardsButton = (page: Page) =>
    goalsSheet(page).getByRole('button', { name: 'Goal cards', exact: true })
const goalCardsPopup = (page: Page) => page.getByRole('dialog', { name: 'Goal cards' })

/** Opens the goals sheet from the rail, then the goal cards from its button. */
async function openGoalCards(page: Page): Promise<Locator> {
    await page.getByRole('button', { name: 'Goals: open the enlarged view' }).click()
    await expect(goalsSheet(page)).toBeVisible()
    await goalCardsButton(page).click()
    const popup = goalCardsPopup(page)
    await expect(popup).toBeVisible()
    return popup
}

type Box = { x: number; y: number; width: number; height: number }

async function cardBoxes(popup: Locator): Promise<Box[]> {
    const cards = popup.getByRole('img')
    await expect(cards).toHaveCount(4)
    const boxes: Box[] = []
    for (const card of await cards.all()) {
        await expect(card).toBeVisible()
        const box = await card.boundingBox()
        if (!box) throw Error('A goal card has no box')
        boxes.push(box)
    }
    return boxes
}

function overlaps(a: Box, b: Box): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

/** Four cards wholly on screen, none overlapping, in `columns` columns, this game's first and ringed. */
async function expectFourCards(page: Page, popup: Locator, columns: number, sworn: string) {
    const boxes = await cardBoxes(popup)
    const viewport = page.viewportSize()
    if (!viewport) throw Error('No viewport')
    for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
    }
    for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
            expect(overlaps(boxes[i], boxes[j]), `cards ${i} and ${j}`).toBe(false)
        }
    }
    const rows = new Set(boxes.map((box) => Math.round(box.y))).size
    const across = new Set(boxes.map((box) => Math.round(box.x))).size
    expect(across).toBe(columns)
    expect(rows).toBe(4 / columns)
    // Read in order: left to right, then top to bottom.
    expect(boxes[0].y).toBeLessThanOrEqual(boxes[3].y)
    expect(boxes[0].x).toBeLessThan(boxes[1].x)

    const cards = popup.getByRole('listitem')
    await expect(cards).toHaveCount(4)
    await expect(cards.first().getByRole('img')).toHaveAttribute(
        'alt',
        new RegExp(`^Oath of ${sworn}, this game: Oathkeeper .+; Successor .+$`)
    )
    await expect(cards.first()).toContainText('This game')
    for (const card of (await cards.all()).slice(1)) {
        await expect(card).not.toContainText('This game')
        await expect(card.getByRole('img')).not.toHaveAttribute('alt', /this game/)
    }
    // The gold ring, in place of the plain frame the other three wear.
    const rings = await popup
        .locator('.card-preview__frame')
        .evaluateAll((frames) => frames.map((frame) => getComputedStyle(frame).boxShadow))
    expect(rings).toHaveLength(4)
    expect(rings[0]).toContain('3px')
    for (const ring of rings.slice(1)) {
        expect(ring).toContain('2px')
        expect(ring).not.toBe(rings[0])
    }

    // Nothing scrolls.
    const scrolls = await page.evaluate(() => {
        const page = document.scrollingElement
        return page ? page.scrollHeight > page.clientHeight : false
    })
    expect(scrolls).toBe(false)
}

const SIZES = [
    { name: 'a desktop', width: 1280, height: 800, columns: 4 },
    { name: 'a phone', width: 375, height: 812, columns: 2 },
    { name: 'a short phone', width: 411, height: 442, columns: 2 }
] as const

for (const size of SIZES) {
    test.describe(`on ${size.name} (${size.width} × ${size.height})`, () => {
        test.use({ viewport: { width: size.width, height: size.height } })

        test('the goals sheet’s "Goal cards" opens the four goal cards, this game’s first', async ({
            page
        }) => {
            await openTable(page, 'goalsRail')
            await page.getByRole('button', { name: 'Goals: open the enlarged view' }).click()
            await expect(goalsSheet(page)).toBeVisible()
            const button = goalCardsButton(page)
            await expect(button).toBeVisible()
            await expect(button).not.toContainText(/[›→▸▾]/)
            // Under the live boxes: the Oath, the Vision and the Successor.
            const lastBox = goalsSheet(page).locator('section.box').last()
            await expect(lastBox).toContainText('Successor')
            const [buttonBox, boxBox] = [await button.boundingBox(), await lastBox.boundingBox()]
            expect(buttonBox && boxBox && buttonBox.y >= boxBox.y + boxBox.height).toBe(true)
            // Sized to its label, and 44 px tall on a phone.
            expect(buttonBox && boxBox && buttonBox.width < boxBox.width / 2).toBe(true)
            expect(buttonBox?.height ?? 0).toBeGreaterThanOrEqual(44)

            await button.click()
            const popup = goalCardsPopup(page)
            await expect(popup).toBeVisible()
            await expectFourCards(page, popup, size.columns, 'Supremacy')
            await expect(popup.getByRole('listitem')).toHaveText([
                'This game',
                'Protection',
                'Devotion',
                'The People'
            ])
        })

        test('a press anywhere closes the goal cards and reaches nothing under them; the sheet is as it was', async ({
            page
        }) => {
            await openTable(page, 'goalsRail')
            await page.getByRole('button', { name: 'Goals: open the enlarged view' }).click()
            const sheet = goalsSheet(page)
            await expect(sheet).toBeVisible()
            const before = await sheet.innerHTML()

            // On a card.
            await goalCardsButton(page).click()
            const first = goalCardsPopup(page).getByRole('img').first()
            const box = await first.boundingBox()
            if (!box) throw Error('No first card')
            await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
            await expect(goalCardsPopup(page)).toHaveCount(0)
            await expect(sheet).toBeVisible()
            await expect(goalCardsButton(page)).toBeFocused()
            expect(await sheet.innerHTML()).toBe(before)

            // Over the "Goal cards" button itself, which the press must not reach to open them again.
            await goalCardsButton(page).click()
            await expect(goalCardsPopup(page)).toBeVisible()
            const opener = await goalCardsButton(page).boundingBox()
            if (!opener) throw Error('No Goal cards button')
            await page.mouse.click(opener.x + opener.width / 2, opener.y + opener.height / 2)
            await expect(goalCardsPopup(page)).toHaveCount(0)
            await expect(sheet).toBeVisible()

            // Over the sheet's close button (a short screen scrolls the sheet back to its top).
            await goalCardsButton(page).click()
            await expect(goalCardsPopup(page)).toBeVisible()
            await sheet.evaluate((element) => element.scrollTo(0, 0))
            const close = await sheet.getByRole('button', { name: 'Close' }).boundingBox()
            if (!close) throw Error('No close button')
            await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2)
            await expect(goalCardsPopup(page)).toHaveCount(0)
            await expect(sheet).toBeVisible()

            // Over the sheet's own backdrop, which would close the sheet.
            await goalCardsButton(page).click()
            await expect(goalCardsPopup(page)).toBeVisible()
            await page.mouse.click(2, 2)
            await expect(goalCardsPopup(page)).toHaveCount(0)
            await expect(sheet).toBeVisible()
            expect(await sheet.innerHTML()).toBe(before)
        })

        test('Escape closes the goal cards alone, and focus returns to the button', async ({
            page
        }) => {
            await openTable(page, 'goalsRail')
            await openGoalCards(page)
            await page.keyboard.press('Escape')
            await expect(goalCardsPopup(page)).toHaveCount(0)
            await expect(goalsSheet(page)).toBeVisible()
            await expect(goalCardsButton(page)).toBeFocused()
            await page.keyboard.press('Escape')
            await expect(goalsSheet(page)).toHaveCount(0)
        })

        test('a spectator reaches the goal cards the same way', async ({ page }) => {
            await page.goto('/')
            const { seatId } = await call(page, 'openAsSpectator', 'goalsRail')
            expect(seatId).toBeUndefined()
            const popup = await openGoalCards(page)
            await expectFourCards(page, popup, size.columns, 'Supremacy')
            await page.mouse.click(2, 2)
            await expect(popup).toHaveCount(0)
            await expect(goalsSheet(page)).toBeVisible()
        })

        test('History View reaches the goal cards the same way', async ({ page }) => {
            await openTable(page, 'setup')
            await call(page, 'seatMakesSetupChoice')
            await page.getByRole('button', { name: 'step backwards' }).click()
            await expect(page.getByRole('button', { name: 'go to current' })).toBeVisible()
            const popup = await openGoalCards(page)
            await expect(popup.getByRole('img')).toHaveCount(4)
            await expectFourCards(page, popup, size.columns, '.+')
            await page.keyboard.press('Escape')
            await expect(popup).toHaveCount(0)
            await expect(goalsSheet(page)).toBeVisible()
        })
    })
}

/** True when the keyboard focus is on the goal cards or inside them. */
const holdsTheFocus = (popup: Locator) =>
    popup.evaluate((node) => node.contains(document.activeElement))

// Tab and Shift+Tab keep the focus in the goal cards, so the sheet beneath cannot be reached.
for (const size of SIZES.filter((size) => size.name !== 'a short phone')) {
    test.describe(`by keyboard on ${size.name} (${size.width} × ${size.height})`, () => {
        test.use({ viewport: { width: size.width, height: size.height } })

        test('Tab and Shift+Tab keep the focus in the goal cards; Escape closes them alone', async ({
            page
        }) => {
            await openTable(page, 'goalsRail')
            const popup = await openGoalCards(page)
            await page.keyboard.press('Shift+Tab')
            expect(await holdsTheFocus(popup)).toBe(true)
            for (let press = 0; press < 6; press++) {
                await page.keyboard.press('Tab')
                expect(await holdsTheFocus(popup), `after Tab ${press + 1}`).toBe(true)
            }
            await expect(popup).toBeVisible()
            await expect(goalsSheet(page)).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(popup).toHaveCount(0)
            await expect(goalsSheet(page)).toBeVisible()
            await expect(goalCardsButton(page)).toBeFocused()
        })

        test('Shift+Tab then Enter closes only the goal cards, never the sheet', async ({
            page
        }) => {
            await openTable(page, 'goalsRail')
            const popup = await openGoalCards(page)
            await page.keyboard.press('Shift+Tab')
            await page.keyboard.press('Enter')
            await expect(popup).toHaveCount(0)
            await expect(goalsSheet(page)).toBeVisible()
            await expect(goalCardsButton(page)).toBeFocused()
        })
    })
}

test('each sworn Oath leads the goal cards, the others in a fixed order', async ({ page }) => {
    const tables = [
        ['goalsRail', 'Supremacy', ['This game', 'Protection', 'Devotion', 'The People']],
        ['goalsRailProtection', 'Protection', ['This game', 'Supremacy', 'Devotion', 'The People']],
        ['goalsRailDevotion', 'Devotion', ['This game', 'Supremacy', 'Protection', 'The People']],
        ['goalsRailThePeople', 'the People', ['This game', 'Supremacy', 'Protection', 'Devotion']]
    ] as const
    for (const [table, sworn, tags] of tables) {
        await openTable(page, table)
        const popup = await openGoalCards(page)
        await expect(popup.getByRole('listitem')).toHaveText([...tags])
        await expect(popup.getByRole('img').first()).toHaveAttribute(
            'alt',
            new RegExp(`^Oath of ${sworn}, this game:`)
        )
    }
})
