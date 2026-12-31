import { describe, expect, it } from 'vitest'
import { cardLayout, TILTED_VIEW } from '@tabletop/card-territory-ui'
import { HydratedZarkCityGameState, ZarkCityGameStateValidator } from '@tabletop/zark-city'
import { nearWinFrames } from './nearWin.js'
import scenario from '../../../scenarios/near-a-win.json' with { type: 'json' }

// Alice, the first colour, on `held` of the Five, Six and Seven of Hearts, in a row.
const RUN = [30, 31, 32].map((cardId, x) => ({ x, y: 0, cardId }))
function framesFor(viewer: number | undefined, held: readonly number[], territories = RUN) {
    const state: unknown = {
        ...scenario.state,
        board: {
            territories,
            pyramids: held.map((x) => ({ id: x, x, y: 0 }))
        }
    }
    if (!ZarkCityGameStateValidator.Check(state)) throw Error('The position is a game state')
    const hydrated = new HydratedZarkCityGameState(state)
    return nearWinFrames(hydrated, viewer, cardLayout(true), TILTED_VIEW)
}

describe('a power block an opponent is a card short of', () => {
    it('is framed for the others, not for the one who holds it', () => {
        expect(framesFor(1, [0, 1]).length).toBeGreaterThan(5)
        expect(framesFor(undefined, [0, 1])).toEqual(framesFor(1, [0, 1]))
        expect(framesFor(0, [0, 1])).toEqual([])
    })

    it('is left alone while they hold but one of its cards', () => {
        expect(framesFor(1, [0])).toEqual([])
    })

    it('is joined to another it touches, no bulb or stud drawn twice', () => {
        // Four sevens, three in a row and one under the middle: a line and two bends.
        const sevens = [32, 45, 6].map((cardId, x) => ({ x, y: 0, cardId }))
        const frames = framesFor(1, [0, 1], [...sevens, { x: 1, y: -1, cardId: 19 }])
        for (const { d, ink } of frames.filter(({ ink }) => ink.fill)) {
            const dots = d.split('M').slice(1)
            expect(new Set(dots).size, JSON.stringify(ink)).toBe(dots.length)
        }
    })
})
