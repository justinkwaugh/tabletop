import { expect, test, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    expectMapAtRest,
    expectMapStill,
    failOnPageErrors,
    header,
    hexWidth,
    map,
    openChicagoTurn,
    openScenario,
    picksInFrame,
    press,
    restingHexWidth,
    session,
    table
} from './table.js'

failOnPageErrors()

// Which hexes the dim layer covers, read at each hex's centre, and whether it covers the sea or
// carries an opacity or filter anywhere from the layer up to the map.
async function dimLayer(page: Page) {
    return map(page).evaluate((svg) => {
        const dims = svg.querySelectorAll('path.dim')
        const dim = dims[0]
        if (dims.length !== 1 || !(dim instanceof SVGPathElement)) {
            return { layers: dims.length, dimmed: [], sea: false, effects: [], fill: '' }
        }
        const dimmed = [...svg.querySelectorAll('.map-layer polygon[data-hex]')].flatMap((hex) => {
            if (!(hex instanceof SVGPolygonElement)) return []
            const points = [...hex.points]
            const centre = {
                x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
                y: points.reduce((sum, point) => sum + point.y, 0) / points.length
            }
            return dim.isPointInFill(centre) ? [hex.dataset.hex ?? '?'] : []
        })
        if (!(svg instanceof SVGSVGElement)) {
            return { layers: 0, dimmed: [], sea: false, effects: [], fill: 'no map' }
        }
        const width = svg.viewBox.baseVal.width
        const height = svg.viewBox.baseVal.height
        const sea = [
            { x: 8, y: 8 },
            { x: width - 8, y: 8 },
            { x: 8, y: height - 8 },
            { x: width - 8, y: height - 8 }
        ].some((point) => dim.isPointInFill(point))
        const effects: string[] = []
        for (
            let node: Element | null = dim;
            node && node !== svg.parentElement;
            node = node.parentElement
        ) {
            const style = getComputedStyle(node)
            if (style.opacity !== '1') effects.push(`opacity ${style.opacity} on ${node.tagName}`)
            if (style.filter !== 'none') effects.push(`filter on ${node.tagName}`)
        }
        return { layers: 1, dimmed, sea, effects, fill: dim.getAttribute('fill') ?? '' }
    })
}

// Every land hex but the picks is under the dim layer, the sea never; each pick is its whole hex
// inside a white ring edged with a fine dark rule, with no tag, dash or gold fill on the map.
async function expectPicksRingedUnderTheDim(page: Page) {
    const picks = await session(page, (s) => s.picks)
    expect(picks.length).toBeGreaterThan(0)
    const all = await map(page)
        .locator('.map-layer polygon[data-hex]')
        .evaluateAll((hexes) => hexes.map((hex) => hex.getAttribute('data-hex') ?? '?'))
    const layer = await dimLayer(page)
    expect(layer).toEqual({
        layers: 1,
        dimmed: all.filter((hexId) => !picks.includes(hexId)),
        sea: false,
        effects: [],
        fill: 'var(--wc-dim)'
    })
    // One button per pick, named by the hex and what it costs or gives.
    const buttons = map(page).locator('g.pick[role="button"]')
    expect(
        await buttons.evaluateAll((all) => all.map((pick) => pick.getAttribute('data-hex')))
    ).toEqual(picks)
    const [white, rule] = await table(page).evaluate((root) =>
        ['--wc-pick-ring', '--wc-pick-edge'].map((name) => {
            const probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
            probe.style.stroke = `var(${name})`
            root.append(probe)
            const colour = getComputedStyle(probe).stroke
            probe.remove()
            return colour
        })
    )
    expect(white).toBe('rgb(255, 255, 255)')
    for (const pick of await buttons.all()) {
        await expect(pick).toHaveAttribute('aria-label', /\$\d+$/)
        // No tag: nothing drawn in the pick but its hit area and its ring.
        await expect(pick.locator('text, rect')).toHaveCount(0)
        await expect(pick).toHaveText('')
        const strokes = await pick.locator('polygon').evaluateAll((shapes) =>
            shapes.map((shape) => {
                const style = getComputedStyle(shape)
                const role = ['hit', 'ring-edge', 'ring'].find((name) =>
                    shape.classList.contains(name)
                )
                return `${role} ${style.stroke} ${style.strokeDasharray} ${style.fill}`
            })
        )
        expect(strokes).toEqual([
            'hit none none none',
            `ring-edge ${rule} none none`,
            `ring ${white} none none`
        ])
    }
    await expect(map(page).locator('[fill="var(--wc-gold-fill)"]')).toHaveCount(0)
    await expect(map(page).locator('.target-layer [stroke-dasharray]')).toHaveCount(0)
}

