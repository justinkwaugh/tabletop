import { expect, test, type Locator, type Page } from '@playwright/test'
import type * as TableFixture from '../src/lib/testing/tableFixture.js'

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

const grid = (page: Page) => page.locator('.panel')
const history = (page: Page) => page.locator('.history')
const button = (page: Page, name: string) => grid(page).getByRole('button', { name, exact: true })
const heading = (page: Page) => grid(page).locator('[data-conspiracy-heading]')
const answers = (page: Page) => grid(page).locator('[data-answer-row]')
const answer = (page: Page, name: string) =>
    answers(page).getByRole('button', { name, exact: true })
const takeIt = (page: Page) => answer(page, 'Take it · burn 1 secret')
const takeNothing = (page: Page) => answer(page, 'Take nothing')
const playIt = (page: Page) => answer(page, 'Play it')
const tiles = (page: Page) => grid(page).locator('[data-prize-tiles] button[aria-pressed]')
const tile = (page: Page, name: string) =>
    grid(page).locator('[data-prize-tiles]').getByRole('button', { name, exact: true })
const chip = (page: Page, name: string) => heading(page).getByRole('button', { name, exact: true })
const consequence = (page: Page) => grid(page).locator('[data-take-consequence]')
const reasons = (page: Page) => grid(page).locator('[data-no-take] p')
const PRIZES = ['Grand Scepter', 'People’s Favor', 'Darkest Secret']

type Entry = 'facedown' | 'search' | 'inquisitor'
type Scene = 'one' | 'two' | 'none'

const TABLES: Record<Entry, Record<Scene, Parameters<Fixture['open']>[0]>> = {
    facedown: {
        one: 'conspiracyTiles',
        two: 'conspiracyTilesTwo',
        none: 'conspiracyTilesNone'
    },
    search: {
        one: 'searchConspiracyTiles',
        two: 'searchConspiracyTilesTwo',
        none: 'searchConspiracyTilesNone'
    },
    inquisitor: {
        one: 'askInquisitorTiles',
        two: 'askInquisitorTilesTwo',
        none: 'askInquisitorTilesNone'
    }
}

/** R-5.1.4.IV — Dana's Conspiracy played, by each way to it, up to its take step. */
async function openTake(
    page: Page,
    entry: Entry,
    scene: Scene,
    table: Parameters<Fixture['open']>[0] = TABLES[entry][scene]
) {
    await page.goto('/')
    await call(page, 'open', table)
    if (entry === 'facedown') {
        await button(page, 'Adviser').click()
        // The one facedown adviser opens at once, large beside its plays.
        await button(page, 'Play it: Conspiracy').click()
    } else if (entry === 'search') {
        await button(page, 'Conspiracy').click()
        await button(page, 'Play it').click()
    } else {
        await button(page, 'Play it').click()
    }
    await expect(heading(page)).toBeVisible()
}

/**
 * Where an element sits against the action panel's box, which it scrolls inside on an upright
 * phone: inside that box and the screen, and clear of a pinned answer row unless it is in it.
 */
async function placed(locator: Locator) {
    return locator.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const fit = element.closest('.fit')
        const view = fit?.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight)
        const top = Math.max(view.top, 0)
        const bottom = Math.min(view.bottom, innerHeight)
        const pin = fit?.querySelector('[data-answer-row]')
        const sticky = pin ? getComputedStyle(pin).position === 'sticky' : false
        const under =
            pin && sticky && !pin.contains(element)
                ? pin.getBoundingClientRect().top
                : Number.POSITIVE_INFINITY
        return {
            inside: box.top >= top - 1 && box.bottom <= bottom + 1 && box.height > 0,
            clear: box.bottom <= under + 1
        }
    })
}

/** Shown in the panel, once it has scrolled what opened into view (a frame or two). */
async function expectShown(locator: Locator) {
    await expect(locator).toBeVisible()
    await expect.poll(() => placed(locator)).toEqual({ inside: true, clear: true })
}

/** Whether the answer row sticks to the panel's bottom: only while the panel scrolls. */
async function pinned(page: Page): Promise<boolean> {
    return answers(page).evaluate((row) => getComputedStyle(row).position === 'sticky')
}

