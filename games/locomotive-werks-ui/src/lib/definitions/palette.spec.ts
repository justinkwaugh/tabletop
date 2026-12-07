import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { ColorblindColorizer } from '@tabletop/frontend-components'
import { LocomotiveKind, LwColors } from '@tabletop/locomotive-werks'
import { KIND_COLORS, KindPalette } from '$lib/utils/locomotives.js'
import { seatPaint } from './palette.js'

/** The smallest CIE76 difference a seat may have from a kind it is drawn beside. */
const MinColourDifference = 30

function linear(channel: number): number {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function lab(hex: string): [number, number, number] {
    const [r, g, b] = [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16)))
    const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

function colourDifference(first: string, second: string): number {
    const [l1, a1, b1] = lab(first)
    const [l2, a2, b2] = lab(second)
    return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

describe('the seats under the site’s colour-blind palette', () => {
    const colorizer = new ColorblindColorizer()
    const pairs = LwColors.flatMap((color) =>
        Object.values(LocomotiveKind).map((kind) => ({
            color,
            kind,
            seat: seatPaint(colorizer.getUiColor(color), '#000000').fill,
            kindColour: KIND_COLORS[KindPalette.ColorBlind][kind]
        }))
    )

    it.each(pairs)(
        'the $color seat stays at least 30 CIE76 from the colour-blind $kind kind',
        ({ seat, kindColour }) => {
            expect(colourDifference(seat, kindColour)).toBeGreaterThanOrEqual(MinColourDifference)
        }
    )

    it('the site’s own Pink seat colour would be the colour-blind Special kind itself', () => {
        const special = KIND_COLORS[KindPalette.ColorBlind][LocomotiveKind.Special]
        expect(colourDifference(colorizer.getUiColor(Color.Pink), special)).toBeCloseTo(0)
        expect(colourDifference('#ffffff', '#000000')).toBeCloseTo(100)
    })
})