async function expansionPicks(page: Page) {
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    await expect.poll(() => session(page, (s) => s.picks.length)).toBeGreaterThan(0)
}

test('placing track dims every land hex but the picks, the sea never, and rings each pick in white with no tag', async ({
    page
}) => {
    await openChicagoTurn(page)
    await expansionPicks(page)
    await expectPicksRingedUnderTheDim(page)
})

test('developing dims every land hex but the picks, the sea never, and rings each pick in white with no tag', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Development')
    await expectPicksRingedUnderTheDim(page)
})

test('the first track picks zoom the map to them, at most 64 px a hex; a placement keeps them in view; End expansion returns the view', async ({
    page
}) => {
    await openChicagoTurn(page)
    await expectMapStill(page)
    const rest = await hexWidth(page)
    await expansionPicks(page)
    const picks = await session(page, (s) => s.picks)
    await expect.poll(() => picksInFrame(page)).toEqual(picks)
    // The rest in the frame left under the action box, which now shows the build band.
    const zoomed = await hexWidth(page)
    const banded = await restingHexWidth(page)
    expect(zoomed).toBeLessThanOrEqual(64.5)
    // Zoomed only where hexes grow 1.1 times; never below the resting fit.
    expect(zoomed >= banded * 1.1 - 0.5 || Math.abs(zoomed - banded) < 0.5).toBe(true)
    expect(zoomed).toBeGreaterThan(rest)

    await press(page, map(page).locator('g.pick').first())
    if (await session(page, (s) => s.expanding)) {
        const next = await session(page, (s) => s.picks)
        await expect.poll(() => picksInFrame(page)).toEqual(next)
        await press(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    }
    await expect(header(page)).toContainText('Pick an Action')
    await expect.poll(() => hexWidth(page)).toBeCloseTo(rest, 0)
    const frame = await table(page).locator('.board-frame').boundingBox()
    const board = await map(page).boundingBox()
    if (!frame || !board) throw Error('No frame or map box')
    expect(board.x).toBeGreaterThanOrEqual(frame.x - 0.5)
    expect(board.x + board.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5)
    expect(board.y + board.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5)
})

test('development picks spread over the map leave every one in view, at the resting fit or larger', async ({
    page
}) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Development')
    const picks = await session(page, (s) => s.picks)
    await expect.poll(() => picksInFrame(page)).toEqual(picks)
    await expectMapStill(page)
    // At rest in the frame left under the action box, which now shows the prompt.
    const rest = await restingHexWidth(page)
    expect(await hexWidth(page)).toBeGreaterThanOrEqual(rest - 0.5)
    expect(await hexWidth(page)).toBeLessThanOrEqual(64.5)
})

test('a table opened mid-expansion zooms to the picks, and End expansion returns the map to the resting fit', async ({
    page
}) => {
    await openScenario(page, 'Expansion')
    const picks = await session(page, (s) => s.picks)
    expect(picks.length).toBeGreaterThan(0)
    await expect.poll(() => picksInFrame(page)).toEqual(picks)
    await expectMapStill(page)
    expect(await hexWidth(page)).toBeGreaterThan((await restingHexWidth(page)) + 0.5)
    expect(await hexWidth(page)).toBeLessThanOrEqual(64.5)
    await press(page, actionArea(page).getByRole('button', { name: 'End expansion' }))
    await expect(table(page).getByRole('button', { name: 'End expansion' })).toHaveCount(0)
    await expectMapAtRest(page)
})
