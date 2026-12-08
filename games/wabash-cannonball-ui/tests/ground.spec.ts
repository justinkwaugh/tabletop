import { expect, test, type Locator, type Page } from '@playwright/test'
import { PLACE_NAMES, TERRAIN } from '../src/lib/data/geography.js'
import { colourDifference } from '../src/lib/testing/colourMetrics.js'
import { failOnPageErrors, map, openChicagoTurn, openScenario, table } from './table.js'

failOnPageErrors()

const GROUND_TOKENS = [...TERRAIN.map(({ terrain }) => `--wc-terrain-${terrain}`), '--wc-sea']

// A colour no ground token is near, painted under the board, so a margin the ground does not
// cover shows it (the frame's own colour is the parchment's).
const CANARY = '#ff00ff'

function hex(rgb: readonly number[]): string {
    return `#${rgb
        .slice(0, 3)
        .map((channel) => channel.toString(16).padStart(2, '0'))
        .join('')}`
}

// Each token's colour as the page resolves it, read back through a canvas as #rrggbb.
function tokenColours(page: Page, tokens: readonly string[]): Promise<Record<string, string>> {
    return table(page).evaluate((root, names) => {
        const canvas = document.createElement('canvas').getContext('2d', {
            willReadFrequently: true
        })
        const probe = document.createElement('span')
        root.append(probe)
        const colours = Object.fromEntries(
            names.map((name) => {
                probe.style.color = `var(${name})`
                if (!canvas) return [name, '']
                canvas.clearRect(0, 0, 1, 1)
                canvas.fillStyle = getComputedStyle(probe).color
                canvas.fillRect(0, 0, 1, 1)
                const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data
                return [name, `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`]
            })
        )
        probe.remove()
        return colours
    }, tokens)
}

type Rect = { x: number; y: number; width: number; height: number }

async function boxOf(target: Locator): Promise<Rect> {
    const box = await target.boundingBox()
    if (!box) throw Error('The element has no box on screen')
    return box
}

function overlaps(a: Rect, b: Rect): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

function inside(inner: Rect, outer: Rect): boolean {
    return (
        inner.x >= outer.x - 0.5 &&
        inner.y >= outer.y - 0.5 &&
        inner.x + inner.width <= outer.x + outer.width + 0.5 &&
        inner.y + inner.height <= outer.y + outer.height + 0.5
    )
}

// What lies over the map's frame: the zoom and full-screen controls at its lower left.
async function overlays(page: Page): Promise<Rect[]> {
    const controls = table(page).getByRole('button', { name: 'Zoom in' }).locator('..')
    return [await boxOf(controls)]
}

// The box round every hex of the board drawn in `frame`, on screen: only the ground lies outside
// it. Zoomed in, the hexes reach past the frame's far edges, which then have no margin.
function hexArea(frame: Locator): Promise<Rect> {
    return frame.evaluate((root) => {
        const boxes = [...root.querySelectorAll('.map-layer polygon[data-hex]')].map((hex) =>
            hex.getBoundingClientRect()
        )
        const left = Math.min(...boxes.map((box) => box.left))
        const top = Math.min(...boxes.map((box) => box.top))
        return {
            x: left,
            y: top,
            width: Math.max(...boxes.map((box) => box.right)) - left,
            height: Math.max(...boxes.map((box) => box.bottom)) - top
        }
    })
}

// Waits until the board in `frame` holds still between two reads, so an animated zoom or a pan's
// glide has ended: a drag that starts mid-zoom stops the zoom at whatever scale it had reached.
async function settled(frame: Locator) {
    const board = frame.locator('svg.board')
    let last = ''
    await expect
        .poll(
            async () => {
                const box = JSON.stringify(await boxOf(board))
                const still = box === last
                last = box
                return still
            },
            { intervals: [150] }
        )
        .toBe(true)
}