/** Whether the panel scrolls inside its box (an upright phone's panel taller than its share). */
async function scrolls(page: Page): Promise<boolean> {
    return grid(page).evaluate((panel) => {
        const fit = panel.closest('.fit')
        return fit !== null && fit.scrollHeight > fit.clientHeight + 1
    })
}

async function panelTop(page: Page): Promise<number> {
    return grid(page).evaluate((panel) => Math.round(panel.getBoundingClientRect().top + scrollY))
}

async function shot(page: Page, name: string) {
    await page.mouse.move(2, 2)
    await page.waitForTimeout(300)
    await grid(page).screenshot({ path: test.info().outputPath(`${name}.png`) })
}

/** The History tab opened; its words with the chips' spacing closed up. */
async function historyText(page: Page) {
    const tab = page.getByRole('tab', { name: 'History' })
    await tab.scrollIntoViewIfNeeded()
    await tab.click()
    await expect(history(page)).toContainText('played the Conspiracy')
    return (await history(page).innerText()).replace(/\s+/g, ' ')
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function sizes(locator: Locator): Promise<{ width: number; top: number; height: number }[]> {
    return locator.evaluateAll((elements) =>
        elements.map((element) => {
            const box = element.getBoundingClientRect()
            return {
                width: Math.round(box.width),
                top: Math.round(box.top),
                height: Math.round(box.height)
            }
        })
    )
}

/**
 * Where the heading's player names sit against its words and its strip: the words' top and
 * bottom, the names' top and middle (their text, not a chip's taller tap area), the space from
 * the words to the first name, and the names' gaps to the strip's left and right edges.
 */
async function namesLine(page: Page, names: readonly string[]) {
    // One read, so a scroll of the panel between reads cannot shift one box against another.
    const line = await heading(page).evaluate((element, names) => {
        const words = [...element.children].find((child) =>
            child.textContent?.includes('to take from')
        )
        const texts: Element[] = []
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (names.includes(node.textContent?.trim() ?? '') && node.parentElement)
                texts.push(node.parentElement)
        }
        const strip = element.getBoundingClientRect()
        const wordsBox = words?.getBoundingClientRect()
        const boxes = texts.map((text) => text.getBoundingClientRect())
        const left = Math.min(...boxes.map((box) => box.left))
        const right = Math.max(...boxes.map((box) => box.right))
        const top = Math.min(...boxes.map((box) => box.top))
        const bottom = Math.max(...boxes.map((box) => box.bottom))
        return {
            names: texts.length,
            wordsTop: wordsBox?.top ?? Number.NaN,
            wordsBottom: wordsBox?.bottom ?? Number.NaN,
            namesTop: top,
            namesMiddle: (top + bottom) / 2,
            afterWords: left - (wordsBox?.right ?? Number.NaN),
            leftGap: left - strip.left,
            rightGap: strip.right - right
        }
    }, names)
    expect(line.names).toBe(names.length)
    return line
}

/**
 * From the words to the first name's text on a desktop, as before the names were grouped: the
 * strip's 8 px gap and the name's own inner space, and for two the chip's 2 px around its ring.
 */
const AFTER_WORDS = { one: 16, two: 18 }

const SIZES = [
    { name: 'short phone', tag: '411x442', viewport: { width: 411, height: 442 }, phone: true },
    { name: 'phone', tag: '375x812', viewport: { width: 375, height: 812 }, phone: true },
    { name: 'desktop', tag: '1280x800', viewport: { width: 1280, height: 800 }, phone: false }
]
const ENTRIES: Entry[] = ['facedown', 'search', 'inquisitor']

/** How the History row of each way to the take begins. */
const PLAYED: Record<Entry, string> = {
    facedown: 'played the Conspiracy',
    search: 'kept Conspiracy and played the Conspiracy',
    inquisitor: 'Inquisitor: played the Conspiracy'
}

