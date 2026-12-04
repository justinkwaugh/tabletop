import { assertExists } from '@tabletop/common'
import { LABEL_GLYPHS } from './labelGlyphs.js'

// A coordinate label is drawn as its glyph's outline rather than as SVG text: WebKit laid every
// label's text out again whenever the board changed, about 35 ms of each move's landing on a phone.
export type LabelGlyph = { advance: number; d: string }

// Labels name one column or row, a single character.
export function labelGlyph(text: string): LabelGlyph {
    const glyph = LABEL_GLYPHS[text]
    assertExists(glyph, `No outline for the label ${text}`)
    return glyph
}

// Where a glyph of `size` units goes so that it stands centred on `x` with the middle of a capital
// at `y`, as text centred with `text-anchor: middle` and a `dy` of 0.35 em did.
export function labelTransform(glyph: LabelGlyph, x: number, y: number, size: number): string {
    const scale = size / 1000
    return `translate(${x - (glyph.advance * scale) / 2} ${y + size * 0.35}) scale(${scale})`
}