// Samples the four margin strips of `frame`: points 5 px inside each edge, every 24 px, clear of
// the overlays, the hexes and the key. Each sample is the 7 × 7 px window round its point, from a
// screenshot of the frame with the canary under the board, and is read as the window's pixel
// nearest a ground token (a thin line, hachure tick or letter may cross the rest of the window).
async function marginSamples(page: Page, frame: Locator, over: readonly Rect[]) {
    await page.addStyleTag({
        content: `.board-frame, .scaling-surface, dialog { background: ${CANARY} !important; }`
    })
    await page.waitForTimeout(100)
    const box = await boxOf(frame)
    const shot = (await frame.screenshot()).toString('base64')
    const local = over.map((rect) => ({ ...rect, x: rect.x - box.x, y: rect.y - box.y }))
    const windows = await page.evaluate(
        async ({ png, width, height, covered }) => {
            const image = new Image()
            image.src = `data:image/png;base64,${png}`
            await image.decode()
            const canvas = document.createElement('canvas')
            canvas.width = image.width
            canvas.height = image.height
            const context = canvas.getContext('2d', { willReadFrequently: true })
            if (!context) return []
            context.drawImage(image, 0, 0)
            const scale = image.width / width
            const points: { strip: string; x: number; y: number }[] = []
            for (let x = 12; x < width - 12; x += 24) {
                points.push({ strip: 'top', x, y: 5 }, { strip: 'bottom', x, y: height - 5 })
            }
            for (let y = 12; y < height - 12; y += 24) {
                points.push({ strip: 'left', x: 5, y }, { strip: 'right', x: width - 5, y })
            }
            return points
                .filter(
                    ({ x, y }) =>
                        !covered.some(
                            (rect) =>
                                x > rect.x - 4 &&
                                x < rect.x + rect.width + 4 &&
                                y > rect.y - 4 &&
                                y < rect.y + rect.height + 4
                        )
                )
                .map(({ strip, x, y }) => {
                    const data = context.getImageData(
                        Math.round((x - 3) * scale),
                        Math.round((y - 3) * scale),
                        Math.round(7 * scale),
                        Math.round(7 * scale)
                    ).data
                    const pixels: number[][] = []
                    for (let i = 0; i < data.length; i += 4) {
                        pixels.push([data[i], data[i + 1], data[i + 2]])
                    }
                    return { strip, x, y, pixels }
                })
        },
        { png: shot, width: box.width, height: box.height, covered: local }
    )
    return windows
}

// Every margin sample is a ground token (a terrain or the sea), never the canary or the panel's
// cream, and each strip in `margins` has samples (all four while the whole board is in view;
// zoomed in and panned to a corner, the two at that corner, which may wrap round onto the others).
async function expectGroundMargins(
    page: Page,
    frame: Locator,
    margins: readonly string[] = ['bottom', 'left', 'right', 'top']
) {
    await settled(frame)
    // The key rides with the map over the ground; panned to the bottom right it meets the edge.
    const over = [
        ...(await overlays(page)),
        await hexArea(frame),
        await boxOf(frame.locator('.map-key'))
    ]
    const tokens = await tokenColours(page, [...GROUND_TOKENS, '--wc-panel'])
    const ground = GROUND_TOKENS.map((name) => tokens[name])
    const samples = await marginSamples(page, frame, over)
    const strips = new Set(samples.map((sample) => sample.strip))
    expect([...strips]).toEqual(expect.arrayContaining([...margins]))
    const wrong = samples.flatMap(({ strip, x, y, pixels }) => {
        const best = pixels
            .map((pixel) => {
                const colour = hex(pixel)
                return {
                    colour,
                    difference: Math.min(...ground.map((token) => colourDifference(colour, token)))
                }
            })
            .reduce((a, b) => (b.difference < a.difference ? b : a))
        const canary = pixels.some((pixel) => colourDifference(hex(pixel), CANARY) < 40)
        const panel = colourDifference(best.colour, tokens['--wc-panel']) < 2
        return best.difference > 3 || canary || panel
            ? [`${strip} ${x},${y}: ${best.colour} (ΔE ${best.difference.toFixed(1)})`]
            : []
    })
    expect(wrong).toEqual([])
}