for (const { name, tag, viewport, phone } of SIZES) {
    for (const entry of ENTRIES) {
        test.describe(`the Conspiracy's take, ${entry}, on a ${name} (${tag})`, () => {
            test.use({ viewport })

            test('with no scroll the heading, the first tile row and "Take nothing" are in the panel; the People’s Favor tapped brings its rose line and both answers into it; "Take it" takes it', async ({
                page
            }) => {
                await openTake(page, entry, 'one')
                // The heading: the small card, the cost and whom from.
                await expect(heading(page)).toHaveText(
                    /^\s*Conspiracy: burn 1\s*to take from\s*Rhys\s*$/
                )
                await expect(heading(page).locator('img[alt="secret"]')).toHaveCount(1)
                await expect(
                    heading(page).getByRole('button', { name: 'Enlarge Conspiracy', exact: true })
                ).toBeVisible()
                // One player is named, not a toggle.
                await expect(heading(page).getByRole('button', { name: 'Rhys' })).toHaveCount(0)
                // No big card in the step, and no old step line.
                await expect(grid(page).locator('[data-play-card]')).toHaveCount(0)
                await expect(grid(page)).not.toContainText('take a relic or banner?')
                await expect(grid(page)).not.toContainText('Take from')

                // One row of equal tiles, nothing chosen.
                await expect(tiles(page)).toHaveCount(3)
                for (const prize of PRIZES) {
                    await expect(tile(page, prize)).toHaveAttribute('aria-pressed', 'false')
                }
                const tileSizes = await sizes(tiles(page))
                expect(new Set(tileSizes.map((size) => size.width)).size).toBe(1)
                expect(new Set(tileSizes.map((size) => size.top)).size).toBe(1)
                for (const size of tileSizes) expect(size.height).toBeGreaterThanOrEqual(44)

                await expectShown(heading(page))
                for (const prize of PRIZES) await expectShown(tile(page, prize))
                await expectShown(takeNothing(page))
                await expect(takeIt(page)).toHaveCount(0)
                await expect(consequence(page)).toHaveCount(0)
                if (phone) {
                    const box = await takeNothing(page).boundingBox()
                    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44)
                }
                if (entry === 'facedown') await shot(page, `take-nothing-chosen-${tag}`)

                const top = await panelTop(page)
                const scrolled = await page.evaluate(() => scrollY)
                await tile(page, 'People’s Favor').click()
                await expect(tile(page, 'People’s Favor')).toHaveAttribute('aria-pressed', 'true')
                await expect(consequence(page)).toHaveText(
                    /^\s*It loses 2\s*and turns to the Mob\.\s*$/
                )
                await expect(takeIt(page)).toBeVisible()
                await expect(takeIt(page).locator('img[alt="secret"]')).toHaveCount(1)
                // The panel scrolls the rose line into view above the pinned row.
                await expectShown(consequence(page))
                await expectShown(takeIt(page))
                await expectShown(takeNothing(page))
                // Sized to their labels, one width, side by side.
                const pair = await sizes(answers(page).getByRole('button'))
                expect(pair).toHaveLength(2)
                expect(pair[0].width).toBe(pair[1].width)
                expect(pair[0].width).toBeLessThan(260)
                expect(pair[0].top).toBe(pair[1].top)
                if (phone) {
                    for (const size of pair) expect(size.height).toBeGreaterThanOrEqual(44)
                }
                // The pin holds only while the panel scrolls; on a desktop nothing is pinned
                // and the panel stays where it was.
                expect(await pinned(page)).toBe(await scrolls(page))
                if (!phone) {
                    expect(await pinned(page)).toBe(false)
                    expect(await panelTop(page)).toBe(top)
                    expect(await page.evaluate(() => scrollY)).toBe(scrolled)
                }
                if (entry === 'facedown') await shot(page, `take-banner-chosen-${tag}`)

                await takeIt(page).click()
                await expect(takeIt(page)).toHaveCount(0)
                await expect
                    .poll(async () => (await call(page, 'bannerFacts')).peoplesFavor)
                    .toEqual({ holder: 'dana', value: 1, mobSide: true })
                expect((await call(page, 'tableFacts')).secretsOf.dana).toBe(0)
                expect(await historyText(page)).toMatch(
                    new RegExp(
                        `${escaped(PLAYED[entry])} and burned 1\\s*; seized the People’s Favor from Rhys`
                    )
                )
            })

            test('"Take nothing" sends no take, a tile chosen or not', async ({ page }) => {
                await openTake(page, entry, 'one')
                await tile(page, 'Grand Scepter').click()
                await takeNothing(page).click()
                await expect(heading(page)).toHaveCount(0)
                await expect
                    .poll(async () => (await call(page, 'tableFacts')).relicsOf.rhys)
                    .toEqual(['relic.grand-scepter'])
                const facts = await call(page, 'tableFacts')
                expect(facts.relicsOf.dana).toEqual([])
                expect(facts.secretsOf.dana).toBe(1)
                expect((await call(page, 'bannerFacts')).peoplesFavor).toEqual({
                    holder: 'rhys',
                    value: 3,
                    mobSide: false
                })
                const text = await historyText(page)
                expect(text).toContain(`${PLAYED[entry]} and took nothing`)
                expect(text).not.toMatch(/burned|seized|took Grand/)
            })

            test('two to take from: both chips in the heading, Rhys ringed; a tap on Ann’s shows her tiles, none chosen', async ({
                page
            }) => {
                await openTake(page, entry, 'two')
                await expect(heading(page)).toHaveText(
                    /^\s*Conspiracy: burn 1\s*to take from\s*Rhys\s*Ann\s*$/
                )
                await expect(chip(page, 'Rhys')).toHaveAttribute('aria-pressed', 'true')
                await expect(chip(page, 'Ann')).toHaveAttribute('aria-pressed', 'false')
                await expect(tiles(page)).toHaveCount(3)
                await expectShown(heading(page))
                await expectShown(tile(page, 'Grand Scepter'))
                await expectShown(takeNothing(page))
                if (phone) {
                    const box = await chip(page, 'Ann').boundingBox()
                    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44)
                }
                await tile(page, 'Grand Scepter').click()
                if (entry === 'facedown') await shot(page, `take-two-${tag}`)

                await chip(page, 'Ann').click()
                await expect(chip(page, 'Ann')).toHaveAttribute('aria-pressed', 'true')
                await expect(chip(page, 'Rhys')).toHaveAttribute('aria-pressed', 'false')
                await expect(tiles(page)).toHaveCount(1)
                await expect(tile(page, 'Brass Horse')).toHaveAttribute('aria-pressed', 'false')
                await expect(takeIt(page)).toHaveCount(0)

                await tile(page, 'Brass Horse').click()
                await takeIt(page).click()
                await expect
                    .poll(async () => (await call(page, 'tableFacts')).relicsOf.dana)
                    .toEqual(['relic.brass-horse'])
            })

            test(
                phone
                    ? 'the names, one or two, wrap to a line of their own below the words, centered in the strip'
                    : 'the names, one or two, follow the words on their line',
                async ({ page }) => {
                    for (const [scene, names] of [
                        ['one', ['Rhys']],
                        ['two', ['Rhys', 'Ann']]
                    ] as const) {
                        await openTake(page, entry, scene)
                        await expectShown(heading(page))
                        if (phone) {
                            // Read until the strip has settled (a frame or two after it opens).
                            await expect
                                .poll(async () => {
                                    const line = await namesLine(page, names)
                                    return {
                                        below: line.namesTop >= line.wordsBottom,
                                        centered: Math.abs(line.leftGap - line.rightGap) <= 2
                                    }
                                }, scene)
                                .toEqual({ below: true, centered: true })
                        } else {
                            const line = await namesLine(page, names)
                            // On the words' line, as before: the names' middle within the words'
                            // height, the first name's text where it was after the words.
                            expect(line.namesMiddle, scene).toBeGreaterThan(line.wordsTop)
                            expect(line.namesMiddle, scene).toBeLessThan(line.wordsBottom)
                            expect(line.afterWords, scene).toBeCloseTo(AFTER_WORDS[scene], 0)
                        }
                        if (entry === 'facedown') await shot(page, `take-names-${scene}-${tag}`)
                    }
                }
            )

            test('no one to take from: the heading says so, a red reason per player at the normal size, and one pinned answer, "Play it"', async ({
                page
            }) => {
                await openTake(page, entry, 'none')
                await expect(heading(page)).toHaveText(/^\s*Conspiracy: no one to take from\s*$/)
                await expect(heading(page).locator('img[alt="secret"]')).toHaveCount(0)
                await expect(reasons(page)).toHaveText([
                    'Rhys: you need 2 advisers matching theirs; you have 1.',
                    'Ann: holds no relic or banner.'
                ])
                const fontSizes = await reasons(page).evaluateAll((lines) =>
                    lines.map((line) => getComputedStyle(line).fontSize)
                )
                expect(fontSizes).toEqual(['14px', '14px'])
                await expect(tiles(page)).toHaveCount(0)
                await expect(answers(page).getByRole('button')).toHaveCount(1)
                await expect(takeNothing(page)).toHaveCount(0)
                await expect(takeIt(page)).toHaveCount(0)
                await expectShown(heading(page))
                await expectShown(reasons(page).first())
                await expectShown(playIt(page))
                // The row is the pinned answer row: on one line, it sticks while the panel scrolls.
                await expect(answers(page)).toHaveAttribute('data-pinned', '')
                expect(await pinned(page)).toBe(await scrolls(page))
                if (!phone) expect(await pinned(page)).toBe(false)
                if (phone) {
                    const box = await playIt(page).boundingBox()
                    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44)
                }
                if (entry === 'facedown') await shot(page, `take-no-one-${tag}`)

                await playIt(page).click()
                await expect(heading(page)).toHaveCount(0)
                await expect
                    .poll(async () => (await call(page, 'tableFacts')).relicsOf.rhys)
                    .toEqual(['relic.grand-scepter'])
                expect((await call(page, 'tableFacts')).secretsOf.dana).toBe(1)
                expect(await historyText(page)).toContain(`${PLAYED[entry]} and took nothing`)
            })
        })
    }
}

