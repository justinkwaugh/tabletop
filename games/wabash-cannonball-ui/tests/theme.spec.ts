import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    chooseDecision,
    continuePayout,
    contrastOf,
    expectChatReadable,
    expectReadable,
    failOnPageErrors,
    header,
    map,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table,
    tracks
} from './table.js'

failOnPageErrors()

// The colour a token resolves to on the page, as getComputedStyle reports colours.
function resolved(page: Page, token: string): Promise<string> {
    return table(page).evaluate((root, name) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${name})`
        root.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
    }, token)
}

function styleOf(target: Locator) {
    return target.evaluate((element) => {
        const style = getComputedStyle(element)
        return {
            background: style.backgroundColor,
            backgroundImage: style.backgroundImage,
            border: style.borderTopColor,
            borderLeft: style.borderLeftColor,
            radius: style.borderTopLeftRadius,
            shadow: style.boxShadow,
            font: style.fontFamily,
            colour: style.color
        }
    })
}

function certificates(page: Page) {
    return table(page).locator('svg.certificate')
}

test('the table is bank-note green with a cross-hatch, the panels flat cream, every word in Inter and the map’s figures in Roboto Condensed, both loaded', async ({
    page
}) => {
    await openChicagoTurn(page)
    const green = await resolved(page, '--wc-table')
    const cream = await resolved(page, '--wc-panel')
    expect(green).toBe('rgb(31, 59, 46)')
    expect(cream).toBe('rgb(244, 236, 214)')
    expect(await resolved(page, '--wc-ink')).toBe('rgb(29, 42, 34)')

    const tableStyle = await styleOf(table(page).locator('.wabash-table'))
    expect(tableStyle.background).toBe(green)
    // The cross-hatch is a pre-rendered tile, repeated (scripts/generate-textures.mjs).
    expect(tableStyle.backgroundImage).toMatch(/table-hatch[^/]*\.webp/)
    expect(tableStyle.font).toContain('WC Inter')

    // The Development panel sits on the frame's darker cream, so it never reads as an Action.
    await chooseDecision(page, 'Capitalization')
    for (const panel of [
        actionArea(page),
        table(page).locator('[data-player]').first(),
        table(page).locator('[data-railroad]').first()
    ]) {
        expect((await styleOf(panel)).background).toBe(cream)
    }
    expect((await styleOf(tracks(page).locator('.development .tile').first())).background).toBe(
        await resolved(page, '--wc-board-frame')
    )

    for (const selector of [
        '.header .turn',
        '.action-area .title',
        '[data-railroad] .short',
        '[data-player] .name',
        '[data-player] .line',
        '.strip .tile .name'
    ]) {
        expect((await styleOf(table(page).locator(selector).first())).font, selector).toContain(
            'WC Inter'
        )
    }

    const fonts = await page.evaluate(async () => {
        await document.fonts.ready
        return {
            ui: document.fonts.check('600 16px "WC Inter"'),
            figures: document.fonts.check('700 9px "WC Roboto Condensed"'),
            loaded: [...document.fonts]
                .filter((face) => face.status === 'loaded')
                .map((face) => face.family.replace(/"/g, ''))
        }
    })
    expect(fonts.ui).toBe(true)
    expect(fonts.figures).toBe(true)
    expect(new Set(fonts.loaded.filter((family) => family.startsWith('WC ')))).toEqual(
        new Set(['WC Inter', 'WC Roboto Condensed'])
    )
})

test('the turn line is cream Inter in sentence case on the green table, with a gold Pick an Action tag and Undo an outlined button', async ({
    page
}) => {
    await openChicagoTurn(page)
    const cream = await resolved(page, '--wc-on-table')
    const green = await resolved(page, '--wc-table')
    const turn = table(page).locator('.header .turn')
    await expect(turn).toHaveText(/^Your turn\s*Pick an Action$/)
    const tag = turn.locator('.cue')
    const tagStyle = await styleOf(tag)
    expect(tagStyle.background).toBe(await resolved(page, '--wc-gold'))
    expect(tagStyle.colour).toBe(await resolved(page, '--wc-ink'))
    expect(contrastOf(tagStyle.colour, tagStyle.background)).toBeGreaterThan(4.5)

    await chooseDecision(page, 'Capitalization')
    await expect(tag).toHaveCount(0)
    const undo = table(page).getByRole('button', { name: 'Undo', exact: true })
    for (const part of [turn, undo]) {
        const style = await part.evaluate((element) => {
            const computed = getComputedStyle(element)
            return {
                colour: computed.color,
                font: computed.fontFamily,
                transform: computed.textTransform
            }
        })
        expect(style.colour).toBe(cream)
        expect(style.font).toContain('WC Inter')
        expect(style.transform).toBe('none')
        expect(contrastOf(style.colour, green)).toBeGreaterThan(4.5)
    }
    const outline = await undo.evaluate((element) => {
        const computed = getComputedStyle(element)
        return {
            width: computed.borderTopWidth,
            style: computed.borderTopStyle,
            fill: computed.backgroundColor,
            radius: computed.borderTopLeftRadius
        }
    })
    expect(outline).toEqual({
        width: '1px',
        style: 'solid',
        fill: 'rgba(0, 0, 0, 0)',
        radius: '6px'
    })
})

test('the action box, tickets, railroad cards and tracks panels are flat cream with 6 px corners and no frame, rule or shadow round them', async ({
    page
}) => {
    await openChicagoTurn(page)
    // A seat not acting and a card not framed: the acting ticket and a card the player may pick
    // take a ring (the layout spec holds those). The action box once there is a prompt.
    const boxes = [
        table(page).locator('[data-player]:not(.acting)').first(),
        table(page).locator('[data-railroad]').first(),
        tracks(page).getByRole('group', { name: 'Actions', exact: true }),
        tracks(page).getByRole('group', { name: 'Development', exact: true }),
        actionArea(page)
    ]
    for (const [index, box] of boxes.entries()) {
        if (index === boxes.length - 1) await chooseDecision(page, 'Development')
        const look = await box.evaluate((element) => {
            const style = getComputedStyle(element)
            return {
                radius: style.borderTopLeftRadius,
                border: style.borderTopWidth,
                outline: style.outlineStyle,
                // A ticket draws its seat's edge as an inset shadow; nothing casts one outside.
                outer: style.boxShadow
                    .split(/,(?![^(]*\))/)
                    .filter((shadow) => shadow.trim() !== 'none' && !shadow.includes('inset')),
                filter: style.filter
            }
        })
        expect(look).toEqual({
            radius: '6px',
            border: '0px',
            outline: 'none',
            outer: [],
            filter: 'none'
        })
    }

    // Each ticket keeps its seat's colour on a 7 px left edge, drawn inside the card.
    const tickets = table(page).locator('[data-player]')
    for (const index of [0, 1]) {
        const ticket = tickets.nth(index)
        const edge = await ticket.evaluate((element) => {
            const seat = getComputedStyle(element).getPropertyValue('--seat').trim()
            const probe = document.createElement('span')
            probe.style.color = seat
            element.append(probe)
            const value = getComputedStyle(probe).color
            probe.remove()
            return value
        })
        expect((await styleOf(ticket)).shadow).toContain(`${edge} 7px 0px 0px 0px inset`)
    }
})

test('the map’s frame is a plain clipped area with 6 px rounded corners, 8 px in from the game column’s sides: no border, outline or ring', async ({
    page
}) => {
    for (const viewport of [
        { width: 1280, height: 900 },
        { width: 390, height: 844 }
    ]) {
        await page.setViewportSize(viewport)
        await openChicagoTurn(page)
        const frame = table(page).locator('.board-frame')
        await expect(frame).toHaveCount(1)
        // The frame and everything round it up to the play area: no box draws a line round the map.
        const boxes = await frame.evaluate((element) => {
            const found = []
            for (
                let node: Element | null = element;
                node && !node.classList.contains('play');
                node = node.parentElement
            ) {
                const style = getComputedStyle(node)
                found.push({
                    name: node.className,
                    radii: [
                        style.borderTopLeftRadius,
                        style.borderTopRightRadius,
                        style.borderBottomRightRadius,
                        style.borderBottomLeftRadius
                    ],
                    borders: [
                        style.borderTopWidth,
                        style.borderRightWidth,
                        style.borderBottomWidth,
                        style.borderLeftWidth
                    ],
                    outline: style.outlineStyle,
                    shadow: style.boxShadow,
                    overflow: style.overflow
                })
            }
            return found
        })
        expect(boxes, `${viewport.width} px`).toHaveLength(1)
        expect(boxes[0]).toMatchObject({
            radii: ['6px', '6px', '6px', '6px'],
            borders: ['0px', '0px', '0px', '0px'],
            outline: 'none',
            shadow: 'none',
            overflow: 'hidden'
        })
        const gaps = await frame.evaluate((element) => {
            const play = element.closest('.play')
            if (!(play instanceof HTMLElement)) return undefined
            const box = element.getBoundingClientRect()
            const area = play.getBoundingClientRect()
            return {
                left: Math.round(box.left - area.left - play.clientLeft),
                right: Math.round(area.left + play.clientLeft + play.clientWidth - box.right)
            }
        })
        const inset = viewport.width < 640 ? 6 : 8
        expect(gaps, `${viewport.width} px`).toEqual({ left: inset, right: inset })
    }
})

test('the playing area is ruled round its outer hexes: one dark outline under every hex, along each edge no other hex shares', async ({
    page
}) => {
    await openChicagoTurn(page)
    const drawn = await map(page)
        .locator('.map-layer')
        .evaluate((layer) => {
            const outline = layer.querySelector('path.map-outline')
            const firstHex = layer.querySelector('polygon[data-hex]')
            if (!(outline instanceof SVGPathElement) || !firstHex) return undefined
            const key = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)}`
            const edge = (a: string, b: string) => [a, b].sort().join('|')
            // Every hex's edges, counted: an outer edge belongs to one hex only.
            const counts = new Map<string, number>()
            for (const hex of layer.querySelectorAll('polygon[data-hex]')) {
                if (!(hex instanceof SVGPolygonElement)) continue
                const corners = [...hex.points].map((point) => key(point.x, point.y))
                corners.forEach((corner, index) => {
                    const next = corners[(index + 1) % corners.length] ?? corner
                    const name = edge(corner, next)
                    counts.set(name, (counts.get(name) ?? 0) + 1)
                })
            }
            const outer = [...counts].flatMap(([name, count]) => (count === 1 ? [name] : []))
            const numbers = (outline.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g) ?? []
            const ruled: string[] = []
            for (let index = 0; index + 3 < numbers.length; index += 4) {
                const [x1, y1, x2, y2] = numbers.slice(index, index + 4).map(Number)
                ruled.push(edge(key(x1, y1), key(x2, y2)))
            }
            const style = getComputedStyle(outline)
            return {
                under: outline.compareDocumentPosition(firstHex) & Node.DOCUMENT_POSITION_FOLLOWING,
                outer: outer.toSorted(),
                ruled: ruled.toSorted(),
                stroke: style.stroke,
                width: style.strokeWidth,
                fill: style.fill
            }
        })
    if (!drawn) throw Error('No outline round the map')
    expect(drawn.under).toBeTruthy()
    expect(drawn.outer.length).toBeGreaterThan(40)
    expect(drawn.ruled).toEqual(drawn.outer)
    // Twice the width that shows: every hex covers the inner half.
    expect(drawn).toMatchObject({
        stroke: await resolved(page, '--wc-map-outline'),
        width: '3.6px',
        fill: 'none'
    })
    expect(drawn.stroke).toBe('rgb(74, 85, 80)')
})

