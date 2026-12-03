import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    expectMapStill,
    failOnPageErrors,
    hexWidth,
    map,
    openChicagoTurn,
    openScenario,
    picksInFrame,
    press,
    session,
    table
} from './table.js'

failOnPageErrors()

// The zoom strip at the top of the map's frame.
const ZOOM_STRIP = 44

// The city hexes that print no name of their own (plain cities, not Fort Wayne), by name, each
// with whether a railroad cube stands on it.
async function plainCities(page: Page) {
    const cities = await map(page)
        .locator('.map-layer polygon[data-hex][fill="var(--wc-city)"]')
        .evaluateAll((hexes) =>
            hexes.map((hex) => ({
                hexId: hex.getAttribute('data-hex') ?? '',
                name: hex.getAttribute('aria-label') ?? ''
            }))
        )
    const track = await session(page, (s) => s.gameState.railroads.flatMap((r) => r.track))
    return cities
        .filter((city) => city.name !== 'Fort Wayne')
        .map((city) => ({ ...city, cubed: track.includes(city.hexId) }))
}

function hexPolygon(page: Page, hexId: string) {
    return map(page).locator(`.map-layer polygon[data-hex="${hexId}"]`)
}

function nameTag(page: Page) {
    return map(page).locator('.name-tag')
}

async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw Error('The element has no box on screen')
    return { ...box, right: box.x + box.width, bottom: box.y + box.height }
}

// The tag drawn whole inside the map's frame, under its zoom strip.
async function expectTagInView(page: Page) {
    const frame = await boxOf(table(page).locator('.board-frame'))
    const tag = await boxOf(nameTag(page).locator('path'))
    expect(tag.x).toBeGreaterThanOrEqual(frame.x - 0.5)
    expect(tag.right).toBeLessThanOrEqual(frame.right + 0.5)
    expect(tag.y).toBeGreaterThanOrEqual(frame.y + ZOOM_STRIP - 0.5)
    expect(tag.bottom).toBeLessThanOrEqual(frame.bottom + 0.5)
}

// Hovers a hex at its centre and reads the tag: its text, and whether it sits wholly above the
// hex (its pointer on the hex's top edge) or wholly below it, in map units; and checks the hex's
// edge is lit gold.
async function hoverTag(page: Page, hexId: string) {
    const hex = await boxOf(hexPolygon(page, hexId))
    await page.mouse.move(hex.x + hex.width / 2, hex.y + hex.height / 2)
    await expect(nameTag(page)).toHaveCount(1)
    const ring = map(page).locator('.name-ring')
    await expect(ring).toHaveAttribute('stroke', 'var(--wc-gold)')
    expect(await ring.getAttribute('points')).toBe(
        await hexPolygon(page, hexId).getAttribute('points')
    )
    const place = await map(page).evaluate((svg, id) => {
        const tag = svg.querySelector('.name-tag path')
        const cell = svg.querySelector(`.map-layer polygon[data-hex="${id}"]`)
        if (!(tag instanceof SVGGraphicsElement) || !(cell instanceof SVGGraphicsElement)) {
            return { above: false, below: false }
        }
        const t = tag.getBBox()
        const h = cell.getBBox()
        return { above: t.y + t.height <= h.y + 0.5, below: t.y >= h.y + h.height - 0.5 }
    }, hexId)
    return { text: (await nameTag(page).locator('text').textContent())?.trim() ?? '', ...place }
}

test('a plain city with no railroad cube shows its name in its cube slot, and one with a cube does not', async ({
    page
}) => {
    await openChicagoTurn(page)
    const cities = await plainCities(page)
    expect(cities.some((city) => city.cubed)).toBe(true)
    expect(cities.some((city) => !city.cubed)).toBe(true)
    const names = map(page).locator('.map-layer text.slot-name')
    expect((await names.allTextContents()).toSorted()).toEqual(
        cities
            .filter((city) => !city.cubed)
            .map((city) => city.name)
            .toSorted()
    )
    // Each name sits inside its hex, below the hex's centre where the cubes would go, size 8,
    // squeezed to 40 units when longer.
    for (const city of cities.filter((each) => !each.cubed)) {
        const text = names.filter({ hasText: new RegExp(`^${city.name}$`) })
        expect(await text.getAttribute('font-size')).toBe('8')
        const length = await text.getAttribute('textLength')
        if (length !== null) expect(Number(length)).toBeLessThanOrEqual(40)
        const hex = await boxOf(hexPolygon(page, city.hexId))
        const box = await boxOf(text)
        expect(box.x).toBeGreaterThanOrEqual(hex.x)
        expect(box.right).toBeLessThanOrEqual(hex.right)
        expect(box.y).toBeGreaterThan(hex.y + hex.height / 2)
        expect(box.bottom).toBeLessThanOrEqual(hex.bottom)
    }
    // The accessible names stay as they were.
    for (const city of cities) {
        await expect(hexPolygon(page, city.hexId)).toHaveAttribute('aria-label', city.name)
        await expect(hexPolygon(page, city.hexId)).toHaveAttribute('role', 'img')
    }
})