test.describe('the facedown play’s take step', () => {
    test('Undo returns to before the play; a second tap on another tile moves the ring; the Darkest Secret says it loses 2 secrets, a relic says nothing', async ({
        page
    }) => {
        await openTake(page, 'facedown', 'one')
        // Undo returns to before the play was chosen, as other steps do, the action's strip back.
        await page.getByRole('button', { name: 'Undo', exact: true }).click()
        await expect(button(page, 'Play it: Conspiracy')).toBeVisible()
        await expect(heading(page)).toHaveCount(0)
        await expect(grid(page).locator('[data-play-card]')).toBeVisible()
        await button(page, 'Play it: Conspiracy').click()

        await tile(page, 'Grand Scepter').click()
        await expect(tile(page, 'Grand Scepter')).toHaveAttribute('aria-pressed', 'true')
        await expect(consequence(page)).toHaveCount(0)
        await expect(takeIt(page)).toBeVisible()
        await expect(
            grid(page).getByRole('button', { name: 'Enlarge Grand Scepter', exact: true })
        ).toBeVisible()

        await tile(page, 'Darkest Secret').click()
        await expect(tile(page, 'Grand Scepter')).toHaveAttribute('aria-pressed', 'false')
        await expect(tile(page, 'Darkest Secret')).toHaveAttribute('aria-pressed', 'true')
        await expect(consequence(page)).toHaveText(/^\s*It loses 2\s*\.\s*$/)
        await expect(consequence(page).locator('img[alt="secrets"]')).toHaveCount(1)
    })
})