test('the table draws no image but its pre-rendered cross-hatch tile, no CSS filter and no group or board-sized opacity', async ({
    page
}) => {
    for (const open of [
        () => openScenario(page, 'Chicago and the wabash auction'),
        () => openChicagoTurn(page)
    ]) {
        await open()
        const found = await table(page).evaluate((root) =>
            [root, ...root.querySelectorAll('*')].flatMap((element) => {
                const style = getComputedStyle(element)
                const name = `${element.tagName}.${element.getAttribute('class') ?? ''}`
                const box = element.getBoundingClientRect()
                const problems: string[] = []
                if (style.filter !== 'none') problems.push(`filter on ${name}`)
                const tile =
                    element.classList.contains('wabash-table') &&
                    /table-hatch[^/]*\.webp/.test(style.backgroundImage)
                if (style.backgroundImage.includes('url(') && !tile) {
                    problems.push(`image on ${name}`)
                }
                if (['IMG', 'image', 'PICTURE', 'CANVAS'].includes(element.tagName)) {
                    problems.push(name)
                }
                const faded = Number(style.opacity) < 1
                const group = element.tagName === 'g' || element.tagName === 'svg'
                if (faded && (group || box.width * box.height > 200 * 200)) {
                    problems.push(`opacity on ${name}`)
                }
                return problems
            })
        )
        expect(found).toEqual([])
    }
})

