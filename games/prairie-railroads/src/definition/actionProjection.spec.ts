import { describe, expect, it } from 'vitest'
import { Visibility, type GameAction } from '@tabletop/common'
import { playRandomGame } from '../testing/bot.js'
import { ActionType } from './actions.js'
import { PrairieRuntime } from './runtime.js'

// An action as a history line reads it. Its state patches are left out, since the projector
// rewrites them for the perspective.
function record(action: GameAction) {
    const { undoPatch: _undo, forwardPatch: _forward, ...fields } = action
    return fields
}

const GAMES = [3, 4, 5].map((count) => ({
    count,
    games: [1, 2, 3].map((moveSeed) => playRandomGame({ count, moveSeed }))
}))

it('random games for three, four and five players include every kind of action', () => {
    const kinds = new Set(
        GAMES.flatMap(({ games }) =>
            games.flatMap(({ history }) => history.map(({ action }) => action.type))
        )
    )
    expect([...kinds].toSorted()).toEqual(Object.values(ActionType).toSorted())
})

describe.each(GAMES)('the actions of a random $count player game', ({ games }) => {
    const perspectives = (game: (typeof games)[number]): Visibility.Perspective[] => [
        { kind: 'spectator' },
        ...game.final.turnManager.turnOrder.map((playerId) => ({
            kind: 'player' as const,
            playerId
        }))
    ]

    it('show every field to every player and spectator, draws and dice included', () => {
        for (const game of games) {
            for (const perspective of perspectives(game)) {
                for (const { action } of game.history) {
                    const shown = PrairieRuntime.visibility.actions.project(action, perspective, {
                        config: {}
                    })
                    expect(record(shown)).toEqual(record(action))
                }
            }
        }
    })

    it('project the whole history for every player and spectator without redaction', () => {
        for (const game of games) {
            const history = game.history.map(({ action }) => action)
            for (const perspective of perspectives(game)) {
                const projected = Visibility.projectActionHistory({
                    currentState: game.final,
                    actions: history,
                    visibility: PrairieRuntime.visibility,
                    perspective,
                    replay: { game: game.game, runtime: PrairieRuntime }
                })
                expect(projected.currentState).toEqual(
                    PrairieRuntime.visibility.state.project(game.final, perspective, {
                        config: {}
                    })
                )
                expect(projected.actions.map((action) => action.type)).not.toContain(
                    Visibility.RedactedActionType
                )
                expect(projected.actions.map(record)).toEqual(history.map(record))
            }
        }
    })
})
