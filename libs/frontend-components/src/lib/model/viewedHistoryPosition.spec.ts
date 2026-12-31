import { describe, expect, it } from 'vitest'
import { ActionSource, playerUndoReach, type GameAction } from '@tabletop/common'
import { viewedHistoryPosition } from './viewedHistoryPosition.js'

function history(...moves: [playerId: string | undefined, source?: ActionSource][]): GameAction[] {
    return moves.map(([playerId, source = ActionSource.User], index) => ({
        id: `a${index}`,
        gameId: 'g',
        type: 'move',
        source,
        playerId,
        index
    }))
}

describe('viewedHistoryPosition', () => {
    const liveActions = history(['a'], [undefined, ActionSource.System], ['b'], ['a'])
    const at = (actionIndex: number, playerId: string) =>
        viewedHistoryPosition({
            actionIndex,
            liveActionCount: 4,
            viewedActions: liveActions,
            liveActions,
            undoReach: playerUndoReach(liveActions, playerId),
            replaying: false
        })

    it('reports how many actions the live game has', () => {
        expect(at(2, 'a').liveActionCount).toBe(4)
    })

    it('is within reach where the player’s own Undo gets to', () => {
        expect(at(3, 'a').beyondUndoReach).toBe(false)
    })

    it('is beyond reach past the player’s own Undo', () => {
        expect(at(2, 'a').beyondUndoReach).toBe(true)
        expect(at(3, 'b').beyondUndoReach).toBe(true)
    })

    it('says whether the position starts with a user action', () => {
        expect(at(2, 'a').startsWithUserAction).toBe(true)
        expect(at(1, 'a').startsWithUserAction).toBe(false)
    })

    it('counts a turn an instruction played as a position Undo may target', () => {
        const instructed = history(['a'], ['b', ActionSource.System])
        instructed[1].instructedBy = 'auto'
        const position = viewedHistoryPosition({
            actionIndex: 1,
            liveActionCount: 2,
            viewedActions: instructed,
            liveActions: instructed,
            undoReach: 0,
            replaying: false
        })
        expect(position.startsWithUserAction).toBe(true)
    })

    it('says whether a replay is playing', () => {
        expect(at(2, 'a').replaying).toBe(false)
        expect(
            viewedHistoryPosition({
                actionIndex: 2,
                liveActionCount: 4,
                viewedActions: liveActions,
                liveActions,
                undoReach: 0,
                replaying: true
            }).replaying
        ).toBe(true)
    })

    describe('when the live game has changed since History View opened', () => {
        const reindexed = (actions: GameAction[]) =>
            actions.map((action, index) => ({ ...action, index }))
        const from = (viewedActions: GameAction[], live: GameAction[], actionIndex: number) =>
            viewedHistoryPosition({
                actionIndex,
                liveActionCount: live.length,
                viewedActions,
                liveActions: reindexed(live),
                undoReach: 0,
                replaying: false
            })
        const [declaration, mine, others, later] = history(['b'], ['a'], ['b'], ['b'])
        declaration.outOfTurn = true
        const viewed = [declaration, mine, others]

        it('names the action shown next where it now is', () => {
            expect(from(viewed, [mine, others, later], 1)).toMatchObject({
                targetActionId: mine.id,
                actionIndex: 0,
                startsWithUserAction: true
            })
        })

        it('passes over a declaration that has been replaced', () => {
            expect(from(viewed, [mine, others, later], 0)).toMatchObject({
                targetActionId: mine.id,
                actionIndex: 0
            })
        })

        it('offers nothing once the action shown next is gone', () => {
            const position = from(viewed, [declaration], 1)
            expect(position.targetActionId).toBeUndefined()
            expect(position.startsWithUserAction).toBe(false)
        })

        it('offers nothing once a move before it was taken back and replaced', () => {
            const [move, reply] = history(['b'], ['a'])
            expect(
                from([move, reply], [{ ...move, id: 'instead' }, reply], 1).targetActionId
            ).toBeUndefined()
        })

        it('names the action that followed the last one shown', () => {
            expect(from(viewed, [mine, others, later], 3)).toMatchObject({
                targetActionId: later.id,
                actionIndex: 2
            })
        })
    })
})