test('band, button, tile and card text reads at AA on its fill: the five railroads, the Actions, the prompts, the tickets and the cards', async ({
    page
}) => {
    await openChicagoTurn(page)
    // The five railroad cards: each band in its railroad's colour, then the card's rows.
    const cards = table(page).locator('[data-railroad]')
    await expect(cards).toHaveCount(5)
    await expectReadable(cards)
    // The C&O band's text is dark on its yellow.
    const co = await styleOf(table(page).locator('[data-railroad="CO"] .band'))
    expect(contrastOf(co.colour, 'rgb(0, 0, 0)')).toBeLessThan(
        contrastOf(co.colour, 'rgb(255, 255, 255)')
    )
    // The Actions' keys while picking; the tickets.
    await expectReadable(tracks(page).getByRole('group', { name: 'Actions', exact: true }))
    await expectReadable(table(page).locator('[data-player]'))

    // Shares to offer: buttons in each railroad's colour, and the chosen Decision's dark tile.
    await chooseDecision(page, 'Capitalization')
    await expect(actionArea(page).locator('button.offer').first()).toBeVisible()
    await expectReadable(actionArea(page))
    await expectReadable(tracks(page).getByRole('group', { name: 'Actions', exact: true }))
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))

    // Railroads to build, then the building railroad's band.
    await chooseDecision(page, 'Expansion')
    await expectReadable(actionArea(page))
    await press(page, actionArea(page).locator('button.railroad').first())
    await expectReadable(actionArea(page))

    // The History list, on the sidebar's green, reads on its own cream entries; the General
    // Dividends entries, on the darker pill, are held apart below.
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expectReadable(table(page).locator('.history .entry:not(.dividends)'))
})

