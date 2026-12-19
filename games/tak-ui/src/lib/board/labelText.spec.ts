import { describe, expect, it } from 'vitest'
import { BOARD_SIZES } from '@tabletop/tak'
import { viewFor } from './geometry.js'
import { labelGlyph } from './labelText.js'

describe('coordinate label outlines', () => {
    const views = [false, true].flatMap((flat) =>
        [false, true].flatMap((diagonal) =>
            [0, 1, 2, 3].flatMap((turns) =>
                [false, true].map((points) => ({ flat, diagonal, turns, points }))
            )
        )
    )

    it('cover every label on every board, in every view', () => {
        for (const size of BOARD_SIZES) {
            for (const { flat, diagonal, turns, points } of views) {
                for (const label of viewFor(size, flat, turns, diagonal, true, points).labels) {
                    expect(labelGlyph(label.text).d.length).toBeGreaterThan(0)
                }
            }
        }
    })
})