function boardFrame(page: Page) {
    return table(page).locator('.board-frame')
}

test('the ground draws a path per terrain in its token, the hachure, the rivers, the water, Long Island, the water-lining and the coast, then the ten names in their kind’s style', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const ground = map(page).locator('g.ground')
    await expect(ground).toHaveCount(1)
    const drawn = await ground.evaluate((group) => {
        const svg = group instanceof SVGGElement ? group.ownerSVGElement : null
        const layers = [...group.children].filter((child) => child.tagName !== 'defs')
        const attribute = (element: Element, name: string) => element.getAttribute(name) ?? ''
        const clipOf = (element: Element) => {
            const id = /^url\(#(.+)\)$/.exec(attribute(element, 'clip-path'))?.[1] ?? ''
            const path = svg?.getElementById(id)?.querySelector('path')
            return path
                ? { id, rule: attribute(path, 'clip-rule'), d: attribute(path, 'd') }
                : undefined
        }
        // The water-lining's group, whose one clip cuts every line to the water.
        const lines = group.querySelector('g.water-lines')
        return {
            first: svg?.firstElementChild === group,
            opacity: getComputedStyle(group).opacity,
            order: layers.map(
                (layer) => layer.getAttribute('class') ?? attribute(layer, 'data-terrain')
            ),
            terrain: layers
                .filter((layer) => layer.hasAttribute('data-terrain'))
                .map((layer) => ({
                    terrain: attribute(layer, 'data-terrain'),
                    d: attribute(layer, 'd'),
                    fill: attribute(layer, 'fill'),
                    rule: attribute(layer, 'fill-rule')
                })),
            hachure: layers
                .filter((layer) => layer.classList.contains('hachure'))
                .map((layer) => ({
                    stroke: attribute(layer, 'stroke'),
                    alpha: attribute(layer, 'stroke-opacity'),
                    opacity: getComputedStyle(layer).opacity,
                    length: attribute(layer, 'd').length
                })),
            rivers: layers
                .filter((layer) => layer.classList.contains('river'))
                .map((layer) => attribute(layer, 'stroke')),
            water: layers
                .filter((layer) => layer.classList.contains('water'))
                .map((layer) => ({ fill: attribute(layer, 'fill'), d: attribute(layer, 'd') })),
            island: layers
                .filter((layer) => layer.classList.contains('island'))
                .map((layer) => ({ fill: attribute(layer, 'fill'), d: attribute(layer, 'd') })),
            liningClip: lines ? clipOf(lines) : undefined,
            lining: [...(lines?.children ?? [])].map((layer) => ({
                kind: layer.getAttribute('class'),
                stroke: attribute(layer, 'stroke'),
                alpha: attribute(layer, 'stroke-opacity'),
                width: Number(attribute(layer, 'stroke-width')),
                clip: layer.getAttribute('clip-path')
            })),
            coast: layers
                .filter((layer) => layer.classList.contains('coast'))
                .map((layer) => [attribute(layer, 'stroke'), attribute(layer, 'stroke-width')]),
            names: [...group.querySelectorAll('text.place-name')].map((text) => {
                const style = getComputedStyle(text)
                return {
                    text: text.textContent,
                    kind: attribute(text, 'data-kind'),
                    fill: attribute(text, 'fill'),
                    italic: style.fontStyle === 'italic',
                    spacing: Number.parseFloat(style.letterSpacing),
                    font: style.fontFamily
                }
            })
        }
    })

    expect(drawn.first).toBe(true)
    expect(drawn.opacity).toBe('1')
    // One path per terrain colour, in the data's order, each filled with its token.
    expect(drawn.terrain.map(({ terrain }) => terrain)).toEqual(
        TERRAIN.map(({ terrain }) => terrain)
    )
    for (const [index, path] of drawn.terrain.entries()) {
        expect(path.d).toBe(TERRAIN[index].d)
        expect(path.fill).toBe(`var(--wc-terrain-${path.terrain})`)
        expect(path.rule).toBe('evenodd')
    }
    const lines = TERRAIN.length
    expect(drawn.order.slice(lines)).toEqual([
        'hachure',
        ...drawn.rivers.map(() => 'river'),
        'water',
        'island',
        'water-lines',
        'coast',
        ...PLACE_NAMES.map(() => 'place-name')
    ])
    expect(drawn.hachure).toHaveLength(1)
    expect(drawn.hachure[0]).toMatchObject({
        stroke: 'var(--wc-hachure)',
        alpha: '0.75',
        opacity: '1'
    })
    expect(drawn.hachure[0].length).toBeGreaterThan(1000)
    expect(drawn.rivers.length).toBeGreaterThanOrEqual(6)
    expect(new Set(drawn.rivers)).toEqual(new Set(['var(--wc-river)']))
    expect(drawn.water).toHaveLength(1)
    expect(drawn.water[0].fill).toBe('var(--wc-sea)')
    expect(drawn.island).toHaveLength(1)
    expect(drawn.island[0].fill).toBe('var(--wc-terrain-pine)')

    // Three water lines, outermost first, each a wide stroke in the line's colour then a narrower
    // one in the sea's, in one group clipped to the water less the island.
    const bands = [3, 2, 1]
    expect(drawn.lining.map((layer) => layer.kind)).toEqual([
        'water-line',
        'water-gap',
        'water-line',
        'water-gap',
        'water-line',
        'water-gap'
    ])
    expect(drawn.liningClip).toEqual({
        id: expect.stringMatching(/^wc-water-clip-/),
        rule: 'evenodd',
        d: `${drawn.water[0].d} ${drawn.island[0].d}`
    })
    for (const [index, band] of bands.entries()) {
        const gap = 2.2 + 4.4 * band
        const width = 1.05 - 0.18 * (band - 1)
        const line = drawn.lining[2 * index]
        const sea = drawn.lining[2 * index + 1]
        expect(line.stroke).toBe('var(--wc-water-line)')
        expect(Number(line.alpha)).toBeCloseTo(1 - 0.22 * (band - 1), 2)
        expect(line.width).toBeCloseTo(2 * (gap + width), 2)
        expect(sea.stroke).toBe('var(--wc-sea)')
        expect(sea.width).toBeCloseTo(2 * gap, 2)
        for (const layer of [line, sea]) expect(layer.clip).toBeNull()
    }
    expect(drawn.coast).toEqual([['var(--wc-coast)', '1.3']])

    // The ten names as the data spells them: water and river names italic in the water ink, land
    // names upright, in spaced capitals, in the land ink; all in the interface face.
    expect(drawn.names.map((name) => name.text)).toEqual(PLACE_NAMES.map((name) => name.text))
    expect(drawn.names).toHaveLength(10)
    for (const name of drawn.names) {
        expect(name.font).toContain('WC Inter')
        if (name.kind === 'land') {
            expect(name.italic, name.text ?? '').toBe(false)
            expect(name.fill).toBe('var(--wc-land-name)')
            expect(name.text).toBe(name.text?.toUpperCase())
            expect(name.spacing).toBeGreaterThanOrEqual(3)
        } else {
            expect(['water', 'river']).toContain(name.kind)
            expect(name.italic, name.text ?? '').toBe(true)
            expect(name.fill).toBe('var(--wc-water-name)')
        }
    }
    // Each fill resolves to its token's colour.
    const colours = await tokenColours(page, GROUND_TOKENS)
    const painted = await ground.evaluate((group) =>
        [...group.querySelectorAll('path[data-terrain]')].map((path) => getComputedStyle(path).fill)
    )
    expect(painted).toHaveLength(TERRAIN.length)
    for (const [index, fill] of painted.entries()) {
        const [r, g, b] = (fill.match(/\d+/g) ?? []).map(Number)
        expect(hex([r, g, b])).toBe(colours[GROUND_TOKENS[index]])
    }
})

