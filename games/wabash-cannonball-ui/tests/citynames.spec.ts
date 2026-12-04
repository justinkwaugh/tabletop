import { expect, test, type Locator, type Page } from '@playwright/test'
import { failOnPageErrors, map, openChicagoTurn, session } from './table.js'

failOnPageErrors()

// The city hexes that print no name of their own (plain cities, cream with no edge of their own,
// not Fort Wayne), by name, each with whether a railroad cube stands on it.
async function plainCities(page: Page) {
    const cities = await map(page)
        .locator('.map-layer polygon[data-hex][fill="var(--wc-cream)"][stroke="none"]')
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

async function boxOf(target: Locator) {
    const box = await target.boundingBox()
    if (!box) throw Error('The element has no box on screen')
    return { ...box, right: box.x + box.width, bottom: box.y + box.height }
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
    // Each name sits inside its hex, below the hex's centre where the cubes would go, size 9,
    // squeezed to 40 units when longer.
    for (const city of cities.filter((each) => !each.cubed)) {
        const text = names.filter({ hasText: new RegExp(`^${city.name}$`) })
        expect(await text.getAttribute('font-size')).toBe('9')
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