// A General Dividends entry keeps the panel's cream, so its muted lines read at AA.
test('a General Dividends entry in the History reads at AA on its fill', async ({ page }) => {
    await openScenario(page, 'General dividends')
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expect(table(page).locator('.history .entry.dividends').first()).toBeVisible()
    await expectReadable(table(page).locator('.history .entry.dividends'))
})

test('the payout, auction bands, the bid field, Bid and Pass read at AA on their fills', async ({
    page
}) => {
    for (const name of ['Opening auction', 'Chicago and the wabash auction']) {
        await openScenario(page, name)
        if (await session(page, (s) => s.pendingDividends !== undefined)) {
            await expectReadable(actionArea(page))
            await continuePayout(page)
        }
        await expect(actionArea(page).locator('.auction')).toBeVisible()
        await expectReadable(actionArea(page))
    }
})

test('in the Chat tab a message, its time and the composer read at AA on the cream panel', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    await expectChatReadable(page)
})

// The certificate drawn in the auction box, as the page reads it.
async function drawnCertificate(page: Page) {
    const certificate = actionArea(page).locator('svg.certificate')
    return certificate.evaluate((svg) => {
        const ids = [...svg.querySelectorAll('[id]')].map((node) => node.id)
        const references = [...svg.querySelectorAll('*')].flatMap((node) =>
            ['fill', 'clip-path', 'href'].flatMap((attribute) => {
                const value = node.getAttribute(attribute) ?? ''
                const id = /#([^)]+)\)?$/.exec(value)?.[1]
                return id ? [id] : []
            })
        )
        const lathe = svg.querySelector('pattern rect')
        const holder = svg.closest('[aria-hidden="true"]')
        const box = svg.parentElement?.getBoundingClientRect()
        return {
            texts: [...svg.querySelectorAll('text')].map((text) =>
                (text.textContent ?? '').replace(/\s+/g, ' ').trim()
            ),
            ids,
            unresolved: references.filter((id) => !document.getElementById(id)),
            duplicated: ids.filter((id) => document.querySelectorAll(`[id="${id}"]`).length > 1),
            lathe: lathe ? getComputedStyle(lathe).fill : '',
            hidden: holder !== null,
            width: svg.parentElement instanceof HTMLElement ? svg.parentElement.offsetWidth : 0,
            height: svg.parentElement instanceof HTMLElement ? svg.parentElement.offsetHeight : 0,
            transform: svg.parentElement ? getComputedStyle(svg.parentElement).transform : '',
            left: box?.left ?? 0,
            filtered: [svg, ...svg.querySelectorAll('*')].some(
                (node) => getComputedStyle(node).filter !== 'none' || node.hasAttribute('opacity')
            )
        }
    })
}

