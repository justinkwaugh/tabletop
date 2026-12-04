import { describe, expect, it } from 'vitest'
import { Visibility, type GameAction } from '@tabletop/common'
import { PRAIRIE_MAP } from '../maps/maps.js'
import { playRandomGame } from '../testing/bot.js'
import { runtimeOn } from '../testing/game.js'
import { fixtureMap } from '../testing/state.js'
import { ActionType } from './actions.js'
import { PrairieRuntime } from './runtime.js'

// An action as a history line reads it. Its state patches are left out, since the projector
// rewrites them for the perspective.
function record(action: GameAction) {
    const { undoPatch: _undo, forwardPatch: _forward, ...fields } = action
    return fields
}

const REPLAY_TIMEOUT = 30_000

// Random games on the game's board, and on the specs' invented board, which is small enough for
// a few random games to reach its west edge and to leave no railroad able to build.
const GAMES = [
    { board: 'the board', map: PRAIRIE_MAP },
    { board: 'the invented board', map: fixtureMap }
].flatMap(({ board, map }) =>
    [3, 4, 5].map((count) => ({
        board,
        map,
        count,
        games: [1, 2, 3].map((moveSeed) => playRandomGame({ count, moveSeed, map }))
    }))
)

// An initial auction nobody can afford to bid in needs every seat to spend all its cash first,
// which random games never do; the flow spec projects its AwardShare for every seat instead.
it('random games for three, four and five players on the invented board include every other kind of action', () => {
    const kinds = new Set(
        GAMES.filter(({ map }) => map === fixtureMap).flatMap(({ games }) =>
            games.flatMap(({ history }) => history.map(({ action }) => action.type))
        )
    )
    expect([...kinds].toSorted()).toEqual(
        Object.values(ActionType)
            .filter((type) => type !== ActionType.AwardShare)
            .toSorted()
    )
})

describe.each(GAMES)('the actions of a random $count player game on $board', ({ map, games }) => {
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

    // Replays each game once per seat and the spectator, which can pass the default five seconds
    // while the whole repository's tasks run at once.
    it(
        'project the whole history for every player and spectator without redaction',
        () => {
            for (const game of games) {
                const history = game.history.map(({ action }) => action)
                for (const perspective of perspectives(game)) {
                    const projected = Visibility.projectActionHistory({
                        currentState: game.final,
                        actions: history,
                        visibility: PrairieRuntime.visibility,
                        perspective,
                        replay: { game: game.game, runtime: runtimeOn(map) }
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
        },
        REPLAY_TIMEOUT
    )
})
