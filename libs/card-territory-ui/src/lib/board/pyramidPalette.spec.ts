import { afterEach, describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { ColorblindColorizer } from '@tabletop/frontend-components'
import { pyramidPlayerColorPalette } from '../definitions/playerColors.js'
import { asPyramidColor } from './placement.js'
import { pyramidPalette } from './pyramidPalette.svelte.js'

const COLORS = [Color.Red, Color.Yellow, Color.Green, Color.Blue, Color.Purple, Color.Black]

describe("the pyramids' plastic", () => {
    afterEach(() => (pyramidPalette.shown = undefined))

    it("is each colour's own, by default and as the table shows it", () => {
        expect(COLORS.map(asPyramidColor)).toEqual(COLORS)
        pyramidPalette.shown = {
            getBgColorValue: (color) => pyramidPlayerColorPalette[color]?.fill ?? ''
        }
        expect(COLORS.map(asPyramidColor)).toEqual(COLORS)
    })

    it('is another for each in the colorblind palette', () => {
        const colorblind = new ColorblindColorizer()
        pyramidPalette.shown = { getBgColorValue: (color) => colorblind.getUiColor(color) }
        const plastics = COLORS.map(asPyramidColor)
        expect(plastics).toEqual(['vermilion', 'lemon', 'teal', 'azure', 'rose', Color.Black])
    })

    it('comes in no other colour', () => {
        expect(() => asPyramidColor(Color.Pink)).toThrow()
    })
})
