import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    actionArea,
    failOnPageErrors,
    openChicagoTurn,
    openScenario,
    press,
    session,
    table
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

// The ratio WCAG reads between two `rgb()` colours (the contrast of text on its fill).
function contrastOf(text: string, fill: string): number {
    const luminance = (colour: string) => {
        const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
            const c = Number(part) / 255
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const [light, dark] = [luminance(text), luminance(fill)].sort((a, b) => b - a)
    return (light + 0.05) / (dark + 0.05)
}

// Each piece of text under the roots, with its colour and the fill it is drawn on: the nearest
// box, itself or an ancestor, with an opaque background.
function textOnFills(roots: Locator) {
    return roots.evaluateAll((all) =>
        all.flatMap((root) =>
            [root, ...root.querySelectorAll('*')].flatMap((element) => {
                const own = [...element.childNodes].some(
                    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
                )
                // A disabled control's text is exempt, as WCAG has it.
                if (!own || element.closest('svg, button:disabled')) return []
                let box: Element | null = element
                let fill = 'rgba(0, 0, 0, 0)'
                while (box) {
                    const background = getComputedStyle(box).backgroundColor
                    if (!/rgba\(.*,\s*0\)$/.test(background)) {
                        fill = background
                        break
                    }
                    box = box.parentElement
                }
                return [
                    {
                        text: element.textContent?.trim() ?? '',
                        colour: getComputedStyle(element).color,
                        fill
                    }
                ]
            })
        )
    )
}

async function expectReadable(roots: Locator) {
    const found = await textOnFills(roots)
    expect(found.length).toBeGreaterThan(0)
    const poor = found
        .filter((entry) => contrastOf(entry.colour, entry.fill) < 4.5)
        .map((entry) => `${entry.text}: ${entry.colour} on ${entry.fill}`)
    expect(poor).toEqual([])
}

function certificates(page: Page) {
    return table(page).locator('svg.certificate')
}

test('the table is bank-note green with a cross-hatch, the panels cream, band titles in Playfair Display and text in Old Standard, both loaded', async ({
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
    expect(tableStyle.backgroundImage).toContain('repeating-linear-gradient')
    expect(tableStyle.font).toContain('WC Old Standard')

    for (const panel of [
        actionArea(page),
        table(page).locator('[data-player]').first(),
        table(page).locator('[data-railroad]').first(),
        table(page).getByRole('region', { name: 'Decision track' })
    ]) {
        expect((await styleOf(panel)).background).toBe(cream)
    }

    const bandTitle = actionArea(page).locator('.band .title')
    await expect(bandTitle).toHaveText('Pick an Action')
    expect((await styleOf(bandTitle)).font).toContain('WC Playfair')
    expect((await styleOf(table(page).locator('[data-railroad] .short').first())).font).toContain(
        'WC Playfair'
    )
    expect((await styleOf(table(page).locator('[data-player] .name').first())).font).toContain(
        'WC Playfair'
    )
    expect((await styleOf(table(page).locator('.header .turn'))).font).toContain('WC Playfair')
    expect((await styleOf(table(page).locator('[data-player] .line').first())).font).toContain(
        'WC Old Standard'
    )

    const fonts = await page.evaluate(async () => {
        await document.fonts.ready
        return {
            display: document.fonts.check('700 16px "WC Playfair"'),
            text: document.fonts.check('16px "WC Old Standard"'),
            loaded: [...document.fonts]
                .filter((face) => face.status === 'loaded')
                .map((face) => `${face.family.replace(/"/g, '')} ${face.style}`)
        }
    })
    expect(fonts.display).toBe(true)
    expect(fonts.text).toBe(true)
    expect(fonts.loaded).toEqual(
        expect.arrayContaining(['WC Playfair normal', 'WC Old Standard normal'])
    )
})

test('the turn line is cream Playfair, letterspaced, on the green table', async ({ page }) => {
    await openChicagoTurn(page)
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Capitalization' }))
    const cream = await resolved(page, '--wc-on-table')
    for (const part of [
        table(page).locator('.header .turn'),
        table(page).getByRole('button', { name: 'Undo', exact: true })
    ]) {
        const style = await part.evaluate((element) => {
            const computed = getComputedStyle(element)
            return {
                colour: computed.color,
                font: computed.fontFamily,
                spacing: Number.parseFloat(computed.letterSpacing)
            }
        })
        expect(style.colour).toBe(cream)
        expect(style.font).toContain('WC Playfair')
        expect(style.spacing).toBeGreaterThan(1)
        expect(contrastOf(style.colour, await resolved(page, '--wc-table'))).toBeGreaterThan(4.5)
    }
})

test('the action box, tickets, railroad cards and map panels carry a certificate frame: a green rule, a double rule inside and a gold hairline', async ({
    page
}) => {
    await openChicagoTurn(page)
    const rule = await resolved(page, '--wc-rule')
    const gold = await resolved(page, '--wc-gold')
    for (const panel of [
        actionArea(page),
        table(page).locator('[data-player]').first(),
        table(page).locator('[data-railroad]').first(),
        table(page).getByRole('region', { name: 'Decision track' }),
        table(page).getByRole('region', { name: 'Industrial city tracks' })
    ]) {
        const style = await styleOf(panel)
        expect(style.border).toBe(rule)
        expect(style.radius).toBe('2px')
        // From the outside in: the gold hairline, a thin green rule, then the double rule (a rule
        // and the border, cream between them), each a pixel apart.
        const cream = await resolved(page, '--wc-panel')
        expect(style.shadow).toBe(
            [
                `${cream} 0px 0px 0px 1px`,
                `${rule} 0px 0px 0px 2px`,
                `${cream} 0px 0px 0px 3px`,
                `${rule} 0px 0px 0px 4px`,
                `${gold} 0px 0px 0px 5px`
            ].join(', ')
        )
    }

    // Each ticket keeps its seat's colour on its left edge.
    const tickets = table(page).locator('[data-player]')
    for (const index of [0, 1]) {
        const ticket = tickets.nth(index)
        const seat = await ticket.evaluate((element) =>
            getComputedStyle(element).getPropertyValue('--seat').trim()
        )
        const edge = await ticket.evaluate((element, colour) => {
            const probe = document.createElement('span')
            probe.style.color = colour
            element.append(probe)
            const value = getComputedStyle(probe).color
            probe.remove()
            return value
        }, seat)
        expect((await styleOf(ticket)).borderLeft).toBe(edge)
    }

    // Bands keep square corners; buttons take 2 px corners and green edges.
    expect((await styleOf(actionArea(page).locator('.band'))).radius).toBe('0px')
    for (const button of await actionArea(page).locator('button.decision').all()) {
        const style = await styleOf(button)
        expect(style.radius).toBe('2px')
        if (await button.isEnabled()) expect(style.border).toBe(rule)
    }
})

test('an engraved wave border of pale gold on green, about 12 px, with a gold hairline, rings the map’s frame', async ({
    page
}) => {
    await openChicagoTurn(page)
    const ring = table(page).locator('.map-frame')
    const frame = await table(page).locator('.board-frame').boundingBox()
    const outer = await ring.boundingBox()
    if (!frame || !outer) throw Error('No frame or ring box')
    for (const side of [
        frame.x - outer.x,
        frame.y - outer.y,
        outer.x + outer.width - (frame.x + frame.width),
        outer.y + outer.height - (frame.y + frame.height)
    ]) {
        expect(side).toBeGreaterThanOrEqual(10)
        expect(side).toBeLessThanOrEqual(14)
    }
    const wave = await resolved(page, '--wc-wave')
    const green = await resolved(page, '--wc-table')
    const drawn = await ring.locator('svg.wave').evaluateAll((all) =>
        all.map((svg) => ({
            hidden: svg.getAttribute('aria-hidden'),
            strokes: [...svg.querySelectorAll('pattern path')].map(
                (path) => getComputedStyle(path).stroke
            ),
            grounds: [...svg.querySelectorAll('pattern rect')].map(
                (rect) => getComputedStyle(rect).fill
            )
        }))
    )
    expect(drawn).toHaveLength(4)
    for (const edge of drawn) {
        expect(edge.hidden).toBe('true')
        expect(edge.strokes.length).toBeGreaterThanOrEqual(2)
        expect(new Set(edge.strokes)).toEqual(new Set([wave]))
        expect(edge.grounds).toEqual([green])
    }
    expect((await styleOf(ring)).shadow).toContain(
        `${await resolved(page, '--wc-gold')} 0px 0px 0px 1px`
    )
})

test('the table draws no image, no CSS filter and no group or board-sized opacity', async ({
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
                if (style.backgroundImage.includes('url(')) problems.push(`image on ${name}`)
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

test('band, button and card text reads at AA on its fill: the five railroads, the dark band, the tickets and the cards', async ({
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
    // The dark band and the Decision buttons; the tickets.
    await expectReadable(actionArea(page))
    await expectReadable(table(page).locator('[data-player]'))
    await expectReadable(table(page).getByRole('region', { name: 'Decision track' }))

    // Shares to offer: buttons in each railroad's colour.
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Capitalization' }))
    await expect(actionArea(page).locator('button.offer').first()).toBeVisible()
    await expectReadable(actionArea(page))
    await press(page, table(page).getByRole('button', { name: 'Undo', exact: true }))

    // Railroads to build, then the building railroad's band.
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Expansion' }))
    await expectReadable(actionArea(page))
    await press(page, actionArea(page).locator('button.railroad').first())
    await expectReadable(actionArea(page))

    // The History list, on the sidebar's green, reads on its own cream entries.
    await table(page).getByRole('tab', { name: 'History' }).click()
    await expectReadable(table(page).locator('.history'))
})

test('auction bands, the stepper, Bid and Pass read at AA on their fills', async ({ page }) => {
    for (const name of ['Opening auction', 'Chicago and the wabash auction']) {
        await openScenario(page, name)
        await expectReadable(actionArea(page))
    }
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
    expect(area.height).toBeLessThanOrEqual(110)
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
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Capitalization' }))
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
    await expectCertificateFor(page, 'Wabash')
    for (let step = 0; step < 10; step++) {
        if (!(await session(page, (s) => s.gameState.machineState === 'ShareBidding'))) break
        await press(page, actionArea(page).getByRole('button', { name: 'Pass', exact: true }))
    }
    await expect(actionArea(page)).toContainText('Pick an Action')
    await expect(certificates(page)).toHaveCount(0)
    await press(page, actionArea(page).locator('button.decision', { hasText: 'Expansion' }))
    await press(page, actionArea(page).locator('button.railroad').first())
    await expect(certificates(page)).toHaveCount(0)
})
