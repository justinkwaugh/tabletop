import { expect, test, type Page } from '@playwright/test'
import { figureWidth } from '../src/lib/fonts/figureMetrics.js'
import { failOnPageErrors, map, openChicagoTurn, openScenario, table } from './table.js'

failOnPageErrors()

// Roboto Condensed's figures stand on the baseline and reach its cap height, 0.711 of the size.
const FIGURE_HEIGHT = 0.711

function figuresStack(page: Page): Promise<string> {
    return table(page).evaluate((root) =>
        getComputedStyle(root).getPropertyValue('--wc-font-figures').trim()
    )
}

// Every line of text the map layer draws: its words, face, weight, size and whether it is
// compressed to a set length.
function mapTexts(page: Page) {
    return map(page)
        .locator('.map-layer text')
        .evaluateAll((texts) =>
            texts.map((text) => {
                const style = getComputedStyle(text)
                return {
                    text: text.textContent ?? '',
                    family: style.fontFamily,
                    weight: style.fontWeight,
                    size: parseFloat(style.fontSize)
                }
            })
        )
}

test('the map’s figures and names are set in Roboto Condensed through --wc-font-figures, loaded, and the panels and place names in Inter', async ({
    page
}) => {
    await openChicagoTurn(page)
    const stack = await figuresStack(page)
    expect(stack).toBe("'WC Roboto Condensed', Arial, sans-serif")

    const texts = await mapTexts(page)
    const families = [...new Set(texts.map((text) => text.family.replace(/["']/g, '')))]
    expect(families).toEqual(['WC Roboto Condensed, Arial, sans-serif'])
    expect(new Set(texts.map((text) => text.weight))).toEqual(new Set(['700']))

    // The value figures at 9 (they were 8.2), and the names, Pittsburgh's among them.
    const figures = texts.filter((text) => /^\d+$/.test(text.text))
    expect(figures.length).toBeGreaterThan(20)
    expect(new Set(figures.map((text) => text.size))).toEqual(new Set([9]))
    expect(texts.find((text) => text.text === 'Pittsburgh')?.size).toBe(9)
    expect(texts.find((text) => text.text.endsWith('$2'))?.size).toBe(9)

    const fonts = await page.evaluate(async () => {
        await document.fonts.ready
        return {
            figures: document.fonts.check('700 9px "WC Roboto Condensed"'),
            loaded: [...document.fonts]
                .filter((face) => face.status === 'loaded')
                .map((face) => `${face.family.replace(/"/g, '')} ${face.weight}`)
        }
    })
    expect(fonts.figures).toBe(true)
    expect(fonts.loaded).toContain('WC Roboto Condensed 700')

    // The panels and the ground's place names are in the interface face, Inter.
    const faceOf = (selector: string) =>
        table(page)
            .locator(selector)
            .first()
            .evaluate((element) => getComputedStyle(element).fontFamily)
    expect(await faceOf('[data-player] .name')).toContain('WC Inter')
    expect(await faceOf('[data-player] .line')).toContain('WC Inter')
    expect(await faceOf('.ground text')).toContain('WC Inter')
})

test('every value-row figure fits inside its cube, every arrow between its cubes, and every timber’s payment inside its hex, clear of its blank cube', async ({
    page
}) => {
    await openChicagoTurn(page)
    const rows = await map(page)
        .locator('.map-layer')
        .evaluate((layer, figureHeight) => {
            const box = (element: SVGGraphicsElement) => {
                const { x, y, width, height } = element.getBBox()
                return { left: x, right: x + width, top: y, bottom: y + height }
            }
            // A cube with a value is followed by its figure; a blank one may be by a payment.
            const figures = [...layer.querySelectorAll<SVGRectElement>('rect[data-mark]')]
                .filter((rect) => /^\d+$/.test(rect.nextElementSibling?.textContent ?? ''))
                .map((rect) => {
                    const text = rect.nextElementSibling
                    if (!(text instanceof SVGTextElement)) throw Error('No figure')
                    const edge = parseFloat(getComputedStyle(rect).strokeWidth) / 2
                    const cube = box(rect)
                    const line = box(text)
                    const baseline = parseFloat(text.getAttribute('y') ?? '')
                    const size = parseFloat(getComputedStyle(text).fontSize)
                    return {
                        text: text.textContent,
                        fits:
                            line.left >= cube.left + edge &&
                            line.right <= cube.right - edge &&
                            baseline - figureHeight * size >= cube.top + edge &&
                            baseline <= cube.bottom - edge
                    }
                })
            const payments = [...layer.querySelectorAll<SVGTextElement>('text')]
                .filter((text) => text.textContent?.includes('$'))
                .map((text) => {
                    const blank = text.previousElementSibling
                    if (!(blank instanceof SVGRectElement)) throw Error('No blank cube')
                    const line = box(text)
                    const cube = box(blank)
                    const hexes = [
                        ...layer.querySelectorAll<SVGPolygonElement>('polygon[data-hex]')
                    ]
                    const hex = hexes
                        .map((polygon) => box(polygon))
                        .find(
                            (each) =>
                                each.left <= cube.left &&
                                cube.right <= each.right &&
                                each.top <= cube.top &&
                                cube.bottom <= each.bottom
                        )
                    return {
                        text: text.textContent,
                        clear: line.left >= cube.right,
                        inside: !!hex && line.left >= hex.left && line.right <= hex.right
                    }
                })
            // The arrow between a hex's two value cubes touches neither.
            const cubes = [...layer.querySelectorAll<SVGRectElement>('rect[data-mark]')].map(box)
            const arrows = [...layer.querySelectorAll<SVGTextElement>('text')]
                .filter((text) => text.textContent === '→')
                .map((text) => {
                    const line = box(text)
                    return cubes.some(
                        (cube) =>
                            line.left < cube.right &&
                            cube.left < line.right &&
                            line.top < cube.bottom &&
                            cube.top < line.bottom
                    )
                })
            return { figures, payments, arrows }
        }, FIGURE_HEIGHT)
    expect(rows.figures.length).toBeGreaterThan(20)
    expect(rows.figures.filter((figure) => !figure.fits)).toEqual([])
    expect(rows.payments.length).toBeGreaterThan(5)
    expect(rows.payments.filter((payment) => !payment.clear || !payment.inside)).toEqual([])
    expect(rows.arrows.length).toBeGreaterThan(5)
    expect(rows.arrows.filter((touches) => touches)).toEqual([])
})

test('every name on the map sits inside its hex, at its own width or squeezed to its room, never stretched, and the layout measures it as the face sets it', async ({
    page
}) => {
    // A scenario with plain cities still empty, so their slot names show.
    await openScenario(page, 'Opening auction')
    const names = await map(page)
        .locator('.map-layer')
        .evaluate(async (layer) => {
            const canvas = document.createElement('canvas').getContext('2d')
            if (!canvas) throw Error('No canvas')
            const hexes = [...layer.querySelectorAll<SVGPolygonElement>('polygon[data-hex]')]
            const texts = [...layer.querySelectorAll<SVGTextElement>('text')].filter((text) =>
                /[A-Za-z]/.test(text.textContent ?? '')
            )
            const fontOf = (text: SVGTextElement) => {
                const style = getComputedStyle(text)
                return `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
            }
            // The canvas measures with whatever face is loaded, so wait for each name's face first:
            // until then it would measure the fallback's wider letters.
            await Promise.all(
                [...new Set(texts.map(fontOf))].map((font) => document.fonts.load(font))
            )
            // Measured at 100 px and scaled to the name's size: at the map's 9 px, hinting on
            // some systems rounds every advance to a whole pixel, which is not how the board,
            // drawn at view scale, sets the name.
            const MEASURE_PX = 100
            return texts.map((text) => {
                const style = getComputedStyle(text)
                const size = parseFloat(style.fontSize)
                canvas.font = `${style.fontWeight} ${MEASURE_PX}px ${style.fontFamily}`
                const natural =
                    (canvas.measureText(text.textContent ?? '').width * size) / MEASURE_PX
                const set = text.getAttribute('textLength')
                const line = text.getBBox()
                const x = parseFloat(text.getAttribute('x') ?? '')
                const y = parseFloat(text.getAttribute('y') ?? '')
                const hex = hexes
                    .map((polygon) => polygon.getBBox())
                    .find(
                        (each) =>
                            each.x <= x &&
                            x <= each.x + each.width &&
                            each.y <= y &&
                            y <= each.y + each.height
                    )
                return {
                    text: text.textContent ?? '',
                    size: parseFloat(style.fontSize),
                    natural,
                    set: set === null ? undefined : parseFloat(set),
                    inside: !!hex && line.x >= hex.x && line.x + line.width <= hex.x + hex.width
                }
            })
        })
    expect(names.length).toBeGreaterThan(20)
    expect(names.map((name) => name.text)).toEqual(
        expect.arrayContaining(['Pittsburgh', 'Philadelphia', 'Cleveland', 'Chicago', 'B&O'])
    )
    for (const name of names) {
        // The layout's width, from the face's advances, is within 1% of the face as drawn, or
        // over it by the face's kerning, most in the short ones ("PA" is 8% narrower kerned).
        const estimate = figureWidth(name.text, name.size)
        expect(estimate, name.text).toBeGreaterThan(name.natural * 0.99)
        expect(estimate, name.text).toBeLessThan(name.natural * 1.1)
        expect(name.inside, `${name.text} inside its hex`).toBe(true)
        if (name.set === undefined) expect(name.natural, `${name.text}`).toBeLessThanOrEqual(40)
        else expect(name.natural, `${name.text} squeezed, not stretched`).toBeGreaterThan(name.set)
    }
})