// Each board's water-lining clip, and the clip ids its lines name.
function waterClips(page: Page) {
    return table(page).evaluate((root) =>
        [...root.querySelectorAll('svg.board g.ground')].map((group) => {
            const named = [...group.querySelectorAll('.water-lines')].map(
                (lines) => lines.getAttribute('clip-path') ?? ''
            )
            const own = [...group.querySelectorAll('clipPath')]
                .map((clip) => clip.id)
                .filter((id) => id.startsWith('wc-water-clip-'))
            return { own, named: [...new Set(named)] }
        })
    )
}

test('every board drawn clips its water-lining by a clip of its own, at rest and in full screen', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    const expectOwnClips = async () => {
        const boards = await waterClips(page)
        expect(boards.length).toBeGreaterThanOrEqual(1)
        for (const board of boards) {
            expect(board.own).toHaveLength(1)
            expect(board.own[0]).toMatch(/^wc-water-clip-/)
            expect(board.named).toEqual([`url(#${board.own[0]})`])
        }
        const ids = boards.map((board) => board.own[0])
        expect(new Set(ids).size).toBe(ids.length)
        expect(await page.locator(`[id="${ids[0]}"]`).count()).toBe(1)
    }
    await expectOwnClips()
    await table(page).getByRole('button', { name: 'Enter full screen' }).click()
    await expect(table(page).getByRole('dialog', { name: 'Full screen view' })).toBeVisible()
    await expectOwnClips()
})

