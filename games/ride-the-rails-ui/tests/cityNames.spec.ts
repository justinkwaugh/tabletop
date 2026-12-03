import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test'
import {
    board,
    boardBox,
    collectPageErrors,
    litHexAt,
    openScenario,
    pressHex,
    settled,
    undo
} from './helpers.js'

// The contract's Map and Look: city name tag. Every city draws its name in its cream centre until
// its first cube arrives; a mouse resting on a city, or a finger held on one, shows a tag naming
// it and edges the city in gold. Nothing depends on either: every city is named in text.
collectPageErrors()

const DENVER = 'hex.usa.8-22'
const PORTLAND_OREGON = 'hex.usa.2-4'

/** The hexes whose city draws its name, in map order. */
function namedHexes(page: Page): Promise<string[]> {
    return board(page)
        .locator('[data-city-name]')
        .evaluateAll((names) => names.map((name) => name.getAttribute('data-city-hex') ?? ''))
}

/** Every city hex of the shown map, by its cream centre. */
function cityHexes(page: Page): Promise<string[]> {
    return board(page)
        .locator('[data-city-centre]')
        .evaluateAll((centres) =>
            centres.map((centre) => centre.getAttribute('data-city-centre') ?? '')
        )
}

/** The hexes holding a locomotive in the state shown. */
function occupiedHexes(page: Page): Promise<string[]> {
    return page.evaluate(() =>
        Object.entries(window.rtrSession.gameState.track)
            .filter(([, railroadIds]) => (railroadIds ?? []).length > 0)
            .map(([hexId]) => hexId)
    )
}

async function fontsLoaded(page: Page) {
    await expect
        .poll(() =>
            page.evaluate(async () => {
                await document.fonts.ready
                return document.fonts.check('700 11px "Ride the Rails Serif"')
            })
        )
        .toBe(true)
}

/**
 * The names whose box, its halo's ends included, leaves its city's cream centre, measured in
 * board units with the real serif; and the names whose box crosses a bonus pill.
 */
function namesOutOfPlace(page: Page): Promise<{ outside: string[]; overPills: string[] }> {
    return board(page).evaluate((root) => {
        type Corner = [number, number]
        const inside = ([x, y]: Corner, polygon: Corner[]) => {
            let crossings = 0
            polygon.forEach(([ax, ay], index) => {
                const [bx, by] = polygon[(index + 1) % polygon.length] ?? [ax, ay]
                if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) crossings++
            })
            return crossings % 2 === 1
        }
        const overlaps = (a: DOMRect, b: DOMRect) =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        const pills = [...root.querySelectorAll('[data-bonus-text] rect')].map((pill) =>
            pill.getBoundingClientRect()
        )
        const outside: string[] = []
        const overPills: string[] = []
        for (const name of root.querySelectorAll<SVGTextElement>('[data-city-name]')) {
            const hexId = name.getAttribute('data-city-hex')
            const centre = root.querySelector(`[data-city-centre="${hexId}"]`)
            const numbers = (centre?.getAttribute('points') ?? '')
                .trim()
                .split(/[\s,]+/)
                .map(Number)
            const polygon: Corner[] = []
            for (let index = 0; index + 1 < numbers.length; index += 2) {
                polygon.push([numbers[index] ?? 0, numbers[index + 1] ?? 0])
            }
            const halo = Number(name.getAttribute('stroke-width')) / 2
            const box = name.getBBox()
            const corners: Corner[] = [
                [box.x - halo, box.y],
                [box.x + box.width + halo, box.y],
                [box.x - halo, box.y + box.height],
                [box.x + box.width + halo, box.y + box.height]
            ]
            const label = `${name.textContent} (${hexId})`
            if (!corners.every((corner) => inside(corner, polygon))) outside.push(label)
            const drawn = name.getBoundingClientRect()
            if (pills.some((pill) => overlaps(drawn, pill))) overPills.push(label)
        }
        return { outside, overPills }
    })
}

function nameTag(page: Page): Locator {
    return page.locator('[data-name-tag]')
}

/** Waits for the one tag shown, the last one's fade out done, and that it names `name`. */
async function expectTag(page: Page, name: string) {
    await expect(nameTag(page)).toHaveCount(1)
    await expect(nameTag(page)).toHaveText(name)
}

function nameTagRing(page: Page): Locator {
    return board(page).locator('[data-name-tag-ring]')
}

/** A hex's hit target, lit or not. */
function hexAt(page: Page, hexId: string): Locator {
    return board(page).locator(`.hits [data-hex-id="${hexId}"]`)
}

function overlapping(
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number }
): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

/** The first lit city with one placement, whose press places at once. */
function litCity(page: Page): Promise<string> {
    return board(page).evaluate((root) => {
        const cities = new Set(
            [...root.querySelectorAll('[data-city-centre]')].map((centre) =>
                centre.getAttribute('data-city-centre')
            )
        )
        const hex = window.rtrSession.boardOffer.lit.find(
            (lit) => lit.placements.length === 1 && cities.has(lit.hexId)
        )
        return hex?.hexId ?? ''
    })
}

