import { describe, expect, it } from 'vitest'
import { turnLabel, type TurnView } from './turnLabel.js'

const live: TurnView = {
    viewingHistory: false,
    ended: false,
    myTurn: false,
    actingPlayerId: 'rhys'
}

describe('the turn header', () => {
    it('reads the viewer’s own turn only when it is theirs', () => {
        expect(turnLabel({ ...live, myTurn: true, actingPlayerId: 'dana' })).toEqual({
            kind: 'yours'
        })
        expect(turnLabel(live)).toEqual({ kind: 'seat', playerId: 'rhys' })
    })

    it('never reads “Your turn” for a viewer who is not acting, with no player acting', () => {
        expect(turnLabel({ ...live, actingPlayerId: undefined })).toEqual({ kind: 'none' })
    })

    it('reads History in History View and the end once the game is over', () => {
        expect(turnLabel({ ...live, myTurn: true, viewingHistory: true })).toEqual({
            kind: 'history'
        })
        expect(turnLabel({ ...live, ended: true })).toEqual({ kind: 'end' })
    })
})