test.describe('the margins show land and sea', () => {
    test('at 1280 at rest, zoomed in, panned to each corner, and in full screen', async ({
        page
    }) => {
        await openChicagoTurn(page)
        await expectGroundMargins(page, boardFrame(page))

        // Zoomed in twice, each zoom left to finish, until the board is wider and taller than the
        // frame; then panned as far as the map goes to the top left and the bottom right, where
        // the margins are the two at that corner.
        const zoomIn = table(page).getByRole('button', { name: 'Zoom in' })
        await zoomIn.click()
        await settled(boardFrame(page))
        await zoomIn.click()
        await settled(boardFrame(page))
        const frame = await boxOf(boardFrame(page))
        const zoomed = await boxOf(map(page))
        expect(zoomed.width).toBeGreaterThan(frame.width)
        expect(zoomed.height).toBeGreaterThan(frame.height)
        const centre = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 + 40 }
        const corners: { direction: number; margins: string[] }[] = [
            { direction: 1, margins: ['left', 'top'] },
            { direction: -1, margins: ['bottom', 'right'] }
        ]
        for (const { direction, margins } of corners) {
            await page.mouse.move(centre.x, centre.y)
            await page.mouse.down()
            for (let step = 1; step <= 10; step++) {
                await page.mouse.move(
                    centre.x + direction * step * 120,
                    centre.y + direction * step * 80
                )
            }
            await page.mouse.up()
            await expectGroundMargins(page, boardFrame(page), margins)
        }

        await table(page).getByRole('button', { name: 'Enter full screen' }).click()
        const dialog = table(page).getByRole('dialog', { name: 'Full screen view' })
        await expect(dialog).toBeVisible()
        await expectGroundMargins(page, dialog.locator('.scaling-surface'))
    })

    test.describe('at 1880', () => {
        test.use({ viewport: { width: 1880, height: 900 } })

        test('with the railroads in the right pane, and with the frame widened over the pane', async ({
            page
        }) => {
            await openChicagoTurn(page)
            await expect(table(page).locator('.end-column')).toBeVisible()
            await expectGroundMargins(page, boardFrame(page))

            // The frame as wide as the table can make it: the end column taken away.
            const before = await boxOf(boardFrame(page))
            await page.addStyleTag({ content: '.end-column { display: none !important; }' })
            await expect
                .poll(async () => (await boxOf(boardFrame(page))).width)
                .toBeGreaterThan(before.width + 200)
            await page.waitForTimeout(600)
            await expectGroundMargins(page, boardFrame(page))
        })
    })
})

