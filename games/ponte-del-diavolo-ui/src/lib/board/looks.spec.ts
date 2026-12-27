import { describe, expect, it } from 'vitest'
import { BoardSize } from '@tabletop/ponte-del-diavolo'
import { boardView, type QuarterTurns } from './view.js'
import { BRIDGE_RUNS, DRAWN_FROM, bridgeAt } from './bridgeSprite.js'
import { tileGlowName } from './glow.js'
import { meniscusName } from './tileSprite.js'
import { LOOK_URLS } from './lookUrls.js'

const VIEWS = ([0, 1, 2, 3] as QuarterTurns[]).flatMap((turns) =>
    [false, true].map((flat) => boardView(BoardSize.Eight, flat, turns))
)

describe('looks', () => {
    it('has a picture and a box for every bridge in every view', () => {
        for (const view of VIEWS) {
            for (const run of BRIDGE_RUNS) {
                const far = { column: DRAWN_FROM.column + run.dx, row: DRAWN_FROM.row + run.dy }
                // Either end first.
                for (const [a, b] of [
                    [DRAWN_FROM, far],
                    [far, DRAWN_FROM]
                ]) {
                    const bridge = bridgeAt(view, a, b)
                    expect(LOOK_URLS[bridge.name]).toBeDefined()
                    expect(LOOK_URLS[bridge.glow]).toBeDefined()
                    expect(bridge.box.width).toBeGreaterThan(0)
                }
            }
        }
    })

    it('has a tile glow and meniscus for every view', () => {
        for (const view of VIEWS) {
            expect(LOOK_URLS[tileGlowName(view)]).toBeDefined()
            expect(LOOK_URLS[meniscusName(view)]).toBeDefined()
        }
    })

    it('saves no picture the board never shows', () => {
        const used = new Set<string>()
        for (const view of VIEWS) {
            used.add(tileGlowName(view))
            used.add(meniscusName(view))
            for (const run of BRIDGE_RUNS) {
                const far = { column: DRAWN_FROM.column + run.dx, row: DRAWN_FROM.row + run.dy }
                const bridge = bridgeAt(view, DRAWN_FROM, far)
                used.add(bridge.name)
                used.add(bridge.glow)
            }
        }
        const pieces = Object.keys(LOOK_URLS).filter((name) =>
            /^(bridge|glow|meniscus)-/.test(name)
        )
        expect(pieces.filter((name) => !used.has(name))).toEqual([])
    })
})
