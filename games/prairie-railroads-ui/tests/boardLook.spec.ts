import { expect, test, type Page } from '@playwright/test'
import { BOARD_LOOKS, PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { boardLayout } from '../src/lib/utils/boardLayout.js'
import { ground } from '../src/lib/utils/ground.js'
import { chooseBoardLook, failOnPageErrors, map, openScenario, settle } from './table.js'

// Contract, Map: the player's board look. The atlas draws Kansas washed among its neighbours, with
// rivers, hills and their names; classic draws the ground as it was before the atlas: a hatched
// surround and flat land under a faint grid. Both stand in the same frame and margin, so the
// drawing, every place, target and hit area are the same in both. At 1280 px and on a 390 px
// phone with touch (the Playwright projects).

failOnPageErrors()

// The colours of the ground before the atlas, which classic keeps.
const CLASSIC = {
    sea: 'rgb(196, 211, 214)',
    hatch: 'rgb(174, 193, 197)',
    land: 'rgb(247, 243, 231)',
    landEdge: 'rgb(181, 171, 149)',
    gridLine: 'rgb(231, 222, 198)'
}

// What the ground draws, read from the map on screen.
function drawnGround(page: Page) {
    return map(page).evaluate((svg) => {
        const layer = svg.querySelector('g.ground')
        const sea = svg.querySelector('g.ground > rect')
        const land = svg.querySelector('g.ground > path')
        const style = (element: Element | null | undefined) =>
            element ? getComputedStyle(element) : undefined
        const attributes = (element: Element | null | undefined, names: string[]) =>
            Object.fromEntries(names.map((name) => [name, element?.getAttribute(name) ?? null]))
        const patternId = /^url\(#(.+)\)$/.exec(sea?.getAttribute('fill') ?? '')?.[1]
        const pattern = patternId ? svg.querySelector(`[id="${patternId}"]`) : null
        const gridLines = [...svg.querySelectorAll('.grid line')].map((line) => {
            const computed = getComputedStyle(line)
            return `${computed.stroke} ${computed.strokeOpacity}`
        })
        return {
            look: layer?.getAttribute('data-board-look'),
            children: [...(layer?.children ?? [])].map((child) => child.tagName),
            texts: layer?.querySelectorAll('text').length ?? -1,
            paths: layer?.querySelectorAll('path').length ?? -1,
            gradients: layer?.querySelectorAll('linearGradient').length ?? -1,
            sea: attributes(sea, ['x', 'y', 'width', 'height', 'rx']),
            pattern: {
                tag: pattern?.tagName,
                ...attributes(pattern, ['width', 'height', 'patternUnits', 'patternTransform']),
                fill: style(pattern?.querySelector('rect'))?.fill,
                hatch: style(pattern?.querySelector('line'))?.stroke,
                hatchWidth: style(pattern?.querySelector('line'))?.strokeWidth,
                hatchLine: attributes(pattern?.querySelector('line'), ['x1', 'y1', 'x2', 'y2'])
            },
            land: {
                d: land?.getAttribute('d'),
                fill: style(land)?.fill,
                stroke: style(land)?.stroke,
                strokeWidth: style(land)?.strokeWidth
            },
            gridLines: [...new Set(gridLines)],
            nameHalos: [
                ...new Set(
                    [...svg.querySelectorAll('text.name')].map((text) =>
                        text instanceof SVGElement ? getComputedStyle(text).stroke : ''
                    )
                )
            ]
        }
    })
}

test('Classic: the ground is the hatched surround and the flat land drawn before the atlas', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    await chooseBoardLook(page, 'classic')
    const { extent } = ground(PRAIRIE_MAP)
    expect(await drawnGround(page)).toEqual({
        look: 'classic',
        children: ['defs', 'rect', 'path'],
        // No geography names, rivers, hills or wash.
        texts: 0,
        paths: 1,
        gradients: 0,
        // The surround fills the drawing out to today's frame, its corners under the frame's.
        sea: {
            x: String(extent.x),
            y: String(extent.y),
            width: String(extent.width),
            height: String(extent.height),
            rx: '10'
        },
        pattern: {
            tag: 'pattern',
            width: '7',
            height: '7',
            patternUnits: 'userSpaceOnUse',
            patternTransform: 'rotate(45)',
            fill: CLASSIC.sea,
            hatch: CLASSIC.hatch,
            hatchWidth: '1.5px',
            hatchLine: { x1: '0', y1: '0', x2: '0', y2: '7' }
        },
        land: {
            d: boardLayout(PRAIRIE_MAP).landOutline,
            fill: CLASSIC.land,
            stroke: CLASSIC.landEdge,
            strokeWidth: '1.6px'
        },
        // The faint grid in its pale line, and each place's name on a halo of the flat land.
        gridLines: [`${CLASSIC.gridLine} 1`],
        nameHalos: [CLASSIC.land]
    })
})

test('Atlas: the ground is Kansas washed among its neighbours, with rivers, hills and names', async ({
    page
}) => {
    await openScenario(page, 'Build targets')
    await chooseBoardLook(page, 'atlas')
    const drawn = await drawnGround(page)
    expect(drawn.look).toBe('atlas')
    expect(drawn.texts).toBe(ground(PRAIRIE_MAP).names.length)
    expect(drawn.gradients).toBe(1)
    expect(drawn.paths).toBeGreaterThan(1)
    expect(drawn.pattern.tag).toBeUndefined()
    expect(drawn.land.d).toBe(ground(PRAIRIE_MAP).land)
    expect(drawn.gridLines).toEqual(['rgb(43, 36, 24) 0.12'])
})

// The drawing's size, every place, name, target, chip, the key and the frame on screen, and what a
// press at and around each target's ring lands on.
function figures(page: Page) {
    return map(page).evaluate((svg) => {
        const box = (element: Element) => {
            const rect = element.getBoundingClientRect()
            return [rect.x, rect.y, rect.width, rect.height].map(
                (value) => Math.round(value * 10) / 10
            )
        }
        const boxes = (selector: string) =>
            [...svg.querySelectorAll(selector)].map(
                (element) =>
                    `${element.getAttribute('aria-label') ?? element.getAttribute('data-city') ?? element.textContent}: ${box(element).join(' ')}`
            )
        const presses: string[] = []
        for (const target of svg.querySelectorAll('[role="button"]')) {
            const ring = target.querySelector('.focus-ring, .ring')
            if (!(ring instanceof SVGGraphicsElement)) continue
            const bounds = ring.getBBox()
            const screen = ring.getScreenCTM()
            if (!screen) continue
            for (const [dx, dy] of [
                [0, 0],
                [20, 0],
                [-20, 0],
                [0, 20],
                [0, -20]
            ]) {
                const at = new DOMPoint(
                    bounds.x + bounds.width / 2 + dx,
                    bounds.y + bounds.height / 2 + dy
                ).matrixTransform(screen)
                if (at.x < 0 || at.y < 0 || at.x > innerWidth || at.y > innerHeight) continue
                const hit = document.elementFromPoint(at.x, at.y)?.closest('[role="button"]')
                presses.push(
                    `${target.getAttribute('aria-label')} ${dx},${dy}: ${hit?.getAttribute('aria-label') ?? 'nothing'}`
                )
            }
        }
        return {
            viewBox: svg.getAttribute('viewBox'),
            size: [svg.getAttribute('width'), svg.getAttribute('height')],
            drawing: box(svg),
            targets: boxes('[role="button"]'),
            places: boxes('[data-city]'),
            names: boxes('text.name'),
            frame: boxes('.frame > rect'),
            grid: boxes('.grid text'),
            presses
        }
    })
}

for (const scenario of ['Build targets', 'Growth fallback']) {
    test(`Both looks: in ${scenario} the drawing, every place, target and hit area are the same`, async ({
        page
    }) => {
        await openScenario(page, scenario)
        const seen = []
        for (const look of [...BOARD_LOOKS, ...BOARD_LOOKS]) {
            await chooseBoardLook(page, look)
            await settle(page)
            seen.push({ look, ...(await figures(page)) })
        }
        const [first, ...rest] = seen
        expect(first.targets.length).toBeGreaterThan(0)
        expect(first.presses.length).toBeGreaterThan(0)
        for (const other of rest) {
            expect({ ...other, look: first.look }).toEqual(first)
        }
    })
}