test.describe('desktop', () => {
    test.skip(
        ({ isMobile }) => isMobile,
        'A phone has no pointer to hover with; see the long press.'
    )
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
    })

    test('Every city on the empty USA shows its name, both Portlands as “Portland”', async ({
        page
    }) => {
        await openScenario(page, 'First share')
        const cities = await cityHexes(page)
        expect(cities).toHaveLength(51)
        expect(await namedHexes(page)).toEqual(cities)
        const texts = await board(page).locator('[data-city-name]').allTextContents()
        expect(texts.filter((text) => text === 'Portland')).toHaveLength(2)
        expect(texts.some((text) => text.includes('('))).toBe(false)
        // The names are drawn, never read out: the board's accessible text is unchanged.
        await expect(board(page).locator('.city-names')).toHaveAttribute('aria-hidden', 'true')
    })

    test('With track on the map, no city holding a cube shows its name and every other city does', async ({
        page
    }) => {
        await openScenario(page, 'Red supply empty')
        const occupied = new Set(await occupiedHexes(page))
        const cities = await cityHexes(page)
        const expected = cities.filter((hexId) => !occupied.has(hexId))
        expect(expected.length).toBeLessThan(cities.length)
        expect(await namedHexes(page)).toEqual(expected)
    })

    test('Placing a locomotive in an empty city takes its name away; Undo brings it back', async ({
        page
    }) => {
        await openScenario(page, 'First placement')
        const city = await litCity(page)
        expect(city).not.toBe('')
        expect(await namedHexes(page)).toContain(city)

        await pressHex(page, litHexAt(page, city))
        expect(await occupiedHexes(page)).toContain(city)
        expect(await namedHexes(page)).not.toContain(city)

        await undo(page)
        expect(await occupiedHexes(page)).not.toContain(city)
        expect(await namedHexes(page)).toContain(city)
    })

    test('Hovering a city shows a tag naming it and edges it in gold; leaving hides both; a plain hex shows nothing', async ({
        page
    }) => {
        // The whole map at rest, nothing lit: the tag names any city, lit or not.
        await openScenario(page, 'First share')
        await hexAt(page, DENVER).hover()
        await expectTag(page, 'Denver')
        await expect(nameTag(page)).toBeVisible()
        await expect(nameTagRing(page)).toHaveCount(1)
        await expect(nameTagRing(page)).toHaveAttribute('stroke', 'var(--rtr-gold)')
        // It stands clear of the hex it names, and takes no press.
        const tagBox = await nameTag(page).boundingBox()
        const hexBox = await hexAt(page, DENVER).boundingBox()
        expect(tagBox && hexBox && overlapping(tagBox, hexBox)).toBe(false)
        expect(
            await nameTag(page).evaluate(
                (tag) => getComputedStyle(tag.closest('[popover]') ?? tag).pointerEvents
            )
        ).toBe('none')

        // The full name, the state and all.
        await hexAt(page, PORTLAND_OREGON).hover()
        await expectTag(page, 'Portland (Oregon)')

        // A plain hex beside Denver names nothing.
        await hexAt(page, 'hex.usa.8-24').hover()
        await expect(nameTag(page)).toHaveCount(0)
        await expect(nameTagRing(page)).toHaveCount(0)

        await hexAt(page, DENVER).hover()
        await expectTag(page, 'Denver')
        await page.mouse.move(0, 0)
        await expect(nameTag(page)).toHaveCount(0)
        await expect(nameTagRing(page)).toHaveCount(0)
    })

    test('A lit city under the mouse still places with its tag shown', async ({ page }) => {
        await openScenario(page, 'First placement')
        const city = await litCity(page)
        await litHexAt(page, city).hover()
        await expect(nameTag(page)).toBeVisible()
        await litHexAt(page, city).click()
        await settled(page)
        expect(await occupiedHexes(page)).toContain(city)
        // The mouse still rests there once the cube has landed.
        await expect(nameTag(page)).toBeVisible()
    })

    test('A mouse drag starting on a city hides its tag at the first move; the next city hovered shows its own', async ({
        page
    }) => {
        await openScenario(page, 'First share')
        await hexAt(page, DENVER).hover()
        await expectTag(page, 'Denver')
        await expect(nameTagRing(page)).toHaveCount(1)
        const box = await hexAt(page, DENVER).boundingBox()
        expect(box).not.toBeNull()
        const x = (box?.x ?? 0) + (box?.width ?? 0) / 2
        const y = (box?.y ?? 0) + (box?.height ?? 0) / 2

        // A few pixels within Denver's hex, the button held: no new target, and still no tag.
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 3, y + 2)
        await expect(nameTag(page)).toHaveCount(0)
        await expect(nameTagRing(page)).toHaveCount(0)
        // On into a pan.
        for (let step = 1; step <= 6; step++) {
            await page.mouse.move(x + 3 + step * 5, y + 2 + step * 3)
        }
        await expect(nameTag(page)).toHaveCount(0)
        await expect(nameTagRing(page)).toHaveCount(0)
        await page.mouse.up()

        await hexAt(page, PORTLAND_OREGON).hover()
        await expectTag(page, 'Portland (Oregon)')
        await expect(nameTagRing(page)).toHaveCount(1)
    })

    for (const scenario of [
        'First share',
        'Germany berlin',
        'France paris ring',
        'Canada toronto',
        'Australia perth chain'
    ]) {
        test(`${scenario}: every name stays inside its city’s cream centre and off its pill`, async ({
            page
        }) => {
            await openScenario(page, scenario)
            await fontsLoaded(page)
            expect(await namedHexes(page)).not.toHaveLength(0)
            await expect.poll(() => namesOutOfPlace(page)).toEqual({ outside: [], overPills: [] })
        })
    }
})