/**
 * Each prize tile against its name and its picture, read from the screen: whether the name's box
 * and its text lie inside the tile's border, its lines, and how far each line's middle strays from
 * the tile's middle.
 */
async function tileLayout(page: Page) {
    return tiles(page).evaluateAll((buttons) =>
        buttons.map((tile) => {
            const box = tile.getBoundingClientRect()
            const style = getComputedStyle(tile)
            // Inside the border: the tile's box less its border on each side.
            const inner = {
                left: box.left + parseFloat(style.borderLeftWidth),
                right: box.right - parseFloat(style.borderRightWidth),
                top: box.top + parseFloat(style.borderTopWidth),
                bottom: box.bottom - parseFloat(style.borderBottomWidth)
            }
            const within = (rect: DOMRect) =>
                rect.left >= inner.left - 0.5 &&
                rect.right <= inner.right + 0.5 &&
                rect.top >= inner.top - 0.5 &&
                rect.bottom <= inner.bottom + 0.5
            const name = tile.querySelector(':scope > span:last-child') ?? tile
            const range = document.createRange()
            range.selectNodeContents(name)
            // Each line of the name's text, by its top, from its left end to its right end.
            const lines = new Map<number, { left: number; right: number }>()
            for (const rect of range.getClientRects()) {
                if (rect.width === 0) continue
                const key = Math.round(rect.top)
                const line = lines.get(key) ?? { left: rect.left, right: rect.right }
                lines.set(key, {
                    left: Math.min(line.left, rect.left),
                    right: Math.max(line.right, rect.right)
                })
            }
            const middle = (box.left + box.right) / 2
            const picture = tile.querySelector('img')?.parentElement?.getBoundingClientRect()
            return {
                label: tile.getAttribute('aria-label') ?? '',
                top: Math.round(box.top),
                height: box.height,
                pictureTop: picture?.top ?? Number.NaN,
                lines: lines.size,
                offCentre: Math.max(
                    0,
                    ...[...lines.values()].map((line) =>
                        Math.abs((line.left + line.right) / 2 - middle)
                    )
                ),
                inside:
                    within(name.getBoundingClientRect()) && within(range.getBoundingClientRect())
            }
        })
    )
}