const FOUNDED: Record<string, { name: string; kind: string; year: number }> = {
    PA: { name: 'PENNSYLVANIA', kind: 'Rail Road Company', year: 1846 },
    BO: { name: 'BALTIMORE & OHIO', kind: 'Rail Road Company', year: 1827 },
    NYC: { name: 'NEW YORK CENTRAL', kind: 'Rail Road Company', year: 1853 },
    CO: { name: 'CHESAPEAKE & OHIO', kind: 'Railway Company', year: 1868 },
    Wabash: { name: 'WABASH', kind: 'Railway Company', year: 1877 }
}

async function expectCertificateFor(page: Page, railroadId: string) {
    await expect(certificates(page)).toHaveCount(1)
    const drawn = await drawnCertificate(page)
    const founded = FOUNDED[railroadId]
    // The name twice (its shading and its face), then each line once.
    expect(drawn.texts.filter((text) => text === founded.name)).toHaveLength(2)
    expect(drawn.texts).toEqual(
        expect.arrayContaining([
            founded.kind,
            `INCORPORATED ${founded.year}`,
            'No.',
            'ONE',
            'SHARE',
            'Capital Stock'
        ])
    )
    expect(drawn.lathe).toBe(await resolved(page, `--wc-railroad-${railroadId.toLowerCase()}`))
    expect(drawn.hidden).toBe(true)
    expect(drawn.ids.length).toBeGreaterThanOrEqual(3)
    expect(drawn.unresolved).toEqual([])
    expect(drawn.duplicated).toEqual([])
    expect(drawn.filtered).toBe(false)
    expect([drawn.width, drawn.height]).toEqual([100, 67])
    // Tilted two degrees to the left.
    const [a, b] = (drawn.transform.match(/-?[\d.e-]+/g) ?? []).map(Number)
    expect((Math.atan2(b, a) * 180) / Math.PI).toBeCloseTo(-2, 1)
    // At the auction box's left, the band and the bids to its right.
    const area = await actionArea(page).boundingBox()
    const band = await actionArea(page).locator('.band').boundingBox()
    if (!area || !band) throw Error('No action box')
    expect(drawn.left - area.x).toBeLessThan(20)
    expect(band.x).toBeGreaterThan(drawn.left + 95)
}

test('the initial auction draws the share certificate of the railroad on the block, in its colour, at the auction box’s left', async ({
    page
}) => {
    await openScenario(page, 'Opening auction')
    const railroadId = await session(page, (s) => s.auction?.railroadId ?? '')
    expect(railroadId).toBe('PA')
    await expectCertificateFor(page, railroadId)
})

test('a Capitalization auction of an NYC share draws the NYC certificate', async ({ page }) => {
    await openChicagoTurn(page)
    await chooseDecision(page, 'Capitalization')
    await press(page, actionArea(page).locator('button.offer', { hasText: 'NYC' }))
    expect(await session(page, (s) => [s.auction?.kind, s.auction?.railroadId])).toEqual([
        'Capitalization',
        'NYC'
    ])
    await expectCertificateFor(page, 'NYC')
})

test('the Wabash opening draws the Wabash certificate, and no certificate shows outside an auction', async ({
    page
}) => {
    await openScenario(page, 'Chicago and the wabash auction')
    // The Chicago Dividend's payout shows first, with no certificate; the auction after it.
    await expect(actionArea(page).locator('.dividends')).toBeVisible()
    await expect(certificates(page)).toHaveCount(0)
    await continuePayout(page)
    await expectCertificateFor(page, 'Wabash')
    for (let step = 0; step < 10; step++) {
        if (!(await session(page, (s) => s.gameState.machineState === 'ShareBidding'))) break
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect(header(page)).toContainText('Pick an Action')
    await expect(certificates(page)).toHaveCount(0)
    await chooseDecision(page, 'Expansion')
    await press(page, actionArea(page).locator('button.railroad').first())
    await expect(certificates(page)).toHaveCount(0)
})