// Each name's box on the board, in map units, and on screen, with its gap to the nearest hex: the
// widest gap between their outlines along any of their edges' normals (both are convex, so a
// positive gap means the box is clear of the hex).
function placeNames(page: Page) {
    return map(page).evaluate((svg) => {
        const hexes = [...svg.querySelectorAll('.map-layer polygon[data-hex]')].map((hex) =>
            hex instanceof SVGPolygonElement ? [...hex.points].map(({ x, y }) => ({ x, y })) : []
        )
        type Point = { x: number; y: number }
        const normals = (shape: Point[]) =>
            shape.map((point, index) => {
                const next = shape[(index + 1) % shape.length] ?? point
                const length = Math.hypot(next.x - point.x, next.y - point.y) || 1
                return { x: (point.y - next.y) / length, y: (next.x - point.x) / length }
            })
        const span = (shape: Point[], axis: Point) => {
            const along = shape.map((point) => point.x * axis.x + point.y * axis.y)
            return { min: Math.min(...along), max: Math.max(...along) }
        }
        const gap = (a: Point[], b: Point[]) =>
            Math.max(
                ...[...normals(a), ...normals(b)].map((axis) => {
                    const one = span(a, axis)
                    const other = span(b, axis)
                    return Math.max(other.min - one.max, one.min - other.max)
                })
            )
        return [...svg.querySelectorAll('text.place-name')].flatMap((text) => {
            if (!(text instanceof SVGTextElement)) return []
            const box = text.getBBox()
            const corners = [
                { x: box.x, y: box.y },
                { x: box.x + box.width, y: box.y },
                { x: box.x + box.width, y: box.y + box.height },
                { x: box.x, y: box.y + box.height }
            ]
            const nearest = Math.min(...hexes.map((hex) => gap(corners, hex)))
            const screen = text.getBoundingClientRect()
            return [
                {
                    text: text.textContent ?? '',
                    nearest,
                    screen: { x: screen.x, y: screen.y, width: screen.width, height: screen.height }
                }
            ]
        })
    })
}

// Opens the Chicago scenario at a viewport, on its payout and then on Dana's turn, and runs
// `check` on each once the faces are in and the map rests: the frame moves and resizes while the
// table's faces load and the action box takes its height, and the map refits after it.
async function eachRestingTable(
    page: Page,
    viewport: { width: number; height: number },
    check: (names: Awaited<ReturnType<typeof placeNames>>) => Promise<void>
) {
    await page.setViewportSize(viewport)
    for (const open of [
        () => openScenario(page, 'Chicago and the wabash auction'),
        () => openChicagoTurn(page)
    ]) {
        await open()
        await page.evaluate(() => document.fonts.ready)
        await settled(boardFrame(page))
        const names = await placeNames(page)
        expect(names).toHaveLength(PLACE_NAMES.length)
        await check(names)
    }
}

for (const viewport of [
    { width: 1280, height: 900 },
    { width: 1880, height: 900 }
]) {
    test(`at ${viewport.width} every place name is clear of every hex, the map’s outline and the zoom controls, and inside the frame`, async ({
        page
    }) => {
        await eachRestingTable(page, viewport, async (names) => {
            const frame = await boxOf(boardFrame(page))
            const covers = await overlays(page)
            for (const name of names) {
                // Clear of the hex and the outline drawn round the outer hexes.
                expect(name.nearest, name.text).toBeGreaterThan(2)
                expect(inside(name.screen, frame), name.text).toBe(true)
                for (const cover of covers) {
                    expect(
                        overlaps(name.screen, cover),
                        `${name.text} under the zoom controls`
                    ).toBe(false)
                }
            }
        })
    })

    test(`at ${viewport.width} every place name is clear of the key`, async ({ page }) => {
        await eachRestingTable(page, viewport, async (names) => {
            const key = await boxOf(map(page).locator('.map-key'))
            for (const name of names) {
                expect(overlaps(name.screen, key), `${name.text} under the key`).toBe(false)
            }
        })
    })
}