/**
 * Every name inside its tile's border in at most two centred lines, and in each row of tiles one
 * height with the pictures' tops level.
 */
async function expectNamesFit(page: Page) {
    const layout = await tileLayout(page)
    expect(layout.length).toBeGreaterThan(0)
    for (const tile of layout) {
        expect(tile.inside, `${tile.label} inside its tile`).toBe(true)
        expect(tile.lines, `${tile.label} lines`).toBeGreaterThanOrEqual(1)
        expect(tile.lines, `${tile.label} lines`).toBeLessThanOrEqual(2)
        expect(tile.offCentre, `${tile.label} centred`).toBeLessThanOrEqual(1)
    }
    for (const top of new Set(layout.map((tile) => tile.top))) {
        const row = layout.filter((tile) => tile.top === top)
        for (const tile of row) {
            expect(tile.height, `${tile.label} height`).toBeCloseTo(row[0].height, 0)
            expect(tile.pictureTop, `${tile.label} picture top`).toBeCloseTo(row[0].pictureTop, 0)
        }
    }
    return layout
}

const linesOf = (layout: Awaited<ReturnType<typeof tileLayout>>, label: string) =>
    layout.find((tile) => tile.label === label)?.lines

/** A prize tile's name, the last span in its tile. */
const nameOf = (page: Page, label: string) => tile(page, label).locator('span').last()

/** R-5.1.4.IV — Dana's facedown Conspiracy played, Rhys holding prizes with long names. */
async function openLongNames(
    page: Page,
    table: 'conspiracyLongNames' | 'conspiracyLongNamesShort'
) {
    await page.goto('/')
    await call(page, 'open', table)
    await button(page, 'Adviser').click()
    await button(page, 'Play it: Conspiracy').click()
    await expect(heading(page)).toBeVisible()
}

for (const { name, tag, viewport } of SIZES) {
    test.describe(`long names in the take tiles on a ${name} (${tag})`, () => {
        test.use({ viewport })

        test('the Grand Scepter, the People’s Favor and the Darkest Secret each fit on one line, centred in their tiles', async ({
            page
        }) => {
            await openTake(page, 'facedown', 'one')
            await expect(tiles(page)).toHaveCount(3)
            const layout = await expectNamesFit(page)
            for (const prize of PRIZES) expect(linesOf(layout, prize), prize).toBe(1)
            await shot(page, `one-line-names-${tag}`)
        })

        test('the Dragonskin Drum, the Cursed Cauldron and the People’s Favor: the two long names wrap to two centred lines inside their tiles, the People’s Favor one line, the row one height, the pictures level, a ringed tile too', async ({
            page
        }) => {
            await openLongNames(page, 'conspiracyLongNames')
            await expect(tiles(page)).toHaveCount(3)
            let layout = await expectNamesFit(page)
            expect(linesOf(layout, 'Dragonskin Drum')).toBe(2)
            expect(linesOf(layout, 'Cursed Cauldron')).toBe(2)
            expect(linesOf(layout, 'People’s Favor')).toBe(1)
            await shot(page, `long-names-${tag}`)

            // A ringed tile's name still fits.
            await tile(page, 'Dragonskin Drum').click()
            await expect(tile(page, 'Dragonskin Drum')).toHaveAttribute('aria-pressed', 'true')
            layout = await expectNamesFit(page)
            expect(linesOf(layout, 'Dragonskin Drum')).toBe(2)
            await tile(page, 'People’s Favor').click()
            await expect(consequence(page)).toBeVisible()
            layout = await expectNamesFit(page)
            expect(linesOf(layout, 'People’s Favor')).toBe(1)
            await shot(page, `long-names-ringed-${tag}`)
        })

        test('a short name, the Ivory Eye, stays on one line beside the long ones, each row one height', async ({
            page
        }) => {
            await openLongNames(page, 'conspiracyLongNamesShort')
            await expect(tiles(page)).toHaveCount(4)
            const layout = await expectNamesFit(page)
            expect(linesOf(layout, 'Ivory Eye')).toBe(1)
            expect(linesOf(layout, 'Dragonskin Drum')).toBe(2)
            await expect(
                grid(page).getByRole('button', { name: 'Enlarge Ivory Eye', exact: true })
            ).toBeVisible()
            await shot(page, `long-and-short-names-${tag}`)
        })
    })
}