test.describe('phone', () => {
    test.skip(({ isMobile }) => !isMobile, 'The long press is a touch gesture.')
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
    })

    /** The centre of a lit city with one placement, on screen and topmost there. */
    function litCityOnScreen(page: Page): Promise<{ hexId: string; x: number; y: number }> {
        return board(page).evaluate((root) => {
            const cities = new Set(
                [...root.querySelectorAll('[data-city-centre]')].map((centre) =>
                    centre.getAttribute('data-city-centre')
                )
            )
            for (const lit of window.rtrSession.boardOffer.lit) {
                if (lit.placements.length !== 1 || !cities.has(lit.hexId)) continue
                const hit = root.querySelector(`.hits [data-hex-id="${lit.hexId}"]`)
                const box = hit?.getBoundingClientRect()
                if (!box) continue
                const x = box.left + box.width / 2
                const y = box.top + box.height / 2
                if (document.elementFromPoint(x, y) === hit) return { hexId: lit.hexId, x, y }
            }
            return { hexId: '', x: -1, y: -1 }
        })
    }

    async function touch(
        cdp: CDPSession,
        type: 'touchStart' | 'touchMove' | 'touchEnd',
        points: { x: number; y: number }[]
    ) {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    }

    test('A long press on a city shows its tag and places nothing; lifting hides it; a tap still places', async ({
        page
    }) => {
        await openScenario(page, 'First placement')
        const city = await litCityOnScreen(page)
        expect(city.hexId).not.toBe('')
        const cdp = await page.context().newCDPSession(page)

        // Counts the clicks that reach the hex.
        await litHexAt(page, city.hexId).evaluate((hex) => {
            Reflect.set(window, 'rtrClicks', 0)
            hex.addEventListener('click', () =>
                Reflect.set(window, 'rtrClicks', Number(Reflect.get(window, 'rtrClicks')) + 1)
            )
        })
        await touch(cdp, 'touchStart', [{ x: city.x, y: city.y }])
        await page.waitForTimeout(250)
        await expect(nameTag(page)).toHaveCount(0)
        await expect(nameTag(page)).toBeVisible()
        await expect(nameTagRing(page)).toHaveAttribute('data-name-tag-ring', /^city\./)
        await touch(cdp, 'touchEnd', [])
        await expect(nameTag(page)).toHaveCount(0)
        // The browser sends a click for the lift, and it presses nothing.
        await expect.poll(() => page.evaluate(() => Reflect.get(window, 'rtrClicks'))).toBe(1)
        await settled(page)
        expect(await occupiedHexes(page)).not.toContain(city.hexId)
        expect(await page.evaluate(() => window.rtrSession.boardOffer.popup)).toBeUndefined()

        await pressHex(page, litHexAt(page, city.hexId))
        expect(await occupiedHexes(page)).toContain(city.hexId)
    })

    test('A one-finger drag from a city pans the board and shows no tag', async ({ page }) => {
        await openScenario(page, 'First placement')
        const city = await litCityOnScreen(page)
        expect(city.hexId).not.toBe('')
        const before = await boardBox(page)
        const cdp = await page.context().newCDPSession(page)

        await touch(cdp, 'touchStart', [{ x: city.x, y: city.y }])
        for (let step = 1; step <= 6; step++) {
            await touch(cdp, 'touchMove', [{ x: city.x + step * 10, y: city.y + step * 6 }])
            await page.waitForTimeout(30)
        }
        // Held still well past a long press, after the drag.
        await page.waitForTimeout(700)
        await expect(nameTag(page)).toHaveCount(0)
        await touch(cdp, 'touchEnd', [])
        await settled(page)
        await expect(nameTag(page)).toHaveCount(0)
        expect(await boardBox(page)).not.toEqual(before)
        expect(await occupiedHexes(page)).not.toContain(city.hexId)
    })
})
