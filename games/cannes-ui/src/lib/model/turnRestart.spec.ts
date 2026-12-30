// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/cannes'
import { turnRestart } from './turnRestart.js'

function history(...steps: [type: ActionType, playerId?: string][]): GameAction[] {
    return steps.map(([type, playerId], index) => ({
        id: `a${index}`,
        gameId: 'game',
        type,
        source: playerId === undefined ? ActionSource.System : ActionSource.User,
        index,
        ...(playerId === undefined ? {} : { playerId })
    }))
}

describe('restarting a turn', () => {
    it('goes back to the first Action after the draw', () => {
        const actions = history(
            [ActionType.LayTile, 'ann'],
            [ActionType.LayTile, 'ann'],
            [ActionType.DrawTiles],
            [ActionType.LayTile, 'bob'],
            [ActionType.PlaceRod, 'bob']
        )
        expect(turnRestart(actions, 'bob')).toEqual({ target: actions[3], undoneCount: 2 })
    })

    it('works in the first turn, which has no draw of its own', () => {
        const actions = history([ActionType.LayTile, 'ann'], [ActionType.PlaceRod, 'ann'])
        expect(turnRestart(actions, 'ann')?.target).toBe(actions[0])
    })

    it('is not offered for a single Action, which Undo takes back', () => {
        const actions = history([ActionType.DrawTiles], [ActionType.LayTile, 'ann'])
        expect(turnRestart(actions, 'ann')).toBeUndefined()
    })
})