test('hovering a city shows a tag with its name above the hex, its edge lit gold, gone when the pointer leaves; an always-named city takes one too', async ({
    page
}) => {
    await openChicagoTurn(page)
    const cubed = (await plainCities(page)).find((city) => city.cubed)
    if (!cubed) throw Error('The scenario needs a city with a cube')
    expect(await hoverTag(page, cubed.hexId)).toMatchObject({ text: cubed.name, above: true })
    await expect(nameTag(page)).toHaveAttribute('aria-hidden', 'true')
    await expectTagInView(page)
    await page.mouse.move(2, 2)
    await expect(nameTag(page)).toHaveCount(0)
    await expect(map(page).locator('.name-ring')).toHaveCount(0)

    const pittsburgh = map(page).locator('.map-layer polygon[aria-label="Pittsburgh"]')
    const hexId = (await pittsburgh.getAttribute('data-hex')) ?? ''
    expect((await hoverTag(page, hexId)).text).toBe('Pittsburgh')
})

test('the tag stays inside the board view, flipping below a city at the board’s top edge', async ({
    page
}) => {
    await openChicagoTurn(page)
    const named = await map(page)
        .locator('.map-layer polygon[data-hex][aria-label]')
        .evaluateAll((hexes) =>
            hexes.map((hex) => ({
                hexId: hex.getAttribute('data-hex') ?? '',
                name: hex.getAttribute('aria-label') ?? '',
                top: hex.getBoundingClientRect().top
            }))
        )
    const top = named.toSorted((a, b) => a.top - b.top)[0]
    if (!top) throw Error('No named hex')
    expect(await hoverTag(page, top.hexId)).toMatchObject({ text: top.name, below: true })
    await expectTagInView(page)
})

test('keyboard focus on a city pick shows its tag, which takes no pointer from the pick under it', async ({
    page
}) => {
    await openScenario(page, 'Shared city')
    await chooseDecision(page, 'Development')
    const picks = await session(page, (s) => s.picks)
    await expect.poll(() => picksInFrame(page)).toEqual(picks)
    await expectMapStill(page)
    const pickCity = (await plainCities(page)).find((city) => picks.includes(city.hexId))
    if (!pickCity) throw Error('The scenario needs a city pick')
    const pick = map(page).locator(`g.pick[data-hex="${pickCity.hexId}"]`)
    await pick.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(pick).toBeFocused()
    await expect(nameTag(page).locator('text')).toHaveText(pickCity.name)
    await expectTagInView(page)

    // The tag takes no pointer: what lies under its middle is the map, not the tag.
    const tag = await boxOf(nameTag(page).locator('path'))
    const under = await page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.closest('.name-layer') === null,
        { x: tag.x + tag.width / 2, y: tag.y + tag.height / 2 }
    )
    expect(under).toBe(true)
})

test('no tag shows while the map is zoomed to the picks; zoomed out by hand, a city’s tag shows again', async ({
    page
}) => {
    await openChicagoTurn(page)
    await expectMapStill(page)
    const rest = await hexWidth(page)
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    const picks = await session(page, (s) => s.picks)
    await expect.poll(() => picksInFrame(page)).toEqual(picks)
    await expectMapStill(page)
    expect(await hexWidth(page)).toBeGreaterThan(rest)

    // A named city wholly in the frame, under the zoom strip.
    const frame = await boxOf(table(page).locator('.board-frame'))
    const inView = await map(page)
        .locator('.map-layer polygon[data-hex][aria-label]')
        .evaluateAll(
            (hexes, view) =>
                hexes.flatMap((hex) => {
                    const box = hex.getBoundingClientRect()
                    const inside =
                        box.left >= view.x &&
                        box.right <= view.right &&
                        box.top >= view.y + 80 &&
                        box.bottom <= view.bottom
                    return inside ? [hex.getAttribute('data-hex') ?? ''] : []
                }),
            frame
        )
    const hexId = inView[0]
    if (!hexId) throw Error('No named city in view')
    const hex = await boxOf(hexPolygon(page, hexId))
    await page.mouse.move(hex.x + hex.width / 2, hex.y + hex.height / 2)
    await page.waitForTimeout(300)
    await expect(nameTag(page)).toHaveCount(0)
    await expect(map(page).locator('.name-ring')).toHaveCount(0)

    await press(page, table(page).getByRole('button', { name: 'Zoom out' }))
    await expectMapStill(page)
    const moved = await boxOf(hexPolygon(page, hexId))
    await page.mouse.move(moved.x + moved.width / 2, moved.y + moved.height / 2)
    await expect(nameTag(page)).toHaveCount(1)
    await expectTagInView(page)
})
