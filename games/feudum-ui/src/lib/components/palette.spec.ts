// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { assertExists, Color } from '@tabletop/common'
import { Goods, LocationKinds, RegionIds } from '@tabletop/feudum'
import { ColorblindColorizer } from '@tabletop/frontend-components'
import { describe, expect, it } from 'vitest'
import { FeudumGameColorizer } from '$lib/definitions/colorizer.js'
import { scoreShade } from '$lib/model/scoreShade.js'
import { contrast, luminance, seatPaint } from '$lib/model/seatPaint.js'
import { plannedPalette } from '$lib/testing/artPlanPalette.js'

const planned = plannedPalette(
    readFileSync(new URL('../../../docs/art-plan.md', import.meta.url), 'utf8')
)
const declared = new Map(planned.map(({ token, light }) => [token, light]))

const SeatColors = [Color.Red, Color.Blue, Color.Yellow, Color.Green, Color.Purple]
const Colorizers = [
    { name: 'default', colorizer: new FeudumGameColorizer() },
    { name: 'colour-blind', colorizer: new ColorblindColorizer() }
]

function rgb(hex: string): number[] {
    return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}

function distance(first: string, second: string): number {
    const other = rgb(second)
    return Math.hypot(...rgb(first).map((channel, index) => channel - other[index]))
}

const LeastSrgbDistance = 50

function tokenHex(property: string): string {
    const hex = declared.get(property.replace('--', ''))
    assertExists(hex, `${property} is declared`)
    return hex
}

const lightOf = (property: string) => luminance(tokenHex(property))

function mixed(css: string): string {
    const parts = /^color-mix\(in srgb, (#[0-9a-f]{6}) (\d+)%, var\((--[a-z-]+)\)\)$/i.exec(css)
    assertExists(parts, `${css} mixes a seat's fill with a token`)
    const [, fill, percent, token] = parts
    const share = Number(percent) / 100
    const other = rgb(tokenHex(token))
    return `#${rgb(fill)
        .map((channel, index) => Math.round(channel * share + other[index] * (1 - share)))
        .map((channel) => channel.toString(16).padStart(2, '0'))
        .join('')}`
}

const Components = fileURLToPath(new URL('.', import.meta.url))
const styles = readdirSync(Components, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.svelte'))
    .map((name) => ({
        name,
        style: readFileSync(`${Components}/${name}`, 'utf8').split('<style>')[1] ?? ''
    }))

describe('palette', () => {
    it('a token named from data has one for every value', () => {
        const named = [
            ...Goods.map((good) => `feudum-good-${good}`),
            ...LocationKinds.map((kind) => `feudum-disc-${kind}`),
            ...RegionIds.map((region) => `feudum-terrain-${region}`)
        ]
        expect(named.filter((token) => !declared.has(token))).toEqual([])
    })

    it('no component’s styles carry a raw hex colour: each reads a token', () => {
        expect(styles.length).toBeGreaterThan(0)
        const raw = styles.flatMap(({ name, style }) =>
            (style.match(/#[0-9a-f]{3,8}\b/gi) ?? []).map((hex) => `${name} ${hex}`)
        )
        expect(raw).toEqual([])
    })

    it('a flying good and a good on a chip stand on one plate', () => {
        const source = (name: string) => readFileSync(`${Components}/${name}`, 'utf8')
        expect(source('map/PickChip.svelte')).toMatch(
            /fill="var\(--feudum-good-plate\)"\s+data-chip-plate/
        )
        expect(source('pieces/CreamPlate.svelte')).toContain(
            'background: var(--feudum-good-plate);'
        )
    })

    describe.each(Colorizers)('seat colours under the $name colorizer', ({ colorizer }) => {
        const fills = SeatColors.map((color) => colorizer.getUiColor(color))

        it('any two seats stand apart', () => {
            const close = fills.flatMap((fill, index) =>
                fills
                    .slice(index + 1)
                    .filter((other) => distance(fill, other) < LeastSrgbDistance)
                    .map((other) => `${fill} ${other}`)
            )
            expect(close).toEqual([])
        })

        it('no seat reads as danger', () => {
            const danger = declared.get('feudum-danger')
            assertExists(danger, 'The danger token is declared')
            expect(fills.filter((fill) => distance(fill, danger) < LeastSrgbDistance)).toEqual([])
        })

        it('only yellow sits near accent: the lit ring stands over a halo, thicker than the edge', () => {
            const accent = declared.get('feudum-accent')
            assertExists(accent, 'The accent token is declared')
            const yellow = colorizer.getUiColor(Color.Yellow)
            const near = fills.filter((fill) => distance(fill, accent) < LeastSrgbDistance)
            expect(near).toEqual([yellow])
        })

        it('ink on a seat fill has at least 4.5:1, from the seat paint alone', () => {
            const value = (ink: string) => {
                const hex = declared.get(ink.replace('var(--', '').replace(')', ''))
                assertExists(hex, `${ink} is declared`)
                return luminance(hex)
            }
            const poor = SeatColors.filter((color) => {
                const paint = seatPaint(
                    { getPlayerUiColor: () => colorizer.getUiColor(color) },
                    'seat',
                    'A'
                )
                return contrast(luminance(paint.fill), value(paint.ink)) < 4.5
            })
            expect(poor).toEqual([])
        })

        it('Contract, Seat panel: a score reads on its disc at 7:1 or better, whatever the seat', () => {
            const white = lightOf('--feudum-score-ink')
            const read = fills.map((fill) => contrast(white, luminance(mixed(scoreShade(fill)))))
            expect(read.filter((ratio) => ratio < 7)).toEqual([])
        })

        it("Contract, Seat panel: a drawn back's lines read on its shade at 4.5:1 or better", () => {
            const line = lightOf('--feudum-parchment')
            const read = fills.map((fill) => contrast(line, luminance(mixed(scoreShade(fill)))))
            expect(read.filter((ratio) => ratio < 4.5)).toEqual([])
        })
    })

    it("Contract, Seat panel: the laurel's gold reads on its leaves' dark back at 4.5:1 or better", () => {
        const leaf = lightOf('--feudum-laurel')
        expect(contrast(leaf, lightOf('--feudum-laurel-back'))).toBeGreaterThanOrEqual(4.5)
    })

    it('a seat paint is the colourizer value, never a fixed one (S71)', () => {
        const paint = seatPaint({ getPlayerUiColor: (id) => `#00${id}` }, '00ff', 'A')
        expect(paint.fill).toBe('#0000ff')
    })
})