/** Dana's Conspiracy, by each way to it, with Ann there too and Rhys holding two long names. */
const LONG_TWO: Record<Entry, Parameters<Fixture['open']>[0]> = {
    facedown: 'conspiracyLongNamesTwo',
    search: 'searchConspiracyLongNamesTwo',
    inquisitor: 'askInquisitorLongNamesTwo'
}
const LONG_PAIR = ['Dragonskin Drum', 'Cursed Cauldron']

/**
 * How far the first tile row's bottom edge and its lowest name sit under the pinned answer row
 * (negative when clear of it).
 */
async function underPin(page: Page) {
    return grid(page)
        .locator('[data-prize-tiles]')
        .evaluate((row) => {
            const pin = row.closest('.fit')?.querySelector('[data-answer-row]')
            const top = pin?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY
            const names = [...row.querySelectorAll('button[aria-pressed] > span:last-child')]
            return {
                row: row.getBoundingClientRect().bottom - top,
                names: Math.max(...names.map((name) => name.getBoundingClientRect().bottom - top))
            }
        })
}

/** The panel scrolled until the first tile row's bottom edge clears the pinned answer row. */
async function scrollRowClear(page: Page) {
    await grid(page)
        .locator('[data-prize-tiles]')
        .evaluate((row) => {
            const fit = row.closest('.fit')
            const pin = fit?.querySelector('[data-answer-row]')
            if (!fit || !pin) return
            const over = row.getBoundingClientRect().bottom - pin.getBoundingClientRect().top
            if (over > 0) fit.scrollTop += Math.ceil(over)
        })
}

/** How far the tiles' bottom edge may sit under the pinned row: a few px, never a name. */
const UNDER_PIN = 4

test.describe('long names with two to take from on a short phone (411x442)', () => {
    test.use({ viewport: { width: 411, height: 442 } })

    for (const entry of ENTRIES) {
        test(`${entry}: Rhys’s Dragonskin Drum and Cursed Cauldron wrap; with no scroll the heading, every name and "Take nothing" are in the panel, the names wholly clear of the pinned row; a scroll shows the whole row`, async ({
            page
        }) => {
            await openTake(page, entry, 'two', LONG_TWO[entry])
            await expect(chip(page, 'Rhys')).toHaveAttribute('aria-pressed', 'true')
            await expect(chip(page, 'Ann')).toHaveAttribute('aria-pressed', 'false')
            await expect(tiles(page)).toHaveCount(2)
            const layout = await expectNamesFit(page)
            for (const prize of LONG_PAIR) expect(linesOf(layout, prize), prize).toBe(2)

            await expectShown(heading(page))
            await expectShown(takeNothing(page))
            for (const prize of LONG_PAIR) await expectShown(nameOf(page, prize))
            expect(await pinned(page)).toBe(await scrolls(page))
            const under = await underPin(page)
            expect(under.names, 'the names under the pinned row').toBeLessThanOrEqual(0)
            expect(under.row, 'the tiles’ bottom edge under the pinned row').toBeLessThanOrEqual(
                UNDER_PIN
            )
            if (entry === 'facedown') await shot(page, 'long-names-two-411x442')

            // A scroll shows the whole row above the pinned row.
            await scrollRowClear(page)
            for (const prize of LONG_PAIR) await expectShown(tile(page, prize))
            await expectShown(takeNothing(page))
            if (entry === 'facedown') await shot(page, 'long-names-two-scrolled-411x442')
        })
    }
})
