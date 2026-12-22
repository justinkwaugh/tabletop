import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    ActionType,
    MarbleColor,
    MarbleSource,
    type Capture,
    type PlaceMarble,
    type SetAutoJump
} from '@tabletop/zertz'
import { lastTurnOf } from './lastTurn.js'

let count = 0
const base = (playerId: string) => {
    count += 1
    return { id: `a${count}`, gameId: 'g', source: ActionSource.User, playerId }
}

const place: PlaceMarble = {
    ...base('a'),
    type: ActionType.PlaceMarble,
    color: MarbleColor.Grey,
    coords: { q: 0, r: 0 },
    remove: { q: 3, r: 0 },
    metadata: {
        source: MarbleSource.Pool,
        claimedOnPlacing: [],
        claimedOnRemoving: [{ coords: { q: 3, r: 1 }, marble: MarbleColor.White }]
    }
}

const jump = (playerId: string, q: number, continues: boolean): Capture => ({
    ...base(playerId),
    type: ActionType.Capture,
    from: { q, r: 0 },
    to: { q: q + 2, r: 0 },
    metadata: {
        jumper: MarbleColor.White,
        over: { q: q + 1, r: 0 },
        captured: MarbleColor.Black,
        continues
    }
})

const autoJump: SetAutoJump = {
    ...base('b'),
    type: ActionType.SetAutoJump,
    outOfTurn: true,
    supersedable: true,
    on: true
}

describe('lastTurnOf', () => {
    it('marks a placed marble, with the ring removed and any cut off with it and their marbles', () => {
        expect(lastTurnOf([place])).toEqual({
            path: [{ q: 0, r: 0 }],
            taken: [{ coords: { q: 3, r: 1 }, color: MarbleColor.White, seed: undefined }],
            ringsTaken: [
                { q: 3, r: 0 },
                { q: 3, r: 1 }
            ]
        })
    })

    it('follows a capture through each jump of the turn', () => {
        const actions: GameAction[] = [
            jump('a', -4, false),
            jump('b', 0, true),
            autoJump,
            jump('b', 2, false)
        ]
        expect(lastTurnOf(actions)).toEqual({
            path: [
                { q: 0, r: 0 },
                { q: 2, r: 0 },
                { q: 4, r: 0 }
            ],
            taken: [
                { coords: { q: 1, r: 0 }, color: MarbleColor.Black, seed: undefined },
                { coords: { q: 3, r: 0 }, color: MarbleColor.Black, seed: undefined }
            ],
            ringsTaken: []
        })
    })
})
