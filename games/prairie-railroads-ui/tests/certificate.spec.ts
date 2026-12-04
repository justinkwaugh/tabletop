import { expect, test, type Page } from '@playwright/test'
import { actionArea, failOnPageErrors, newGame, openScenario, session, table } from './table.js'

// The share on the block, drawn: in an auction's row on a desktop width, in the railroad's colour,
// named in its own SVG text, and nowhere else (not outside an auction, not on a phone).

failOnPageErrors()

type Period = { lines: string[]; kind: string; year: number | undefined }

const PERIOD: Record<string, Period> = {
    CRIP: { lines: ['CHICAGO, ROCK ISLAND', '& PACIFIC'], kind: 'Railroad Company', year: 1866 },
    ATSF: { lines: ['ATCHISON, TOPEKA', '& SANTA FE'], kind: 'Railroad Company', year: 1863 },
    KP: { lines: ['KANSAS PACIFIC'], kind: 'Railway Company', year: 1869 },
    MKT: { lines: ['MISSOURI, KANSAS', '& TEXAS'], kind: 'Railway Company', year: 1870 },
    SLSF: { lines: ['ST. LOUIS &', 'SAN FRANCISCO'], kind: 'Railway Company', year: 1876 },
    MP: { lines: ['MISSOURI PACIFIC'], kind: 'Railway Company', year: undefined }
}

function phone() {
    return test.info().project.name === 'phone'
}

function certificates(page: Page) {
    return table(page).locator('svg.certificate')
}

// A colour token as the page paints it.
function resolved(page: Page, token: string) {
    return page.evaluate((name) => {
        const probe = document.createElement('i')
        probe.style.color = `var(${name})`
        document.querySelector('.prairie-table')?.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
    }, token)
}

// The certificate in the auction row, as the page reads it.
async function drawn(page: Page) {
    return certificates(page).evaluate((svg) => {
        const nodes = [svg, ...svg.querySelectorAll('*')]
        const ids = [...svg.querySelectorAll('[id]')].map((node) => node.id)
        const references = nodes.flatMap((node) =>
            ['fill', 'stroke', 'clip-path', 'href'].flatMap((attribute) => {
                const id = /#([^)]+)\)?$/.exec(node.getAttribute(attribute) ?? '')?.[1]
                return id ? [id] : []
            })
        )
        const holder = svg.parentElement
        const style = holder ? getComputedStyle(holder) : undefined
        const lathe = svg.querySelector('pattern rect')
        const families = [...svg.querySelectorAll('text')].map(
            (text) => getComputedStyle(text).fontFamily
        )
        return {
            texts: [...svg.querySelectorAll('text')].map((text) =>
                (text.textContent ?? '').replace(/\s+/g, ' ').trim()
            ),
            ids,
            unresolved: references.filter((id) => !document.getElementById(id)),
            duplicated: ids.filter((id) => document.querySelectorAll(`[id="${id}"]`).length > 1),
            lathe: lathe ? getComputedStyle(lathe).fill : '',
            hidden: holder?.getAttribute('aria-hidden') === 'true',
            width: holder instanceof HTMLElement ? holder.offsetWidth : 0,
            height: holder instanceof HTMLElement ? holder.offsetHeight : 0,
            transform: style?.transform ?? '',
            shadow: style?.boxShadow ?? '',
            filtered: nodes.some(
                (node) => getComputedStyle(node).filter !== 'none' || node.hasAttribute('opacity')
            ),
            images: svg.querySelectorAll('image').length,
            families: [...new Set(families)]
        }
    })
}

async function expectCertificateFor(page: Page, shortName: string) {
    const period = PERIOD[shortName]
    if (!period) throw Error(`No certificate expected for ${shortName}`)
    await expect(certificates(page)).toHaveCount(1)
    const found = await drawn(page)
    // The name's lines twice each (the shading and the face), then each line once.
    for (const line of period.lines) {
        expect(found.texts.filter((text) => text === line)).toHaveLength(2)
    }
    expect(found.texts).toEqual(
        expect.arrayContaining([
            period.kind,
            period.year === undefined ? 'INCORPORATED' : `INCORPORATED ${period.year}`,
            'No.',
            'ONE',
            'SHARE',
            'Capital Stock'
        ])
    )
    expect(found.texts.some((text) => /^INCORPORATED \d/.test(text))).toBe(
        period.year !== undefined
    )
    expect(found.lathe).toBe(await resolved(page, `--pr-railroad-${shortName.toLowerCase()}`))
    expect(found.hidden).toBe(true)
    expect(found.ids.length).toBeGreaterThanOrEqual(4)
    expect(found.unresolved).toEqual([])
    expect(found.duplicated).toEqual([])
    expect(found.filtered).toBe(false)
    expect(found.images).toBe(0)
    // The title's own faces, not Playfair.
    expect(found.families.join()).toContain('Prairie')
    expect(found.families.join()).not.toMatch(/Playfair/)
    expect([found.width, found.height]).toEqual([100, 67])
    // Tilted two degrees to the left, with a shadow of its own.
    const [a, b] = (found.transform.match(/-?[\d.e-]+/g) ?? []).map(Number)
    expect((Math.atan2(b, a) * 180) / Math.PI).toBeCloseTo(-2, 1)
    expect(found.shadow).not.toBe('none')
    // First in the row, ahead of the stepper and the tokens.
    const first = await actionArea(page).evaluate((area) => {
        const row = area.querySelector('.auction .row')
        return row?.firstElementChild?.querySelector('svg.certificate') !== null
    })
    expect(first).toBe(true)
}

// Hotseat play through the initial offerings: the opener bids the smallest bid, the others pass,
// and each new shareholder lays the first free segment on offer.
async function advance(page: Page) {
    await page.evaluate(async () => {
        const gameSession = window.prairieSession
        const view = gameSession.auctionView
        if (gameSession.bidding && view) {
            if (view.openerId === view.currentBidderId) {
                await gameSession.placeBid(view.smallestBid)
            } else {
                await gameSession.passBid()
            }
        } else if (gameSession.linkTargets.length > 0) {
            await gameSession.clickLink(gameSession.linkTargets[0])
        }
    })
    await page.waitForTimeout(100)
}

test('in each of the six initial auctions one certificate is drawn for the railroad on the block, in its colour and named in its text', async ({
    page
}) => {
    await newGame(page, 3)
    const seen: string[] = []
    for (let step = 0; step < 80 && seen.length < 6; step++) {
        const railroad = await session(page, (s) => {
            const view = s.auctionView
            return view ? String(view.railroadId) : ''
        })
        if (railroad && !seen.includes(railroad)) {
            seen.push(railroad)
            if (phone()) {
                await expect(certificates(page)).toHaveCount(0)
            } else {
                await expectCertificateFor(page, railroad)
            }
        }
        await advance(page)
    }
    expect(seen).toEqual(['CRIP', 'ATSF', 'KP', 'MKT', 'SLSF', 'MP'])
})

test('a share offered by a seat is drawn as its own railroad’s certificate, and so is one of the seat’s own', async ({
    page
}) => {
    test.skip(phone(), 'No certificate on a phone')
    for (const scenario of ['Offer stock auction', 'Own share auction']) {
        await openScenario(page, scenario)
        const railroad = await session(page, (s) =>
            s.auctionView ? String(s.auctionView.railroadId) : ''
        )
        await expectCertificateFor(page, railroad)
    }
})

test('no certificate shows outside an auction', async ({ page }) => {
    for (const scenario of ['Choose a card', 'Build targets', 'Game end']) {
        await openScenario(page, scenario)
        await expect(certificates(page)).toHaveCount(0)
    }
})

test('on a phone the auction has no certificate: it is not drawn at all', async ({ page }) => {
    test.skip(!phone(), 'A desktop width draws it')
    await openScenario(page, 'Initial auction')
    await expect(actionArea(page).locator('.auction .seat').first()).toBeVisible()
    await expect(certificates(page)).toHaveCount(0)
})
